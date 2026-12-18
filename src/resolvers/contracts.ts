/**
 * SunsetProof — Resolver Contracts & Operation Specifications
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * Documents authorization, validation, pagination, and expected error codes
 * for every Forge resolver exposed to the Custom UI frontend.
 */

import {
  ApplicationErrorCode,
  ResolverOperation,
  ResolverResponse
} from '@sunsetproof/contracts';

export interface ResolverContractDocumentation {
  operation: ResolverOperation;
  mutating: boolean;
  authorizationRequirement: string;
  validationRequirement: string;
  paginationBehavior: string;
  expectedErrorCodes: readonly ApplicationErrorCode[];
}

export const RESOLVER_CONTRACTS: Readonly<
  Record<ResolverOperation, ResolverContractDocumentation>
> = {
  listApis: {
    operation: 'listApis',
    mutating: false,
    authorizationRequirement:
      'Authenticated Jira principal scoped to installation; verify live Confluence spec and linked Jira visibility before returning each item or readiness counts. Omit inaccessible items without hidden counts.',
    validationRequirement:
      'Optional cursor (bounded string), limit (1..50, default 25), includeSynthetic (boolean).',
    paginationBehavior:
      'Cursor-paginated KVS prefix query (default 25, max 50). Incomplete reads must not report positive readiness.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'VALIDATION_ERROR',
      'UPSTREAM_ERROR',
      'NOT_IMPLEMENTED'
    ]
  },
  getApiDetails: {
    operation: 'getApiDetails',
    mutating: false,
    authorizationRequirement:
      'Authenticated principal with live read access to governing Confluence spec page and every linked Jira issue before returning details; inaccessible source returns a generic unavailable error without hidden identifiers or counts.',
    validationRequirement: 'Required valid BoundedId `apiId`.',
    paginationBehavior:
      'Loads all consumers via internal paginated KVS loop and propagates `consumersComplete` flag to engine.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'SOURCE_UNAVAILABLE',
      'CONFLUENCE_NOT_LINKED',
      'VALIDATION_ERROR',
      'NOT_IMPLEMENTED'
    ]
  },
  registerApi: {
    operation: 'registerApi',
    mutating: true,
    authorizationRequirement:
      'Authenticated administrator or authorized platform owner; caller must also hold live read access to `specPageId`.',
    validationRequirement:
      'Validates `apiId` (BoundedId), `name`, `versionLabel`, `specPageId`, `sunsetDate` (YYYY-MM-DD UTC), and maintainer account IDs.',
    paginationBehavior: 'Not paginated.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'VALIDATION_ERROR',
      'CONFLICT_REVISION',
      'SOURCE_UNAVAILABLE',
      'CONFLUENCE_NOT_LINKED',
      'NOT_IMPLEMENTED'
    ]
  },
  registerConsumer: {
    operation: 'registerConsumer',
    mutating: true,
    authorizationRequirement:
      'Authenticated API owner or maintainer for target `apiId` with live governing Confluence spec access and live Jira access if an issue is linked.',
    validationRequirement:
      'Validates `apiId`, `consumerId`, `name`, `teamName`, `criticality`, optional `ownerAccountId`, and optional `linkedIssueKey`.',
    paginationBehavior: 'Not paginated.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'VALIDATION_ERROR',
      'CONFLICT_REVISION',
      'SOURCE_UNAVAILABLE',
      'NOT_IMPLEMENTED'
    ]
  },
  getApiReadiness: {
    operation: 'getApiReadiness',
    mutating: false,
    authorizationRequirement:
      'Authenticated principal with live Confluence spec and linked Jira access via `api.asUser()`; inaccessible required sources return a generic unavailable outcome without hidden identifiers or counts.',
    validationRequirement: 'Required valid BoundedId `apiId`.',
    paginationBehavior:
      'Internally paginates all consumers/discovery records; incomplete pagination forces `BLOCKED`.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'SOURCE_UNAVAILABLE',
      'CONFLUENCE_NOT_LINKED',
      'RATE_LIMITED',
      'UPSTREAM_ERROR',
      'NOT_IMPLEMENTED'
    ]
  },
  submitEvidence: {
    operation: 'submitEvidence',
    mutating: true,
    authorizationRequirement:
      'Authenticated assigned consumer owner or API owner/maintainer with live governing spec and linked Jira access; `attesterAccountId` is always derived server-side.',
    validationRequirement:
      'Validates `apiId`, `consumerId`, `expectedConsumerRevision` (>= 1), `artifactType`, HTTPS `artifactUrl` (<= 2048 chars), `outcome`, and optional `notes`/`deploymentRevision`.',
    paginationBehavior: 'Not paginated.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'VALIDATION_ERROR',
      'CONFLICT_REVISION',
      'SOURCE_UNAVAILABLE',
      'CONFLUENCE_NOT_LINKED',
      'NOT_IMPLEMENTED'
    ]
  },
  acknowledgeDocChange: {
    operation: 'acknowledgeDocChange',
    mutating: true,
    authorizationRequirement:
      'Authenticated consumer owner or API owner/maintainer with live governing spec and linked Jira access.',
    validationRequirement:
      'Validates `apiId`, `consumerId`, `expectedConsumerRevision`, and 64-char SHA-256 `acknowledgedDocHash`.',
    paginationBehavior: 'Not paginated.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'VALIDATION_ERROR',
      'CONFLICT_REVISION',
      'NOT_IMPLEMENTED'
    ]
  },
  getAuditHistory: {
    operation: 'getAuditHistory',
    mutating: false,
    authorizationRequirement:
      'Authenticated principal with live access to governing API spec and Jira issues referenced by audit data; inaccessible required sources return a generic unavailable error without restricted metadata or counts.',
    validationRequirement:
      'Validates `apiId` and pagination (`limit` capped at 100 max displayed events).',
    paginationBehavior:
      'Cursor-paginated append-only audit query; displays latest up to 100 events without deleting history.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'VALIDATION_ERROR',
      'NOT_IMPLEMENTED'
    ]
  },
  seedDemo: {
    operation: 'seedDemo',
    mutating: true,
    authorizationRequirement:
      'Explicitly authorized Jira/Confluence administrator with verified project/space creation permissions and `confirmSyntheticSeed: true`.',
    validationRequirement:
      'Requires `confirmSyntheticSeed === true`; optional `projectKey`, `spaceKey`, `resumeFromFailedSeed`. Uses deterministic checkpoints.',
    paginationBehavior: 'Not paginated.',
    expectedErrorCodes: [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'VALIDATION_ERROR',
      'CONFLUENCE_NOT_LINKED',
      'SEED_PARTIAL_FAILURE',
      'RATE_LIMITED',
      'UPSTREAM_ERROR',
      'NOT_IMPLEMENTED'
    ]
  }
};

export function createNotImplementedResponse<TData>(
  operation: ResolverOperation,
  requestId: string,
  timestamp: string
): ResolverResponse<TData> {
  return {
    ok: false,
    error: {
      code: 'NOT_IMPLEMENTED',
      message: `Resolver '${operation}' is scaffolded in Phase 0 and not yet implemented.`,
      retryable: false,
      details: { operation }
    },
    meta: {
      requestId,
      timestamp
    }
  };
}
