import {
  ALGORITHM_VERSION,
  type ApiDetail,
  type ApiRecord,
  type ApiSummary,
  type AuditEvent,
  type ChangeKind,
  type ConsumerReadinessRow,
  type ConsumerRecord,
  type ContractStatus,
  type DemoActionSummary,
  type EvidenceRecord,
  type EvidenceStatus,
  type Finding,
  type ReadinessResult,
  type ReadinessState,
  type RegisterApiInput,
  type RegisterConsumerInput,
  type Result,
  type SimulatedRole,
  type SubmitEvidenceInput,
  type SyntheticSpecUpdateInput,
  type UserIdentity,
} from '@sunsetproof/contracts';
import { computeDualFingerprints, shortHash } from '../utils/crypto';
import {
  computeDaysRemaining,
  extractConfluencePageId,
  isValidHttpsUrl,
  isValidJiraTicketKey,
  toEndOfDayUtc,
} from '../utils/format';
import type { SunsetProofClient } from './types';

const DEMO_API_ID = 'api-payment-v1';

const OLD_CONTRACT_TEXT = `## Payment API v1 — Contract Specification
Base URL: https://api.example.com/payments/v1
Endpoints:
- POST /v1/charges — Create charge (amount, currency, sourceId)
- GET /v1/charges/{chargeId} — Fetch charge status
- POST /v1/refunds — Issue refund (chargeId, amount)
Auth: Bearer OAuth2 token (scope: payments:write)`;

const CURRENT_CONTRACT_TEXT = `## Payment API v1 — Contract Specification
Base URL: https://api.example.com/payments/v1
Endpoints:
- POST /v1/charges — Create charge (amount, currency, idempotencyKey, sourceId)
- GET /v1/charges/{chargeId} — Fetch charge status
- POST /v1/refunds — Issue refund (chargeId, amount, reasonCode)
Auth: Bearer OAuth2 token (scope: payments:write)
Deprecation header: Deprecation: true; Sunset: Wed, 31 Mar 2027 23:59:59 GMT`;

const INITIAL_NON_CONTRACT_TEXT = `Owner notes: Migration office hours are held every Tuesday at 15:00 UTC.
Reviewers: Payments Platform Architecture Board.
Reference link: https://goodfellas.atlassian.net/wiki/spaces/API/pages/9842105/Payment+API+v2+Guide`;

interface InternalSpecState {
  specPageId: string;
  specUrl: string;
  pageVersion: number;
  specAvailable: boolean;
  baselineContractHash: string;
  baselineDocumentHash: string;
  currentContractHash: string;
  currentDocumentHash: string;
  contractSectionText: string;
  nonContractText: string;
  acknowledgedDocumentHash?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  lastCheckedAt: string;
}

interface InternalStore {
  apis: Map<string, ApiRecord>;
  specs: Map<string, InternalSpecState>;
  consumers: Map<string, ConsumerRecord[]>;
  evidence: Map<string, EvidenceRecord[]>; // keyed by `${apiId}::${consumerId}`
  auditEvents: AuditEvent[];
  role: SimulatedRole;
  initialized: boolean;
}

function evidenceKey(apiId: string, consumerId: string): string {
  return `${apiId}::${consumerId}`;
}

function roleIdentity(role: SimulatedRole): UserIdentity {
  switch (role) {
    case 'owner':
      return {
        accountId: 'acc-priya-nair',
        displayName: 'Priya Nair',
        role: 'owner',
      };
    case 'viewer':
      return {
        accountId: 'acc-sam-viewer',
        displayName: 'Samir Patel',
        role: 'viewer',
      };
    case 'none':
      return {
        accountId: 'acc-no-access',
        displayName: 'Restricted User',
        role: 'none',
      };
  }
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function simulateLatency(ms = 120): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function genericPermissionDenied(): Result<never> {
  return {
    ok: false,
    error: {
      code: 'PERMISSION_DENIED',
      message:
        'Access denied. You do not have permission to view or modify this resource.',
    },
  };
}

function viewerReadOnlyDenied(): Result<never> {
  return {
    ok: false,
    error: {
      code: 'PERMISSION_DENIED',
      message:
        'Read-only access. Only an authorized owner can perform write operations.',
    },
  };
}

function computeChangeKind(spec: InternalSpecState): {
  changeKind: ChangeKind;
  summaryMessage: string;
} {
  if (!spec.specAvailable) {
    return {
      changeKind: 'unavailable',
      summaryMessage:
        'Confluence specification is currently unavailable or inaccessible. Verification is blocked until the source document can be read.',
    };
  }

  const contractChanged =
    spec.currentContractHash !== spec.baselineContractHash;
  const documentChanged =
    spec.currentDocumentHash !== spec.baselineDocumentHash;

  if (contractChanged) {
    return {
      changeKind: 'contract',
      summaryMessage:
        'Contract section changed (material drift). Existing evidence bound to earlier contract fingerprints is now stale and requires re-attestation.',
    };
  }

  if (documentChanged) {
    const acknowledged =
      spec.acknowledgedDocumentHash === spec.currentDocumentHash;
    if (acknowledged) {
      return {
        changeKind: 'none',
        summaryMessage: `Non-contract document change acknowledged by ${spec.acknowledgedBy ?? 'authorized owner'}. Current contract fingerprint matches the attested baseline.`,
      };
    }
    return {
      changeKind: 'document_only',
      summaryMessage:
        'Only non-contract text changed. Review the specification and acknowledge the document change or re-attest before positive readiness can be recorded.',
    };
  }

  return {
    changeKind: 'none',
    summaryMessage:
      'No normalized drift detected between the current specification and baseline contract/document fingerprints.',
  };
}

export class MockSunsetProofClient implements SunsetProofClient {
  public readonly mode = 'synthetic' as const;

  private store: InternalStore = {
    apis: new Map(),
    specs: new Map(),
    consumers: new Map(),
    evidence: new Map(),
    auditEvents: [],
    role: 'owner',
    initialized: false,
  };

  private initPromise: Promise<void> | null = null;

  private async ensureInitialized(): Promise<void> {
    if (this.store.initialized) return;
    if (!this.initPromise) {
      this.initPromise = this.populateDemoPaymentApi(true).then(() => {
        this.store.initialized = true;
      });
    }
    await this.initPromise;
  }

  private appendAudit(event: Omit<AuditEvent, 'id' | 'timestamp'>): void {
    const entry: AuditEvent = {
      id: makeId('aud'),
      timestamp: new Date().toISOString(),
      ...event,
    };
    this.store.auditEvents.unshift(entry);
    // Keep internal append-only array bounded safely for browser memory while always exposing latest 100
    if (this.store.auditEvents.length > 250) {
      this.store.auditEvents.length = 250;
    }
  }

  private async populateDemoPaymentApi(initialSeed: boolean): Promise<boolean> {
    if (this.store.apis.has(DEMO_API_ID)) {
      return true;
    }

    const [oldHashes, currentHashes] = await Promise.all([
      computeDualFingerprints(OLD_CONTRACT_TEXT, INITIAL_NON_CONTRACT_TEXT),
      computeDualFingerprints(CURRENT_CONTRACT_TEXT, INITIAL_NON_CONTRACT_TEXT),
    ]);

    const now = new Date().toISOString();
    const specUrl =
      'https://goodfellas.atlassian.net/wiki/spaces/API/pages/9842104/Payment+API+v1';

    const api: ApiRecord = {
      id: DEMO_API_ID,
      name: 'Payment API',
      version: 'v1',
      replacement: 'Payment API v2',
      sunsetDateUtc: '2027-03-31T23:59:59.999Z',
      specPageId: '9842104',
      specUrl,
      ownerName: 'Priya Nair',
      ownerAccountId: 'acc-priya-nair',
      createdAt: '2026-11-12T09:00:00.000Z',
      updatedAt: now,
    };

    const spec: InternalSpecState = {
      specPageId: '9842104',
      specUrl,
      pageVersion: 3,
      specAvailable: true,
      baselineContractHash: currentHashes.contractHash,
      baselineDocumentHash: currentHashes.documentHash,
      currentContractHash: currentHashes.contractHash,
      currentDocumentHash: currentHashes.documentHash,
      contractSectionText: CURRENT_CONTRACT_TEXT,
      nonContractText: INITIAL_NON_CONTRACT_TEXT,
      lastCheckedAt: now,
    };

    const consumers: ConsumerRecord[] = [
      {
        id: 'con-mobile-banking',
        apiId: DEMO_API_ID,
        name: 'Mobile Banking',
        ownerName: 'Arjun Mehta',
        ownerAccountId: 'acc-arjun-mehta',
        ownerActive: true,
        mandatory: true,
        ticketKey: 'PAY-101',
        ticketUrl: 'https://goodfellas.atlassian.net/browse/PAY-101',
        ticketStatus: 'Done',
        ticketCategory: 'done',
        createdAt: '2026-11-14T10:15:00.000Z',
        updatedAt: '2026-12-10T11:30:00.000Z',
      },
      {
        id: 'con-customer-portal',
        apiId: DEMO_API_ID,
        name: 'Customer Portal',
        ownerName: 'Neha Kapoor',
        ownerAccountId: 'acc-neha-kapoor',
        ownerActive: true,
        mandatory: true,
        ticketKey: 'PAY-102',
        ticketUrl: 'https://goodfellas.atlassian.net/browse/PAY-102',
        ticketStatus: 'Done',
        ticketCategory: 'done',
        createdAt: '2026-11-14T10:20:00.000Z',
        updatedAt: '2026-12-12T14:10:00.000Z',
      },
      {
        id: 'con-merchant-dashboard',
        apiId: DEMO_API_ID,
        name: 'Merchant Dashboard',
        ownerName: 'Vikram Rao',
        ownerAccountId: 'acc-vikram-rao',
        ownerActive: true,
        mandatory: true,
        ticketKey: 'PAY-103',
        ticketUrl: 'https://goodfellas.atlassian.net/browse/PAY-103',
        ticketStatus: 'Done',
        ticketCategory: 'done',
        createdAt: '2026-11-14T10:25:00.000Z',
        updatedAt: '2026-12-08T08:45:00.000Z',
      },
      {
        id: 'con-reporting-service',
        apiId: DEMO_API_ID,
        name: 'Reporting Service',
        ownerName: 'Ananya Iyer',
        ownerAccountId: 'acc-ananya-iyer',
        ownerActive: true,
        mandatory: true,
        ticketKey: 'PAY-104',
        ticketUrl: 'https://goodfellas.atlassian.net/browse/PAY-104',
        ticketStatus: 'In Progress',
        ticketCategory: 'in_progress',
        createdAt: '2026-11-15T09:00:00.000Z',
        updatedAt: '2026-12-15T16:20:00.000Z',
      },
      {
        id: 'con-legacy-automation',
        apiId: DEMO_API_ID,
        name: 'Legacy Automation',
        ownerName: 'Karthik Subramanian',
        ownerAccountId: 'acc-karthik-subramanian',
        ownerActive: true,
        mandatory: true,
        ticketStatus: 'No ticket',
        ticketCategory: 'none',
        createdAt: '2026-11-16T11:00:00.000Z',
        updatedAt: '2026-11-16T11:00:00.000Z',
      },
    ];

    this.store.apis.set(DEMO_API_ID, api);
    this.store.specs.set(DEMO_API_ID, spec);
    this.store.consumers.set(DEMO_API_ID, consumers);

    // Mobile Banking — 2 revisions, latest matches current contract hash
    this.store.evidence.set(evidenceKey(DEMO_API_ID, 'con-mobile-banking'), [
      {
        id: 'ev-mb-2',
        apiId: DEMO_API_ID,
        consumerId: 'con-mobile-banking',
        revision: 2,
        ticketKey: 'PAY-101',
        ownerAccountId: 'acc-arjun-mehta',
        specPageId: '9842104',
        contractHash: currentHashes.contractHash,
        documentHash: currentHashes.documentHash,
        algorithmVersion: ALGORITHM_VERSION,
        artifactType: 'ci_run',
        artifactUrl: 'https://ci.example.com/pipelines/mobile-banking/runs/4821',
        outcome: 'passed',
        attesterAccountId: 'acc-priya-nair',
        attesterName: 'Priya Nair',
        attestedAt: '2026-12-17T10:22:00.000Z',
        deploymentRevision: 'mobile-banking@4.18.2',
      },
      {
        id: 'ev-mb-1',
        apiId: DEMO_API_ID,
        consumerId: 'con-mobile-banking',
        revision: 1,
        ticketKey: 'PAY-101',
        ownerAccountId: 'acc-arjun-mehta',
        specPageId: '9842104',
        contractHash: oldHashes.contractHash,
        documentHash: oldHashes.documentHash,
        algorithmVersion: ALGORITHM_VERSION,
        artifactType: 'test_report',
        artifactUrl: 'https://ci.example.com/pipelines/mobile-banking/reports/4590',
        outcome: 'passed',
        attesterAccountId: 'acc-arjun-mehta',
        attesterName: 'Arjun Mehta',
        attestedAt: '2026-11-28T13:05:00.000Z',
        deploymentRevision: 'mobile-banking@4.16.0',
      },
    ]);

    // Customer Portal — 1 revision, matches current contract hash
    this.store.evidence.set(evidenceKey(DEMO_API_ID, 'con-customer-portal'), [
      {
        id: 'ev-cp-1',
        apiId: DEMO_API_ID,
        consumerId: 'con-customer-portal',
        revision: 1,
        ticketKey: 'PAY-102',
        ownerAccountId: 'acc-neha-kapoor',
        specPageId: '9842104',
        contractHash: currentHashes.contractHash,
        documentHash: currentHashes.documentHash,
        algorithmVersion: ALGORITHM_VERSION,
        artifactType: 'deployment_record',
        artifactUrl: 'https://deploy.example.com/services/customer-portal/rel-912',
        outcome: 'passed',
        attesterAccountId: 'acc-priya-nair',
        attesterName: 'Priya Nair',
        attestedAt: '2026-12-18T08:40:00.000Z',
        deploymentRevision: 'portal-web@2.9.4',
      },
    ]);

    // Merchant Dashboard — 1 revision, STALE (attested against earlier contract v2 hash!)
    this.store.evidence.set(
      evidenceKey(DEMO_API_ID, 'con-merchant-dashboard'),
      [
        {
          id: 'ev-md-1',
          apiId: DEMO_API_ID,
          consumerId: 'con-merchant-dashboard',
          revision: 1,
          ticketKey: 'PAY-103',
          ownerAccountId: 'acc-vikram-rao',
          specPageId: '9842104',
          contractHash: oldHashes.contractHash,
          documentHash: oldHashes.documentHash,
          algorithmVersion: ALGORITHM_VERSION,
          artifactType: 'ci_run',
          artifactUrl:
            'https://ci.example.com/pipelines/merchant-dashboard/runs/1190',
          outcome: 'passed',
          attesterAccountId: 'acc-vikram-rao',
          attesterName: 'Vikram Rao',
          attestedAt: '2026-12-01T15:10:00.000Z',
          deploymentRevision: 'merchant-ui@3.4.1',
        },
      ]
    );

    // Seed chronological synthetic audit history
    if (initialSeed || this.store.auditEvents.length === 0) {
      this.store.auditEvents.unshift(
        {
          id: 'aud-seed-5',
          apiId: DEMO_API_ID,
          apiName: 'Payment API v1',
          consumerId: 'con-customer-portal',
          consumerName: 'Customer Portal',
          timestamp: '2026-12-18T08:40:00.000Z',
          actorAccountId: 'acc-priya-nair',
          actorName: 'Priya Nair',
          action: 'EVIDENCE_ATTESTED',
          details: `Revision 1 (passed) bound to contract ${shortHash(currentHashes.contractHash)} for PAY-102.`,
        },
        {
          id: 'aud-seed-4',
          apiId: DEMO_API_ID,
          apiName: 'Payment API v1',
          consumerId: 'con-mobile-banking',
          consumerName: 'Mobile Banking',
          timestamp: '2026-12-17T10:22:00.000Z',
          actorAccountId: 'acc-priya-nair',
          actorName: 'Priya Nair',
          action: 'EVIDENCE_REATTESTED',
          details: `Revision 2 (passed) bound to contract ${shortHash(currentHashes.contractHash)} for PAY-101.`,
        },
        {
          id: 'aud-seed-3',
          apiId: DEMO_API_ID,
          apiName: 'Payment API v1',
          timestamp: '2026-12-14T11:05:00.000Z',
          actorAccountId: 'acc-priya-nair',
          actorName: 'Priya Nair',
          action: 'SPEC_CONTRACT_CHANGED',
          details: `Confluence page v3 updated contract fingerprint from ${shortHash(oldHashes.contractHash)} to ${shortHash(currentHashes.contractHash)}.`,
        },
        {
          id: 'aud-seed-2',
          apiId: DEMO_API_ID,
          apiName: 'Payment API v1',
          consumerId: 'con-merchant-dashboard',
          consumerName: 'Merchant Dashboard',
          timestamp: '2026-12-01T15:10:00.000Z',
          actorAccountId: 'acc-vikram-rao',
          actorName: 'Vikram Rao',
          action: 'EVIDENCE_ATTESTED',
          details: `Revision 1 (passed) bound to contract ${shortHash(oldHashes.contractHash)} for PAY-103.`,
        },
        {
          id: 'aud-seed-1',
          apiId: DEMO_API_ID,
          apiName: 'Payment API v1',
          timestamp: '2026-11-12T09:00:00.000Z',
          actorAccountId: 'acc-priya-nair',
          actorName: 'Priya Nair',
          action: 'API_REGISTERED',
          details: 'Registered Payment API v1 with replacement Payment API v2 and sunset 2027-03-31 UTC.',
        }
      );
    }

    return false;
  }

  private evaluateApiDetail(api: ApiRecord): ApiDetail {
    const nowIso = new Date().toISOString();
    const spec = this.store.specs.get(api.id);
    if (!spec) {
      throw new Error(`Missing specification record for ${api.id}`);
    }

    const consumers = this.store.consumers.get(api.id) ?? [];
    const findings: Finding[] = [];
    const { daysRemaining, sunsetBreached } = computeDaysRemaining(
      api.sunsetDateUtc,
      nowIso
    );

    const { changeKind, summaryMessage } = computeChangeKind(spec);

    // Global API-level blockers
    if (!spec.specAvailable) {
      findings.push({
        code: 'SPEC_UNAVAILABLE',
        severity: 'blocker',
        message:
          'Confluence specification is unavailable or inaccessible. Readiness cannot be verified without reading the current contract.',
        sourceUrl: spec.specUrl,
      });
    } else if (
      changeKind === 'document_only' &&
      spec.acknowledgedDocumentHash !== spec.currentDocumentHash
    ) {
      findings.push({
        code: 'DOCUMENT_CHANGE_UNACKNOWLEDGED',
        severity: 'blocker',
        message:
          'Only non-contract text changed in the Confluence specification. Review and acknowledge the document change (or re-attest) before registry completion.',
        sourceUrl: spec.specUrl,
      });
    }

    if (sunsetBreached) {
      findings.push({
        code: 'SUNSET_BREACHED',
        severity: 'blocker',
        message: `Sunset deadline (${api.sunsetDateUtc.slice(0, 10)} UTC) has passed while the API has not completed retirement review.`,
      });
    }

    const mandatoryConsumersList = consumers.filter((c) => c.mandatory);
    if (mandatoryConsumersList.length === 0) {
      findings.push({
        code: 'EMPTY_REGISTRY',
        severity: 'blocker',
        message:
          'No mandatory consumers are registered for this API. Empty registries cannot achieve REGISTRY_COMPLETE.',
      });
    }

    let ticketsDoneCount = 0;
    let currentEvidenceCount = 0;

    const consumerRows: ConsumerReadinessRow[] = consumers.map((consumer) => {
      const history =
        this.store.evidence.get(evidenceKey(api.id, consumer.id)) ?? [];
      const latest = history.length > 0 ? history[0] : null;
      const consumerBlockers: Finding[] = [];
      const bindingMismatchReasons: string[] = [];

      if (consumer.ticketCategory === 'done') {
        ticketsDoneCount += 1;
      }

      // Check owner
      if (!consumer.ownerName.trim() || !consumer.ownerActive) {
        consumerBlockers.push({
          code: 'OWNER_MISSING_OR_INACTIVE',
          severity: 'blocker',
          message: !consumer.ownerName.trim()
            ? `${consumer.name}: No owner assigned.`
            : `${consumer.name}: Assigned owner (${consumer.ownerName}) is inactive.`,
          consumerId: consumer.id,
          consumerName: consumer.name,
        });
      }

      // Check Jira ticket
      if (!consumer.ticketKey || consumer.ticketCategory === 'none') {
        consumerBlockers.push({
          code: 'TICKET_MISSING',
          severity: 'blocker',
          message: `${consumer.name}: No Jira migration ticket linked.`,
          consumerId: consumer.id,
          consumerName: consumer.name,
        });
      } else if (consumer.ticketCategory !== 'done') {
        consumerBlockers.push({
          code: 'TICKET_NOT_DONE',
          severity: 'blocker',
          message: `${consumer.name}: Jira ticket ${consumer.ticketKey} is "${consumer.ticketStatus}" (not Done).`,
          consumerId: consumer.id,
          consumerName: consumer.name,
          sourceUrl: consumer.ticketUrl,
        });
      }

      // Determine evidence status conservatively
      let evidenceStatus: EvidenceStatus = 'missing';

      if (!spec.specAvailable || (!consumer.ticketKey && !latest)) {
        evidenceStatus = 'unknown';
        consumerBlockers.push({
          code: 'EVIDENCE_UNKNOWN',
          severity: 'blocker',
          message: !spec.specAvailable
            ? `${consumer.name}: Evidence status is unknown because the Confluence specification is unavailable.`
            : `${consumer.name}: Evidence status is unknown because no Jira ticket is bound to verify migration scope.`,
          consumerId: consumer.id,
          consumerName: consumer.name,
        });
      } else if (!latest) {
        evidenceStatus = 'missing';
        consumerBlockers.push({
          code: 'EVIDENCE_MISSING',
          severity: 'blocker',
          message: `${consumer.name}: No migration evidence has been attested yet.`,
          consumerId: consumer.id,
          consumerName: consumer.name,
          sourceUrl: consumer.ticketUrl,
        });
      } else {
        // Validate bindings
        if (latest.apiId !== api.id) bindingMismatchReasons.push('API ID mismatch');
        if (latest.consumerId !== consumer.id)
          bindingMismatchReasons.push('Consumer ID mismatch');
        if (latest.specPageId !== spec.specPageId)
          bindingMismatchReasons.push('Specification page ID mismatch');
        if (latest.algorithmVersion !== ALGORITHM_VERSION)
          bindingMismatchReasons.push(
            `Algorithm version mismatch (${latest.algorithmVersion} vs ${ALGORITHM_VERSION})`
          );
        if (
          consumer.ticketKey &&
          latest.ticketKey &&
          latest.ticketKey !== consumer.ticketKey
        ) {
          bindingMismatchReasons.push(
            `Jira ticket binding mismatch (${latest.ticketKey} vs ${consumer.ticketKey})`
          );
        }
        if (
          consumer.ownerAccountId &&
          latest.ownerAccountId &&
          latest.ownerAccountId !== consumer.ownerAccountId
        ) {
          bindingMismatchReasons.push('Owner account binding mismatch');
        }

        if (latest.outcome === 'failed') {
          evidenceStatus = 'failed';
          consumerBlockers.push({
            code: 'EVIDENCE_FAILED',
            severity: 'blocker',
            message: `${consumer.name}: Latest evidence revision #${latest.revision} recorded a failed outcome.`,
            consumerId: consumer.id,
            consumerName: consumer.name,
            sourceUrl: latest.artifactUrl,
          });
        } else if (bindingMismatchReasons.length > 0) {
          evidenceStatus = 'stale';
          consumerBlockers.push({
            code: 'EVIDENCE_BINDING_MISMATCH',
            severity: 'blocker',
            message: `${consumer.name}: Evidence binding mismatch (${bindingMismatchReasons.join('; ')}). Re-attest required.`,
            consumerId: consumer.id,
            consumerName: consumer.name,
            sourceUrl: latest.artifactUrl,
          });
        } else if (latest.contractHash !== spec.currentContractHash) {
          evidenceStatus = 'stale';
          consumerBlockers.push({
            code: 'EVIDENCE_STALE',
            severity: 'blocker',
            message: `${consumer.name}: Evidence revision #${latest.revision} is stale — attested against contract ${shortHash(latest.contractHash)}, but current contract is ${shortHash(spec.currentContractHash)}.`,
            consumerId: consumer.id,
            consumerName: consumer.name,
            sourceUrl: latest.artifactUrl,
          });
        } else if (
          changeKind === 'document_only' &&
          latest.documentHash !== spec.currentDocumentHash &&
          spec.acknowledgedDocumentHash !== spec.currentDocumentHash
        ) {
          evidenceStatus = 'stale';
          consumerBlockers.push({
            code: 'EVIDENCE_NEEDS_DOC_ACK',
            severity: 'blocker',
            message: `${consumer.name}: Non-contract text changed since revision #${latest.revision}. Acknowledge document change or re-attest.`,
            consumerId: consumer.id,
            consumerName: consumer.name,
          });
        } else {
          evidenceStatus = 'current';
          currentEvidenceCount += 1;
        }
      }

      if (consumer.mandatory) {
        findings.push(...consumerBlockers);
      }

      return {
        consumer,
        evidenceStatus,
        latestEvidence: latest,
        evidenceHistory: history,
        blockers: consumerBlockers,
        bindingMismatchReasons,
      };
    });

    // Always include required governance warnings
    findings.push(
      {
        code: 'MANUAL_REGISTRY_ONLY',
        severity: 'warning',
        message: 'Manual registry only; discovery and telemetry not evaluated.',
      },
      {
        code: 'HUMAN_ATTESTATION',
        severity: 'warning',
        message:
          'Evidence is a human attestation, not independently authenticated CI or telemetry.',
      }
    );

    const blockerCount = findings.filter((f) => f.severity === 'blocker').length;
    const warningCount = findings.filter((f) => f.severity === 'warning').length;

    // Never return RETIREMENT_REVIEW_READY without qualifying telemetry
    const state: ReadinessState =
      blockerCount > 0 ? 'BLOCKED' : 'REGISTRY_COMPLETE';

    const readiness: ReadinessResult = {
      state,
      blockerCount,
      warningCount,
      findings,
      evaluatedAt: nowIso,
      manualRegistryOnly: true,
      telemetryEvaluated: false,
    };

    const contractStatus: ContractStatus = {
      specPageId: spec.specPageId,
      specUrl: spec.specUrl,
      pageVersion: spec.pageVersion,
      specAvailable: spec.specAvailable,
      algorithmVersion: ALGORITHM_VERSION,
      changeKind,
      currentContractHash: spec.currentContractHash,
      currentDocumentHash: spec.currentDocumentHash,
      baselineContractHash: spec.baselineContractHash,
      baselineDocumentHash: spec.baselineDocumentHash,
      acknowledgedDocumentHash: spec.acknowledgedDocumentHash,
      acknowledgedBy: spec.acknowledgedBy,
      acknowledgedAt: spec.acknowledgedAt,
      lastCheckedAt: spec.lastCheckedAt,
      contractSectionText: spec.contractSectionText,
      nonContractText: spec.nonContractText,
      summaryMessage,
    };

    return {
      api,
      readiness,
      contractStatus,
      consumers: consumerRows,
      daysRemaining,
      sunsetBreached,
      ticketsDoneCount,
      currentEvidenceCount,
      mandatoryConsumers: mandatoryConsumersList.length,
    };
  }

  public async getCurrentIdentity(): Promise<Result<UserIdentity>> {
    await this.ensureInitialized();
    return { ok: true, data: roleIdentity(this.store.role) };
  }

  public async listApis(): Promise<Result<ApiSummary[]>> {
    await this.ensureInitialized();
    await simulateLatency(90);
    if (this.store.role === 'none') return genericPermissionDenied();

    const summaries: ApiSummary[] = Array.from(this.store.apis.values())
      .sort((a, b) => a.sunsetDateUtc.localeCompare(b.sunsetDateUtc))
      .map((api) => {
        const detail = this.evaluateApiDetail(api);
        return {
          api,
          readiness: detail.readiness,
          totalConsumers: detail.consumers.length,
          mandatoryConsumers: detail.mandatoryConsumers,
          ticketsDoneCount: detail.ticketsDoneCount,
          currentEvidenceCount: detail.currentEvidenceCount,
          daysRemaining: detail.daysRemaining,
          sunsetBreached: detail.sunsetBreached,
          changeKind: detail.contractStatus.changeKind,
        };
      });

    return { ok: true, data: summaries };
  }

  public async getApiDetail(apiId: string): Promise<Result<ApiDetail>> {
    await this.ensureInitialized();
    await simulateLatency(90);
    if (this.store.role === 'none') return genericPermissionDenied();

    const api = this.store.apis.get(apiId);
    if (!api) {
      return {
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: 'The requested API record could not be found.',
        },
      };
    }

    return { ok: true, data: this.evaluateApiDetail(api) };
  }

  public async registerApi(input: RegisterApiInput): Promise<Result<ApiRecord>> {
    await this.ensureInitialized();
    await simulateLatency(120);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    if (!input.name.trim() || !input.version.trim() || !input.replacement.trim()) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'API name, version, and replacement are required.',
        },
      };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.sunsetDate.trim())) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'Sunset date must use YYYY-MM-DD format.',
        },
      };
    }
    if (!isValidHttpsUrl(input.specUrl)) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'Confluence specification link must be a valid https:// URL.',
        },
      };
    }
    if (!input.ownerName.trim()) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'An authorized API owner name is required.',
        },
      };
    }

    const now = new Date().toISOString();
    const actor = roleIdentity(this.store.role);
    const id = makeId('api');
    const specPageId = extractConfluencePageId(input.specUrl);
    const contractText = `## ${input.name.trim()} ${input.version.trim()} — Contract Specification\nReplacement: ${input.replacement.trim()}\nEndpoints:\n- GET /health — Service health check\nAuth: Bearer OAuth2 token`;
    const nonContractText = `Owner notes: Registered via SunsetProof manual registry on ${now.slice(0, 10)}.`;
    const hashes = await computeDualFingerprints(contractText, nonContractText);

    const record: ApiRecord = {
      id,
      name: input.name.trim(),
      version: input.version.trim(),
      replacement: input.replacement.trim(),
      sunsetDateUtc: toEndOfDayUtc(input.sunsetDate),
      specPageId,
      specUrl: input.specUrl.trim(),
      ownerName: input.ownerName.trim(),
      ownerAccountId:
        input.ownerAccountId?.trim() ||
        `acc-${input.ownerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      createdAt: now,
      updatedAt: now,
    };

    this.store.apis.set(id, record);
    this.store.specs.set(id, {
      specPageId,
      specUrl: record.specUrl,
      pageVersion: 1,
      specAvailable: true,
      baselineContractHash: hashes.contractHash,
      baselineDocumentHash: hashes.documentHash,
      currentContractHash: hashes.contractHash,
      currentDocumentHash: hashes.documentHash,
      contractSectionText: contractText,
      nonContractText,
      lastCheckedAt: now,
    });
    this.store.consumers.set(id, []);

    const auditActorName =
      this.store.role === 'owner' ? record.ownerName : actor.displayName;
    const auditActorId =
      this.store.role === 'owner' ? record.ownerAccountId : actor.accountId;

    this.appendAudit({
      apiId: id,
      apiName: `${record.name} ${record.version}`,
      actorAccountId: auditActorId,
      actorName: auditActorName,
      action: 'API_REGISTERED',
      details: `Registered ${record.name} ${record.version} (owner: ${record.ownerName}, replacement: ${record.replacement}, sunset: ${input.sunsetDate} UTC).`,
    });

    return { ok: true, data: record };
  }

  public async registerConsumer(
    apiId: string,
    input: RegisterConsumerInput
  ): Promise<Result<ConsumerRecord>> {
    await this.ensureInitialized();
    await simulateLatency(120);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    const api = this.store.apis.get(apiId);
    if (!api) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: 'API not found.' },
      };
    }
    if (!input.name.trim()) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'Consumer name is required.',
        },
      };
    }

    const trimmedTicket = input.ticketKey?.trim().toUpperCase() || '';
    if (trimmedTicket && !isValidJiraTicketKey(trimmedTicket)) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'Jira ticket key must match pattern PROJECT-123 (e.g., PAY-204).',
        },
      };
    }

    const now = new Date().toISOString();
    const actor = roleIdentity(this.store.role);
    const hasTicket = Boolean(trimmedTicket);

    const record: ConsumerRecord = {
      id: makeId('con'),
      apiId,
      name: input.name.trim(),
      ownerName: input.ownerName.trim(),
      ownerAccountId: input.ownerAccountId?.trim() || undefined,
      ownerActive: Boolean(input.ownerName.trim()),
      mandatory: input.mandatory,
      ticketKey: hasTicket ? trimmedTicket : undefined,
      ticketUrl: hasTicket
        ? `https://goodfellas.atlassian.net/browse/${trimmedTicket}`
        : undefined,
      ticketStatus: hasTicket ? 'To Do' : 'No ticket',
      ticketCategory: hasTicket ? 'todo' : 'none',
      createdAt: now,
      updatedAt: now,
    };

    const existing = this.store.consumers.get(apiId) ?? [];
    existing.push(record);
    this.store.consumers.set(apiId, existing);

    this.appendAudit({
      apiId,
      apiName: `${api.name} ${api.version}`,
      consumerId: record.id,
      consumerName: record.name,
      actorAccountId: actor.accountId,
      actorName: actor.displayName,
      action: 'CONSUMER_REGISTERED',
      details: `Added consumer "${record.name}" (${record.mandatory ? 'mandatory' : 'optional'}${record.ticketKey ? `, ticket ${record.ticketKey}` : ', no Jira ticket'}${record.ownerName ? `, owner ${record.ownerName}` : ', missing owner'}).`,
    });

    return { ok: true, data: record };
  }

  public async submitEvidence(
    input: SubmitEvidenceInput
  ): Promise<Result<EvidenceRecord>> {
    await this.ensureInitialized();
    await simulateLatency(130);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    const api = this.store.apis.get(input.apiId);
    const spec = this.store.specs.get(input.apiId);
    if (!api || !spec) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: 'API or specification not found.' },
      };
    }

    if (!spec.specAvailable) {
      return {
        ok: false,
        error: {
          code: 'UNAVAILABLE',
          message:
            'Cannot bind new evidence while the Confluence specification is unavailable.',
        },
      };
    }

    const consumers = this.store.consumers.get(input.apiId) ?? [];
    const consumer = consumers.find((c) => c.id === input.consumerId);
    if (!consumer) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: 'Consumer not found.' },
      };
    }

    if (!isValidHttpsUrl(input.artifactUrl)) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message:
            'Artifact URL must be a valid https:// link. SunsetProof stores the link and never fetches it.',
        },
      };
    }

    const actor = roleIdentity(this.store.role);
    const key = evidenceKey(input.apiId, input.consumerId);
    const history = this.store.evidence.get(key) ?? [];
    const nextRevision = history.length > 0 ? history[0].revision + 1 : 1;

    const record: EvidenceRecord = {
      id: makeId('ev'),
      apiId: api.id,
      consumerId: consumer.id,
      revision: nextRevision,
      ticketKey: consumer.ticketKey,
      ownerAccountId: consumer.ownerAccountId,
      specPageId: spec.specPageId,
      contractHash: spec.currentContractHash,
      documentHash: spec.currentDocumentHash,
      algorithmVersion: ALGORITHM_VERSION,
      artifactType: input.artifactType,
      artifactUrl: input.artifactUrl.trim(),
      outcome: input.outcome,
      attesterAccountId: actor.accountId,
      attesterName: actor.displayName,
      attestedAt: new Date().toISOString(),
      deploymentRevision: input.deploymentRevision?.trim() || undefined,
    };

    history.unshift(record);
    this.store.evidence.set(key, history);

    // Submitting evidence against the current document also clears an unacknowledged non-contract change for this spec
    if (
      spec.currentContractHash === spec.baselineContractHash &&
      spec.currentDocumentHash !== spec.baselineDocumentHash &&
      spec.acknowledgedDocumentHash !== spec.currentDocumentHash
    ) {
      spec.acknowledgedDocumentHash = spec.currentDocumentHash;
      spec.acknowledgedBy = actor.displayName;
      spec.acknowledgedAt = record.attestedAt;
    }

    this.appendAudit({
      apiId: api.id,
      apiName: `${api.name} ${api.version}`,
      consumerId: consumer.id,
      consumerName: consumer.name,
      actorAccountId: actor.accountId,
      actorName: actor.displayName,
      action: nextRevision > 1 ? 'EVIDENCE_REATTESTED' : 'EVIDENCE_ATTESTED',
      details: `Revision ${nextRevision} (${record.outcome}) bound to contract ${shortHash(record.contractHash)}${record.ticketKey ? ` for ${record.ticketKey}` : ''}.`,
    });

    return { ok: true, data: record };
  }

  public async refreshLiveContext(apiId: string): Promise<Result<ApiDetail>> {
    await this.ensureInitialized();
    await simulateLatency(180);
    if (this.store.role === 'none') return genericPermissionDenied();

    const api = this.store.apis.get(apiId);
    const spec = this.store.specs.get(apiId);
    if (!api || !spec) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: 'API not found.' },
      };
    }

    spec.lastCheckedAt = new Date().toISOString();
    if (spec.specAvailable) {
      const hashes = await computeDualFingerprints(
        spec.contractSectionText,
        spec.nonContractText
      );
      spec.currentContractHash = hashes.contractHash;
      spec.currentDocumentHash = hashes.documentHash;
    }

    if (this.store.role === 'owner') {
      const actor = roleIdentity(this.store.role);
      this.appendAudit({
        apiId: api.id,
        apiName: `${api.name} ${api.version}`,
        actorAccountId: actor.accountId,
        actorName: actor.displayName,
        action: 'CONTEXT_REFRESHED',
        details: `Re-evaluated synthetic specification v${spec.pageVersion} and linked consumer records.`,
      });
    }

    return { ok: true, data: this.evaluateApiDetail(api) };
  }

  public async acknowledgeDocumentChange(
    apiId: string
  ): Promise<Result<ContractStatus>> {
    await this.ensureInitialized();
    await simulateLatency(110);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    const api = this.store.apis.get(apiId);
    const spec = this.store.specs.get(apiId);
    if (!api || !spec) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: 'API not found.' },
      };
    }

    const { changeKind } = computeChangeKind(spec);
    if (changeKind !== 'document_only') {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message:
            'Only non-contract document changes can be acknowledged. Material contract changes require fresh evidence re-attestation.',
        },
      };
    }

    const actor = roleIdentity(this.store.role);
    const now = new Date().toISOString();
    spec.acknowledgedDocumentHash = spec.currentDocumentHash;
    spec.acknowledgedBy = actor.displayName;
    spec.acknowledgedAt = now;

    this.appendAudit({
      apiId: api.id,
      apiName: `${api.name} ${api.version}`,
      actorAccountId: actor.accountId,
      actorName: actor.displayName,
      action: 'DOCUMENT_CHANGE_ACKNOWLEDGED',
      details: `Acknowledged non-contract change on page v${spec.pageVersion} (document hash ${shortHash(spec.currentDocumentHash)}).`,
    });

    const detail = this.evaluateApiDetail(api);
    return { ok: true, data: detail.contractStatus };
  }

  public async listAuditEvents(apiId?: string): Promise<Result<AuditEvent[]>> {
    await this.ensureInitialized();
    await simulateLatency(80);
    if (this.store.role === 'none') return genericPermissionDenied();

    const filtered = apiId
      ? this.store.auditEvents.filter((event) => event.apiId === apiId)
      : this.store.auditEvents;

    return { ok: true, data: filtered.slice(0, 100) };
  }

  public async seedDemoData(): Promise<Result<DemoActionSummary>> {
    await this.ensureInitialized();
    await simulateLatency(120);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    const alreadySeeded = await this.populateDemoPaymentApi(false);
    if (!alreadySeeded) {
      const actor = roleIdentity(this.store.role);
      this.appendAudit({
        apiId: DEMO_API_ID,
        apiName: 'Payment API v1',
        actorAccountId: actor.accountId,
        actorName: actor.displayName,
        action: 'DEMO_SEEDED',
        details:
          'Loaded synthetic Payment API v1 with 5 consumers (3 Done, 2 current evidence).',
      });
    }

    return {
      ok: true,
      data: {
        apiId: DEMO_API_ID,
        alreadySeeded,
        message: alreadySeeded
          ? 'Payment API v1 is already present. No duplicate records were created.'
          : 'Loaded synthetic Payment API v1 with 5 consumers (BLOCKED: 3 tickets Done, 2 of 5 current evidence).',
      },
    };
  }

  public async clearAllData(): Promise<Result<{ cleared: boolean }>> {
    await this.ensureInitialized();
    await simulateLatency(90);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    this.store.apis.clear();
    this.store.specs.clear();
    this.store.consumers.clear();
    this.store.evidence.clear();
    this.store.auditEvents = [];

    return { ok: true, data: { cleared: true } };
  }

  public async updateSyntheticSpec(
    input: SyntheticSpecUpdateInput
  ): Promise<Result<ContractStatus>> {
    await this.ensureInitialized();
    await simulateLatency(120);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    const api = this.store.apis.get(input.apiId);
    const spec = this.store.specs.get(input.apiId);
    if (!api || !spec) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: 'API specification not found.' },
      };
    }

    const actor = roleIdentity(this.store.role);
    const now = new Date().toISOString();

    if (typeof input.specAvailable === 'boolean') {
      spec.specAvailable = input.specAvailable;
      spec.lastCheckedAt = now;
      this.appendAudit({
        apiId: api.id,
        apiName: `${api.name} ${api.version}`,
        actorAccountId: actor.accountId,
        actorName: actor.displayName,
        action: input.specAvailable ? 'SPEC_RESTORED' : 'SPEC_MARKED_UNAVAILABLE',
        details: input.specAvailable
          ? 'Synthetic Confluence specification access restored.'
          : 'Simulated inaccessible/deleted Confluence specification.',
      });
    }

    let textChanged = false;
    if (
      typeof input.contractSectionText === 'string' &&
      input.contractSectionText !== spec.contractSectionText
    ) {
      spec.contractSectionText = input.contractSectionText;
      textChanged = true;
    }
    if (
      typeof input.nonContractText === 'string' &&
      input.nonContractText !== spec.nonContractText
    ) {
      spec.nonContractText = input.nonContractText;
      textChanged = true;
    }

    if (textChanged) {
      const previousContractHash = spec.currentContractHash;
      const previousDocumentHash = spec.currentDocumentHash;
      const hashes = await computeDualFingerprints(
        spec.contractSectionText,
        spec.nonContractText
      );
      spec.currentContractHash = hashes.contractHash;
      spec.currentDocumentHash = hashes.documentHash;
      spec.pageVersion += 1;
      spec.lastCheckedAt = now;

      const contractChanged = hashes.contractHash !== previousContractHash;
      if (contractChanged) {
        spec.acknowledgedDocumentHash = undefined;
        spec.acknowledgedBy = undefined;
        spec.acknowledgedAt = undefined;
        this.appendAudit({
          apiId: api.id,
          apiName: `${api.name} ${api.version}`,
          actorAccountId: actor.accountId,
          actorName: actor.displayName,
          action: 'SPEC_CONTRACT_CHANGED',
          details: `Synthetic edit updated page v${spec.pageVersion}. Contract hash changed ${shortHash(previousContractHash)} → ${shortHash(hashes.contractHash)}.`,
        });
      } else if (hashes.documentHash !== previousDocumentHash) {
        spec.acknowledgedDocumentHash = undefined;
        spec.acknowledgedBy = undefined;
        spec.acknowledgedAt = undefined;
        this.appendAudit({
          apiId: api.id,
          apiName: `${api.name} ${api.version}`,
          actorAccountId: actor.accountId,
          actorName: actor.displayName,
          action: 'SPEC_DOCUMENT_ONLY_CHANGED',
          details: `Synthetic non-contract edit updated page v${spec.pageVersion}. Contract hash unchanged (${shortHash(hashes.contractHash)}); document hash changed ${shortHash(previousDocumentHash)} → ${shortHash(hashes.documentHash)}.`,
        });
      }
    }

    return { ok: true, data: this.evaluateApiDetail(api).contractStatus };
  }

  public async markSyntheticTicketDone(
    apiId: string,
    consumerId: string
  ): Promise<Result<ConsumerRecord>> {
    await this.ensureInitialized();
    await simulateLatency(90);
    if (this.store.role === 'none') return genericPermissionDenied();
    if (this.store.role === 'viewer') return viewerReadOnlyDenied();

    const api = this.store.apis.get(apiId);
    const consumers = this.store.consumers.get(apiId) ?? [];
    const consumer = consumers.find((c) => c.id === consumerId);
    if (!api || !consumer) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: 'Consumer not found.' },
      };
    }

    const actor = roleIdentity(this.store.role);
    if (!consumer.ticketKey) {
      const nextNum = 100 + consumers.length + Math.floor(Math.random() * 50);
      consumer.ticketKey = `PAY-${nextNum}`;
      consumer.ticketUrl = `https://goodfellas.atlassian.net/browse/${consumer.ticketKey}`;
    }
    consumer.ticketStatus = 'Done';
    consumer.ticketCategory = 'done';
    consumer.updatedAt = new Date().toISOString();

    this.appendAudit({
      apiId,
      apiName: `${api.name} ${api.version}`,
      consumerId: consumer.id,
      consumerName: consumer.name,
      actorAccountId: actor.accountId,
      actorName: actor.displayName,
      action: 'JIRA_TICKET_UPDATED',
      details: `Marked synthetic ticket ${consumer.ticketKey} as Done for ${consumer.name}.`,
    });

    return { ok: true, data: { ...consumer } };
  }

  public async setSimulatedRole(role: SimulatedRole): Promise<Result<UserIdentity>> {
    await this.ensureInitialized();
    this.store.role = role;
    return { ok: true, data: roleIdentity(role) };
  }
}
