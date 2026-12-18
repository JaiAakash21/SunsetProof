/**
 * SunsetProof — Frontend Synthetic Mock Data
 *
 * Owner: Member 4 (Frontend)
 * Branch: feat/frontend
 *
 * Uses the exact same `@sunsetproof/contracts` types as the backend.
 * Every mock entity is explicitly marked `isSynthetic: true` and represents
 * the shared Payment API migration dataset (5 consumers).
 */

import {
  ApiRegistry,
  AuditEvent,
  FINGERPRINT_ALGORITHM_VERSION,
  GetApiDetailsData,
  GetAuditHistoryData,
  ListApisData,
  MANUAL_REGISTRY_COVERAGE_CAVEAT,
  ReadinessResult,
  RegisteredConsumer,
  ResolverResponse,
  SAFETY_DISCLAIMER,
  SCHEMA_VERSION,
  SUNSET_DATE_UTC_POLICY
} from '@sunsetproof/contracts';

const MOCK_TIMESTAMP = '2026-12-18T12:00:00.000Z';
const MOCK_INSTALLATION_ID = 'synthetic-inst-codegeist-2026';
const MOCK_CONTRACT_HASH =
  '1111111111111111111111111111111111111111111111111111111111111111';
const MOCK_FULL_DOC_HASH =
  '2222222222222222222222222222222222222222222222222222222222222222';

export const MOCK_SYNTHETIC_API: ApiRegistry = {
  schemaVersion: SCHEMA_VERSION,
  installationId: MOCK_INSTALLATION_ID,
  apiId: 'payments-v1-legacy',
  revision: 1,
  name: 'Payments Core API v1 (Synthetic Mock)',
  versionLabel: 'v1.4.2',
  description:
    'Synthetic five-consumer Payment API dataset for local frontend development.',
  lifecycleStatus: 'SUNSET_PENDING',
  ownerAccountId: 'acct-owner-alice',
  maintainerAccountIds: ['acct-maint-bob'],
  specPageId: '9001001',
  specPageUrl:
    'https://example-synthetic.atlassian.net/wiki/spaces/ARCH/pages/9001001',
  sunsetDate: '2026-12-31',
  sunsetDatePolicy: SUNSET_DATE_UTC_POLICY,
  telemetryEnabled: false,
  discoveryEnabled: false,
  isSynthetic: true,
  createdAt: '2026-12-01T09:00:00.000Z',
  createdBy: 'acct-owner-alice',
  updatedAt: '2026-12-10T09:00:00.000Z',
  updatedBy: 'acct-owner-alice'
};

const baseConsumer = {
  schemaVersion: SCHEMA_VERSION,
  installationId: MOCK_INSTALLATION_ID,
  apiId: MOCK_SYNTHETIC_API.apiId,
  revision: 1,
  criticality: 'MANDATORY' as const,
  acknowledgedDocHash: null,
  isSynthetic: true,
  createdAt: '2026-12-02T10:00:00.000Z',
  createdBy: 'acct-owner-alice',
  updatedAt: '2026-12-12T10:00:00.000Z',
  updatedBy: 'acct-owner-alice'
};

export const MOCK_FIVE_CONSUMERS: readonly RegisteredConsumer[] = [
  {
    ...baseConsumer,
    consumerId: 'mobile-banking',
    name: 'Mobile Banking',
    teamName: 'Consumer Mobile',
    ownerAccountId: 'acct-dev-mobile',
    linkedIssueId: '10001',
    linkedIssueKey: 'PAY-101',
    latestEvidenceRevision: 1
  },
  {
    ...baseConsumer,
    consumerId: 'customer-portal',
    name: 'Customer Portal',
    teamName: 'Web Experience',
    ownerAccountId: 'acct-dev-portal',
    linkedIssueId: '10002',
    linkedIssueKey: 'PAY-102',
    latestEvidenceRevision: 1
  },
  {
    ...baseConsumer,
    consumerId: 'merchant-dashboard',
    name: 'Merchant Dashboard',
    teamName: 'Merchant Ops',
    ownerAccountId: 'acct-dev-merchant',
    linkedIssueId: '10003',
    linkedIssueKey: 'PAY-103',
    latestEvidenceRevision: 1
  },
  {
    ...baseConsumer,
    consumerId: 'reporting-service',
    name: 'Reporting Service',
    teamName: 'Finance Data',
    ownerAccountId: 'acct-dev-reporting',
    linkedIssueId: '10004',
    linkedIssueKey: 'PAY-104',
    latestEvidenceRevision: null
  },
  {
    ...baseConsumer,
    consumerId: 'legacy-automation',
    name: 'Legacy Automation',
    teamName: 'Platform Ops',
    ownerAccountId: 'acct-dev-legacy',
    linkedIssueId: '10005',
    linkedIssueKey: 'PAY-105',
    latestEvidenceRevision: null
  }
];

export const MOCK_MIXED_READINESS_RESULT: ReadinessResult = {
  apiId: MOCK_SYNTHETIC_API.apiId,
  state: 'BLOCKED',
  evaluatedAt: MOCK_TIMESTAMP,
  completenessStatus: 'COMPLETE',
  coverageStatus: 'MANUAL_REGISTRY_ONLY',
  coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
  safetyDisclaimer: SAFETY_DISCLAIMER,
  discoveryEvaluated: false,
  telemetryEvaluated: false,
  specVersionNumber: 4,
  specContractHash: MOCK_CONTRACT_HASH,
  specFullDocumentHash: MOCK_FULL_DOC_HASH,
  specAlgorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
  blockers: [
    {
      code: 'STALE_EVIDENCE_VERSION',
      severity: 'BLOCKER',
      message: 'Customer Portal evidence references a superseded spec hash.',
      consumerId: 'customer-portal',
      issueKeyOrId: 'PAY-102'
    },
    {
      code: 'MISSING_EVIDENCE',
      severity: 'BLOCKER',
      message: 'Merchant Dashboard has no submitted verification evidence.',
      consumerId: 'merchant-dashboard',
      issueKeyOrId: 'PAY-103'
    },
    {
      code: 'MISSING_EVIDENCE',
      severity: 'BLOCKER',
      message:
        'Reporting Service ticket PAY-104 is Done, but verification evidence is missing.',
      consumerId: 'reporting-service',
      issueKeyOrId: 'PAY-104'
    },
    {
      code: 'TICKET_NOT_DONE',
      severity: 'BLOCKER',
      message: 'Legacy Automation ticket PAY-105 is In Progress (not Done).',
      consumerId: 'legacy-automation',
      issueKeyOrId: 'PAY-105'
    }
  ],
  warnings: [
    {
      code: 'MANUAL_REGISTRY_COVERAGE_CAVEAT',
      severity: 'WARNING',
      message: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      requiresReview: false,
      acknowledged: true
    }
  ],
  consumerEvaluations: [
    {
      consumerId: 'mobile-banking',
      consumerName: 'Mobile Banking',
      criticality: 'MANDATORY',
      evidenceStatus: 'VERIFIED_CURRENT',
      passed: true,
      blockerCodes: [],
      warningCodes: [],
      linkedIssueKey: 'PAY-101',
      latestEvidenceRevision: 1,
      ownerAccountId: 'acct-dev-mobile'
    },
    {
      consumerId: 'customer-portal',
      consumerName: 'Customer Portal',
      criticality: 'MANDATORY',
      evidenceStatus: 'STALE_CONTRACT_CHANGED',
      passed: false,
      blockerCodes: ['STALE_EVIDENCE_VERSION'],
      warningCodes: [],
      linkedIssueKey: 'PAY-102',
      latestEvidenceRevision: 1,
      ownerAccountId: 'acct-dev-portal'
    },
    {
      consumerId: 'merchant-dashboard',
      consumerName: 'Merchant Dashboard',
      criticality: 'MANDATORY',
      evidenceStatus: 'MISSING_EVIDENCE',
      passed: false,
      blockerCodes: ['MISSING_EVIDENCE'],
      warningCodes: [],
      linkedIssueKey: 'PAY-103',
      latestEvidenceRevision: null,
      ownerAccountId: 'acct-dev-merchant'
    },
    {
      consumerId: 'reporting-service',
      consumerName: 'Reporting Service',
      criticality: 'MANDATORY',
      evidenceStatus: 'MISSING_EVIDENCE',
      passed: false,
      blockerCodes: ['MISSING_EVIDENCE'],
      warningCodes: [],
      linkedIssueKey: 'PAY-104',
      latestEvidenceRevision: null,
      ownerAccountId: 'acct-dev-reporting'
    },
    {
      consumerId: 'legacy-automation',
      consumerName: 'Legacy Automation',
      criticality: 'MANDATORY',
      evidenceStatus: 'MISSING_EVIDENCE',
      passed: false,
      blockerCodes: ['TICKET_NOT_DONE', 'MISSING_EVIDENCE'],
      warningCodes: [],
      linkedIssueKey: 'PAY-105',
      latestEvidenceRevision: null,
      ownerAccountId: 'acct-dev-legacy'
    }
  ],
  summary: {
    totalConsumers: 5,
    passedConsumers: 1,
    blockedConsumers: 4,
    blockerCount: 4,
    warningCount: 1,
    unresolvedDiscoveryCount: 0
  },
  engineImplementationStatus: 'IMPLEMENTED'
};

export const MOCK_LIST_APIS_RESPONSE: ResolverResponse<ListApisData> = {
  ok: true,
  data: {
    items: [
      {
        api: MOCK_SYNTHETIC_API,
        readinessSummary: {
          state: MOCK_MIXED_READINESS_RESULT.state,
          blockerCount: MOCK_MIXED_READINESS_RESULT.summary.blockerCount,
          warningCount: MOCK_MIXED_READINESS_RESULT.summary.warningCount,
          consumerCount: MOCK_MIXED_READINESS_RESULT.summary.totalConsumers,
          evaluatedAt: MOCK_TIMESTAMP
        }
      }
    ],
    pagination: {
      nextCursor: null,
      hasMore: false,
      returnedCount: 1
    }
  },
  meta: {
    requestId: 'mock-list-apis-001',
    timestamp: MOCK_TIMESTAMP
  }
};

export const MOCK_GET_API_DETAILS_RESPONSE: ResolverResponse<GetApiDetailsData> =
  {
    ok: true,
    data: {
      api: MOCK_SYNTHETIC_API,
      spec: {
        availability: 'AVAILABLE',
        pageId: MOCK_SYNTHETIC_API.specPageId,
        spaceId: 'ARCH',
        title: 'Payments Core API v1 Retirement Contract [SYNTHETIC]',
        versionNumber: 4,
        updatedAt: '2026-12-10T08:00:00.000Z',
        webUrl: MOCK_SYNTHETIC_API.specPageUrl!,
        fingerprint: {
          algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
          contractHash: MOCK_CONTRACT_HASH,
          fullDocumentHash: MOCK_FULL_DOC_HASH,
          matchedContractSections: [
            'Endpoints & Breaking Changes',
            'Migration Deadline & Acceptance Criteria'
          ],
          usedFullBodyFallback: false,
          parserLimitations: [],
          computedAt: MOCK_TIMESTAMP
        },
        parserWarnings: []
      },
      consumers: MOCK_FIVE_CONSUMERS,
      consumersComplete: true,
      readiness: MOCK_MIXED_READINESS_RESULT
    },
    meta: {
      requestId: 'mock-get-api-details-001',
      timestamp: MOCK_TIMESTAMP
    }
  };

export const MOCK_AUDIT_HISTORY_RESPONSE: ResolverResponse<GetAuditHistoryData> =
  {
    ok: true,
    data: {
      apiId: MOCK_SYNTHETIC_API.apiId,
      events: [
        {
          schemaVersion: SCHEMA_VERSION,
          installationId: MOCK_INSTALLATION_ID,
          apiId: MOCK_SYNTHETIC_API.apiId,
          eventId: 'evt-001',
          requestId: 'mock-req-001',
          action: 'DEMO_SEEDED',
          outcome: 'SUCCEEDED',
          entityType: 'SEED',
          entityId: MOCK_SYNTHETIC_API.apiId,
          entityRevision: 1,
          actorAccountId: 'acct-owner-alice',
          occurredAt: MOCK_TIMESTAMP,
          contractHash: MOCK_CONTRACT_HASH,
          fullDocumentHash: MOCK_FULL_DOC_HASH,
          summary:
            'Seeded synthetic Payment API dataset (5 consumers, mock preview).',
          isSynthetic: true
        } satisfies AuditEvent
      ],
      pagination: {
        nextCursor: null,
        hasMore: false,
        returnedCount: 1
      },
      displayLimit: 100
    },
    meta: {
      requestId: 'mock-audit-001',
      timestamp: MOCK_TIMESTAMP
    }
  };
