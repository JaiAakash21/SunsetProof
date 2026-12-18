/**
 * SunsetProof — Independent Rovo MCP Action Contracts (Phase 0 Scaffold)
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * BONUS CAPABILITY INVARIANTS (Architecture v1.2):
 * 1. Core SunsetProof functionality MUST NOT depend on MCP or Rovo availability.
 * 2. All MCP tools are strictly read-only (`actionVerb: GET`).
 * 3. MCP actions invoke the exact same server-side authorization boundary
 *    (`api.asUser()`) and pure readiness engine as the Custom UI resolvers.
 * 4. Do not claim MCP integration until an authenticated end-to-end spike passes.
 */

import {
  BoundedId,
  GetAuditHistoryData,
  ReadinessBlocker,
  ReadinessResult,
  ResolverResponse
} from '@sunsetproof/contracts';

export type McpToolName =
  | 'getApiReadiness'
  | 'listRetirementBlockers'
  | 'checkEvidenceFreshness'
  | 'getAuditHistory';

export interface McpGetApiReadinessInput {
  apiId: BoundedId;
}

export interface McpListRetirementBlockersInput {
  apiId: BoundedId;
}

export interface McpListRetirementBlockersData {
  apiId: BoundedId;
  state: ReadinessResult['state'];
  evaluatedAt: ReadinessResult['evaluatedAt'];
  blockers: readonly ReadinessBlocker[];
  safetyDisclaimer: string;
}

export interface McpCheckEvidenceFreshnessInput {
  apiId: BoundedId;
  consumerId?: BoundedId;
}

export interface McpCheckEvidenceFreshnessData {
  apiId: BoundedId;
  evaluatedAt: ReadinessResult['evaluatedAt'];
  specContractHash: ReadinessResult['specContractHash'];
  consumers: ReadinessResult['consumerEvaluations'];
}

export interface McpGetAuditHistoryInput {
  apiId: BoundedId;
  limit?: number;
}

export interface McpActionHandlers {
  getApiReadiness(
    input: McpGetApiReadinessInput
  ): Promise<ResolverResponse<ReadinessResult>>;
  listRetirementBlockers(
    input: McpListRetirementBlockersInput
  ): Promise<ResolverResponse<McpListRetirementBlockersData>>;
  checkEvidenceFreshness(
    input: McpCheckEvidenceFreshnessInput
  ): Promise<ResolverResponse<McpCheckEvidenceFreshnessData>>;
  getAuditHistory(
    input: McpGetAuditHistoryInput
  ): Promise<ResolverResponse<GetAuditHistoryData>>;
}

export const mcpScaffoldHandlers: McpActionHandlers = {
  async getApiReadiness(input) {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `MCP action 'getApiReadiness' for '${input.apiId}' awaits authenticated MCP spike.`,
        retryable: false
      },
      meta: {
        requestId: 'mcp-scaffold',
        timestamp: new Date().toISOString()
      }
    };
  },
  async listRetirementBlockers(input) {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `MCP action 'listRetirementBlockers' for '${input.apiId}' awaits authenticated MCP spike.`,
        retryable: false
      },
      meta: {
        requestId: 'mcp-scaffold',
        timestamp: new Date().toISOString()
      }
    };
  },
  async checkEvidenceFreshness(input) {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `MCP action 'checkEvidenceFreshness' for '${input.apiId}' awaits authenticated MCP spike.`,
        retryable: false
      },
      meta: {
        requestId: 'mcp-scaffold',
        timestamp: new Date().toISOString()
      }
    };
  },
  async getAuditHistory(input) {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `MCP action 'getAuditHistory' for '${input.apiId}' awaits authenticated MCP spike.`,
        retryable: false
      },
      meta: {
        requestId: 'mcp-scaffold',
        timestamp: new Date().toISOString()
      }
    };
  }
};
