import type {
  ApiDetail,
  ApiRecord,
  ApiSummary,
  AuditEvent,
  ConsumerRecord,
  ContractStatus,
  DemoActionSummary,
  EvidenceRecord,
  RegisterApiInput,
  RegisterConsumerInput,
  Result,
  SimulatedRole,
  SubmitEvidenceInput,
  SyntheticSpecUpdateInput,
  UserIdentity,
} from '@sunsetproof/contracts';

/**
 * Shared client interface implemented by both the in-browser synthetic mock
 * client and the Atlassian Forge bridge client.
 */
export interface SunsetProofClient {
  readonly mode: 'synthetic' | 'live';
  listApis(): Promise<Result<ApiSummary[]>>;
  getApiDetail(apiId: string): Promise<Result<ApiDetail>>;
  registerApi(input: RegisterApiInput): Promise<Result<ApiRecord>>;
  registerConsumer(
    apiId: string,
    input: RegisterConsumerInput
  ): Promise<Result<ConsumerRecord>>;
  submitEvidence(input: SubmitEvidenceInput): Promise<Result<EvidenceRecord>>;
  refreshLiveContext(apiId: string): Promise<Result<ApiDetail>>;
  acknowledgeDocumentChange(apiId: string): Promise<Result<ContractStatus>>;
  listAuditEvents(apiId?: string): Promise<Result<AuditEvent[]>>;
  getCurrentIdentity(): Promise<Result<UserIdentity>>;

  // Synthetic / demo-only operations (return NOT_IMPLEMENTED in live Forge mode)
  seedDemoData(): Promise<Result<DemoActionSummary>>;
  clearAllData(): Promise<Result<{ cleared: boolean }>>;
  updateSyntheticSpec(
    input: SyntheticSpecUpdateInput
  ): Promise<Result<ContractStatus>>;
  markSyntheticTicketDone(
    apiId: string,
    consumerId: string
  ): Promise<Result<ConsumerRecord>>;
  setSimulatedRole(role: SimulatedRole): Promise<Result<UserIdentity>>;
}
