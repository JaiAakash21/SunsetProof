/**
 * SunsetProof — Shared Synthetic Payment API Migration Fixtures
 *
 * Owner: Member 2 (Verification Engine)
 * Branch: feat/verification-engine
 *
 * IMPORTANT:
 * - All records in this file are marked `isSynthetic: true`.
 * - They MUST NEVER be represented as live tenant data or production CI telemetry.
 * - Expected engine results represent the frozen target semantics for Member 2's
 *   pure `evaluateApiReadiness(input)` implementation.
 */

import {
  ApiRegistry,
  DiscoveryCandidate,
  FINGERPRINT_ALGORITHM_VERSION,
  LiveConfluenceSpec,
  LiveJiraIssue,
  MANUAL_REGISTRY_COVERAGE_CAVEAT,
  OwnerDirectoryEntry,
  ReadinessBlockerCode,
  ReadinessInput,
  ReadinessState,
  ReadinessWarningCode,
  RegisteredConsumer,
  SCHEMA_VERSION,
  SUNSET_DATE_UTC_POLICY,
  Sha256Hex,
  VerificationEvidence
} from '@sunsetproof/contracts';

export const SYNTHETIC_INSTALLATION_ID = 'synthetic-inst-codegeist-2026';
export const SYNTHETIC_EVALUATED_AT = '2026-12-18T12:00:00.000Z';
export const SYNTHETIC_SPEC_PAGE_ID = '9001001';

export const HASH_CONTRACT_V1: Sha256Hex =
  '1111111111111111111111111111111111111111111111111111111111111111';
export const HASH_FULL_DOC_V1: Sha256Hex =
  '2222222222222222222222222222222222222222222222222222222222222222';
export const HASH_CONTRACT_V2: Sha256Hex =
  '3333333333333333333333333333333333333333333333333333333333333333';
export const HASH_FULL_DOC_V2_CONTRACT_CHANGE: Sha256Hex =
  '4444444444444444444444444444444444444444444444444444444444444444';
export const HASH_FULL_DOC_V2_NON_CONTRACT_CHANGE: Sha256Hex =
  '5555555555555555555555555555555555555555555555555555555555555555';

export const SYNTHETIC_API_PAYMENT_V1: ApiRegistry = {
  schemaVersion: SCHEMA_VERSION,
  installationId: SYNTHETIC_INSTALLATION_ID,
  apiId: 'payments-v1-legacy',
  revision: 1,
  name: 'Payments Core API v1 (Synthetic)',
  versionLabel: 'v1.4.2',
  description:
    'Synthetic reference API for evaluating migration readiness across five downstream consumers.',
  lifecycleStatus: 'SUNSET_PENDING',
  ownerAccountId: 'acct-owner-alice',
  maintainerAccountIds: ['acct-maint-bob'],
  specPageId: SYNTHETIC_SPEC_PAGE_ID,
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

export const SYNTHETIC_OWNERS: Readonly<
  Record<string, OwnerDirectoryEntry>
> = {
  'acct-owner-alice': { accountId: 'acct-owner-alice', active: true },
  'acct-maint-bob': { accountId: 'acct-maint-bob', active: true },
  'acct-dev-mobile': { accountId: 'acct-dev-mobile', active: true },
  'acct-dev-portal': { accountId: 'acct-dev-portal', active: true },
  'acct-dev-merchant': { accountId: 'acct-dev-merchant', active: true },
  'acct-dev-reporting': { accountId: 'acct-dev-reporting', active: true },
  'acct-dev-legacy': { accountId: 'acct-dev-legacy', active: true }
};

export function buildSpecV1(): LiveConfluenceSpec {
  return {
    availability: 'AVAILABLE',
    pageId: SYNTHETIC_SPEC_PAGE_ID,
    spaceId: 'ARCH',
    title: 'Payments Core API v1 Retirement Contract [SYNTHETIC]',
    versionNumber: 4,
    updatedAt: '2026-12-10T08:00:00.000Z',
    webUrl:
      'https://example-synthetic.atlassian.net/wiki/spaces/ARCH/pages/9001001',
    fingerprint: {
      algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
      contractHash: HASH_CONTRACT_V1,
      fullDocumentHash: HASH_FULL_DOC_V1,
      matchedContractSections: [
        'Endpoints & Breaking Changes',
        'Migration Deadline & Acceptance Criteria'
      ],
      usedFullBodyFallback: false,
      parserLimitations: [],
      computedAt: SYNTHETIC_EVALUATED_AT
    },
    parserWarnings: []
  };
}

export function buildFiveConsumers(): readonly RegisteredConsumer[] {
  const base = {
    schemaVersion: SCHEMA_VERSION,
    installationId: SYNTHETIC_INSTALLATION_ID,
    apiId: SYNTHETIC_API_PAYMENT_V1.apiId,
    revision: 1,
    criticality: 'MANDATORY' as const,
    acknowledgedDocHash: null,
    isSynthetic: true,
    createdAt: '2026-12-02T10:00:00.000Z',
    createdBy: 'acct-owner-alice',
    updatedAt: '2026-12-12T10:00:00.000Z',
    updatedBy: 'acct-owner-alice'
  };

  return [
    {
      ...base,
      consumerId: 'mobile-banking',
      name: 'Mobile Banking',
      teamName: 'Consumer Mobile',
      ownerAccountId: 'acct-dev-mobile',
      linkedIssueId: '10001',
      linkedIssueKey: 'PAY-101',
      latestEvidenceRevision: 1
    },
    {
      ...base,
      consumerId: 'customer-portal',
      name: 'Customer Portal',
      teamName: 'Web Experience',
      ownerAccountId: 'acct-dev-portal',
      linkedIssueId: '10002',
      linkedIssueKey: 'PAY-102',
      latestEvidenceRevision: 1
    },
    {
      ...base,
      consumerId: 'merchant-dashboard',
      name: 'Merchant Dashboard',
      teamName: 'Merchant Ops',
      ownerAccountId: 'acct-dev-merchant',
      linkedIssueId: '10003',
      linkedIssueKey: 'PAY-103',
      latestEvidenceRevision: 1
    },
    {
      ...base,
      consumerId: 'reporting-service',
      name: 'Reporting Service',
      teamName: 'Finance Data',
      ownerAccountId: 'acct-dev-reporting',
      linkedIssueId: '10004',
      linkedIssueKey: 'PAY-104',
      latestEvidenceRevision: 1
    },
    {
      ...base,
      consumerId: 'legacy-automation',
      name: 'Legacy Automation',
      teamName: 'Platform Ops',
      ownerAccountId: 'acct-dev-legacy',
      linkedIssueId: '10005',
      linkedIssueKey: 'PAY-105',
      latestEvidenceRevision: 1
    }
  ];
}

function buildDoneIssue(
  issueId: string,
  issueKey: string,
  summary: string,
  assigneeAccountId: string
): LiveJiraIssue {
  return {
    availability: 'AVAILABLE',
    issueId,
    issueKey,
    summary,
    statusName: 'Done',
    statusCategory: 'done',
    assigneeAccountId,
    assigneeActive: true,
    updatedAt: '2026-12-14T11:00:00.000Z',
    webUrl: `https://example-synthetic.atlassian.net/browse/${issueKey}`
  };
}

function buildAllDoneIssues(): Readonly<Record<string, LiveJiraIssue>> {
  return {
    'mobile-banking': buildDoneIssue(
      '10001',
      'PAY-101',
      '[Synthetic] Migrate Mobile Banking to Payments v2',
      'acct-dev-mobile'
    ),
    'customer-portal': buildDoneIssue(
      '10002',
      'PAY-102',
      '[Synthetic] Migrate Customer Portal to Payments v2',
      'acct-dev-portal'
    ),
    'merchant-dashboard': buildDoneIssue(
      '10003',
      'PAY-103',
      '[Synthetic] Migrate Merchant Dashboard to Payments v2',
      'acct-dev-merchant'
    ),
    'reporting-service': buildDoneIssue(
      '10004',
      'PAY-104',
      '[Synthetic] Migrate Reporting Service to Payments v2',
      'acct-dev-reporting'
    ),
    'legacy-automation': buildDoneIssue(
      '10005',
      'PAY-105',
      '[Synthetic] Migrate Legacy Automation to Payments v2',
      'acct-dev-legacy'
    )
  };
}

function buildCurrentEvidence(
  consumerId: string,
  linkedIssueId: string,
  linkedIssueKey: string,
  ownerAccountId: string
): VerificationEvidence {
  return {
    schemaVersion: SCHEMA_VERSION,
    installationId: SYNTHETIC_INSTALLATION_ID,
    apiId: SYNTHETIC_API_PAYMENT_V1.apiId,
    consumerId,
    revision: 1,
    linkedIssueId,
    linkedIssueKey,
    ownerAccountId,
    specPageId: SYNTHETIC_SPEC_PAGE_ID,
    contractHash: HASH_CONTRACT_V1,
    fullDocumentHash: HASH_FULL_DOC_V1,
    algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
    artifactType: 'SYNTHETIC_FIXTURE',
    artifactUrl: `https://example-synthetic.internal/ci/${consumerId}/run-101`,
    attesterAccountId: ownerAccountId,
    attestedAt: '2026-12-14T12:00:00.000Z',
    outcome: 'PASSED',
    notes: 'Synthetic test fixture verification attestation.',
    isSynthetic: true
  };
}

function buildAllCurrentEvidence(): Readonly<
  Record<string, VerificationEvidence | null>
> {
  return {
    'mobile-banking': buildCurrentEvidence(
      'mobile-banking',
      '10001',
      'PAY-101',
      'acct-dev-mobile'
    ),
    'customer-portal': buildCurrentEvidence(
      'customer-portal',
      '10002',
      'PAY-102',
      'acct-dev-portal'
    ),
    'merchant-dashboard': buildCurrentEvidence(
      'merchant-dashboard',
      '10003',
      'PAY-103',
      'acct-dev-merchant'
    ),
    'reporting-service': buildCurrentEvidence(
      'reporting-service',
      '10004',
      'PAY-104',
      'acct-dev-reporting'
    ),
    'legacy-automation': buildCurrentEvidence(
      'legacy-automation',
      '10005',
      'PAY-105',
      'acct-dev-legacy'
    )
  };
}

export function buildAllGreenReadinessInput(): ReadinessInput {
  return {
    evaluatedAt: SYNTHETIC_EVALUATED_AT,
    api: { ...SYNTHETIC_API_PAYMENT_V1 },
    spec: buildSpecV1(),
    consumers: buildFiveConsumers(),
    consumersComplete: true,
    issuesByConsumerId: buildAllDoneIssues(),
    latestEvidenceByConsumerId: buildAllCurrentEvidence(),
    ownerDirectoryByAccountId: SYNTHETIC_OWNERS,
    discoveryCandidates: [],
    discoveryCandidatesComplete: true,
    telemetryAttestation: null,
    expectedAlgorithmVersion: FINGERPRINT_ALGORITHM_VERSION
  };
}

export interface ExpectedEngineOutcome {
  state: ReadinessState;
  completenessStatus: 'COMPLETE' | 'INCOMPLETE_DATA';
  expectedBlockerCodes: readonly ReadinessBlockerCode[];
  expectedWarningCodes: readonly ReadinessWarningCode[];
  coverageCaveat: string;
  notes: string;
}

export interface EngineFixtureScenario {
  id: string;
  title: string;
  description: string;
  isSynthetic: true;
  input: ReadinessInput;
  expected: ExpectedEngineOutcome;
}

function cloneWithConsumers(
  consumers: readonly RegisteredConsumer[],
  overrides: Partial<ReadinessInput> = {}
): ReadinessInput {
  return {
    ...buildAllGreenReadinessInput(),
    consumers,
    ...overrides
  };
}

const baseConsumers = buildFiveConsumers();
const baseIssues = buildAllDoneIssues();
const baseEvidence = buildAllCurrentEvidence();

export const PAYMENT_API_FIXTURES: readonly EngineFixtureScenario[] = [
  {
    id: 'current-evidence-all-consumers',
    title: 'Current evidence across all five consumers',
    description:
      'All five mandatory consumers have Done Jira tickets, active owners, matching contract/doc hashes, and PASSED evidence. Discovery and telemetry are disabled (P0 manual registry).',
    isSynthetic: true,
    input: buildAllGreenReadinessInput(),
    expected: {
      state: 'REGISTRY_COMPLETE',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: [],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes:
        'Must cap at REGISTRY_COMPLETE (never RETIREMENT_REVIEW_READY without qualifying telemetry).'
    }
  },
  {
    id: 'stale-evidence',
    title: 'Stale evidence (consumer attested against older contract hash)',
    description:
      'Customer Portal evidence references an older contract hash while the spec remains at HASH_CONTRACT_V1.',
    isSynthetic: true,
    input: cloneWithConsumers(baseConsumers, {
      latestEvidenceByConsumerId: {
        ...baseEvidence,
        'customer-portal': {
          ...baseEvidence['customer-portal']!,
          contractHash:
            '9999999999999999999999999999999999999999999999999999999999999999',
          fullDocumentHash:
            '8888888888888888888888888888888888888888888888888888888888888888'
        }
      }
    }),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: ['STALE_EVIDENCE_VERSION'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes: 'Customer Portal must fail with STALE_EVIDENCE_VERSION.'
    }
  },
  {
    id: 'missing-evidence',
    title: 'Missing evidence on a Done migration ticket (Reporting Service)',
    description:
      'Reporting Service Jira ticket PAY-104 is Done, but no verification evidence has been submitted.',
    isSynthetic: true,
    input: cloneWithConsumers(
      baseConsumers.map((c) =>
        c.consumerId === 'reporting-service'
          ? { ...c, latestEvidenceRevision: null }
          : c
      ),
      {
        latestEvidenceByConsumerId: {
          ...baseEvidence,
          'reporting-service': null
        }
      }
    ),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: ['MISSING_EVIDENCE'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes:
        'A Done Jira ticket alone is insufficient without attributable verification evidence.'
    }
  },
  {
    id: 'incomplete-migration-ticket',
    title: 'Incomplete migration ticket (In Progress)',
    description:
      'Legacy Automation Jira ticket PAY-105 has statusCategory "indeterminate" (In Progress).',
    isSynthetic: true,
    input: cloneWithConsumers(baseConsumers, {
      issuesByConsumerId: {
        ...baseIssues,
        'legacy-automation': {
          availability: 'AVAILABLE',
          issueId: '10005',
          issueKey: 'PAY-105',
          summary: '[Synthetic] Migrate Legacy Automation to Payments v2',
          statusName: 'In Progress',
          statusCategory: 'indeterminate',
          assigneeAccountId: 'acct-dev-legacy',
          assigneeActive: true,
          updatedAt: '2026-12-16T10:00:00.000Z',
          webUrl: 'https://example-synthetic.atlassian.net/browse/PAY-105'
        }
      }
    }),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: ['TICKET_NOT_DONE'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes: 'Uses statusCategory !== "done", not display-name strings.'
    }
  },
  {
    id: 'missing-migration-ticket',
    title: 'Missing migration ticket (no linked Jira issue on consumer)',
    description:
      'Merchant Dashboard has linkedIssueId/linkedIssueKey set to null.',
    isSynthetic: true,
    input: cloneWithConsumers(
      baseConsumers.map((c) =>
        c.consumerId === 'merchant-dashboard'
          ? {
              ...c,
              linkedIssueId: null,
              linkedIssueKey: null,
              latestEvidenceRevision: null
            }
          : c
      ),
      {
        latestEvidenceByConsumerId: {
          ...baseEvidence,
          'merchant-dashboard': null
        }
      }
    ),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: ['MISSING_TICKET', 'MISSING_EVIDENCE'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes:
        'Must distinguish absent linked ticket (MISSING_TICKET) from inaccessible linked ticket (TICKET_UNAVAILABLE).'
    }
  },
  {
    id: 'inaccessible-jira-issue',
    title: 'Inaccessible Jira issue (permission denied / redacted)',
    description:
      'Caller lacks Jira permission to view PAY-103; LiveJiraIssue returns UNAVAILABLE with reasonCode FORBIDDEN.',
    isSynthetic: true,
    input: cloneWithConsumers(baseConsumers, {
      issuesByConsumerId: {
        ...baseIssues,
        'merchant-dashboard': {
          availability: 'UNAVAILABLE',
          issueKeyOrId: 'PAY-103',
          reasonCode: 'FORBIDDEN',
          checkedAt: SYNTHETIC_EVALUATED_AT
        }
      }
    }),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'INCOMPLETE_DATA',
      expectedBlockerCodes: ['TICKET_UNAVAILABLE'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes: 'Inaccessible source context must fail closed without revealing issue data.'
    }
  },
  {
    id: 'changed-confluence-contract',
    title: 'Changed Confluence contract section invalidates all five attestations',
    description:
      'Confluence spec contractual section was updated (new contractHash & fullDocumentHash), rendering all v1 attestations stale.',
    isSynthetic: true,
    input: cloneWithConsumers(baseConsumers, {
      spec: {
        availability: 'AVAILABLE',
        pageId: SYNTHETIC_SPEC_PAGE_ID,
        spaceId: 'ARCH',
        title: 'Payments Core API v1 Retirement Contract [SYNTHETIC]',
        versionNumber: 5,
        updatedAt: '2026-12-18T11:30:00.000Z',
        webUrl:
          'https://example-synthetic.atlassian.net/wiki/spaces/ARCH/pages/9001001',
        fingerprint: {
          algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
          contractHash: HASH_CONTRACT_V2,
          fullDocumentHash: HASH_FULL_DOC_V2_CONTRACT_CHANGE,
          matchedContractSections: [
            'Endpoints & Breaking Changes',
            'Migration Deadline & Acceptance Criteria'
          ],
          usedFullBodyFallback: false,
          parserLimitations: [],
          computedAt: SYNTHETIC_EVALUATED_AT
        },
        parserWarnings: []
      }
    }),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: ['STALE_EVIDENCE_VERSION'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes:
        'All five consumers become stale when contractHash changes; demonstrates automatic invalidation.'
    }
  },
  {
    id: 'non-contract-document-change',
    title: 'Non-contract Confluence document change requires review',
    description:
      'contractHash matches evidence, but fullDocumentHash changed without owner acknowledgment.',
    isSynthetic: true,
    input: cloneWithConsumers(baseConsumers, {
      spec: {
        availability: 'AVAILABLE',
        pageId: SYNTHETIC_SPEC_PAGE_ID,
        spaceId: 'ARCH',
        title: 'Payments Core API v1 Retirement Contract [SYNTHETIC]',
        versionNumber: 5,
        updatedAt: '2026-12-18T11:30:00.000Z',
        webUrl:
          'https://example-synthetic.atlassian.net/wiki/spaces/ARCH/pages/9001001',
        fingerprint: {
          algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
          contractHash: HASH_CONTRACT_V1,
          fullDocumentHash: HASH_FULL_DOC_V2_NON_CONTRACT_CHANGE,
          matchedContractSections: [
            'Endpoints & Breaking Changes',
            'Migration Deadline & Acceptance Criteria'
          ],
          usedFullBodyFallback: false,
          parserLimitations: [],
          computedAt: SYNTHETIC_EVALUATED_AT
        },
        parserWarnings: []
      }
    }),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: [],
      expectedWarningCodes: [
        'NON_CONTRACT_DOCUMENT_CHANGE',
        'MANUAL_REGISTRY_COVERAGE_CAVEAT'
      ],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes:
        'Per Architecture v1.2, non-contract changes are never represented as harmless; positive readiness is withheld as BLOCKED until acknowledged or re-attested.'
    }
  },
  {
    id: 'empty-consumer-registry',
    title: 'Empty consumer registry',
    description: 'API is registered with zero consumers.',
    isSynthetic: true,
    input: cloneWithConsumers([], {
      issuesByConsumerId: {},
      latestEvidenceByConsumerId: {}
    }),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: ['EMPTY_REGISTRY'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes: 'Zero registered consumers must never yield positive readiness.'
    }
  },
  {
    id: 'unresolved-discovery-candidate',
    title: 'Unresolved discovery candidate blocks readiness',
    description:
      'Discovery is enabled and found a candidate caller not yet linked or dismissed.',
    isSynthetic: true,
    input: cloneWithConsumers(baseConsumers, {
      api: {
        ...SYNTHETIC_API_PAYMENT_V1,
        discoveryEnabled: true
      },
      discoveryCandidates: [
        {
          schemaVersion: SCHEMA_VERSION,
          installationId: SYNTHETIC_INSTALLATION_ID,
          apiId: SYNTHETIC_API_PAYMENT_V1.apiId,
          candidateId: 'disc-billing-worker',
          revision: 1,
          sourceSystem: 'JIRA_JQL',
          identifier: 'BILL-402: Billing Reconciliation Worker',
          discoveredAt: '2026-12-17T15:00:00.000Z',
          resolutionStatus: 'UNRESOLVED',
          isSynthetic: true
        } satisfies DiscoveryCandidate
      ]
    }),
    expected: {
      state: 'BLOCKED',
      completenessStatus: 'COMPLETE',
      expectedBlockerCodes: ['UNRESOLVED_DISCOVERED_CONSUMER'],
      expectedWarningCodes: ['MANUAL_REGISTRY_COVERAGE_CAVEAT'],
      coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
      notes:
        'When discovery is enabled, any UNRESOLVED candidate blocks retirement readiness.'
    }
  }
];
