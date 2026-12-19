/**
 * SunsetProof — trusted Forge invocation identity (Custom UI).
 *
 * The locked @forge/resolver SDK replaces accountId, installation and
 * installContext with backendRuntimePayload values. The rest of the incoming
 * context is not an authority (for example cloudId, principal, role, jobId).
 * Cross-check cloudId when present, but never use it to establish a site.
 * getAppContext() supplies independent server-side installation metadata.
 */
import { getAppContext, type AppContext } from '@forge/api';
import { randomUUID } from 'node:crypto';
import {
  RequestChannel,
  UserAuthorizationContext
} from '@sunsetproof/contracts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCOUNT_ID_PATTERN = /^[A-Za-z0-9:._-]{1,128}$/;
const INSTALLATION_PREFIX = 'ari:cloud:ecosystem::installation/';
const SITE_ARI_PATTERN = /^ari:cloud:(?:jira|confluence)::site\/([^/]+)$/;
const INVOCATION_ID_PATTERN = /^[A-Za-z0-9:._-]{1,256}$/;

export interface IdentityExtractionOptions {
  channel?: RequestChannel;
  readAppContext?: () => AppContext | null;
  generateRequestId?: () => string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readSafeString(value: unknown, pattern: RegExp): string | null {
  return typeof value === 'string' && value === value.trim() &&
    !value.includes('..') && pattern.test(value) ? value : null;
}

function normalizeUuid(value: unknown): string | null {
  return typeof value === 'string' && value.length === 36 && UUID_PATTERN.test(value)
    ? value.toLowerCase()
    : null;
}

function parseInstallation(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return normalizeUuid(value.startsWith(INSTALLATION_PREFIX)
    ? value.slice(INSTALLATION_PREFIX.length) : value);
}

function parseSiteAri(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return normalizeUuid(SITE_ARI_PATTERN.exec(value)?.[1]);
}

// SDK ARI objects may have a toString method; serialized backend objects
// may only carry installationId. Validate both representations if available.
function readInstallationId(value: unknown): string | null {
  if (typeof value === 'string') return parseInstallation(value);
  if (!isRecord(value)) return null;
  const property = value['installationId'];
  const fromProperty = property === undefined ? null : parseInstallation(property);
  if (property !== undefined && !fromProperty) return null;

  const method = value['toString'];
  if (typeof method === 'function' && method !== Object.prototype.toString) {
    const fromAri = parseInstallation(method.call(value));
    if (!fromAri || (fromProperty && fromProperty !== fromAri)) return null;
    return fromAri;
  }
  return fromProperty;
}

/** Use only installation contexts carrying a valid cloud ID, not workspace IDs. */
function appendSiteContexts(value: unknown, candidates: Set<string>): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  for (const item of value) {
    if (!isRecord(item)) return false;
    const cloudId = item['cloudId'];
    if (cloudId === undefined) {
      // A context without a cloud ID cannot establish a Jira/Confluence site.
      continue;
    }
    const siteId = normalizeUuid(cloudId);
    if (!siteId) return false;
    candidates.add(siteId);
  }
  return true;
}

export function defaultReadForgeAppContext(): AppContext | null {
  try {
    return getAppContext();
  } catch {
    return null;
  }
}

/**
 * Consumes only server-populated resolver context. Missing or conflicting
 * installation/site identifiers fail closed, and identities are canonical UUIDs
 * irrespective of whether the runtime represents them as a full ARI or UUID.
 * No nested principal fallback: the SDK deliberately overwrites accountId.
 */
export function extractTrustedInvocationContext(
  rawContext: unknown,
  options: IdentityExtractionOptions = {}
): UserAuthorizationContext {
  const channel = options.channel ?? 'CUSTOM_UI';
  const readAppContext = options.readAppContext ?? defaultReadForgeAppContext;
  const generateRequestId = options.generateRequestId ?? randomUUID;

  let appContext: AppContext | null = null;
  try {
    appContext = readAppContext();
  } catch {
    // The server-injected resolver installation/installation context can
    // still establish identity if AppContext is unavailable.
  }
  const requestId = readSafeString(appContext?.invocationId, INVOCATION_ID_PATTERN)
    ?? generateRequestId();
  const fail = (
    reason: Extract<UserAuthorizationContext, { authenticated: false }>['reason']
  ): UserAuthorizationContext => ({ authenticated: false, reason, requestId });

  if (!isRecord(rawContext)) return fail('INVALID_CONTEXT');

  const accountId = readSafeString(rawContext['accountId'], ACCOUNT_ID_PATTERN);
  if (!accountId) return fail('MISSING_PRINCIPAL');

  try {
    const installationCandidates = new Set<string>();
    const siteCandidates = new Set<string>();
    const appendInstallation = (value: unknown): boolean => {
      if (value === undefined) return true;
      const installationId = readInstallationId(value);
      if (!installationId) return false;
      installationCandidates.add(installationId);
      return true;
    };
    const appendInstallationRecord = (value: unknown): boolean => {
      if (value === undefined) return true;
      return isRecord(value) && value['ari'] !== undefined &&
        appendInstallation(value['ari']) &&
        appendSiteContexts(value['contexts'], siteCandidates);
    };

    if (!appendInstallation(appContext?.installationAri) ||
        !appendInstallationRecord(appContext?.installation) ||
        !appendInstallationRecord(rawContext['installation'])) {
      return fail('INVALID_CONTEXT');
    }

    if (installationCandidates.size === 0) return fail('MISSING_INSTALLATION');
    if (installationCandidates.size !== 1) return fail('INVALID_CONTEXT');

    // installContext is overwritten by @forge/resolver from the backend
    // runtime payload. Only the supported site's exact ARI format is valid.
    const installContext = rawContext['installContext'];
    if (installContext !== undefined) {
      const siteId = parseSiteAri(installContext);
      if (!siteId) return fail('INVALID_CONTEXT');
      siteCandidates.add(siteId);
    }
    if (siteCandidates.size !== 1) return fail('INVALID_CONTEXT');

    const installationId = [...installationCandidates][0];
    const siteId = [...siteCandidates][0];
    if (!installationId || !siteId) return fail('INVALID_CONTEXT');

    // Client-side cloudId is only a consistency check, never a fallback.
    const rawCloudId = rawContext['cloudId'];
    if (rawCloudId !== undefined && normalizeUuid(rawCloudId) !== siteId) {
      return fail('INVALID_CONTEXT');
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
  } catch {
    // Malformed ARI objects must not throw across the resolver boundary.
    return fail('INVALID_CONTEXT');
  }
}
