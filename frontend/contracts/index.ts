/**
 * SunsetProof shared contracts (single authoritative source).
 * Mirrors @sunsetproof/contracts v1.2.0 so the UI can switch to the
 * shared workspace package without duplicating types across files.
 */

export const ALGORITHM_VERSION = 'adf-sha256-v1.2';

export type ReadinessState =
  | 'BLOCKED'
  | 'REGISTRY_COMPLETE'
  | 'RETIREMENT_REVIEW_READY';

export type JiraStatusCategory = 'todo' | 'in_progress' | 'done' | 'none';

export type EvidenceStatus =
  | 'current'
  | 'stale'
  | 'missing'
  | 'failed'
  | 'unknown';

export type EvidenceOutcome = 'passed' | 'failed';

export type ArtifactType =
  | 'ci_run'
  | 'test_report'
  | 'deployment_record'
  | 'pull_request'
  | 'other';

export type ChangeKind = 'none' | 'contract' | 'document_only' | 'unavailable';

export type ErrorCode =
  | 'NOT_IMPLEMENTED'
  | 'PERMISSION_DENIED'
  | 'UNAVAILABLE'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'INTERNAL';

export interface AppError {
  code: ErrorCode;
  message: string;
}

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };

export type AppMode = 'synthetic' | 'live';

export type SimulatedRole = 'owner' | 'viewer' | 'none';

export interface UserIdentity {
  accountId: string;
  displayName: string;
  role: SimulatedRole;
}

export interface ApiRecord {
  id: string;
  name: string;
  version: string;
  replacement: string;
  sunsetDateUtc: string; // ISO-8601 end-of-day UTC
  specPageId: string;
  specUrl: string;
  ownerName: string;
  ownerAccountId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConsumerRecord {
  id: string;
  apiId: string;
  name: string;
  ownerName: string;
  ownerAccountId?: string;
  ownerActive: boolean;
  mandatory: boolean;
  ticketKey?: string;
  ticketUrl?: string;
  ticketStatus: string;
  ticketCategory: JiraStatusCategory;
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceRecord {
  id: string;
  apiId: string;
  consumerId: string;
  revision: number;
  ticketKey?: string;
  ownerAccountId?: string;
  specPageId: string;
  contractHash: string;
  documentHash: string;
  algorithmVersion: string;
  artifactType: ArtifactType;
  artifactUrl: string;
  outcome: EvidenceOutcome;
  attesterAccountId: string;
  attesterName: string;
  attestedAt: string;
  deploymentRevision?: string;
}

export type FindingSeverity = 'blocker' | 'warning';

export interface Finding {
  code: string;
  severity: FindingSeverity;
  message: string;
  consumerId?: string;
  consumerName?: string;
  sourceUrl?: string;
}

export interface ContractStatus {
  specPageId: string;
  specUrl: string;
  pageVersion: number;
  specAvailable: boolean;
  algorithmVersion: string;
  changeKind: ChangeKind;
  currentContractHash: string;
  currentDocumentHash: string;
  baselineContractHash: string;
  baselineDocumentHash: string;
  acknowledgedDocumentHash?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  lastCheckedAt: string;
  contractSectionText: string;
  nonContractText: string;
  summaryMessage: string;
}

export interface ReadinessResult {
  state: ReadinessState;
  blockerCount: number;
  warningCount: number;
  findings: Finding[];
  evaluatedAt: string;
  manualRegistryOnly: boolean;
  telemetryEvaluated: boolean;
}

export interface ApiSummary {
  api: ApiRecord;
  readiness: ReadinessResult;
  totalConsumers: number;
  mandatoryConsumers: number;
  ticketsDoneCount: number;
  currentEvidenceCount: number;
  daysRemaining: number;
  sunsetBreached: boolean;
  changeKind: ChangeKind;
}

export interface ConsumerReadinessRow {
  consumer: ConsumerRecord;
  evidenceStatus: EvidenceStatus;
  latestEvidence: EvidenceRecord | null;
  evidenceHistory: EvidenceRecord[];
  blockers: Finding[];
  bindingMismatchReasons: string[];
}

export interface ApiDetail {
  api: ApiRecord;
  readiness: ReadinessResult;
  contractStatus: ContractStatus;
  consumers: ConsumerReadinessRow[];
  daysRemaining: number;
  sunsetBreached: boolean;
  ticketsDoneCount: number;
  currentEvidenceCount: number;
  mandatoryConsumers: number;
}

export interface AuditEvent {
  id: string;
  apiId?: string;
  apiName?: string;
  consumerId?: string;
  consumerName?: string;
  timestamp: string;
  actorAccountId: string;
  actorName: string;
  action: string;
  details: string;
}

export interface RegisterApiInput {
  name: string;
  version: string;
  replacement: string;
  sunsetDate: string; // YYYY-MM-DD (normalized to end-of-day UTC)
  specUrl: string;
  ownerName: string;
  ownerAccountId?: string;
}

export interface RegisterConsumerInput {
  name: string;
  ownerName: string;
  ownerAccountId?: string;
  ticketKey?: string;
  mandatory: boolean;
}

export interface SubmitEvidenceInput {
  apiId: string;
  consumerId: string;
  artifactType: ArtifactType;
  artifactUrl: string;
  outcome: EvidenceOutcome;
  deploymentRevision?: string;
}

export interface DemoActionSummary {
  apiId: string;
  alreadySeeded: boolean;
  message: string;
}

export interface SyntheticSpecUpdateInput {
  apiId: string;
  contractSectionText?: string;
  nonContractText?: string;
  specAvailable?: boolean;
}
