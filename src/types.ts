/**
 * SunsetProof — Single Authoritative Shared TypeScript Contracts
 *
 * Consumed directly by both the Atlassian Forge backend (`src/`) and the
 * Custom UI React frontend (`static/sunsetproof-ui/src/`) via `@sunsetproof/contracts`.
 *
 * IMPORTANT:
 * - This file MUST remain pure TypeScript types, literals, and runtime-agnostic
 *   constants/guards with zero Node.js or browser-only imports.
 * - Breaking changes require coordination with Member 1 (Platform & Integration).
 */

export const SCHEMA_VERSION = '1.2.0' as const;
export const FINGERPRINT_ALGORITHM_VERSION = 'sha256-adf-v1' as const;

export const SAFETY_DISCLAIMER =
  'Supports human review only. SunsetProof never asserts absolute safety to retire or automatically shuts down an API.' as const;

export const MANUAL_REGISTRY_COVERAGE_CAVEAT =
  'Manual registry only; discovery and telemetry not evaluated.' as const;

export const SUNSET_DATE_UTC_POLICY = 'END_OF_DAY_UTC_INCLUSIVE' as const;

export const CONTRACT_LIMITS = {
  MIN_ID_LENGTH: 3,
  MAX_ID_LENGTH: 64,
  MAX_NAME_LENGTH: 120,
  MAX_SUMMARY_LENGTH: 240,
  MAX_NOTES_LENGTH: 2000,
  MAX_URL_LENGTH: 2048,
  MAX_AUDIT_DISPLAY_LIMIT: 100,
  DEFAULT_PAGE_SIZE: 25,
  MAX_PAGE_SIZE: 50,
  ROVO_TAG_MAX_LENGTH: 8,
  ROVO_DESCRIPTION_MAX_LENGTH: 100,
  ROVO_KEYWORDS_TOTAL_MAX_LENGTH: 50
} as const;

/** Lowercase alphanumeric/hyphen/underscore identifier, 3..64 chars. */
export type BoundedId = string;
/** ISO-8601 UTC timestamp, e.g. `2026-12-18T13:15:00.000Z`. */
export type IsoUtcTimestamp = string;
/** Calendar date in UTC (`YYYY-MM-DD`), evaluated under `SUNSET_DATE_UTC_POLICY`. */
export type DateOnlyUtc = string;
/** Lowercase 64-character SHA-256 hex digest. */
export type Sha256Hex = string;
/** Atlassian Cloud Account ID (server-derived; never trusted from client payload). */
export type AtlassianAccountId = string;
/** Forge app installation ARI / ID scoping all tenant storage keys. */
export type InstallationId = string;
export type ConfluencePageId = string;
export type JiraIssueId = string;
export type JiraIssueKey = string;
/** HTTPS URL (`https://...`), max `CONTRACT_LIMITS.MAX_URL_LENGTH` chars. */
export type HttpsUrl = string;

// ---------------------------------------------------------------------------
// Core Registry, Consumer, Evidence & Fingerprint Contracts
// ---------------------------------------------------------------------------

export type ApiLifecycleStatus =
  | 'ACTIVE'
  | 'DEPRECATION_ANNOUNCED'
  | 'SUNSET_PENDING'
  | 'RETIRED_EXTERNALLY';

export interface ApiRegistry {
  schemaVersion: typeof SCHEMA_VERSION;
  installationId: InstallationId;
  apiId: BoundedId;
  /** Optimistic concurrency revision (starts at 1, increments by 1 per mutation). */
  revision: number;
  name: string;
  versionLabel: string;
  description?: string;
  lifecycleStatus: ApiLifecycleStatus;
  ownerAccountId: AtlassianAccountId;
  maintainerAccountIds: readonly AtlassianAccountId[];
  specPageId: ConfluencePageId;
  specPageUrl?: HttpsUrl;
  sunsetDate: DateOnlyUtc;
  sunsetDatePolicy: typeof SUNSET_DATE_UTC_POLICY;
  telemetryEnabled: boolean;
  discoveryEnabled: boolean;
  /** Explicitly separates synthetic demo data from live tenant records. */
  isSynthetic: boolean;
  createdAt: IsoUtcTimestamp;
  createdBy: AtlassianAccountId;
  updatedAt: IsoUtcTimestamp;
  updatedBy: AtlassianAccountId;
}

export type ConsumerCriticality = 'MANDATORY' | 'ADVISORY';

export interface RegisteredConsumer {
  schemaVersion: typeof SCHEMA_VERSION;
  installationId: InstallationId;
  apiId: BoundedId;
  consumerId: BoundedId;
  /** Optimistic concurrency revision (starts at 1, increments by 1 per mutation). */
  revision: number;
  name: string;
  teamName: string;
  criticality: ConsumerCriticality;
  ownerAccountId: AtlassianAccountId | null;
  /** Stable numeric/string Jira issue ID; persists across issue key moves. */
  linkedIssueId: JiraIssueId | null;
  linkedIssueKey: JiraIssueKey | null;
  latestEvidenceRevision: number | null;
  /** Set when an owner explicitly acknowledges a NON_CONTRACT_DOCUMENT_CHANGE for a specific fullDocumentHash. */
  acknowledgedDocHash: Sha256Hex | null;
  acknowledgedDocAt?: IsoUtcTimestamp;
  acknowledgedDocBy?: AtlassianAccountId;
  isSynthetic: boolean;
  createdAt: IsoUtcTimestamp;
  createdBy: AtlassianAccountId;
  updatedAt: IsoUtcTimestamp;
  updatedBy: AtlassianAccountId;
}

export type EvidenceArtifactType =
  | 'PR_LINK'
  | 'CI_RUN'
  | 'INTEGRATION_TEST_LOG'
  | 'RELEASE_NOTES'
  | 'DEPRECATION_SIGNOFF'
  | 'SYNTHETIC_FIXTURE';

export type EvidenceVerificationOutcome = 'PASSED' | 'FAILED';

export interface VerificationEvidence {
  schemaVersion: typeof SCHEMA_VERSION;
  installationId: InstallationId;
  apiId: BoundedId;
  consumerId: BoundedId;
  /** Immutable in-application evidence revision (starts at 1). */
  revision: number;
  linkedIssueId: JiraIssueId;
  linkedIssueKey: JiraIssueKey;
  ownerAccountId: AtlassianAccountId;
  specPageId: ConfluencePageId;
  contractHash: Sha256Hex;
  fullDocumentHash: Sha256Hex;
  algorithmVersion: string;
  artifactType: EvidenceArtifactType;
  artifactUrl: HttpsUrl;
  /** Optional deployed service revision; never conflated with Confluence page version. */
  deploymentRevision?: string;
  /** Trusted server-derived Atlassian account ID of the person submitting attestation. */
  attesterAccountId: AtlassianAccountId;
  attestedAt: IsoUtcTimestamp;
  outcome: EvidenceVerificationOutcome;
  notes?: string;
  isSynthetic: boolean;
  supersedesRevision?: number;
  supersededByRevision?: number;
}

export interface SpecFingerprint {
  algorithmVersion: string;
  contractHash: Sha256Hex;
  fullDocumentHash: Sha256Hex;
  matchedContractSections: readonly string[];
  usedFullBodyFallback: boolean;
  parserLimitations: readonly string[];
  computedAt: IsoUtcTimestamp;
}

// ---------------------------------------------------------------------------
// Live Atlassian Source Read Models (Permission-Filtered)
// ---------------------------------------------------------------------------

export type JiraStatusCategory = 'new' | 'indeterminate' | 'done' | 'undefined';

export type JiraUnavailableReason =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR';

export type LiveJiraIssue =
  | {
      availability: 'AVAILABLE';
      issueId: JiraIssueId;
      issueKey: JiraIssueKey;
      summary: string;
      statusName: string;
      statusCategory: JiraStatusCategory;
      assigneeAccountId: AtlassianAccountId | null;
      assigneeActive: boolean | null;
      updatedAt: IsoUtcTimestamp;
      webUrl: HttpsUrl;
    }
  | {
      availability: 'UNAVAILABLE';
      /** Only echoes the reference identifier already known to the caller; leaks zero hidden fields. */
      issueKeyOrId: string;
      reasonCode: JiraUnavailableReason;
      checkedAt: IsoUtcTimestamp;
    };

export type ConfluenceInaccessibleReason =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLUENCE_NOT_LINKED'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR';

export type LiveConfluenceSpec =
  | {
      availability: 'AVAILABLE';
      pageId: ConfluencePageId;
      spaceId: string;
      title: string;
      versionNumber: number;
      updatedAt: IsoUtcTimestamp;
      webUrl: HttpsUrl;
      fingerprint: SpecFingerprint;
      parserWarnings: readonly string[];
    }
  | {
      availability: 'INACCESSIBLE';
      pageId: ConfluencePageId;
      reasonCode: ConfluenceInaccessibleReason;
      checkedAt: IsoUtcTimestamp;
    };

// ---------------------------------------------------------------------------
// Optional Discovery & Telemetry Contracts (P1 unless enabled)
// ---------------------------------------------------------------------------

export type DiscoverySourceSystem =
  | 'CONFLUENCE_SEARCH'
  | 'JIRA_JQL'
  | 'TELEMETRY_LOG';

interface DiscoveryCandidateBase {
  schemaVersion: typeof SCHEMA_VERSION;
  installationId: InstallationId;
  apiId: BoundedId;
  candidateId: BoundedId;
  revision: number;
  sourceSystem: DiscoverySourceSystem;
  identifier: string;
  discoveredAt: IsoUtcTimestamp;
  isSynthetic: boolean;
}

export type DiscoveryCandidate =
  | (DiscoveryCandidateBase & {
      resolutionStatus: 'UNRESOLVED';
    })
  | (DiscoveryCandidateBase & {
      resolutionStatus: 'LINKED_TO_CONSUMER';
      linkedConsumerId: BoundedId;
      resolvedAt: IsoUtcTimestamp;
      resolvedBy: AtlassianAccountId;
    })
  | (DiscoveryCandidateBase & {
      resolutionStatus: 'DISMISSED_FALSE_POSITIVE';
      dismissalReason: string;
      resolvedAt: IsoUtcTimestamp;
      resolvedBy: AtlassianAccountId;
    });

export type TelemetryEnvironment =
  | 'PRODUCTION'
  | 'STAGING'
  | 'SYNTHETIC_SANDBOX';

export interface TelemetryAttestation {
  schemaVersion: typeof SCHEMA_VERSION;
  installationId: InstallationId;
  apiId: BoundedId;
  attestationId: BoundedId;
  revision: number;
  environment: TelemetryEnvironment;
  sourceSystem: string;
  monitoredEndpoints: readonly string[];
  observationWindowStart: IsoUtcTimestamp;
  observationWindowEnd: IsoUtcTimestamp;
  observationWindowHours: number;
  observedRequestCount: number;
  artifactUrl: HttpsUrl;
  contractHash: Sha256Hex;
  algorithmVersion: string;
  attesterAccountId: AtlassianAccountId;
  attestedAt: IsoUtcTimestamp;
  qualifiesForReview: boolean;
  isSynthetic: boolean;
}

// ---------------------------------------------------------------------------
// Pure Deterministic Readiness Engine Contracts
// ---------------------------------------------------------------------------

export type ReadinessState =
  | 'BLOCKED'
  | 'REGISTRY_COMPLETE'
  | 'RETIREMENT_REVIEW_READY';

export type ReadinessBlockerCode =
  | 'MISSING_TICKET'
  | 'TICKET_NOT_DONE'
  | 'MISSING_OR_INACTIVE_OWNER'
  | 'MISSING_EVIDENCE'
  | 'EVIDENCE_FAILED'
  | 'STALE_EVIDENCE_VERSION'
  | 'EVIDENCE_BINDING_MISMATCH'
  | 'SPEC_INACCESSIBLE'
  | 'TICKET_UNAVAILABLE'
  | 'CONTEXT_UNAVAILABLE'
  | 'UNRESOLVED_DISCOVERED_CONSUMER'
  | 'EMPTY_REGISTRY'
  | 'SUNSET_DATE_BREACHED'
  | 'FINGERPRINT_ALGORITHM_MISMATCH'
  | 'UNSUPPORTED_SPEC_INPUT';

export type ReadinessWarningCode =
  | 'NON_CONTRACT_DOCUMENT_CHANGE'
  | 'PARSER_FALLBACK_USED'
  | 'MANUAL_REGISTRY_COVERAGE_CAVEAT'
  | 'APPROACHING_SUNSET_DATE'
  | 'TELEMETRY_WINDOW_SHORT';

export interface ReadinessBlocker {
  code: ReadinessBlockerCode;
  severity: 'BLOCKER';
  message: string;
  consumerId?: BoundedId;
  issueKeyOrId?: string;
  pageId?: ConfluencePageId;
  candidateId?: BoundedId;
}

export interface ReadinessWarning {
  code: ReadinessWarningCode;
  severity: 'WARNING';
  message: string;
  requiresReview: boolean;
  acknowledged: boolean;
  consumerId?: BoundedId;
  pageId?: ConfluencePageId;
}

export type ConsumerEvidenceStatus =
  | 'VERIFIED_CURRENT'
  | 'STALE_CONTRACT_CHANGED'
  | 'REVIEW_REQUIRED_DOC_CHANGED'
  | 'MISSING_EVIDENCE'
  | 'EVIDENCE_FAILED'
  | 'BINDING_MISMATCH'
  | 'UNVERIFIED_UNAVAILABLE';

export interface ConsumerReadinessEvaluation {
  consumerId: BoundedId;
  consumerName: string;
  criticality: ConsumerCriticality;
  evidenceStatus: ConsumerEvidenceStatus;
  passed: boolean;
  blockerCodes: readonly ReadinessBlockerCode[];
  warningCodes: readonly ReadinessWarningCode[];
  linkedIssueKey: JiraIssueKey | null;
  latestEvidenceRevision: number | null;
  ownerAccountId: AtlassianAccountId | null;
}

export interface OwnerDirectoryEntry {
  accountId: AtlassianAccountId;
  active: boolean;
}

export interface ReadinessInput {
  /** Explicitly supplied UTC evaluation timestamp; the pure engine never reads system clocks. */
  evaluatedAt: IsoUtcTimestamp;
  api: ApiRegistry;
  spec: LiveConfluenceSpec;
  consumers: readonly RegisteredConsumer[];
  /** Must be false if paginated storage read was truncated or failed; fails closed. */
  consumersComplete: boolean;
  issuesByConsumerId: Readonly<Record<string, LiveJiraIssue>>;
  latestEvidenceByConsumerId: Readonly<Record<string, VerificationEvidence | null>>;
  ownerDirectoryByAccountId: Readonly<Record<string, OwnerDirectoryEntry | undefined>>;
  discoveryCandidates: readonly DiscoveryCandidate[];
  discoveryCandidatesComplete: boolean;
  telemetryAttestation: TelemetryAttestation | null;
  expectedAlgorithmVersion: string;
}

export interface ReadinessSummaryCounts {
  totalConsumers: number;
  passedConsumers: number;
  blockedConsumers: number;
  blockerCount: number;
  warningCount: number;
  unresolvedDiscoveryCount: number;
}

export interface ReadinessResult {
  apiId: BoundedId;
  state: ReadinessState;
  evaluatedAt: IsoUtcTimestamp;
  completenessStatus: 'COMPLETE' | 'INCOMPLETE_DATA';
  coverageStatus: 'MANUAL_REGISTRY_ONLY' | 'TELEMETRY_ATTESTED';
  coverageCaveat: string;
  safetyDisclaimer: string;
  discoveryEvaluated: boolean;
  telemetryEvaluated: boolean;
  specVersionNumber: number | null;
  specContractHash: Sha256Hex | null;
  specFullDocumentHash: Sha256Hex | null;
  specAlgorithmVersion: string | null;
  blockers: readonly ReadinessBlocker[];
  warnings: readonly ReadinessWarning[];
  consumerEvaluations: readonly ConsumerReadinessEvaluation[];
  summary: ReadinessSummaryCounts;
  engineImplementationStatus: 'SCAFFOLD_NOT_IMPLEMENTED' | 'IMPLEMENTED';
}

// ---------------------------------------------------------------------------
// Audit & Authorization Contracts
// ---------------------------------------------------------------------------

export type AuditActionType =
  | 'API_REGISTERED'
  | 'API_UPDATED'
  | 'CONSUMER_REGISTERED'
  | 'CONSUMER_UPDATED'
  | 'EVIDENCE_SUBMITTED'
  | 'DOC_CHANGE_ACKNOWLEDGED'
  | 'DISCOVERY_RESOLVED'
  | 'TELEMETRY_ATTESTED'
  | 'DEMO_SEEDED'
  | 'ACCESS_DENIED';

export type AuditOutcome =
  | 'SUCCEEDED'
  | 'REJECTED_CONFLICT'
  | 'REJECTED_FORBIDDEN'
  | 'REJECTED_VALIDATION'
  | 'FAILED_PARTIAL';

export type AuditEntityType =
  | 'API'
  | 'CONSUMER'
  | 'EVIDENCE'
  | 'DISCOVERY'
  | 'TELEMETRY'
  | 'SEED';

export interface AuditEvent {
  schemaVersion: typeof SCHEMA_VERSION;
  installationId: InstallationId;
  apiId: BoundedId;
  eventId: BoundedId;
  requestId: string;
  action: AuditActionType;
  outcome: AuditOutcome;
  entityType: AuditEntityType;
  entityId: string;
  entityRevision: number;
  actorAccountId: AtlassianAccountId;
  occurredAt: IsoUtcTimestamp;
  contractHash?: Sha256Hex;
  fullDocumentHash?: Sha256Hex;
  summary: string;
  isSynthetic: boolean;
}

export type GovernanceRole =
  | 'ADMIN'
  | 'API_OWNER'
  | 'API_MAINTAINER'
  | 'CONSUMER_OWNER'
  | 'READER';

export type RequestChannel = 'CUSTOM_UI' | 'MCP_ROVO' | 'INTERNAL_TEST';

export type UserAuthorizationContext =
  | {
      authenticated: true;
      accountId: AtlassianAccountId;
      installationId: InstallationId;
      siteId: string;
      role: GovernanceRole;
      channel: RequestChannel;
      requestId: string;
    }
  | {
      authenticated: false;
      reason:
        | 'MISSING_PRINCIPAL'
        | 'INVALID_CONTEXT'
        | 'MISSING_INSTALLATION';
      requestId: string;
    };

// ---------------------------------------------------------------------------
// Error, Pagination, Resolver & Demo Seeder Contracts
// ---------------------------------------------------------------------------

export type ApplicationErrorCode =
  | 'NOT_IMPLEMENTED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT_REVISION'
  | 'SOURCE_UNAVAILABLE'
  | 'CONFLUENCE_NOT_LINKED'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'SEED_PARTIAL_FAILURE'
  | 'INTERNAL_ERROR';

export interface ApplicationError {
  code: ApplicationErrorCode;
  message: string;
  retryable: boolean;
  details?: Readonly<Record<string, string | number | boolean>>;
}

export interface PaginationRequest {
  cursor?: string;
  limit?: number;
}

export interface PaginationResult {
  nextCursor: string | null;
  hasMore: boolean;
  returnedCount: number;
}

export interface ResponseMeta {
  requestId: string;
  timestamp: IsoUtcTimestamp;
}

export type ResolverResponse<TData> =
  | {
      ok: true;
      data: TData;
      meta: ResponseMeta;
    }
  | {
      ok: false;
      error: ApplicationError;
      meta: ResponseMeta;
    };

// --- Resolver Payloads & Data Types ---

export interface ListApisPayload extends PaginationRequest {
  includeSynthetic?: boolean;
}

export interface ApiListItem {
  api: ApiRegistry;
  readinessSummary: {
    state: ReadinessState;
    blockerCount: number;
    warningCount: number;
    consumerCount: number;
    evaluatedAt: IsoUtcTimestamp;
  } | null;
}

export interface ListApisData {
  items: readonly ApiListItem[];
  pagination: PaginationResult;
}

export interface GetApiDetailsPayload {
  apiId: BoundedId;
}

export interface GetApiDetailsData {
  api: ApiRegistry;
  spec: LiveConfluenceSpec;
  consumers: readonly RegisteredConsumer[];
  consumersComplete: boolean;
  readiness: ReadinessResult;
  /** Caller-visible live issues and latest immutable evidence only. */
  issuesByConsumerId?: Readonly<Record<string, LiveJiraIssue>>;
  latestEvidenceByConsumerId?: Readonly<Record<string, VerificationEvidence | null>>;
}

export interface RegisterApiPayload {
  apiId: BoundedId;
  name: string;
  versionLabel: string;
  description?: string;
  lifecycleStatus?: ApiLifecycleStatus;
  specPageId: ConfluencePageId;
  sunsetDate: DateOnlyUtc;
  maintainerAccountIds?: readonly AtlassianAccountId[];
  /** Administrator explicitly labels manually configured sandbox data. */
  syntheticDemo?: boolean;
}

export interface RegisterApiData {
  api: ApiRegistry;
  auditEvent: AuditEvent;
}

export interface RegisterConsumerPayload {
  apiId: BoundedId;
  consumerId: BoundedId;
  name: string;
  teamName: string;
  criticality: ConsumerCriticality;
  ownerAccountId: AtlassianAccountId | null;
  linkedIssueKey: JiraIssueKey | null;
}

export interface RegisterConsumerData {
  consumer: RegisteredConsumer;
  auditEvent: AuditEvent;
}

export interface GetApiReadinessPayload {
  apiId: BoundedId;
}

export interface SubmitEvidencePayload {
  apiId: BoundedId;
  consumerId: BoundedId;
  expectedConsumerRevision: number;
  artifactType: EvidenceArtifactType;
  artifactUrl: HttpsUrl;
  outcome: EvidenceVerificationOutcome;
  deploymentRevision?: string;
  notes?: string;
}

export interface SubmitEvidenceData {
  evidence: VerificationEvidence;
  consumer: RegisteredConsumer;
  readiness: ReadinessResult;
  auditEvent: AuditEvent;
}

export interface AcknowledgeDocChangePayload {
  apiId: BoundedId;
  consumerId: BoundedId;
  expectedConsumerRevision: number;
  acknowledgedDocHash: Sha256Hex;
}

export interface AcknowledgeDocChangeData {
  consumer: RegisteredConsumer;
  readiness: ReadinessResult;
  auditEvent: AuditEvent;
}

export interface GetAuditHistoryPayload extends PaginationRequest {
  apiId: BoundedId;
}

export interface GetAuditHistoryData {
  apiId: BoundedId;
  events: readonly AuditEvent[];
  pagination: PaginationResult;
  displayLimit: number;
}

export interface SeedDemoPayload {
  confirmSyntheticSeed: boolean;
  projectKey?: string;
  spaceKey?: string;
  resumeFromFailedSeed?: boolean;
}

export type DemoSeedResourceType =
  | 'CONFLUENCE_PAGE'
  | 'JIRA_ISSUE'
  | 'API_REGISTRY'
  | 'CONSUMER'
  | 'EVIDENCE'
  | 'AUDIT';

export interface DemoSeedCheckpoint {
  stepKey: string;
  resourceType: DemoSeedResourceType;
  deterministicKey: string;
  status: 'PENDING' | 'CREATED' | 'VERIFIED' | 'FAILED';
  externalId?: string;
  externalKey?: string;
  errorMessage?: string;
}

export type DemoSeedResult =
  | {
      status: 'COMPLETED';
      isSynthetic: true;
      apiId: BoundedId;
      specPageId: ConfluencePageId;
      checkpoints: readonly DemoSeedCheckpoint[];
      seededAt: IsoUtcTimestamp;
    }
  | {
      status: 'ALREADY_SEEDED';
      isSynthetic: true;
      apiId: BoundedId;
      specPageId: ConfluencePageId;
      checkpoints: readonly DemoSeedCheckpoint[];
    }
  | {
      status: 'PARTIAL_FAILURE';
      isSynthetic: true;
      apiId: BoundedId;
      checkpoints: readonly DemoSeedCheckpoint[];
      failedStepKey: string;
      error: ApplicationError;
      manualFallbackInstructions: readonly string[];
    }
  | {
      status: 'PRECONDITION_FAILED';
      isSynthetic: true;
      checkpoints: readonly DemoSeedCheckpoint[];
      error: ApplicationError;
      manualFallbackInstructions: readonly string[];
    };

export type ResolverRequest =
  | { operation: 'listApis'; payload: ListApisPayload }
  | { operation: 'getApiDetails'; payload: GetApiDetailsPayload }
  | { operation: 'registerApi'; payload: RegisterApiPayload }
  | { operation: 'registerConsumer'; payload: RegisterConsumerPayload }
  | { operation: 'getApiReadiness'; payload: GetApiReadinessPayload }
  | { operation: 'submitEvidence'; payload: SubmitEvidencePayload }
  | { operation: 'acknowledgeDocChange'; payload: AcknowledgeDocChangePayload }
  | { operation: 'getAuditHistory'; payload: GetAuditHistoryPayload }
  | { operation: 'seedDemo'; payload: SeedDemoPayload };

export type ResolverOperation = ResolverRequest['operation'];

export interface ResolverResultMap {
  listApis: ListApisData;
  getApiDetails: GetApiDetailsData;
  registerApi: RegisterApiData;
  registerConsumer: RegisterConsumerData;
  getApiReadiness: ReadinessResult;
  submitEvidence: SubmitEvidenceData;
  acknowledgeDocChange: AcknowledgeDocChangeData;
  getAuditHistory: GetAuditHistoryData;
  seedDemo: DemoSeedResult;
}

// ---------------------------------------------------------------------------
// Pure Validation Helpers (Shared by Backend & Frontend)
// ---------------------------------------------------------------------------

const BOUNDED_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{1,62}[a-z0-9]$/;
const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;
const DATE_ONLY_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_UTC_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

export function isValidBoundedId(value: string): value is BoundedId {
  return (
    value.length >= CONTRACT_LIMITS.MIN_ID_LENGTH &&
    value.length <= CONTRACT_LIMITS.MAX_ID_LENGTH &&
    BOUNDED_ID_PATTERN.test(value)
  );
}

export function isValidSha256Hex(value: string): value is Sha256Hex {
  return SHA256_HEX_PATTERN.test(value);
}

export function isValidDateOnlyUtc(value: string): value is DateOnlyUtc {
  if (!DATE_ONLY_UTC_PATTERN.test(value)) {
    return false;
  }
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().startsWith(value);
}

export function isValidIsoUtcTimestamp(value: string): value is IsoUtcTimestamp {
  if (!ISO_UTC_TIMESTAMP_PATTERN.test(value)) {
    return false;
  }
  return !Number.isNaN(Date.parse(value));
}

export function isValidHttpsUrl(value: string): value is HttpsUrl {
  if (value.length === 0 || value.length > CONTRACT_LIMITS.MAX_URL_LENGTH) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
