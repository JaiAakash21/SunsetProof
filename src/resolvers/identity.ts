/**
 * SunsetProof — M1-06 Trusted Forge Invocation Identity Extraction
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * SECURITY INVARIANTS:
 * 1. Derives caller identity exclusively from documented server-side Forge
 *    context (`@forge/resolver` `req.context` populated from `backendRuntimePayload`
 *    and `@forge/api` `getAppContext()`).
 * 2. NEVER reads `accountId`, `installationId`, `siteId`, `role`, or `requestId`
 *    from `req.payload`.
 * 3. Unknown, missing, or malformed principal / installation / site context
 *    ALWAYS fails closed (`authenticated: false`).
 * 4. NEVER grants `ADMIN` or `API_OWNER` privileges by default and NEVER infers
 *    admin rights from app installation alone; defaults strictly to `'READER'`.
 */

import { getAppContext, type AppContext } from '@forge/api';
import { randomUUID } from 'node:crypto';
import {
  RequestChannel,
  UserAuthorizationContext
} from '@sunsetproof/contracts';

const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z0-9:._/-]{1,256}$/;
const SAFE_ACCOUNT_ID_PATTERN = /^[A-Za-z0-9:._-]{1,128}$/;
const SITE_ARI_PREFIX = 'ari:cloud:';

export interface IdentityExtractionOptions {
  channel?: RequestChannel;
  readAppContext?: () => AppContext | null;
  generateRequestId?: () => string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readSafeString(
  value: unknown,
  pattern: RegExp = SAFE_IDENTIFIER_PATTERN
): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed !== value || trimmed.includes('..')) {
    return null;
  }
  if (!pattern.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function readAriIdentifier(
  value: unknown,
  preferredProperty?: 'installationId'
): string | null {
  if (typeof value === 'string') {
    return readSafeString(value);
  }
  if (!isPlainRecord(value)) {
    return null;
  }
  if (preferredProperty && typeof value[preferredProperty] === 'string') {
    const extracted = readSafeString(value[preferredProperty]);
    if (extracted) {
      return extracted;
    }
  }
  const toStringFn = value['toString'];
  if (typeof toStringFn === 'function') {
    const stringified = String(toStringFn.call(value));
    if (stringified !== '[object Object]') {
      return readSafeString(stringified);
    }
  }
  return null;
}

function extractSiteCloudIdFromAri(installContextAri: string): string | null {
  if (!installContextAri.startsWith(SITE_ARI_PREFIX)) {
    return null;
  }
  const marker = '::site/';
  const idx = installContextAri.indexOf(marker);
  if (idx === -1) {
    return null;
  }
  const suffix = installContextAri.slice(idx + marker.length);
  return readSafeString(suffix);
}

function extractSiteIdFromContexts(contexts: unknown): string | null {
  if (!Array.isArray(contexts) || contexts.length === 0) {
    return null;
  }
  for (const item of contexts) {
    if (!isPlainRecord(item)) {
      continue;
    }
    const cloudId = readSafeString(item['cloudId']);
    if (cloudId) {
      return cloudId;
    }
    const workspaceId = readSafeString(item['workspaceId']);
    if (workspaceId) {
      return workspaceId;
    }
  }
  return null;
}

export function defaultReadForgeAppContext(): AppContext | null {
  try {
    return getAppContext();
  } catch {
    return null;
  }
}

/**
 * Extracts a fail-closed `UserAuthorizationContext` strictly from server-side
 * Forge invocation context. Never inspects `req.payload`.
 */
export function extractTrustedInvocationContext(
  rawContext: unknown,
  options: IdentityExtractionOptions = {}
): UserAuthorizationContext {
  const channel: RequestChannel = options.channel ?? 'CUSTOM_UI';
  const readAppContext = options.readAppContext ?? defaultReadForgeAppContext;
  const generateRequestId = options.generateRequestId ?? randomUUID;

  const appContext = readAppContext();
  const contextRecord = isPlainRecord(rawContext) ? rawContext : null;

  const requestId =
    readSafeString(appContext?.invocationId) ??
    readSafeString(contextRecord?.['jobId']) ??
    generateRequestId();

  if (!contextRecord) {
    return {
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId
    };
  }

  // 1. Account ID: injected by @forge/resolver from backendRuntimePayload.principal.accountId.
  //    Support nested principal.accountId only if top-level accountId is absent.
  const nestedPrincipal = isPlainRecord(contextRecord['principal'])
    ? contextRecord['principal']
    : null;
  const hasRawAccountId = 'accountId' in contextRecord && contextRecord['accountId'] !== undefined;
  const accountId =
    readSafeString(contextRecord['accountId'], SAFE_ACCOUNT_ID_PATTERN) ??
    (!hasRawAccountId
      ? readSafeString(nestedPrincipal?.['accountId'], SAFE_ACCOUNT_ID_PATTERN)
      : null);

  if (!accountId) {
    return {
      authenticated: false,
      reason: 'MISSING_PRINCIPAL',
      requestId
    };
  }

  // 2. Installation ID: server-derived from AppContext.installationAri or req.context.installation.ari.
  const contextInstallation = isPlainRecord(contextRecord['installation'])
    ? contextRecord['installation']
    : null;
  const installationId =
    readAriIdentifier(appContext?.installationAri, 'installationId') ??
    readAriIdentifier(contextInstallation?.['ari'], 'installationId');

  if (!installationId) {
    return {
      authenticated: false,
      reason: 'MISSING_INSTALLATION',
      requestId
    };
  }

  // 3. Site ID: resolved from server installation contexts / installContext ARI / cloudId.
  const appSiteId = extractSiteIdFromContexts(appContext?.installation?.contexts);
  const ctxInstallationSiteId = extractSiteIdFromContexts(
    contextInstallation?.['contexts']
  );

  const rawInstallContext = contextRecord['installContext'];
  const validInstallContextString =
    rawInstallContext === undefined ? null : readSafeString(rawInstallContext);
  if (rawInstallContext !== undefined && !validInstallContextString) {
    return {
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId
    };
  }
  const installContextSiteId = validInstallContextString
    ? extractSiteCloudIdFromAri(validInstallContextString) ??
      validInstallContextString
    : null;

  const rawCloudId = contextRecord['cloudId'];
  const validCloudId =
    rawCloudId === undefined ? null : readSafeString(rawCloudId);
  if (rawCloudId !== undefined && !validCloudId) {
    return {
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId
    };
  }

  // Reject inconsistent site claims if both installContext site ARI and cloudId are present.
  if (
    installContextSiteId &&
    validCloudId &&
    validInstallContextString?.includes('::site/') &&
    installContextSiteId !== validCloudId
  ) {
    return {
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId
    };
  }

  const siteId =
    appSiteId ?? ctxInstallationSiteId ?? installContextSiteId ?? validCloudId;

  if (!siteId) {
    return {
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId
    };
  }

  return {
    authenticated: true,
    accountId,
    installationId,
    siteId,
    role: 'READER',
    channel,
    requestId
  };
}
