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
  DemoSeedCheckpoint,
  InstallationId,
  LiveConfluenceSpec,
  LiveJiraIssue,
  HttpsUrl,
  PaginationRequest,
  PaginationResult,
  RegisteredConsumer,
  SpecFingerprint,
  VerificationEvidence
} from '@sunsetproof/contracts';
import forgeKvs, { WhereConditions } from '@forge/kvs';
import { asUser, assumeTrustedRoute } from '@forge/api';
import { fingerprintAdf } from '../engine';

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

function paginationLimit(request?: PaginationRequest): number {
  const limit = request?.limit ?? 25;
  return Math.min(50, Math.max(1, limit));
}

async function queryKvsPrefix<T>(
  prefix: string,
  request?: PaginationRequest
): Promise<PaginatedReadResult<T>> {
  const limit = paginationLimit(request);
  let query = forgeKvs
    .query()
    .where('key', WhereConditions.beginsWith(prefix))
    .limit(limit);
  if (request?.cursor) {
    query = query.cursor(request.cursor);
  }
  const page = await query.getMany<T>();
  const items = page.results.map((result) => result.value);
  const nextCursor = page.nextCursor ?? null;
  return {
    items,
    complete: nextCursor === null,
    pagination: {
      nextCursor,
      hasMore: nextCursor !== null,
      returnedCount: items.length
    }
  };
}

export function createForgeKvsStorageService(): KvsStorageService {
  return {
    async getApi(
      installationId: InstallationId,
      apiId: BoundedId
    ): Promise<ApiRegistry | null> {
      return (await forgeKvs.get<ApiRegistry>(KvsKeys.api(installationId, apiId))) ?? null;
    },
    async listApis(
      installationId: InstallationId,
      pagination?: PaginationRequest
    ): Promise<PaginatedReadResult<ApiRegistry>> {
      return queryKvsPrefix<ApiRegistry>(
        KvsKeys.apiPrefix(installationId),
        pagination
      );
    },
    async listConsumers(
      installationId: InstallationId,
      apiId: BoundedId
    ): Promise<PaginatedReadResult<RegisteredConsumer>> {
      return queryKvsPrefix<RegisteredConsumer>(
        KvsKeys.consumerPrefix(installationId, apiId)
      );
    },
    async getLatestEvidence(
      installationId: InstallationId,
      apiId: BoundedId,
      consumerId: BoundedId,
      latestRevision: number
    ): Promise<VerificationEvidence | null> {
      return (
        (await forgeKvs.get<VerificationEvidence>(
          KvsKeys.evidence(
            installationId,
            apiId,
            consumerId,
            latestRevision
          )
        )) ?? null
      );
    },
    async listAuditEvents(
      installationId: InstallationId,
      apiId: BoundedId,
      pagination?: PaginationRequest
    ): Promise<PaginatedReadResult<AuditEvent>> {
      return queryKvsPrefix<AuditEvent>(
        KvsKeys.auditPrefix(installationId, apiId),
        pagination
      );
    }
  };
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

export const member2AdfFingerprintService: DualFingerprintService = {
  computeSpecFingerprint(adfDocument: unknown, computedAt: string): SpecFingerprint {
    return fingerprintAdf(adfDocument, computedAt);
  }
};

export interface AtlassianRequest {
  (
    product: 'jira' | 'confluence',
    url: string,
    init?: RequestInit
  ): Promise<Response>;
}

export function createForgeAtlassianRequest(
  accountId: string
): AtlassianRequest {
  if (!accountId.trim()) {
    throw new Error('A Forge-derived account ID is required.');
  }
  const userApi = asUser();
  return async (product, url, init) => {
    const forgeInit =
      init as Parameters<typeof userApi.requestJira>[1];
    const response =
      product === 'jira'
        ? await userApi.requestJira(assumeTrustedRoute(url), forgeInit)
        : await userApi.requestConfluence(assumeTrustedRoute(url), forgeInit);
    return response as unknown as Response;
  };
}

export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
}

export interface JiraIssueSearchPage {
  issues: readonly LiveJiraIssue[];
  nextCursor: string | null;
  complete: boolean;
}

export interface JiraIssueTransport {
  fetchIssue(issueKeyOrId: string): Promise<LiveJiraIssue>;
  search(
    jql: string,
    pagination?: PaginationRequest
  ): Promise<JiraIssueSearchPage>;
}

export interface CreateOnlyStore {
  get<T>(key: string): Promise<T | undefined>;
  create<T>(key: string, value: T): Promise<boolean>;
  listPrefix<T>(prefix: string): Promise<readonly T[]>;
}

export class ConflictRevisionError extends Error {}

const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function requestWithRetry(
  request: () => Promise<Response>,
  options: RetryOptions = {}
): Promise<Response> {
  const attempts = options.attempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 100;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const response = await request();
    if (
      response.ok ||
      (response.status !== 429 && response.status < 500) ||
      attempt === attempts - 1
    ) {
      return response;
    }

    const retryAfter = Number(response.headers.get('Retry-After'));
    const delay =
      response.status === 429 && Number.isFinite(retryAfter) && retryAfter >= 0
        ? retryAfter * 1000
        : baseDelayMs * 2 ** attempt;
    await sleep(delay);
  }

  throw new Error('Retry loop unexpectedly exhausted.');
}

function unavailableIssue(
  issueKeyOrId: string,
  status: number,
  checkedAt: string
): LiveJiraIssue {
  if (status === 404) {
    return {
      availability: 'UNAVAILABLE',
      issueKeyOrId,
      reasonCode: 'NOT_FOUND',
      checkedAt
    };
  }
  if (status === 403) {
    return {
      availability: 'UNAVAILABLE',
      issueKeyOrId,
      reasonCode: 'FORBIDDEN',
      checkedAt
    };
  }
  if (status === 429) {
    return {
      availability: 'UNAVAILABLE',
      issueKeyOrId,
      reasonCode: 'RATE_LIMITED',
      checkedAt
    };
  }
  return {
    availability: 'UNAVAILABLE',
    issueKeyOrId,
    reasonCode: 'UPSTREAM_ERROR',
    checkedAt
  };
}

function jiraStatusCategory(
  value: unknown
): 'new' | 'indeterminate' | 'done' | 'undefined' {
  const statusCategory =
    typeof value === 'object' && value !== null
      ? (value as { statusCategory?: { key?: unknown } }).statusCategory
      : undefined;
  const key = statusCategory?.key;
  return key === 'new' || key === 'indeterminate' || key === 'done'
    ? key
    : 'undefined';
}

interface JiraIssueJson {
  id?: unknown;
  key?: unknown;
  fields?: {
    summary?: unknown;
    status?: unknown;
    assignee?: unknown;
    updated?: unknown;
  };
  self?: unknown;
}

export function createJiraIssueTransport(
  request: AtlassianRequest,
  retry: RetryOptions = {},
  siteBase?: string
): JiraIssueTransport {
  const checkedAt = (): string => new Date().toISOString();

  const parseIssue = (issue: JiraIssueJson): LiveJiraIssue | null => {
    if (
      typeof issue.id !== 'string' ||
      typeof issue.key !== 'string' ||
      typeof issue.fields?.summary !== 'string' ||
      typeof issue.fields.status !== 'object' ||
      issue.fields.status === null ||
      typeof issue.fields.updated !== 'string' ||
      typeof issue.self !== 'string' ||
      !issue.self.startsWith('https://')
    ) {
      return null;
    }
    const status = issue.fields.status as { name?: unknown };
    if (typeof status.name !== 'string') {
      return null;
    }
    const assignee =
      typeof issue.fields.assignee === 'object' && issue.fields.assignee !== null
        ? (issue.fields.assignee as {
            accountId?: unknown;
            active?: unknown;
          })
        : null;

    return {
      availability: 'AVAILABLE',
      issueId: issue.id,
      issueKey: issue.key,
      summary: issue.fields.summary,
      statusName: status.name,
      statusCategory: jiraStatusCategory(issue.fields.status),
      assigneeAccountId:
        typeof assignee?.accountId === 'string' ? assignee.accountId : null,
      assigneeActive:
        typeof assignee?.active === 'boolean' ? assignee.active : null,
      updatedAt: issue.fields.updated,
      webUrl: new URL(`/browse/${encodeURIComponent(issue.key)}`, siteBase ?? issue.self).toString() as HttpsUrl
    };
  };

  return {
    async fetchIssue(issueKeyOrId: string): Promise<LiveJiraIssue> {
      const response = await requestWithRetry(
        () =>
          request(
            'jira',
            `/rest/api/3/issue/${encodeURIComponent(issueKeyOrId)}?fields=summary,status,assignee,updated`
          ),
        retry
      );
      if (!response.ok) {
        return unavailableIssue(issueKeyOrId, response.status, checkedAt());
      }
      const issue = (await response.json()) as JiraIssueJson;
      return parseIssue(issue) ?? unavailableIssue(issueKeyOrId, 502, checkedAt());
    },

    async search(
      jql: string,
      pagination?: PaginationRequest
    ): Promise<JiraIssueSearchPage> {
      const response = await requestWithRetry(
        () =>
          request('jira', '/rest/api/3/search/jql', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jql,
              fields: ['summary', 'status', 'assignee', 'updated'],
              maxResults: pagination?.limit ?? 50,
              ...(pagination?.cursor
                ? { nextPageToken: pagination.cursor }
                : {})
            })
          }),
        retry
      );

      if (!response.ok) {
        return {
          issues: [unavailableIssue(jql, response.status, checkedAt())],
          nextCursor: null,
          complete: false
        };
      }

      const page = (await response.json()) as {
        issues?: readonly JiraIssueJson[];
        nextPageToken?: unknown;
        isLast?: unknown;
      };
      const issues = (page.issues ?? [])
        .map(parseIssue)
        .filter((issue): issue is LiveJiraIssue => issue !== null);
      const complete = page.isLast === true;
      return {
        issues,
        nextCursor:
          !complete && typeof page.nextPageToken === 'string'
            ? page.nextPageToken
            : null,
        complete
      };
    }
  };
}

export function createConfluenceSpecReader(
  request: AtlassianRequest,
  fingerprint: DualFingerprintService,
  retry: RetryOptions = {},
  siteBase?: string
): ConfluenceIntegrationService {
  return {
    async fetchSpecPage(pageId: ConfluencePageId): Promise<LiveConfluenceSpec> {
      const response = await requestWithRetry(
        () =>
          request(
            'confluence',
            `/wiki/api/v2/pages/${encodeURIComponent(pageId)}?body-format=atlas_doc_format`
          ),
        retry
      );
      const checkedAt = new Date().toISOString();
      if (!response.ok) {
        return {
          availability: 'INACCESSIBLE',
          pageId,
          reasonCode:
            response.status === 404
              ? 'NOT_FOUND'
              : response.status === 403
                ? 'FORBIDDEN'
                : response.status === 429
                  ? 'RATE_LIMITED'
                  : 'UPSTREAM_ERROR',
          checkedAt
        };
      }

      const page = (await response.json()) as {
        id?: unknown;
        title?: unknown;
        spaceId?: unknown;
        version?: { number?: unknown; createdAt?: unknown };
        versionNumber?: unknown;
        _links?: { base?: unknown; webui?: unknown };
        body?: { atlas_doc_format?: { value?: unknown } };
      };
      const versionNumber =
        typeof page.version?.number === 'number'
          ? page.version.number
          : typeof page.versionNumber === 'number'
            ? page.versionNumber
            : null;
      if (
        page.id !== pageId ||
        typeof page.title !== 'string' ||
        typeof page.spaceId !== 'string' ||
        versionNumber === null ||
        typeof page.body?.atlas_doc_format?.value !== 'string'
      ) {
        return {
          availability: 'INACCESSIBLE',
          pageId,
          reasonCode: 'UPSTREAM_ERROR',
          checkedAt
        };
      }

      let adfDocument: unknown;
      try {
        adfDocument = JSON.parse(page.body.atlas_doc_format.value);
      } catch {
        return {
          availability: 'INACCESSIBLE',
          pageId,
          reasonCode: 'UPSTREAM_ERROR',
          checkedAt
        };
      }

      const webBase =
        typeof page._links?.base === 'string' ? page._links.base : siteBase ?? null;
      const webUi =
        typeof page._links?.webui === 'string' ? page._links.webui : `/wiki/spaces/${encodeURIComponent(page.spaceId)}/pages/${encodeURIComponent(pageId)}`;
      if (!webBase || !webUi || !webBase.startsWith('https://')) {
        return {
          availability: 'INACCESSIBLE',
          pageId,
          reasonCode: 'UPSTREAM_ERROR',
          checkedAt
        };
      }

      return {
        availability: 'AVAILABLE',
        pageId,
        spaceId: page.spaceId,
        title: page.title,
        versionNumber,
        updatedAt:
          typeof page.version?.createdAt === 'string'
            ? page.version.createdAt
            : checkedAt,
        webUrl: new URL(webUi.startsWith('/wiki/') ? webUi : `/wiki/${webUi.replace(/^\//, '')}`, webBase).toString() as HttpsUrl,
        fingerprint: fingerprint.computeSpecFingerprint(adfDocument, checkedAt),
        parserWarnings: []
      };
    }
  };
}

export interface RevisionedGovernanceStore {
  read<T>(key: string): Promise<T | undefined>;
  createOnly<T>(key: string, value: T): Promise<boolean>;
  listPrefix<T>(prefix: string): Promise<readonly T[]>;
}

export function createForgeKvsGovernanceStore(): RevisionedGovernanceStore {
  return {
    async read<T>(key: string): Promise<T | undefined> {
      return forgeKvs.get<T>(key);
    },
    async createOnly<T>(key: string, value: T): Promise<boolean> {
      try {
        await forgeKvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
        return true;
      } catch {
        return false;
      }
    },
    async listPrefix<T>(prefix: string): Promise<readonly T[]> {
      const values: T[] = [];
      let cursor: string | undefined;
      do {
        let query = forgeKvs
          .query()
          .where('key', WhereConditions.beginsWith(prefix))
          .limit(50);
        if (cursor) {
          query = query.cursor(cursor);
        }
        const page = await query.getMany<T>();
        for (const result of page.results) {
          values.push(result.value);
        }
        cursor = page.nextCursor;
      } while (cursor);
      return values;
    }
  };
}

export interface CreateOnlyRevisionRequest<T> {
  key: string;
  expectedRevision: number;
  value: T;
  revision: number;
}

export async function createOnlyRevision<T extends { revision: number }>(
  store: RevisionedGovernanceStore,
  request: CreateOnlyRevisionRequest<T>
): Promise<T> {
  const current = await store.read<{ revision: number }>(request.key);
  if (current && current.revision !== request.expectedRevision) {
    throw new ConflictRevisionError('Record revision no longer matches.');
  }
  if (request.revision !== request.expectedRevision + 1) {
    throw new ConflictRevisionError('Revision increment must be exactly one.');
  }
  if (!(await store.createOnly(request.key, request.value))) {
    throw new ConflictRevisionError('Record was created concurrently.');
  }
  return request.value;
}

export interface AuditAppendResult {
  appended: boolean;
  eventId: BoundedId;
}

export async function appendAuditEventCreateOnly(
  store: RevisionedGovernanceStore,
  event: AuditEvent
): Promise<AuditAppendResult> {
  const key = KvsKeys.audit(
    event.installationId,
    event.apiId,
    event.eventId
  );
  return {
    appended: await store.createOnly(key, event),
    eventId: event.eventId
  };
}

export interface DemoSeedCheckpointState {
  stepKey: string;
  status: 'PENDING' | 'CREATED' | 'VERIFIED' | 'FAILED';
  externalId?: string;
  errorMessage?: string;
}

export function nextResumableSeedSteps(
  checkpoints: readonly DemoSeedCheckpointState[]
): readonly DemoSeedCheckpointState[] {
  return checkpoints.filter(
    (checkpoint) =>
      checkpoint.status === 'PENDING' ||
      checkpoint.status === 'FAILED' ||
      (checkpoint.status === 'CREATED' &&
        checkpoint.externalId !== undefined)
  );
}

export function buildSyntheticPaymentSeedCheckpoints(): readonly DemoSeedCheckpoint[] {
  const resources: readonly DemoSeedCheckpoint[] = [
    {
      stepKey: 'synthetic-payments-confluence-spec',
      resourceType: 'CONFLUENCE_PAGE',
      deterministicKey: 'synthetic:payments:v1:spec',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-payments-api',
      resourceType: 'API_REGISTRY',
      deterministicKey: 'synthetic:payments:v1:api',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-mobile-banking',
      resourceType: 'CONSUMER',
      deterministicKey: 'synthetic:payments:v1:consumer:mobile-banking',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-customer-portal',
      resourceType: 'CONSUMER',
      deterministicKey: 'synthetic:payments:v1:consumer:customer-portal',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-merchant-dashboard',
      resourceType: 'CONSUMER',
      deterministicKey: 'synthetic:payments:v1:consumer:merchant-dashboard',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-reporting-service',
      resourceType: 'CONSUMER',
      deterministicKey: 'synthetic:payments:v1:consumer:reporting-service',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-legacy-automation',
      resourceType: 'CONSUMER',
      deterministicKey: 'synthetic:payments:v1:consumer:legacy-automation',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-current-stale-evidence',
      resourceType: 'EVIDENCE',
      deterministicKey: 'synthetic:payments:v1:evidence:current-stale',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-incomplete-missing-tickets',
      resourceType: 'JIRA_ISSUE',
      deterministicKey: 'synthetic:payments:v1:tickets:incomplete-missing',
      status: 'PENDING'
    },
    {
      stepKey: 'synthetic-seed-audit',
      resourceType: 'AUDIT',
      deterministicKey: 'synthetic:payments:v1:audit',
      status: 'PENDING'
    }
  ];
  return resources;
}
