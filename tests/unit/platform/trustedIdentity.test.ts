import { describe, expect, it } from 'vitest';
import type { AppContext } from '@forge/api';
import { extractTrustedInvocationContext } from '../../../src/resolvers/identity';

function createMockAppContext(overrides: Partial<AppContext> = {}): AppContext {
  return {
    appAri: {
      appId: 'c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35',
      toString: () =>
        'ari:cloud:ecosystem::app/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35'
    },
    appVersion: '2.0.0',
    environmentAri: {
      environmentId: 'env-dev',
      toString: () => 'ari:cloud:ecosystem::environment/env-dev'
    },
    environmentType: 'DEVELOPMENT',
    invocationId: 'inv-server-corr-123',
    invocationRemainingTimeInMillis: () => 25000,
    installationAri: {
      installationId: 'inst-server-001',
      toString: () => 'ari:cloud:ecosystem::installation/inst-server-001'
    },
    moduleKey: 'sunsetproof-global-page',
    installation: {
      ari: {
        installationId: 'inst-server-001',
        toString: () => 'ari:cloud:ecosystem::installation/inst-server-001'
      },
      contexts: [
        {
          cloudId: 'site-cloud-abc',
          toString: () => 'ari:cloud:jira::site/site-cloud-abc'
        }
      ]
    },
    ...overrides
  };
}

describe('M1-06 Trusted Forge Invocation Identity', () => {
  it('extracts valid trusted identity from server AppContext and req.context', () => {
    const auth = extractTrustedInvocationContext(
      {
        accountId: '712020:alice-acct',
        installContext: 'ari:cloud:jira::site/site-cloud-abc',
        cloudId: 'site-cloud-abc',
        jobId: 'job-fallback-1'
      },
      {
        readAppContext: () => createMockAppContext(),
        generateRequestId: () => 'generated-uuid-unused'
      }
    );

    expect(auth).toEqual({
      authenticated: true,
      accountId: '712020:alice-acct',
      installationId: 'inst-server-001',
      siteId: 'site-cloud-abc',
      role: 'READER',
      channel: 'CUSTOM_UI',
      requestId: 'inv-server-corr-123'
    });
  });

  it('extracts installationId and siteId from @forge/resolver runtime context when AppContext is absent', () => {
    const auth = extractTrustedInvocationContext(
      {
        accountId: '712020:bob-acct',
        installContext: 'ari:cloud:jira::site/site-xyz-789',
        jobId: 'job-corr-999',
        installation: {
          ari: {
            installationId: 'inst-ctx-002',
            toString: () => 'ari:cloud:ecosystem::installation/inst-ctx-002'
          },
          contexts: [{ cloudId: 'site-xyz-789' }]
        }
      },
      {
        readAppContext: () => null,
        generateRequestId: () => 'generated-uuid-unused'
      }
    );

    expect(auth).toEqual({
      authenticated: true,
      accountId: '712020:bob-acct',
      installationId: 'inst-ctx-002',
      siteId: 'site-xyz-789',
      role: 'READER',
      channel: 'CUSTOM_UI',
      requestId: 'job-corr-999'
    });
  });

  it('generates server-side requestId when invocationId and jobId are absent', () => {
    const auth = extractTrustedInvocationContext(
      {
        accountId: '712020:alice-acct',
        installation: {
          ari: 'ari:cloud:ecosystem::installation/inst-003',
          contexts: [{ cloudId: 'site-003' }]
        }
      },
      {
        readAppContext: () => null,
        generateRequestId: () => 'server-uuid-generated-42'
      }
    );

    expect(auth.authenticated).toBe(true);
    if (auth.authenticated) {
      expect(auth.requestId).toBe('server-uuid-generated-42');
    }
  });

  it('fails closed on missing principal accountId', () => {
    const auth = extractTrustedInvocationContext(
      {
        installContext: 'ari:cloud:jira::site/site-cloud-abc',
        installation: { ari: { installationId: 'inst-001' }, contexts: [] }
      },
      {
        readAppContext: () => createMockAppContext(),
        generateRequestId: () => 'req-missing-principal'
      }
    );

    expect(auth).toEqual({
      authenticated: false,
      reason: 'MISSING_PRINCIPAL',
      requestId: 'inv-server-corr-123'
    });
  });

  it('fails closed on missing installation identity without inferring from installContext', () => {
    const auth = extractTrustedInvocationContext(
      {
        accountId: '712020:alice-acct',
        installContext: 'ari:cloud:jira::site/site-cloud-abc',
        cloudId: 'site-cloud-abc'
      },
      {
        readAppContext: () => null,
        generateRequestId: () => 'req-missing-inst'
      }
    );

    expect(auth).toEqual({
      authenticated: false,
      reason: 'MISSING_INSTALLATION',
      requestId: 'req-missing-inst'
    });
  });

  it('fails closed on malformed or non-object invocation context', () => {
    const nonObject = extractTrustedInvocationContext('bad-context', {
      readAppContext: () => null,
      generateRequestId: () => 'req-bad-1'
    });
    expect(nonObject).toEqual({
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId: 'req-bad-1'
    });

    const whitespaceAccount = extractTrustedInvocationContext(
      {
        accountId: '   bad account   ',
        installation: { ari: { installationId: 'inst-1' }, contexts: [{ cloudId: 'site-1' }] }
      },
      {
        readAppContext: () => null,
        generateRequestId: () => 'req-bad-2'
      }
    );
    expect(whitespaceAccount).toEqual({
      authenticated: false,
      reason: 'MISSING_PRINCIPAL',
      requestId: 'req-bad-2'
    });

    const mismatchedSite = extractTrustedInvocationContext(
      {
        accountId: '712020:alice-acct',
        installContext: 'ari:cloud:jira::site/site-real',
        cloudId: 'site-spoofed',
        installation: { ari: { installationId: 'inst-1' }, contexts: [{ cloudId: 'site-real' }] }
      },
      {
        readAppContext: () => null,
        generateRequestId: () => 'req-mismatch'
      }
    );
    expect(mismatchedSite).toEqual({
      authenticated: false,
      reason: 'INVALID_CONTEXT',
      requestId: 'req-mismatch'
    });
  });

  it('never grants ADMIN or API_OWNER privileges by default even if context carries role hints', () => {
    const auth = extractTrustedInvocationContext(
      {
        accountId: '712020:regular-user',
        role: 'ADMIN',
        isAdmin: true,
        isSiteAdmin: true,
        installation: {
          ari: { installationId: 'inst-001' },
          contexts: [{ cloudId: 'site-001' }]
        }
      },
      {
        readAppContext: () => null,
        generateRequestId: () => 'req-role-test'
      }
    );

    expect(auth.authenticated).toBe(true);
    if (auth.authenticated) {
      expect(auth.role).toBe('READER');
    }
  });
});
