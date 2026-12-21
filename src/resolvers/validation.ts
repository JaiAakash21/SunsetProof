/**
 * SunsetProof — M1-07 Runtime Payload Validation
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * Validates untrusted client payloads at runtime against the exact contracts
 * in `src/types.ts`. Rejects unexpected/spoofed keys, malformed IDs, invalid
 * pagination, unsafe URLs, and unconfirmed demo seeding.
 */

import {
  AcknowledgeDocChangePayload,
  ApiLifecycleStatus,
  ApplicationError,
  CONTRACT_LIMITS,
  ConsumerCriticality,
  EvidenceArtifactType,
  EvidenceVerificationOutcome,
  GetApiDetailsPayload,
  GetApiReadinessPayload,
  GetAuditHistoryPayload,
  ListApisPayload,
  RegisterApiPayload,
  RegisterConsumerPayload,
  ResolverOperation,
  SeedDemoPayload,
  SubmitEvidencePayload,
  isValidBoundedId,
  isValidDateOnlyUtc,
  isValidHttpsUrl,
  isValidSha256Hex
} from '@sunsetproof/contracts';
import type { PayloadFor } from './dependencies';

export type PayloadValidationResult<TPayload> =
  | { valid: true; value: TPayload }
  | { valid: false; error: ApplicationError };

const CONTROL_CHARS_PATTERN = /[\x00-\x1F\x7F]/;
const NUL_OR_CTRL_ALLOW_NEWLINE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const ACCOUNT_ID_PATTERN = /^[A-Za-z0-9:._-]{1,128}$/;
const CONFLUENCE_PAGE_ID_PATTERN = /^[0-9]{1,32}$/;
const JIRA_ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,19}-[1-9][0-9]{0,9}$/;
const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,19}$/;
const SPACE_KEY_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const CURSOR_PATTERN = /^[A-Za-z0-9:._/+=-]{1,256}$/;

const LIFECYCLE_STATUSES: ReadonlySet<ApiLifecycleStatus> = new Set([
  'ACTIVE',
  'DEPRECATION_ANNOUNCED',
  'SUNSET_PENDING',
  'RETIRED_EXTERNALLY'
]);

const CRITICALITIES: ReadonlySet<ConsumerCriticality> = new Set([
  'MANDATORY',
  'ADVISORY'
]);

const ARTIFACT_TYPES: ReadonlySet<EvidenceArtifactType> = new Set([
  'PR_LINK',
  'CI_RUN',
  'INTEGRATION_TEST_LOG',
  'RELEASE_NOTES',
  'DEPRECATION_SIGNOFF',
  'SYNTHETIC_FIXTURE'
]);

const EVIDENCE_OUTCOMES: ReadonlySet<EvidenceVerificationOutcome> = new Set([
  'PASSED',
  'FAILED'
]);

const ALLOWED_KEYS: Readonly<Record<ResolverOperation, ReadonlySet<string>>> = {
  listApis: new Set(['cursor', 'limit', 'includeSynthetic']),
  getApiDetails: new Set(['apiId']),
  registerApi: new Set([
    'apiId',
    'name',
    'versionLabel',
    'description',
    'lifecycleStatus',
    'specPageId',
    'sunsetDate',
    'maintainerAccountIds',
    'syntheticDemo'
  ]),
  registerConsumer: new Set([
    'apiId',
    'consumerId',
    'name',
    'teamName',
    'criticality',
    'ownerAccountId',
    'linkedIssueKey'
  ]),
  getApiReadiness: new Set(['apiId']),
  submitEvidence: new Set([
    'apiId',
    'consumerId',
    'expectedConsumerRevision',
    'artifactType',
    'artifactUrl',
    'outcome',
    'deploymentRevision',
    'notes'
  ]),
  acknowledgeDocChange: new Set([
    'apiId',
    'consumerId',
    'expectedConsumerRevision',
    'acknowledgedDocHash'
  ]),
  getAuditHistory: new Set(['apiId', 'cursor', 'limit']),
  seedDemo: new Set([
    'confirmSyntheticSeed',
    'projectKey',
    'spaceKey',
    'resumeFromFailedSeed'
  ])
};

/** Only documented field names may be echoed in public validation errors. */
export function isKnownValidationField(operation: ResolverOperation, field: unknown): field is string {
  return typeof field === 'string' && (field === 'payload' || ALLOWED_KEYS[operation].has(field));
}

function validationError(
  operation: ResolverOperation,
  field: string,
  message: string
): { valid: false; error: ApplicationError } {
  return {
    valid: false,
    error: {
      code: 'VALIDATION_ERROR',
      message,
      retryable: false,
      details: { operation, field }
    }
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkAllowedKeys(
  operation: ResolverOperation,
  obj: Record<string, unknown>
): { valid: true } | { valid: false; error: ApplicationError } {
  const allowed = ALLOWED_KEYS[operation];
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      return validationError(
        operation,
        key,
        `Unexpected or unsupported field '${key}' for '${operation}'.`
      );
    }
  }
  return { valid: true };
}

function validateBoundedString(
  value: unknown,
  minLength: number,
  maxLength: number,
  allowNewlines = false
): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) {
    return null;
  }
  const pattern = allowNewlines
    ? NUL_OR_CTRL_ALLOW_NEWLINE
    : CONTROL_CHARS_PATTERN;
  if (pattern.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function validatePaginationFields(
  operation: ResolverOperation,
  obj: Record<string, unknown>,
  maxLimit: number
):
  | { valid: true; cursor?: string; limit?: number }
  | { valid: false; error: ApplicationError } {
  let cursor: string | undefined;
  let limit: number | undefined;

  if (obj['cursor'] !== undefined) {
    if (
      typeof obj['cursor'] !== 'string' ||
      !CURSOR_PATTERN.test(obj['cursor'])
    ) {
      return validationError(
        operation,
        'cursor',
        'Pagination cursor must be a bounded valid token string.'
      );
    }
    cursor = obj['cursor'];
  }

  if (obj['limit'] !== undefined) {
    const rawLimit = obj['limit'];
    if (
      typeof rawLimit !== 'number' ||
      !Number.isSafeInteger(rawLimit) ||
      rawLimit < 1 ||
      rawLimit > maxLimit
    ) {
      return validationError(
        operation,
        'limit',
        `Pagination limit must be an integer between 1 and ${maxLimit}.`
      );
    }
    limit = rawLimit;
  }

  return {
    valid: true,
    ...(cursor !== undefined ? { cursor } : {}),
    ...(limit !== undefined ? { limit } : {})
  };
}

function validateListApis(
  rawPayload: unknown
): PayloadValidationResult<ListApisPayload> {
  const normalized = rawPayload === undefined ? {} : rawPayload;
  if (!isPlainRecord(normalized)) {
    return validationError('listApis', 'payload', 'Payload must be an object.');
  }
  const keysCheck = checkAllowedKeys('listApis', normalized);
  if (!keysCheck.valid) {
    return keysCheck;
  }
  const pageCheck = validatePaginationFields(
    'listApis',
    normalized,
    CONTRACT_LIMITS.MAX_PAGE_SIZE
  );
  if (!pageCheck.valid) {
    return pageCheck;
  }
  let includeSynthetic: boolean | undefined;
  if (normalized['includeSynthetic'] !== undefined) {
    if (typeof normalized['includeSynthetic'] !== 'boolean') {
      return validationError(
        'listApis',
        'includeSynthetic',
        'includeSynthetic must be a boolean.'
      );
    }
    includeSynthetic = normalized['includeSynthetic'];
  }

  return {
    valid: true,
    value: {
      ...(pageCheck.cursor !== undefined ? { cursor: pageCheck.cursor } : {}),
      ...(pageCheck.limit !== undefined ? { limit: pageCheck.limit } : {}),
      ...(includeSynthetic !== undefined ? { includeSynthetic } : {})
    }
  };
}

function validateApiIdOnly(
  operation: 'getApiDetails' | 'getApiReadiness',
  rawPayload: unknown
): PayloadValidationResult<GetApiDetailsPayload | GetApiReadinessPayload> {
  if (!isPlainRecord(rawPayload)) {
    return validationError(operation, 'payload', 'Payload must be an object.');
  }
  const keysCheck = checkAllowedKeys(operation, rawPayload);
  if (!keysCheck.valid) {
    return keysCheck;
  }
  const apiId = rawPayload['apiId'];
  if (typeof apiId !== 'string' || !isValidBoundedId(apiId)) {
    return validationError(
      operation,
      'apiId',
      'apiId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }
  return { valid: true, value: { apiId } };
}

function validateRegisterApi(
  rawPayload: unknown
): PayloadValidationResult<RegisterApiPayload> {
  if (!isPlainRecord(rawPayload)) {
    return validationError('registerApi', 'payload', 'Payload must be an object.');
  }
  const keysCheck = checkAllowedKeys('registerApi', rawPayload);
  if (!keysCheck.valid) {
    return keysCheck;
  }

  const apiId = rawPayload['apiId'];
  if (typeof apiId !== 'string' || !isValidBoundedId(apiId)) {
    return validationError(
      'registerApi',
      'apiId',
      'apiId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const name = validateBoundedString(
    rawPayload['name'],
    1,
    CONTRACT_LIMITS.MAX_NAME_LENGTH
  );
  if (!name) {
    return validationError(
      'registerApi',
      'name',
      `name must be a non-empty string (max ${CONTRACT_LIMITS.MAX_NAME_LENGTH} chars).`
    );
  }

  const versionLabel = validateBoundedString(rawPayload['versionLabel'], 1, 64);
  if (!versionLabel) {
    return validationError(
      'registerApi',
      'versionLabel',
      'versionLabel must be a non-empty string (max 64 chars).'
    );
  }

  let description: string | undefined;
  if (rawPayload['description'] !== undefined) {
    const validDesc = validateBoundedString(
      rawPayload['description'],
      1,
      CONTRACT_LIMITS.MAX_SUMMARY_LENGTH
    );
    if (!validDesc) {
      return validationError(
        'registerApi',
        'description',
        `description must be a non-empty string (max ${CONTRACT_LIMITS.MAX_SUMMARY_LENGTH} chars).`
      );
    }
    description = validDesc;
  }

  let lifecycleStatus: ApiLifecycleStatus | undefined;
  if (rawPayload['lifecycleStatus'] !== undefined) {
    const rawStatus = rawPayload['lifecycleStatus'];
    if (
      typeof rawStatus !== 'string' ||
      !LIFECYCLE_STATUSES.has(rawStatus as ApiLifecycleStatus)
    ) {
      return validationError(
        'registerApi',
        'lifecycleStatus',
        'Invalid API lifecycleStatus.'
      );
    }
    lifecycleStatus = rawStatus as ApiLifecycleStatus;
  }

  const specPageId = rawPayload['specPageId'];
  if (
    typeof specPageId !== 'string' ||
    !CONFLUENCE_PAGE_ID_PATTERN.test(specPageId)
  ) {
    return validationError(
      'registerApi',
      'specPageId',
      'specPageId must be a valid Confluence numeric page ID.'
    );
  }

  const sunsetDate = rawPayload['sunsetDate'];
  if (typeof sunsetDate !== 'string' || !isValidDateOnlyUtc(sunsetDate)) {
    return validationError(
      'registerApi',
      'sunsetDate',
      'sunsetDate must be a valid UTC calendar date (YYYY-MM-DD).'
    );
  }

  let maintainerAccountIds: readonly string[] | undefined;
  if (rawPayload['maintainerAccountIds'] !== undefined) {
    const rawList = rawPayload['maintainerAccountIds'];
    if (!Array.isArray(rawList) || rawList.length > 50) {
      return validationError(
        'registerApi',
        'maintainerAccountIds',
        'maintainerAccountIds must be an array of at most 50 account IDs.'
      );
    }
    const normalized: string[] = [];
    const seen = new Set<string>();
    for (const item of rawList) {
      if (typeof item !== 'string' || !ACCOUNT_ID_PATTERN.test(item)) {
        return validationError(
          'registerApi',
          'maintainerAccountIds',
          'Each maintainerAccountIds entry must be a valid Atlassian account ID.'
        );
      }
      if (!seen.has(item)) {
        seen.add(item);
        normalized.push(item);
      }
    }
    maintainerAccountIds = normalized;
  }

  const syntheticDemo = rawPayload['syntheticDemo'];
  if (syntheticDemo !== undefined && typeof syntheticDemo !== 'boolean') return validationError('registerApi','syntheticDemo','syntheticDemo must be boolean.');

  return {
    valid: true,
    value: {
      apiId,
      name,
      versionLabel,
      specPageId,
      sunsetDate,
      ...(description !== undefined ? { description } : {}),
      ...(lifecycleStatus !== undefined ? { lifecycleStatus } : {}),
      ...(maintainerAccountIds !== undefined ? { maintainerAccountIds } : {}),
      ...(syntheticDemo !== undefined ? { syntheticDemo } : {})
    }
  };
}

function validateRegisterConsumer(
  rawPayload: unknown
): PayloadValidationResult<RegisterConsumerPayload> {
  if (!isPlainRecord(rawPayload)) {
    return validationError(
      'registerConsumer',
      'payload',
      'Payload must be an object.'
    );
  }
  const keysCheck = checkAllowedKeys('registerConsumer', rawPayload);
  if (!keysCheck.valid) {
    return keysCheck;
  }

  const apiId = rawPayload['apiId'];
  if (typeof apiId !== 'string' || !isValidBoundedId(apiId)) {
    return validationError(
      'registerConsumer',
      'apiId',
      'apiId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const consumerId = rawPayload['consumerId'];
  if (typeof consumerId !== 'string' || !isValidBoundedId(consumerId)) {
    return validationError(
      'registerConsumer',
      'consumerId',
      'consumerId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const name = validateBoundedString(
    rawPayload['name'],
    1,
    CONTRACT_LIMITS.MAX_NAME_LENGTH
  );
  if (!name) {
    return validationError(
      'registerConsumer',
      'name',
      `name must be a non-empty string (max ${CONTRACT_LIMITS.MAX_NAME_LENGTH} chars).`
    );
  }

  const teamName = validateBoundedString(
    rawPayload['teamName'],
    1,
    CONTRACT_LIMITS.MAX_NAME_LENGTH
  );
  if (!teamName) {
    return validationError(
      'registerConsumer',
      'teamName',
      `teamName must be a non-empty string (max ${CONTRACT_LIMITS.MAX_NAME_LENGTH} chars).`
    );
  }

  const criticality = rawPayload['criticality'];
  if (
    typeof criticality !== 'string' ||
    !CRITICALITIES.has(criticality as ConsumerCriticality)
  ) {
    return validationError(
      'registerConsumer',
      'criticality',
      'criticality must be MANDATORY or ADVISORY.'
    );
  }

  const ownerAccountId = rawPayload['ownerAccountId'];
  if (
    ownerAccountId !== null &&
    (typeof ownerAccountId !== 'string' ||
      !ACCOUNT_ID_PATTERN.test(ownerAccountId))
  ) {
    return validationError(
      'registerConsumer',
      'ownerAccountId',
      'ownerAccountId must be null or a valid Atlassian account ID.'
    );
  }

  const linkedIssueKey = rawPayload['linkedIssueKey'];
  if (
    linkedIssueKey !== null &&
    (typeof linkedIssueKey !== 'string' ||
      !JIRA_ISSUE_KEY_PATTERN.test(linkedIssueKey))
  ) {
    return validationError(
      'registerConsumer',
      'linkedIssueKey',
      'linkedIssueKey must be null or a valid Jira issue key (e.g. PAY-101).'
    );
  }

  return {
    valid: true,
    value: {
      apiId,
      consumerId,
      name,
      teamName,
      criticality: criticality as ConsumerCriticality,
      ownerAccountId,
      linkedIssueKey
    }
  };
}

function validateSubmitEvidence(
  rawPayload: unknown
): PayloadValidationResult<SubmitEvidencePayload> {
  if (!isPlainRecord(rawPayload)) {
    return validationError(
      'submitEvidence',
      'payload',
      'Payload must be an object.'
    );
  }
  const keysCheck = checkAllowedKeys('submitEvidence', rawPayload);
  if (!keysCheck.valid) {
    return keysCheck;
  }

  const apiId = rawPayload['apiId'];
  if (typeof apiId !== 'string' || !isValidBoundedId(apiId)) {
    return validationError(
      'submitEvidence',
      'apiId',
      'apiId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const consumerId = rawPayload['consumerId'];
  if (typeof consumerId !== 'string' || !isValidBoundedId(consumerId)) {
    return validationError(
      'submitEvidence',
      'consumerId',
      'consumerId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const expectedConsumerRevision = rawPayload['expectedConsumerRevision'];
  if (
    typeof expectedConsumerRevision !== 'number' ||
    !Number.isSafeInteger(expectedConsumerRevision) ||
    expectedConsumerRevision < 1
  ) {
    return validationError(
      'submitEvidence',
      'expectedConsumerRevision',
      'expectedConsumerRevision must be an integer >= 1.'
    );
  }

  const artifactType = rawPayload['artifactType'];
  if (
    typeof artifactType !== 'string' ||
    !ARTIFACT_TYPES.has(artifactType as EvidenceArtifactType)
  ) {
    return validationError(
      'submitEvidence',
      'artifactType',
      'Invalid artifactType.'
    );
  }

  const artifactUrl = rawPayload['artifactUrl'];
  if (
    typeof artifactUrl !== 'string' ||
    CONTROL_CHARS_PATTERN.test(artifactUrl) ||
    /\s/.test(artifactUrl) ||
    !isValidHttpsUrl(artifactUrl)
  ) {
    return validationError(
      'submitEvidence',
      'artifactUrl',
      `artifactUrl must be a valid HTTPS URL (max ${CONTRACT_LIMITS.MAX_URL_LENGTH} chars).`
    );
  }

  const outcome = rawPayload['outcome'];
  if (
    typeof outcome !== 'string' ||
    !EVIDENCE_OUTCOMES.has(outcome as EvidenceVerificationOutcome)
  ) {
    return validationError(
      'submitEvidence',
      'outcome',
      'outcome must be PASSED or FAILED.'
    );
  }

  let deploymentRevision: string | undefined;
  if (rawPayload['deploymentRevision'] !== undefined) {
    const validDepRev = validateBoundedString(
      rawPayload['deploymentRevision'],
      1,
      CONTRACT_LIMITS.MAX_NAME_LENGTH
    );
    if (!validDepRev) {
      return validationError(
        'submitEvidence',
        'deploymentRevision',
        `deploymentRevision must be a non-empty string (max ${CONTRACT_LIMITS.MAX_NAME_LENGTH} chars).`
      );
    }
    deploymentRevision = validDepRev;
  }

  let notes: string | undefined;
  if (rawPayload['notes'] !== undefined) {
    const validNotes = validateBoundedString(
      rawPayload['notes'],
      1,
      CONTRACT_LIMITS.MAX_NOTES_LENGTH,
      true
    );
    if (!validNotes) {
      return validationError(
        'submitEvidence',
        'notes',
        `notes must be a non-empty string (max ${CONTRACT_LIMITS.MAX_NOTES_LENGTH} chars).`
      );
    }
    notes = validNotes;
  }

  return {
    valid: true,
    value: {
      apiId,
      consumerId,
      expectedConsumerRevision,
      artifactType: artifactType as EvidenceArtifactType,
      artifactUrl,
      outcome: outcome as EvidenceVerificationOutcome,
      ...(deploymentRevision !== undefined ? { deploymentRevision } : {}),
      ...(notes !== undefined ? { notes } : {})
    }
  };
}

function validateAcknowledgeDocChange(
  rawPayload: unknown
): PayloadValidationResult<AcknowledgeDocChangePayload> {
  if (!isPlainRecord(rawPayload)) {
    return validationError(
      'acknowledgeDocChange',
      'payload',
      'Payload must be an object.'
    );
  }
  const keysCheck = checkAllowedKeys('acknowledgeDocChange', rawPayload);
  if (!keysCheck.valid) {
    return keysCheck;
  }

  const apiId = rawPayload['apiId'];
  if (typeof apiId !== 'string' || !isValidBoundedId(apiId)) {
    return validationError(
      'acknowledgeDocChange',
      'apiId',
      'apiId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const consumerId = rawPayload['consumerId'];
  if (typeof consumerId !== 'string' || !isValidBoundedId(consumerId)) {
    return validationError(
      'acknowledgeDocChange',
      'consumerId',
      'consumerId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const expectedConsumerRevision = rawPayload['expectedConsumerRevision'];
  if (
    typeof expectedConsumerRevision !== 'number' ||
    !Number.isSafeInteger(expectedConsumerRevision) ||
    expectedConsumerRevision < 1
  ) {
    return validationError(
      'acknowledgeDocChange',
      'expectedConsumerRevision',
      'expectedConsumerRevision must be an integer >= 1.'
    );
  }

  const acknowledgedDocHash = rawPayload['acknowledgedDocHash'];
  if (
    typeof acknowledgedDocHash !== 'string' ||
    !isValidSha256Hex(acknowledgedDocHash)
  ) {
    return validationError(
      'acknowledgeDocChange',
      'acknowledgedDocHash',
      'acknowledgedDocHash must be a lowercase 64-character SHA-256 hex digest.'
    );
  }

  return {
    valid: true,
    value: {
      apiId,
      consumerId,
      expectedConsumerRevision,
      acknowledgedDocHash
    }
  };
}

function validateGetAuditHistory(
  rawPayload: unknown
): PayloadValidationResult<GetAuditHistoryPayload> {
  if (!isPlainRecord(rawPayload)) {
    return validationError(
      'getAuditHistory',
      'payload',
      'Payload must be an object.'
    );
  }
  const keysCheck = checkAllowedKeys('getAuditHistory', rawPayload);
  if (!keysCheck.valid) {
    return keysCheck;
  }

  const apiId = rawPayload['apiId'];
  if (typeof apiId !== 'string' || !isValidBoundedId(apiId)) {
    return validationError(
      'getAuditHistory',
      'apiId',
      'apiId must be a valid lowercase bounded identifier (3..64 chars).'
    );
  }

  const pageCheck = validatePaginationFields(
    'getAuditHistory',
    rawPayload,
    CONTRACT_LIMITS.MAX_AUDIT_DISPLAY_LIMIT
  );
  if (!pageCheck.valid) {
    return pageCheck;
  }

  return {
    valid: true,
    value: {
      apiId,
      ...(pageCheck.cursor !== undefined ? { cursor: pageCheck.cursor } : {}),
      ...(pageCheck.limit !== undefined ? { limit: pageCheck.limit } : {})
    }
  };
}

function validateSeedDemo(
  rawPayload: unknown
): PayloadValidationResult<SeedDemoPayload> {
  if (!isPlainRecord(rawPayload)) {
    return validationError('seedDemo', 'payload', 'Payload must be an object.');
  }
  const keysCheck = checkAllowedKeys('seedDemo', rawPayload);
  if (!keysCheck.valid) {
    return keysCheck;
  }

  if (rawPayload['confirmSyntheticSeed'] !== true) {
    return validationError(
      'seedDemo',
      'confirmSyntheticSeed',
      'Explicit confirmation (`confirmSyntheticSeed: true`) is required to seed synthetic demo resources.'
    );
  }

  let projectKey: string | undefined;
  if (rawPayload['projectKey'] !== undefined) {
    if (
      typeof rawPayload['projectKey'] !== 'string' ||
      !PROJECT_KEY_PATTERN.test(rawPayload['projectKey'])
    ) {
      return validationError(
        'seedDemo',
        'projectKey',
        'projectKey must be a valid Jira project key.'
      );
    }
    projectKey = rawPayload['projectKey'];
  }

  let spaceKey: string | undefined;
  if (rawPayload['spaceKey'] !== undefined) {
    if (
      typeof rawPayload['spaceKey'] !== 'string' ||
      !SPACE_KEY_PATTERN.test(rawPayload['spaceKey'])
    ) {
      return validationError(
        'seedDemo',
        'spaceKey',
        'spaceKey must be a valid Confluence space key.'
      );
    }
    spaceKey = rawPayload['spaceKey'];
  }

  let resumeFromFailedSeed: boolean | undefined;
  if (rawPayload['resumeFromFailedSeed'] !== undefined) {
    if (typeof rawPayload['resumeFromFailedSeed'] !== 'boolean') {
      return validationError(
        'seedDemo',
        'resumeFromFailedSeed',
        'resumeFromFailedSeed must be a boolean.'
      );
    }
    resumeFromFailedSeed = rawPayload['resumeFromFailedSeed'];
  }

  return {
    valid: true,
    value: {
      confirmSyntheticSeed: true,
      ...(projectKey !== undefined ? { projectKey } : {}),
      ...(spaceKey !== undefined ? { spaceKey } : {}),
      ...(resumeFromFailedSeed !== undefined ? { resumeFromFailedSeed } : {})
    }
  };
}

/**
 * Validates untrusted client payloads for any of the nine resolver operations.
 */
export function validateResolverPayload<TOp extends ResolverOperation>(
  operation: TOp,
  rawPayload: unknown
): PayloadValidationResult<PayloadFor<TOp>> {
  switch (operation) {
    case 'listApis':
      return validateListApis(rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'getApiDetails':
      return validateApiIdOnly('getApiDetails', rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'registerApi':
      return validateRegisterApi(rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'registerConsumer':
      return validateRegisterConsumer(rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'getApiReadiness':
      return validateApiIdOnly('getApiReadiness', rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'submitEvidence':
      return validateSubmitEvidence(rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'acknowledgeDocChange':
      return validateAcknowledgeDocChange(rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'getAuditHistory':
      return validateGetAuditHistory(rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
    case 'seedDemo':
      return validateSeedDemo(rawPayload) as PayloadValidationResult<
        PayloadFor<TOp>
      >;
  }
}
