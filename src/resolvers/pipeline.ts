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
import { validateResolverPayload } from './validation';

export interface RawForgeResolverRequest {
  payload?: unknown;
  context?: unknown;
}

export interface ResolverPipelineDependencies {
  governance: ResolverGovernancePort;
  identityOptions?: IdentityExtractionOptions;
  now?: () => string;
}

const SENSITIVE_TEXT_PATTERNS: readonly RegExp[] = [
  /inst:[^\s"']+/gi,
  /ATATT3x[A-Za-z0-9_=-]{10,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /ghp_[A-Za-z0-9]{10,}/g,
  /\bat\s+[^\s]+\s+\([^)]+\)/g
];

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

function sanitizeMessageText(
  code: ApplicationErrorCode,
  rawMessage: string
): string {
  const trimmed = rawMessage.trim();
  if (trimmed.length === 0 || trimmed.length > 300 || trimmed.includes('\n')) {
    return SAFE_GENERIC_MESSAGES[code];
  }
  for (const pattern of SENSITIVE_TEXT_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(trimmed)) {
      return SAFE_GENERIC_MESSAGES[code];
    }
  }
  return trimmed;
}

function sanitizeErrorDetails(
  details: Readonly<Record<string, string | number | boolean>> | undefined
): Readonly<Record<string, string | number | boolean>> | undefined {
  if (!details) {
    return undefined;
  }
  const safeKeys = new Set(['operation', 'field', 'reason', 'retryAfterSeconds']);
  const cleaned: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(details)) {
    if (!safeKeys.has(key)) {
      continue;
    }
    if (
      typeof value === 'string' &&
      (value.length > 120 ||
        SENSITIVE_TEXT_PATTERNS.some((p) => {
          p.lastIndex = 0;
          return p.test(value);
        }))
    ) {
      continue;
    }
    cleaned[key] = value;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

/**
 * Strips stack traces, KVS key structures, tokens, and unexpected metadata
 * from errors before returning them across the Forge bridge boundary.
 */
export function sanitizeApplicationError(
  error: ApplicationError
): ApplicationError {
  const sanitizedDetails = sanitizeErrorDetails(error.details);
  return {
    code: error.code,
    message: sanitizeMessageText(error.code, error.message),
    retryable: Boolean(error.retryable),
    ...(sanitizedDetails ? { details: sanitizedDetails } : {})
  };
}

function failureResponse<TData>(
  error: ApplicationError,
  requestId: string,
  timestamp: string
): ResolverResponse<TData> {
  return {
    ok: false,
    error: sanitizeApplicationError(error),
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
      timestamp
    );
  }

  // 2. Runtime payload validation (untusted payload boundary)
  const validation = validateResolverPayload(operation, rawRequest.payload);
  if (!validation.valid) {
    return failureResponse(validation.error, auth.requestId, timestamp);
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
      return failureResponse(authzDecision.error, auth.requestId, timestamp);
    }

    // 4. Source-level Jira/Confluence visibility delegation
    const visibilityDecision = await governance.checkSourceVisibility(
      auth,
      operation,
      validatedPayload
    );
    if (!visibilityDecision.visible) {
      return failureResponse(visibilityDecision.error, auth.requestId, timestamp);
    }

    // 5. Governance service invocation
    const execution = await governance.executeOperation(
      auth,
      authzDecision.effectiveRole,
      operation,
      validatedPayload
    );
    if (!execution.ok) {
      return failureResponse(execution.error, auth.requestId, timestamp);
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
      timestamp
    );
  }
}
