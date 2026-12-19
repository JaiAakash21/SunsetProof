/**
 * SunsetProof — M1-08 Reusable Resolver Pipeline & Error Sanitization
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * Enforces the mandatory 7-step execution boundary for all nine resolvers:
 *   Incoming request
 *     -> Trusted identity extraction
 *     -> Runtime payload validation
 *     -> Server-side authorization delegation
 *     -> Source-level visibility delegation
 *     -> Governance service invocation
 *     -> Typed response or sanitized error
 */

import {
  ApplicationError,
  ApplicationErrorCode,
  ResolverOperation,
  ResolverResponse,
  ResolverResultMap
} from '@sunsetproof/contracts';
import {
  IdentityExtractionOptions,
  extractTrustedInvocationContext
} from './identity';
import {
  PayloadFor,
  ResolverGovernancePort,
  UNWIRED_GOVERNANCE_PORT
} from './dependencies';
import { isKnownValidationField, validateResolverPayload } from './validation';
import { RESOLVER_CONTRACTS } from './contracts';

export interface RawForgeResolverRequest {
  payload?: unknown;
  context?: unknown;
}

export interface ResolverPipelineDependencies {
  governance: ResolverGovernancePort;
  identityOptions?: IdentityExtractionOptions;
  now?: () => string;
}

const SAFE_GENERIC_MESSAGES: Readonly<Record<ApplicationErrorCode, string>> = {
  NOT_IMPLEMENTED: 'This operation is not yet implemented.',
  UNAUTHENTICATED:
    'Authenticated Atlassian principal, installation, and site context are required.',
  FORBIDDEN: 'You are not authorized to perform this operation.',
  VALIDATION_ERROR: 'Request payload failed validation.',
  NOT_FOUND: 'The requested resource was not found or is unavailable.',
  CONFLICT_REVISION:
    'The target record was modified concurrently. Refresh and retry with the latest revision.',
  SOURCE_UNAVAILABLE:
    'Required Jira or Confluence source context is unavailable or inaccessible.',
  CONFLUENCE_NOT_LINKED:
    'Confluence is not linked on this site or the governing specification is inaccessible.',
  RATE_LIMITED: 'Upstream Atlassian API rate limit reached. Please retry shortly.',
  UPSTREAM_ERROR: 'An upstream Atlassian API error occurred.',
  SEED_PARTIAL_FAILURE:
    'Synthetic demo seeding failed partially. Resume from recorded checkpoints or use manual setup.',
  INTERNAL_ERROR: 'An unexpected internal error occurred.'
};

const SAFE_AUTH_REASONS = new Set(['MISSING_PRINCIPAL', 'INVALID_CONTEXT', 'MISSING_INSTALLATION']);

function isKnownOperation(value: unknown): value is ResolverOperation {
  return typeof value === 'string' && Object.hasOwn(RESOLVER_CONTRACTS, value);
}

/**
 * Never return service-supplied prose: even a short innocent-looking
 * message can reveal a private source title, issue key, or upstream data.
 * Both detail keys AND values are allowlisted for the relevant error code.
 */
export function sanitizeApplicationError(
  error: ApplicationError,
  operation?: ResolverOperation
): ApplicationError {
  const knownCode = typeof error.code === 'string' &&
    Object.hasOwn(SAFE_GENERIC_MESSAGES, error.code);
  const code = knownCode ? error.code : 'INTERNAL_ERROR';
  const source = error.details;
  const trustedOperation = operation ?? (isKnownOperation(source?.['operation'])
    ? source['operation'] : undefined);
  const details: Record<string, string | number | boolean> = {};
  if (trustedOperation) details['operation'] = trustedOperation;

  if (code === 'VALIDATION_ERROR' && trustedOperation &&
      isKnownValidationField(trustedOperation, source?.['field'])) {
    details['field'] = source['field'];
  }
  const reason = source?.['reason'];
  if (code === 'UNAUTHENTICATED' && typeof reason === 'string' &&
      SAFE_AUTH_REASONS.has(reason)) {
    details['reason'] = reason;
  }
  const retryAfter = source?.['retryAfterSeconds'];
  if (code === 'RATE_LIMITED' && typeof retryAfter === 'number' &&
      Number.isSafeInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 3600) {
    details['retryAfterSeconds'] = retryAfter;
  }

  return {
    code,
    message: SAFE_GENERIC_MESSAGES[code],
    retryable: knownCode && error.retryable === true,
    ...(Object.keys(details).length ? { details } : {})
  };
}

function failureResponse<TData>(
  error: ApplicationError,
  requestId: string,
  timestamp: string,
  operation: ResolverOperation
): ResolverResponse<TData> {
  return {
    ok: false,
    error: sanitizeApplicationError(error, operation),
    meta: { requestId, timestamp }
  };
}

function successResponse<TData>(
  data: TData,
  requestId: string,
  timestamp: string
): ResolverResponse<TData> {
  return {
    ok: true,
    data,
    meta: { requestId, timestamp }
  };
}

/**
 * Executes a single resolver operation through the full security, validation,
 * authorization, source-visibility, and error-sanitization pipeline.
 */
export async function executeResolverPipeline<TOp extends ResolverOperation>(
  operation: TOp,
  rawRequest: RawForgeResolverRequest,
  deps: Partial<ResolverPipelineDependencies> = {}
): Promise<ResolverResponse<ResolverResultMap[TOp]>> {
  const governance = deps.governance ?? UNWIRED_GOVERNANCE_PORT;
  const now = deps.now ?? (() => new Date().toISOString());
  const timestamp = now();

  // 1. Trusted server-side identity extraction (never reads payload)
  const auth = extractTrustedInvocationContext(
    rawRequest.context,
    deps.identityOptions
  );

  if (!auth.authenticated) {
    return failureResponse(
      {
        code: 'UNAUTHENTICATED',
        message: SAFE_GENERIC_MESSAGES.UNAUTHENTICATED,
        retryable: false,
        details: { operation, reason: auth.reason }
      },
      auth.requestId,
      timestamp,
      operation
    );
  }

  // 2. Runtime payload validation (untrusted payload boundary)
  const validation = validateResolverPayload(operation, rawRequest.payload);
  if (!validation.valid) {
    return failureResponse(validation.error, auth.requestId, timestamp, operation);
  }
  const validatedPayload: PayloadFor<TOp> = validation.value;

  try {
    // 3. Server-side authorization delegation
    const authzDecision = await governance.authorizeOperation(
      auth,
      operation,
      validatedPayload
    );
    if (!authzDecision.allowed) {
      return failureResponse(authzDecision.error, auth.requestId, timestamp, operation);
    }

    // 4. Source-level Jira/Confluence visibility delegation
    const visibilityDecision = await governance.checkSourceVisibility(
      auth,
      operation,
      validatedPayload
    );
    if (!visibilityDecision.visible) {
      return failureResponse(visibilityDecision.error, auth.requestId, timestamp, operation);
    }

    // 5. Governance service invocation
    const execution = await governance.executeOperation(
      auth,
      authzDecision.effectiveRole,
      operation,
      validatedPayload
    );
    if (!execution.ok) {
      return failureResponse(execution.error, auth.requestId, timestamp, operation);
    }

    // 6. Typed success response
    return successResponse(execution.data, auth.requestId, timestamp);
  } catch {
    // Fail closed with sanitized error — never leak stack traces, keys, or secrets
    return failureResponse(
      {
        code: 'INTERNAL_ERROR',
        message: SAFE_GENERIC_MESSAGES.INTERNAL_ERROR,
        retryable: false,
        details: { operation }
      },
      auth.requestId,
      timestamp,
      operation
    );
  }
}
