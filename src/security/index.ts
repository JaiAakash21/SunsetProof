/**
 * SunsetProof — Server-Side Security & Authorization Boundary (Phase 0 Scaffold)
 *
 * Owner: Member 3 (Atlassian Integration and Governance)
 * Branch: feat/atlassian-governance
 *
 * SECURITY INVARIANTS:
 * 1. Never trust caller identity, accountId, or roles from client payloads.
 * 2. Unknown or missing principal identity MUST fail closed.
 * 3. Enforce source-level Jira & Confluence permissions via `api.asUser()`.
 * 4. Inaccessible specs or Jira issues must return redacted unavailable models
 *    without leaking hidden titles, summaries, assignees, or counts.
 * 5. Both Custom UI resolvers and MCP actions MUST share this boundary.
 */

import {
  ApiRegistry,
  ApplicationError,
  AtlassianAccountId,
  ConfluenceInaccessibleReason,
  ConfluencePageId,
  GovernanceRole,
  InstallationId,
  IsoUtcTimestamp,
  JiraUnavailableReason,
  LiveConfluenceSpec,
  LiveJiraIssue,
  RegisteredConsumer,
  RequestChannel,
  ResolverOperation,
  UserAuthorizationContext
} from '@sunsetproof/contracts';

export interface ForgeInvocationContextInput {
  accountId?: string;
  installationId?: string;
  siteId?: string;
  channel: RequestChannel;
  requestId: string;
}

/**
 * Resolves a server-side `UserAuthorizationContext` exclusively from trusted
 * Forge invocation context. Fails closed if principal or installation is absent.
 *
 * Note: Role resolution against Atlassian/KVS governance records will be
 * completed by Member 3 in `feat/atlassian-governance`.
 */
export function buildFailClosedAuthContext(
  context: ForgeInvocationContextInput
): UserAuthorizationContext {
  if (!context.accountId || context.accountId.trim().length === 0) {
    return {
      authenticated: false,
      reason: 'MISSING_PRINCIPAL',
      requestId: context.requestId
    };
  }
  if (!context.installationId || context.installationId.trim().length === 0) {
    return {
      authenticated: false,
      reason: 'MISSING_INSTALLATION',
      requestId: context.requestId
    };
  }
  if (!context.siteId || context.siteId.trim().length === 0) {
    return {
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId: context.requestId
    };
  }

  return {
    authenticated: true,
    accountId: context.accountId,
    installationId: context.installationId,
    siteId: context.siteId,
    role: 'READER',
    channel: context.channel,
    requestId: context.requestId
  };
}

export interface AuthorizationCheckRequest {
  auth: UserAuthorizationContext;
  operation: ResolverOperation;
  api?: ApiRegistry;
  consumer?: RegisteredConsumer;
  isSiteAdmin?: boolean;
}

export type AuthorizationDecision =
  | { allowed: true; effectiveRole: GovernanceRole }
  | { allowed: false; error: ApplicationError };

/**
 * Evaluates operation-level authorization rules.
 * Phase 0 scaffold enforces fail-closed authentication and documents role gates;
 * Member 3 will bind live Jira admin / maintainer checks in `feat/atlassian-governance`.
 */
export function checkOperationAuthorization(
  request: AuthorizationCheckRequest
): AuthorizationDecision {
  if (!request.auth.authenticated) {
    return {
      allowed: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authenticated Atlassian principal and installation context are required.',
        retryable: false,
        details: { reason: request.auth.reason }
      }
    };
  }

  const readOperations: readonly ResolverOperation[] = [
    'listApis',
    'getApiDetails',
    'getApiReadiness',
    'getAuditHistory'
  ];
  if (readOperations.includes(request.operation)) {
    return { allowed: true, effectiveRole: request.auth.role };
  }

  const isAdministrator =
    request.auth.role === 'ADMIN' || request.isSiteAdmin === true;
  const isApiManager =
    request.auth.role === 'API_OWNER' ||
    request.auth.role === 'API_MAINTAINER';
  const writeAllowed =
    isAdministrator ||
    (isApiManager &&
      (request.operation === 'registerConsumer' ||
        request.operation === 'submitEvidence' ||
        request.operation === 'acknowledgeDocChange')) ||
    (isApiManager && request.operation === 'registerApi');

  if (!writeAllowed) {
    return {
      allowed: false,
      error: {
        code: 'FORBIDDEN',
        message: `Principal is not authorized for '${request.operation}'.`,
        retryable: false
      }
    };
  }

  return { allowed: true, effectiveRole: request.auth.role };
}

export function createRedactedInaccessibleSpec(
  pageId: ConfluencePageId,
  reasonCode: ConfluenceInaccessibleReason,
  checkedAt: IsoUtcTimestamp
): LiveConfluenceSpec {
  return {
    availability: 'INACCESSIBLE',
    pageId,
    reasonCode,
    checkedAt
  };
}

export function createRedactedUnavailableIssue(
  issueKeyOrId: string,
  reasonCode: JiraUnavailableReason,
  checkedAt: IsoUtcTimestamp
): LiveJiraIssue {
  return {
    availability: 'UNAVAILABLE',
    issueKeyOrId,
    reasonCode,
    checkedAt
  };
}

export interface AuthorizationBoundaryService {
  resolveAuthContext(
    input: ForgeInvocationContextInput
  ): Promise<UserAuthorizationContext>;
  verifySiteAdmin(
    accountId: AtlassianAccountId,
    installationId: InstallationId
  ): Promise<boolean>;
}
