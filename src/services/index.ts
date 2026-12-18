/**
 * SunsetProof — Atlassian Integration, Storage & Fingerprinting Service Contracts
 *
 * Owner: Member 3 (Atlassian Integration and Governance)
 * Branch: feat/atlassian-governance
 *
 * STORAGE & API CONSTRAINTS (Architecture v1.2):
 * 1. Independent KVS records scoped by installation ID; avoid unbounded arrays.
 * 2. Paginated prefix queries; incomplete reads MUST fail closed.
 * 3. Per-entity optimistic concurrency using revision records and create-only
 *    guarantees (no shared audit-head read-modify-write).
 * 4. Jira reads MUST use enhanced `POST /rest/api/3/search/jql` and individual
 *    issue endpoints — NEVER deprecated search endpoints.
 * 5. Confluence reads MUST use `GET /wiki/api/v2/pages/{id}` with
 *    `body-format=atlas_doc_format` and detect missing Confluence links clearly.
 */

import {
  ApiRegistry,
  AuditEvent,
  BoundedId,
  ConfluencePageId,
  InstallationId,
  LiveConfluenceSpec,
  LiveJiraIssue,
  PaginationRequest,
  PaginationResult,
  RegisteredConsumer,
  SpecFingerprint,
  VerificationEvidence
} from '@sunsetproof/contracts';

/**
 * Deterministic installation-scoped KVS key builders matching Architecture v1.2.
 */
export const KvsKeys = {
  api(installationId: InstallationId, apiId: BoundedId): string {
    return `inst:${installationId}:api:${apiId}`;
  },
  apiPrefix(installationId: InstallationId): string {
    return `inst:${installationId}:api:`;
  },
  consumer(
    installationId: InstallationId,
    apiId: BoundedId,
    consumerId: BoundedId
  ): string {
    return `inst:${installationId}:consumer:${apiId}:${consumerId}`;
  },
  consumerPrefix(installationId: InstallationId, apiId: BoundedId): string {
    return `inst:${installationId}:consumer:${apiId}:`;
  },
  evidence(
    installationId: InstallationId,
    apiId: BoundedId,
    consumerId: BoundedId,
    revision: number
  ): string {
    return `inst:${installationId}:evidence:${apiId}:${consumerId}:${revision}`;
  },
  evidencePrefix(
    installationId: InstallationId,
    apiId: BoundedId,
    consumerId: BoundedId
  ): string {
    return `inst:${installationId}:evidence:${apiId}:${consumerId}:`;
  },
  audit(
    installationId: InstallationId,
    apiId: BoundedId,
    eventId: BoundedId
  ): string {
    return `inst:${installationId}:audit:${apiId}:${eventId}`;
  },
  auditPrefix(installationId: InstallationId, apiId: BoundedId): string {
    return `inst:${installationId}:audit:${apiId}:`;
  },
  seed(installationId: InstallationId): string {
    return `inst:${installationId}:seed`;
  }
} as const;

export interface PaginatedReadResult<TItem> {
  items: readonly TItem[];
  complete: boolean;
  pagination: PaginationResult;
}

export interface KvsStorageService {
  getApi(
    installationId: InstallationId,
    apiId: BoundedId
  ): Promise<ApiRegistry | null>;
  listApis(
    installationId: InstallationId,
    pagination?: PaginationRequest
  ): Promise<PaginatedReadResult<ApiRegistry>>;
  listConsumers(
    installationId: InstallationId,
    apiId: BoundedId
  ): Promise<PaginatedReadResult<RegisteredConsumer>>;
  getLatestEvidence(
    installationId: InstallationId,
    apiId: BoundedId,
    consumerId: BoundedId,
    latestRevision: number
  ): Promise<VerificationEvidence | null>;
  listAuditEvents(
    installationId: InstallationId,
    apiId: BoundedId,
    pagination?: PaginationRequest
  ): Promise<PaginatedReadResult<AuditEvent>>;
}

export interface ConfluenceIntegrationService {
  fetchSpecPage(pageId: ConfluencePageId): Promise<LiveConfluenceSpec>;
}

export interface JiraIntegrationService {
  fetchIssueForUser(issueKeyOrId: string): Promise<LiveJiraIssue>;
  searchIssuesByJql(
    jql: string,
    pagination?: PaginationRequest
  ): Promise<PaginatedReadResult<LiveJiraIssue>>;
}

export interface DualFingerprintService {
  computeSpecFingerprint(
    adfDocument: unknown,
    computedAt: string
  ): SpecFingerprint;
}
