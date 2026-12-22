/**
 * SunsetProof — Typed Forge Bridge Client
 *
 * Owner: Member 4 (Frontend)
 * Branch: feat/frontend
 *
 * Uses `@sunsetproof/contracts` directly so frontend and backend share one
 * authoritative contract definition. Never sends caller identity or role flags.
 */

import { invoke } from '@forge/bridge';
import {
  ResolverOperation,
  ResolverRequest,
  ResolverResponse,
  ResolverResultMap
} from '@sunsetproof/contracts';

export type PayloadFor<TOp extends ResolverOperation> = {
  [K in ResolverOperation]: Extract<ResolverRequest, {operation: K}>['payload']
}[TOp];

interface WrappedInvokeResponse<T> {
  body: T;
}

function isWrappedInvokeResponse<T>(
  value: unknown
): value is WrappedInvokeResponse<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'body' in value &&
    !('ok' in value)
  );
}

export async function invokeResolver<TOp extends ResolverOperation>(
  operation: TOp,
  payload: PayloadFor<TOp>
): Promise<ResolverResponse<ResolverResultMap[TOp]>> {
  try {
    const raw: unknown = await invoke<
      PayloadFor<TOp>,
      ResolverResponse<ResolverResultMap[TOp]>
    >(operation, payload);
    if (isWrappedInvokeResponse<ResolverResponse<ResolverResultMap[TOp]>>(raw)) {
      return raw.body;
    }
    return raw as ResolverResponse<ResolverResultMap[TOp]>;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Forge bridge invocation failed outside Atlassian host context.';
    return {
      ok: false,
      error: {
        code: 'UPSTREAM_ERROR',
        message,
        retryable: false
      },
      meta: {
        requestId: 'client-bridge-fallback',
        timestamp: new Date().toISOString()
      }
    };
  }
}
