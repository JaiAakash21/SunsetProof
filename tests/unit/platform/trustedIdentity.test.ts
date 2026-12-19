import { describe, expect, it } from 'vitest';
import type { AppContext } from '@forge/api';
import { extractTrustedInvocationContext } from '../../../src/resolvers/identity';

// Synthetic test-only identifiers: no installation or account is real.
const INSTALL = '11111111-1111-4111-8111-111111111111';
const OTHER_INSTALL = '22222222-2222-4222-8222-222222222222';
const SITE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_SITE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const siteAri = (id: string) => `ari:cloud:jira::site/${id}`;
const installationAri = (id: string) => ({
  installationId: id,
  toString: () => `ari:cloud:ecosystem::installation/${id}`
});

function createMockAppContext(overrides: Partial<AppContext> = {}): AppContext {
  return {
    appAri: {
      appId: '33333333-3333-4333-8333-333333333333',
      toString: () => 'ari:cloud:ecosystem::app/33333333-3333-4333-8333-333333333333'
    },
    appVersion: '2.0.0',
    environmentAri: {
      environmentId: 'env-synthetic',
      toString: () => 'ari:cloud:ecosystem::environment/env-synthetic'
    },
    environmentType: 'DEVELOPMENT',
    invocationId: 'inv-server-synthetic',
    invocationRemainingTimeInMillis: () => 25000,
    installationAri: installationAri(INSTALL),
    moduleKey: 'sunsetproof-global-page',
    installation: {
      ari: installationAri(INSTALL),
      contexts: [{ cloudId: SITE, toString: () => siteAri(SITE) }]
    },
    ...overrides
  };
}

const CONTEXT = {
  accountId: '712020:synthetic-account',
  installContext: siteAri(SITE),
  installation: {
    ari: installationAri(INSTALL),
    contexts: [{ cloudId: SITE }]
  },
  cloudId: SITE,
  jobId: 'untrusted-job'
};
const withAppContext = {
  readAppContext: () => createMockAppContext(),
  generateRequestId: () => 'server-generated'
};
const withoutAppContext = {
  readAppContext: () => null,
  generateRequestId: () => 'server-generated'
};

describe('M1-06 Trusted Forge Invocation Identity (synthetic mocks)', () => {
  it('extracts canonical identity from consistent AppContext and resolver context', () => {
    expect(extractTrustedInvocationContext(CONTEXT, withAppContext)).toEqual({
      authenticated: true,
      accountId: CONTEXT.accountId,
      installationId: INSTALL,
      siteId: SITE,
      role: 'READER',
      channel: 'CUSTOM_UI',
      requestId: 'inv-server-synthetic'
    });
  });

  it('normalizes UUID and full ARI representations without splitting tenant keys', () => {
    const auth = extractTrustedInvocationContext({
      ...CONTEXT,
      installation: {
        ari: `ari:cloud:ecosystem::installation/${INSTALL.toUpperCase()}`,
        contexts: [{ cloudId: SITE.toUpperCase() }]
      },
      installContext: siteAri(SITE.toUpperCase()),
      cloudId: SITE.toUpperCase()
    }, withoutAppContext);
    expect(auth).toMatchObject({
      authenticated: true,
      installationId: INSTALL,
      siteId: SITE,
      requestId: 'server-generated'
    });
  });

  it('uses a server-generated ID instead of untrusted jobId and requestId', () => {
    const auth = extractTrustedInvocationContext({
      ...CONTEXT, jobId: 'client-job', requestId: 'client-request'
    }, withoutAppContext);
    expect(auth.requestId).toBe('server-generated');
    expect(auth.authenticated).toBe(true);
  });

  it('can use backend-injected installContext when installation contexts are absent', () => {
    const auth = extractTrustedInvocationContext({
      accountId: CONTEXT.accountId,
      installation: { ari: installationAri(INSTALL), contexts: [] },
      installContext: siteAri(SITE)
    }, withoutAppContext);
    expect(auth).toMatchObject({ authenticated: true, siteId: SITE, installationId: INSTALL });
  });

  it('fails closed on missing principal, even when nested/client principal is supplied', () => {
    expect(extractTrustedInvocationContext({
      ...CONTEXT, accountId: undefined,
      principal: { accountId: 'spoofed-client-account' }
    }, withAppContext)).toEqual({
      authenticated: false, reason: 'MISSING_PRINCIPAL', requestId: 'inv-server-synthetic'
    });
  });

  it('fails closed on missing installation identity', () => {
    expect(extractTrustedInvocationContext({
      accountId: CONTEXT.accountId, installContext: siteAri(SITE), cloudId: SITE
    }, withoutAppContext)).toMatchObject({
      authenticated: false, reason: 'MISSING_INSTALLATION'
    });
  });

  it('rejects malformed account, installation, site and non-object context', () => {
    for (const context of [
      'not-an-object',
      { ...CONTEXT, accountId: ' bad account ' },
      { ...CONTEXT, installation: { ari: 'not-an-installation', contexts: [{ cloudId: SITE }] } },
      { ...CONTEXT, installContext: 'not-a-site-ari' },
      { ...CONTEXT, installContext: 'ari:cloud:jira::issue/123' },
      { ...CONTEXT, cloudId: SITE + '\n' },
      { ...CONTEXT, installation: { ari: installationAri(INSTALL), contexts: [{ cloudId: 'bad-site' }] } }
    ]) {
      expect(extractTrustedInvocationContext(context, withoutAppContext).authenticated).toBe(false);
    }
  });

  it('rejects conflicting installation IDs between AppContext and runtime', () => {
    expect(extractTrustedInvocationContext({
      ...CONTEXT, installation: { ...CONTEXT.installation, ari: installationAri(OTHER_INSTALL) }
    }, withAppContext)).toMatchObject({ authenticated: false, reason: 'INVALID_CONTEXT' });
  });

  it('rejects conflicting installation fields inside AppContext and ARI objects', () => {
    const conflicting = createMockAppContext({
      installation: { ari: installationAri(OTHER_INSTALL), contexts: [] }
    });
    expect(extractTrustedInvocationContext(CONTEXT, {
      readAppContext: () => conflicting
    })).toMatchObject({ authenticated: false, reason: 'INVALID_CONTEXT' });
    expect(extractTrustedInvocationContext({
      ...CONTEXT,
      installation: {
        ...CONTEXT.installation,
        ari: { installationId: INSTALL, toString: () => `ari:cloud:ecosystem::installation/${OTHER_INSTALL}` }
      }
    }, withoutAppContext)).toMatchObject({ authenticated: false, reason: 'INVALID_CONTEXT' });
  });

  it('rejects all conflicting site sources, including multiple installation contexts', () => {
    for (const context of [
      { ...CONTEXT, cloudId: OTHER_SITE },
      { ...CONTEXT, cloudId: OTHER_SITE, installContext: siteAri(OTHER_SITE) },
      { ...CONTEXT, installation: { ...CONTEXT.installation, contexts: [{ cloudId: OTHER_SITE }] } },
      { ...CONTEXT, installation: { ...CONTEXT.installation, contexts: [{ cloudId: SITE }, { cloudId: OTHER_SITE }] } }
    ]) {
      expect(extractTrustedInvocationContext(context, withAppContext)).toMatchObject({
        authenticated: false, reason: 'INVALID_CONTEXT'
      });
    }
  });

  it('does not establish a site from the frontend cloudId or a Bitbucket workspace', () => {
    expect(extractTrustedInvocationContext({
      accountId: CONTEXT.accountId, cloudId: SITE,
      installation: { ari: installationAri(INSTALL), contexts: [{ workspaceId: SITE }] }
    }, withoutAppContext)).toMatchObject({ authenticated: false, reason: 'INVALID_CONTEXT' });
  });

  it('never grants admin or owner by default', () => {
    expect(extractTrustedInvocationContext({
      ...CONTEXT, role: 'ADMIN', isAdmin: true, isSiteAdmin: true
    }, withAppContext)).toMatchObject({ authenticated: true, role: 'READER' });
  });

  it('fails closed when a malformed runtime ARI method throws', () => {
    const auth = extractTrustedInvocationContext({
      ...CONTEXT, installation: {
        ari: { installationId: INSTALL, toString: () => { throw new Error('bad ARI'); } },
        contexts: [{ cloudId: SITE }]
      }
    }, withoutAppContext);
    expect(auth).toMatchObject({ authenticated: false, reason: 'INVALID_CONTEXT' });
  });
});
