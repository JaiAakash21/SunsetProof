/**
 * SunsetProof — Member 3 Governance & Source Visibility Integration Ports
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * Defines clean dependency interfaces for Member 3 (`src/services/`,
 * `src/security/`) so resolver execution enforces the complete boundary
 * without duplicating Jira, Confluence, KVS, or authorization implementations.
 *
 * When Member 3 services are not yet wired, `UNWIRED_GOVERNANCE_PORT` fails
 * closed with explicit `NOT_IMPLEMENTED` responses.
 */

import {
  AcknowledgeDocChangePayload,
  ApplicationError,
  GetApiDetailsPayload,
  GetApiReadinessPayload,
  GetAuditHistoryPayload,
  GovernanceRole,
  ListApisPayload,
  RegisterApiPayload,
  RegisterConsumerPayload,
  ResolverOperation,
  ResolverResultMap,
  SeedDemoPayload,
  SubmitEvidencePayload,
  UserAuthorizationContext
} from '@sunsetproof/contracts';

export type AuthenticatedAuthContext = Extract<
  UserAuthorizationContext,
  { authenticated: true }
>;

export interface ResolverPayloadMap {
  listApis: ListApisPayload;
  getApiDetails: GetApiDetailsPayload;
  registerApi: RegisterApiPayload;
  registerConsumer: RegisterConsumerPayload;
  getApiReadiness: GetApiReadinessPayload;
  submitEvidence: SubmitEvidencePayload;
  acknowledgeDocChange: AcknowledgeDocChangePayload;
  getAuditHistory: GetAuditHistoryPayload;
  seedDemo: SeedDemoPayload;
}

export type PayloadFor<TOp extends ResolverOperation> = ResolverPayloadMap[TOp];

export type OperationAuthorizationResult =
  | { allowed: true; effectiveRole: GovernanceRole }
  | { allowed: false; error: ApplicationError };

export type SourceVisibilityResult =
  | { visible: true }
  | { visible: false; error: ApplicationError };

export type GovernanceExecutionResult<TData> =
  | { ok: true; data: TData }
  | { ok: false; error: ApplicationError };

export interface ResolverGovernancePort {
  /**
   * Verifies server-side role/ownership authorization for `operation`.
   * Must NEVER trust client payloads or default to admin/owner privileges.
   */
  authorizeOperation<TOp extends ResolverOperation>(
    auth: AuthenticatedAuthContext,
    operation: TOp,
    payload: PayloadFor<TOp>
  ): Promise<OperationAuthorizationResult>;

  /**
   * Verifies live user-level Jira/Confluence source visibility (`api.asUser()`)
   * for required governing specs and linked issues before returning details or
   * performing governed mutations.
   */
  checkSourceVisibility<TOp extends ResolverOperation>(
    auth: AuthenticatedAuthContext,
    operation: TOp,
    payload: PayloadFor<TOp>
  ): Promise<SourceVisibilityResult>;

  /**
   * Executes the governed operation using Member 3 services + Member 2 engine.
   * listApis must enforce visibility per returned item and omit hidden counts;
   * a single operation-level visibility decision is not a substitute.
   * All success models, including seed checkpoints/embedded failures and
   * audit data, must contain only authorized resource context and controlled
   * messages. The pipeline sanitizes top-level ApplicationError responses;
   * it cannot independently validate the visibility of service result data.
   */
  executeOperation<TOp extends ResolverOperation>(
    auth: AuthenticatedAuthContext,
    effectiveRole: GovernanceRole,
    operation: TOp,
    payload: PayloadFor<TOp>
  ): Promise<GovernanceExecutionResult<ResolverResultMap[TOp]>>;
}

/**
 * Default fail-closed adapter used until Member 3 wires real authorization,
 * source visibility, and governance services on `develop`.
 */
export const UNWIRED_GOVERNANCE_PORT: ResolverGovernancePort = {
  async authorizeOperation(_auth, operation) {
    return {
      allowed: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `Resolver '${operation}' is awaiting Member 3 server-side authorization integration.`,
        retryable: false,
        details: { operation }
      }
    };
  },

  async checkSourceVisibility(_auth, operation) {
    return {
      visible: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `Resolver '${operation}' is awaiting Member 3 source-visibility integration.`,
        retryable: false,
        details: { operation }
      }
    };
  },

  async executeOperation(_auth, _effectiveRole, operation) {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `Resolver '${operation}' is scaffolded and awaiting Member 3 governance service integration.`,
        retryable: false,
        details: { operation }
      }
    };
  }
};
