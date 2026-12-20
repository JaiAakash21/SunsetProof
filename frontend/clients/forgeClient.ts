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
import type { SunsetProofClient } from './types';

export interface ForgeResolverContract {
  key: string;
  purpose: string;
  access: 'Read' | 'Write';
}

export const FORGE_RESOLVER_CONTRACTS: ForgeResolverContract[] = [
  {
    key: 'sunsetproof:listApis',
    purpose: 'List tracked deprecated APIs with readiness summaries',
    access: 'Read',
  },
  {
    key: 'sunsetproof:getApiDetail',
    purpose: 'Load API blockers, Confluence contract status, and consumers',
    access: 'Read',
  },
  {
    key: 'sunsetproof:registerApi',
    purpose: 'Register a deprecated API, replacement, sunset date, and spec URL',
    access: 'Write',
  },
  {
    key: 'sunsetproof:registerConsumer',
    purpose: 'Register a downstream consumer with optional Jira ticket link',
    access: 'Write',
  },
  {
    key: 'sunsetproof:submitEvidence',
    purpose: 'Submit or re-attest contract-bound migration evidence',
    access: 'Write',
  },
  {
    key: 'sunsetproof:refreshLiveContext',
    purpose: 'Fetch live Jira REST v3 & Confluence REST v2 ADF context',
    access: 'Read',
  },
  {
    key: 'sunsetproof:acknowledgeDocumentChange',
    purpose: 'Acknowledge non-contract Confluence document updates',
    access: 'Write',
  },
  {
    key: 'sunsetproof:listAuditEvents',
    purpose: 'Read latest 100 append-only governance audit events',
    access: 'Read',
  },
  {
    key: 'sunsetproof:getCurrentIdentity',
    purpose: 'Return trusted Forge invocation identity and role',
    access: 'Read',
  },
  {
    key: 'sunsetproof:seedDemoData',
    purpose: 'Run idempotent Payment API v1 scenario provisioning on the tenant',
    access: 'Write',
  },
];

type ForgeBridgeModule = typeof import('@forge/bridge');

let bridgeModulePromise: Promise<ForgeBridgeModule> | null = null;

/**
 * Checks whether the Atlassian Forge Custom UI runtime bridge is injected
 * into this window (true inside Jira/Confluence Cloud or `forge tunnel`).
 */
export function isForgeHostAvailable(): boolean {
  const g = globalThis as { __bridge?: { callBridge?: unknown } };
  return typeof g.__bridge?.callBridge === 'function';
}

/**
 * Lazily imports `@forge/bridge` ONLY when running inside a real Forge host.
 * Importing `@forge/bridge` statically throws `BridgeAPIError` at module load
 * time outside Atlassian products because `getCallBridge()` executes on import.
 */
async function loadForgeBridge(): Promise<ForgeBridgeModule | null> {
  if (!isForgeHostAvailable()) {
    return null;
  }
  if (!bridgeModulePromise) {
    bridgeModulePromise = import('@forge/bridge');
  }
  return bridgeModulePromise;
}

/**
 * Attempts to confirm the active Forge context via `@forge/bridge`'s `view.getContext()`.
 * Returns `{ available: false }` safely when running outside Atlassian Cloud.
 */
export async function probeForgeContext(): Promise<{
  available: boolean;
  cloudId?: string;
  siteUrl?: string;
  moduleKey?: string;
}> {
  const bridge = await loadForgeBridge();
  if (!bridge) {
    return { available: false };
  }
  try {
    const ctx = await bridge.view.getContext();
    return {
      available: true,
      cloudId: ctx.cloudId,
      siteUrl: ctx.siteUrl,
      moduleKey: ctx.moduleKey,
    };
  } catch {
    return { available: false };
  }
}

async function callResolver<T>(
  resolverKey: string,
  payload?: Record<string, unknown>
): Promise<Result<T>> {
  const bridge = await loadForgeBridge();
  if (!bridge) {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: `Live Forge resolver "${resolverKey}" cannot run in this standalone browser preview because no Atlassian Forge host bridge is present.`,
      },
    };
  }

  try {
    const response = await bridge.invoke<Result<T>>(resolverKey, payload);
    if (
      response &&
      typeof response === 'object' &&
      'ok' in response &&
      typeof response.ok === 'boolean'
    ) {
      return response;
    }
    return {
      ok: false,
      error: {
        code: 'INTERNAL',
        message: `Resolver "${resolverKey}" returned an unexpected response shape (expected Result<T>).`,
      },
    };
  } catch (err) {
    const rawMsg =
      err instanceof Error
        ? err.message
        : `Live Forge resolver "${resolverKey}" could not be reached.`;

    const isMissingResolver =
      /not found|not implemented|no handler|unknown function/i.test(rawMsg);

    return {
      ok: false,
      error: {
        code: isMissingResolver ? 'NOT_IMPLEMENTED' : 'UNAVAILABLE',
        message: `Live Forge resolver "${resolverKey}" failed: ${rawMsg}`,
      },
    };
  }
}

/**
 * Production Atlassian Forge Custom UI client wired directly to `@forge/bridge`.
 * Automatically works inside an installed Jira/Confluence Forge app or `forge tunnel`.
 * Outside Forge, honestly reports NOT_IMPLEMENTED and never falls back to synthetic data.
 */
export class ForgeSunsetProofClient implements SunsetProofClient {
  public readonly mode = 'live' as const;

  public listApis(): Promise<Result<ApiSummary[]>> {
    return callResolver<ApiSummary[]>('sunsetproof:listApis');
  }

  public getApiDetail(apiId: string): Promise<Result<ApiDetail>> {
    return callResolver<ApiDetail>('sunsetproof:getApiDetail', { apiId });
  }

  public registerApi(input: RegisterApiInput): Promise<Result<ApiRecord>> {
    return callResolver<ApiRecord>(
      'sunsetproof:registerApi',
      input as unknown as Record<string, unknown>
    );
  }

  public registerConsumer(
    apiId: string,
    input: RegisterConsumerInput
  ): Promise<Result<ConsumerRecord>> {
    return callResolver<ConsumerRecord>('sunsetproof:registerConsumer', {
      apiId,
      ...input,
    });
  }

  public submitEvidence(
    input: SubmitEvidenceInput
  ): Promise<Result<EvidenceRecord>> {
    return callResolver<EvidenceRecord>(
      'sunsetproof:submitEvidence',
      input as unknown as Record<string, unknown>
    );
  }

  public refreshLiveContext(apiId: string): Promise<Result<ApiDetail>> {
    return callResolver<ApiDetail>('sunsetproof:refreshLiveContext', { apiId });
  }

  public acknowledgeDocumentChange(
    apiId: string
  ): Promise<Result<ContractStatus>> {
    return callResolver<ContractStatus>(
      'sunsetproof:acknowledgeDocumentChange',
      { apiId }
    );
  }

  public listAuditEvents(apiId?: string): Promise<Result<AuditEvent[]>> {
    return callResolver<AuditEvent[]>('sunsetproof:listAuditEvents', { apiId });
  }

  public getCurrentIdentity(): Promise<Result<UserIdentity>> {
    return callResolver<UserIdentity>('sunsetproof:getCurrentIdentity');
  }

  public seedDemoData(): Promise<Result<DemoActionSummary>> {
    return callResolver<DemoActionSummary>('sunsetproof:seedDemoData');
  }

  public async clearAllData(): Promise<Result<{ cleared: boolean }>> {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message:
          'Bulk deletion is disabled in Live Forge mode to protect governance records.',
      },
    };
  }

  public async updateSyntheticSpec(
    _input: SyntheticSpecUpdateInput
  ): Promise<Result<ContractStatus>> {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message:
          'Synthetic specification editing is available only in Synthetic preview mode. In Live Forge mode, edit the Confluence page directly and click Refresh live context.',
      },
    };
  }

  public async markSyntheticTicketDone(
    _apiId: string,
    _consumerId: string
  ): Promise<Result<ConsumerRecord>> {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message:
          'Synthetic ticket updates are available only in Synthetic preview mode. In Live Forge mode, update the Jira issue directly.',
      },
    };
  }

  public async setSimulatedRole(
    _role: SimulatedRole
  ): Promise<Result<UserIdentity>> {
    return {
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message:
          'Role simulation is unavailable in Live Forge mode. Access control is enforced strictly using your trusted Forge invocation identity.',
      },
    };
  }
}
