import { describe, expect, it } from 'vitest';
import {
  ConflictRevisionError,
  createConfluenceSpecReader,
  createJiraIssueTransport,
  createOnlyRevision,
  nextResumableSeedSteps,
  requestWithRetry,
  RevisionedGovernanceStore,
  buildSyntheticPaymentSeedCheckpoints
} from '../../src/services';
import { checkOperationAuthorization } from '../../src/security';

class MemoryCreateOnlyStore implements RevisionedGovernanceStore {
  private readonly values = new Map<string, unknown>();

  async read<T>(key: string): Promise<T | undefined> {
    return this.values.get(key) as T | undefined;
  }

  async createOnly<T>(key: string, value: T): Promise<boolean> {
    if (this.values.has(key)) {
      return false;
    }
    this.values.set(key, value);
    return true;
  }

  async listPrefix<T>(prefix: string): Promise<readonly T[]> {
    return [...this.values.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => value as T);
  }
}

describe('Atlassian integration governance', () => {
  it('handles Jira enhanced pagination and individual issue reads', async () => {
    let searchCalls = 0;
    const transport = createJiraIssueTransport(async (product, url) => {
      expect(product).toBe('jira');
      if (url.includes('/search/jql')) {
        searchCalls += 1;
        return new Response(
          JSON.stringify({
            issues: [
              {
                id: '10001',
                key: 'PAY-1',
                self: 'https://example.atlassian.net/rest/api/3/issues/10001',
                fields: {
                  summary: 'Payment migration',
                  status: { name: 'Done', statusCategory: { key: 'done' } },
                  assignee: { accountId: 'owner-1', active: true },
                  updated: '2026-12-19T00:00:00.000Z'
                }
              }
            ],
            nextPageToken: 'next-token',
            isLast: false
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          id: '10001',
          key: 'PAY-1',
          self: 'https://example.atlassian.net/rest/api/3/issues/10001',
          fields: {
            summary: 'Payment migration',
            status: { name: 'Done', statusCategory: { key: 'done' } },
            assignee: { accountId: 'owner-1', active: true },
            updated: '2026-12-19T00:00:00.000Z'
          }
        }),
        { status: 200 }
      );
    });

    const first = await transport.search('project = PAY', { limit: 1 });
    expect(searchCalls).toBe(1);
    expect(first.nextCursor).toBe('next-token');
    expect(first.complete).toBe(false);
    expect((await transport.fetchIssue('PAY-1')).availability).toBe('AVAILABLE');
  });

  it('redacts inaccessible and missing Jira issues', async () => {
    const transport = createJiraIssueTransport(async (_product, url) => {
      return new Response(null, { status: url.includes('missing') ? 404 : 403 });
    });
    expect((await transport.fetchIssue('missing')).availability).toBe('UNAVAILABLE');
    expect((await transport.fetchIssue('forbidden')).availability).toBe('UNAVAILABLE');
  });

  it('returns redacted inaccessible Confluence pages', async () => {
    const reader = createConfluenceSpecReader(
      async () => new Response(null, { status: 404 }),
      {
        computeSpecFingerprint: () => {
          throw new Error('not called');
        }
      }
    );
    const result = await reader.fetchSpecPage('123');
    expect(result.availability).toBe('INACCESSIBLE');
  });

  it('redacts rate-limited Confluence pages', async () => {
    const reader = createConfluenceSpecReader(
      async () => new Response(null, { status: 429 }),
      {
        computeSpecFingerprint: () => {
          throw new Error('not called');
        }
      }
    );
    const result = await reader.fetchSpecPage('123');
    expect(result.availability).toBe('INACCESSIBLE');
    if (result.availability === 'INACCESSIBLE') {
      expect(result.reasonCode).toBe('RATE_LIMITED');
    }
  });

  it('retries 429 responses with bounded attempts', async () => {
    let calls = 0;
    const response = await requestWithRetry(
      async () => {
        calls += 1;
        return new Response(null, {
          status: calls < 3 ? 429 : 200,
          headers: { 'Retry-After': '0' }
        });
      },
      { attempts: 3, baseDelayMs: 1 }
    );
    expect(response.ok).toBe(true);
    expect(calls).toBe(3);
  });

  it('allows only one same-base concurrent revision write', async () => {
    const store = new MemoryCreateOnlyStore();
    const writes = await Promise.allSettled([
      createOnlyRevision(store, {
        key: 'api:payment:revision:2',
        expectedRevision: 1,
        revision: 2,
        value: { revision: 2, name: 'first' }
      }),
      createOnlyRevision(store, {
        key: 'api:payment:revision:2',
        expectedRevision: 1,
        revision: 2,
        value: { revision: 2, name: 'second' }
      })
    ]);
    expect(writes.filter((write) => write.status === 'fulfilled')).toHaveLength(1);
  });

  it('rejects stale revisions instead of silently overwriting', async () => {
    const store = new MemoryCreateOnlyStore();
    await store.createOnly('api:payment', { revision: 3 });
    await expect(
      createOnlyRevision(store, {
        key: 'api:payment',
        expectedRevision: 2,
        revision: 3,
        value: { revision: 3 }
      })
    ).rejects.toBeInstanceOf(ConflictRevisionError);
  });

  it('returns only resumable failed or pending seed checkpoints', () => {
    expect(
      nextResumableSeedSteps([
        { stepKey: 'page', status: 'VERIFIED' },
        { stepKey: 'issue', status: 'FAILED', externalId: 'PAY-1' },
        { stepKey: 'api', status: 'PENDING' }
      ]).map((step) => step.stepKey)
    ).toEqual(['issue', 'api']);
  });

  it('builds resumable synthetic Payment API seed coverage', () => {
    const checkpoints = buildSyntheticPaymentSeedCheckpoints();
    expect(checkpoints).toHaveLength(10);
    expect(
      checkpoints
        .filter((checkpoint) => checkpoint.resourceType === 'CONSUMER')
        .map((checkpoint) => checkpoint.deterministicKey)
    ).toEqual([
      'synthetic:payments:v1:consumer:mobile-banking',
      'synthetic:payments:v1:consumer:customer-portal',
      'synthetic:payments:v1:consumer:merchant-dashboard',
      'synthetic:payments:v1:consumer:reporting-service',
      'synthetic:payments:v1:consumer:legacy-automation'
    ]);
  });

  it('rejects unauthorized governance writes', () => {
    const decision = checkOperationAuthorization({
      auth: {
        authenticated: true,
        accountId: 'acct-reader',
        installationId: 'inst-1',
        siteId: 'site-1',
        role: 'READER',
        channel: 'CUSTOM_UI',
        requestId: 'request-1'
      },
      operation: 'registerApi'
    });
    expect(decision.allowed).toBe(false);
  });
});
