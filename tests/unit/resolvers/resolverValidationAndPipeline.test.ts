import { describe, expect, it, vi } from 'vitest';
import {
  CONTRACT_LIMITS,
  ResolverOperation,
  ResolverResultMap,
  GovernanceRole
} from '@sunsetproof/contracts';
import { createSunsetProofResolver } from '../../../src/resolvers';
import {
  AuthenticatedAuthContext,
  GovernanceExecutionResult,
  PayloadFor,
  ResolverGovernancePort
} from '../../../src/resolvers/dependencies';
import {
  executeResolverPipeline,
  sanitizeApplicationError
} from '../../../src/resolvers/pipeline';
import { validateResolverPayload } from '../../../src/resolvers/validation';

const TRUSTED_CONTEXT = {
  accountId: '712020:member1-test',
  installContext: 'ari:cloud:jira::site/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  cloudId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  jobId: 'corr-job-001',
  installation: {
    ari: {
      installationId: '11111111-1111-4111-8111-111111111111',
      toString: () => 'ari:cloud:ecosystem::installation/11111111-1111-4111-8111-111111111111'
    },
    contexts: [{ cloudId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }]
  }
};

const VALID_PAYLOADS: { [K in ResolverOperation]: unknown } = {
  listApis: { limit: 25, includeSynthetic: true },
  getApiDetails: { apiId: 'payments-v1-legacy' },
  registerApi: {
    apiId: 'payments-v1-legacy',
    name: 'Payments Core API v1',
    versionLabel: 'v1.4.2',
    specPageId: '9001001',
    sunsetDate: '2026-12-31',
    maintainerAccountIds: ['acct-maint-bob']
  },
  registerConsumer: {
    apiId: 'payments-v1-legacy',
    consumerId: 'mobile-banking',
    name: 'Mobile Banking',
    teamName: 'Consumer Mobile',
    criticality: 'MANDATORY',
    ownerAccountId: 'acct-dev-mobile',
    linkedIssueKey: 'PAY-101'
  },
  getApiReadiness: { apiId: 'payments-v1-legacy' },
  submitEvidence: {
    apiId: 'payments-v1-legacy',
    consumerId: 'mobile-banking',
    expectedConsumerRevision: 1,
    artifactType: 'PR_LINK',
    artifactUrl: 'https://github.com/org/repo/pull/42',
    outcome: 'PASSED',
    notes: 'Migrated endpoints verified in staging.'
  },
  acknowledgeDocChange: {
    apiId: 'payments-v1-legacy',
    consumerId: 'mobile-banking',
    expectedConsumerRevision: 2,
    acknowledgedDocHash: 'a'.repeat(64)
  },
  getAuditHistory: { apiId: 'payments-v1-legacy', limit: 50 },
  seedDemo: { confirmSyntheticSeed: true, projectKey: 'PAY', spaceKey: 'ARCH' }
};

describe('M1-07 Resolver Runtime Validation', () => {
  it('accepts valid payloads for all nine operations', () => {
    for (const op of Object.keys(VALID_PAYLOADS) as ResolverOperation[]) {
      const result = validateResolverPayload(op, VALID_PAYLOADS[op]);
      expect(result.valid).toBe(true);
    }
  });

  it('rejects client identity spoofing and role escalation keys in payloads', () => {
    const spoofedIdentity = validateResolverPayload('submitEvidence', {
      ...(VALID_PAYLOADS.submitEvidence as Record<string, unknown>),
      attesterAccountId: 'acct-spoofed-admin',
      accountId: 'acct-spoofed-admin'
    });
    expect(spoofedIdentity.valid).toBe(false);
    if (!spoofedIdentity.valid) {
      expect(spoofedIdentity.error.code).toBe('VALIDATION_ERROR');
    }

    const escalatedRole = validateResolverPayload('registerApi', {
      ...(VALID_PAYLOADS.registerApi as Record<string, unknown>),
      role: 'ADMIN',
      isSiteAdmin: true
    });
    expect(escalatedRole.valid).toBe(false);
    if (!escalatedRole.valid) {
      expect(escalatedRole.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('rejects invalid resolver payloads across bounded IDs, dates, hashes, and issue keys', () => {
    expect(
      validateResolverPayload('getApiDetails', { apiId: 'INVALID_UPPER' }).valid
    ).toBe(false);
    expect(
      validateResolverPayload('getApiDetails', 'not-an-object').valid
    ).toBe(false);
    expect(
      validateResolverPayload('registerApi', {
        ...(VALID_PAYLOADS.registerApi as Record<string, unknown>),
        sunsetDate: '2026-02-30'
      }).valid
    ).toBe(false);
    expect(
      validateResolverPayload('registerApi', {
        ...(VALID_PAYLOADS.registerApi as Record<string, unknown>),
        specPageId: '../etc/passwd'
      }).valid
    ).toBe(false);
    expect(
      validateResolverPayload('registerConsumer', {
        ...(VALID_PAYLOADS.registerConsumer as Record<string, unknown>),
        linkedIssueKey: 'invalid-key'
      }).valid
    ).toBe(false);
    expect(
      validateResolverPayload('acknowledgeDocChange', {
        ...(VALID_PAYLOADS.acknowledgeDocChange as Record<string, unknown>),
        acknowledgedDocHash: 'not-sha256'
      }).valid
    ).toBe(false);
  });

  it('rejects invalid pagination limits and cursors', () => {
    expect(validateResolverPayload('listApis', { limit: 0 }).valid).toBe(false);
    expect(
      validateResolverPayload('listApis', {
        limit: CONTRACT_LIMITS.MAX_PAGE_SIZE + 1
      }).valid
    ).toBe(false);
    expect(
      validateResolverPayload('getAuditHistory', {
        apiId: 'payments-v1-legacy',
        limit: CONTRACT_LIMITS.MAX_AUDIT_DISPLAY_LIMIT + 1
      }).valid
    ).toBe(false);
    expect(
      validateResolverPayload('listApis', { cursor: 'bad cursor\nline' }).valid
    ).toBe(false);
  });

  it('rejects non-HTTPS, oversized, or whitespace-containing artifact URLs', () => {
    const httpUrl = validateResolverPayload('submitEvidence', {
      ...(VALID_PAYLOADS.submitEvidence as Record<string, unknown>),
      artifactUrl: 'http://ci.example.com/run/1'
    });
    expect(httpUrl.valid).toBe(false);

    const jsUrl = validateResolverPayload('submitEvidence', {
      ...(VALID_PAYLOADS.submitEvidence as Record<string, unknown>),
      artifactUrl: 'javascript:alert(1)'
    });
    expect(jsUrl.valid).toBe(false);

    const oversized = validateResolverPayload('submitEvidence', {
      ...(VALID_PAYLOADS.submitEvidence as Record<string, unknown>),
      artifactUrl: `https://example.com/${'a'.repeat(CONTRACT_LIMITS.MAX_URL_LENGTH)}`
    });
    expect(oversized.valid).toBe(false);
  });

  it('rejects invalid expectedConsumerRevision values', () => {
    for (const badRevision of [0, -1, 1.5, Number.NaN, '1']) {
      const res = validateResolverPayload('submitEvidence', {
        ...(VALID_PAYLOADS.submitEvidence as Record<string, unknown>),
        expectedConsumerRevision: badRevision
      });
      expect(res.valid).toBe(false);
    }
  });

  it('rejects unconfirmed synthetic seeding or invalid project/space keys', () => {
    expect(
      validateResolverPayload('seedDemo', { confirmSyntheticSeed: false }).valid
    ).toBe(false);
    expect(validateResolverPayload('seedDemo', {}).valid).toBe(false);
    expect(
      validateResolverPayload('seedDemo', {
        confirmSyntheticSeed: true,
        projectKey: 'bad-key'
      }).valid
    ).toBe(false);
  });
});

describe('M1-08 Resolver Pipeline, Security Boundaries & Forge Definitions', () => {
  it('returns explicit NOT_IMPLEMENTED and never fabricates live success for all nine operations', async () => {
    const definitions = createSunsetProofResolver({
      identityOptions: { readAppContext: () => null, generateRequestId: () => 'server-corr-synthetic' },
      now: () => '2026-12-18T17:00:00.000Z'
    }).getDefinitions();

    for (const op of Object.keys(VALID_PAYLOADS) as ResolverOperation[]) {
      const response = (await definitions(
        {
          call: {
            functionKey: op,
            payload: VALID_PAYLOADS[op],
            jobId: 'corr-job-001'
          },
          context: { cloudId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }
        },
        {
          principal: { accountId: '712020:member1-test' },
          installContext: 'ari:cloud:jira::site/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          installation: TRUSTED_CONTEXT.installation
        }
      )) as { ok: boolean; error?: { code: string }; meta: { requestId: string } };

      expect(response.ok).toBe(false);
      expect(response.error?.code).toBe('NOT_IMPLEMENTED');
      expect(response.meta.requestId).toBe('server-corr-synthetic');
    }
  });

  it('fails closed as UNAUTHENTICATED when Forge backendRuntimePayload lacks principal', async () => {
    const definitions = createSunsetProofResolver({
      identityOptions: {
        readAppContext: () => null,
        generateRequestId: () => 'server-corr-unauth'
      }
    }).getDefinitions();

    const response = (await definitions(
      {
        call: { functionKey: 'getApiDetails', payload: { apiId: 'payments-v1-legacy' } },
        // Client tries to spoof accountId inside context and payload; @forge/resolver overwrites accountId from backendRuntimePayload
        context: { accountId: 'spoofed-client-acct', principal: { accountId: 'spoofed-nested-acct' }, cloudId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }
      },
      {
        installContext: 'ari:cloud:jira::site/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        installation: TRUSTED_CONTEXT.installation
      }
    )) as { ok: boolean; error?: { code: string }; meta: { requestId: string } };

    expect(response.ok).toBe(false);
    expect(response.error?.code).toBe('UNAUTHENTICATED');
    expect(response.meta.requestId).toBe('server-corr-unauth');
  });

  it('rejects forged frontend installation fields through real SDK definitions', async () => {
    const definitions = createSunsetProofResolver({
      identityOptions: { readAppContext: () => null, generateRequestId: () => 'server-corr-synthetic' }
    }).getDefinitions();
    const response = await definitions({
      call: { functionKey: 'listApis', payload: {}, jobId: 'untrusted-job' },
      context: {
        installation: TRUSTED_CONTEXT.installation,
        installContext: TRUSTED_CONTEXT.installContext,
        cloudId: TRUSTED_CONTEXT.cloudId
      }
    }, {
      principal: { accountId: TRUSTED_CONTEXT.accountId }
      // No backend installation: client installation values must be ignored.
    });
    expect(response).toMatchObject({
      ok: false,
      error: { code: 'UNAUTHENTICATED', details: { reason: 'MISSING_INSTALLATION' } },
      meta: { requestId: 'server-corr-synthetic' }
    });
  });

  it('rejects client-supplied payload requestId and generates server correlation ID', async () => {
    const response = await executeResolverPipeline(
      'getApiDetails',
      {
        payload: { apiId: 'payments-v1-legacy', requestId: 'spoofed-request' },
        context: TRUSTED_CONTEXT
      },
      {
        identityOptions: { readAppContext: () => null, generateRequestId: () => 'server-corr-synthetic' },
        now: () => '2026-12-18T17:00:00.000Z'
      }
    );

    expect(response.ok).toBe(false);
    expect(response.meta.requestId).toBe('server-corr-synthetic');
    expect(response.meta.timestamp).toBe('2026-12-18T17:00:00.000Z');
    if (!response.ok) expect(response.error.code).toBe('VALIDATION_ERROR');
  });

  it('MOCKED UNIT TEST: enforces authorization before visibility and execution (fail-closed)', async () => {
    const checkVisibility = vi.fn();
    const executeOp = vi.fn();
    const mockedPort: ResolverGovernancePort = {
      async authorizeOperation(auth: AuthenticatedAuthContext) {
        expect(auth.role).toBe('READER');
        return {
          allowed: false,
          error: {
            code: 'FORBIDDEN',
            message: 'Caller lacks API owner or administrator role.',
            retryable: false
          }
        };
      },
      checkSourceVisibility: checkVisibility,
      executeOperation: executeOp
    };

    const res = await executeResolverPipeline(
      'registerApi',
      { payload: VALID_PAYLOADS.registerApi, context: TRUSTED_CONTEXT },
      { governance: mockedPort, identityOptions: { readAppContext: () => null } }
    );

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('FORBIDDEN');
    }
    expect(checkVisibility).not.toHaveBeenCalled();
    expect(executeOp).not.toHaveBeenCalled();
  });

  it('MOCKED UNIT TEST: enforces source visibility before execution and returns generic unavailable error', async () => {
    const executeOp = vi.fn();
    const mockedPort: ResolverGovernancePort = {
      async authorizeOperation() {
        return { allowed: true, effectiveRole: 'API_OWNER' };
      },
      async checkSourceVisibility() {
        return {
          visible: false,
          error: {
            code: 'CONFLUENCE_NOT_LINKED',
            message: 'Private Confluence page 123: Secret Acquisition Roadmap',
            retryable: false,
            details: { reason: 'Secret Acquisition Roadmap' }
          }
        };
      },
      executeOperation: executeOp
    };

    const res = await executeResolverPipeline(
      'getApiReadiness',
      { payload: VALID_PAYLOADS.getApiReadiness, context: TRUSTED_CONTEXT },
      { governance: mockedPort, identityOptions: { readAppContext: () => null } }
    );

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('CONFLUENCE_NOT_LINKED');
      expect(JSON.stringify(res.error)).not.toContain('Secret Acquisition Roadmap');
      expect(JSON.stringify(res.error)).not.toContain('page 123');
    }
    expect(executeOp).not.toHaveBeenCalled();
  });

  it('sanitizes thrown internal exceptions and sensitive KVS keys or tokens from error responses', async () => {
    const leakyPort: ResolverGovernancePort = {
      async authorizeOperation() {
        return { allowed: true, effectiveRole: 'API_OWNER' };
      },
      async checkSourceVisibility() {
        return { visible: true };
      },
      async executeOperation(): Promise<never> {
        const syntheticBearer = ['Bearer', 'synthetic_token_0000000000'].join(' ');
        throw new Error(
          `KVS failed at inst:secret-id:api:payments-v1 ${syntheticBearer}`
        );
      }
    };

    const res = await executeResolverPipeline(
      'getApiDetails',
      { payload: VALID_PAYLOADS.getApiDetails, context: TRUSTED_CONTEXT },
      { governance: leakyPort, identityOptions: { readAppContext: () => null } }
    );

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('INTERNAL_ERROR');
      expect(res.error.message).not.toContain('inst:');
      expect(res.error.message).not.toContain('Bearer');
    }

    const syntheticAtlassianToken = ['ATATT3x', 'SYNTHETIC_TEST_0000000000'].join('');
    const sanitized = sanitizeApplicationError({
      code: 'UPSTREAM_ERROR',
      message: `Failed reading inst:tenant-1:api:foo with ${syntheticAtlassianToken}`,
      retryable: true,
      details: {
        operation: 'getApiDetails',
        internalKey: 'inst:tenant-1:api:foo',
        hiddenPageTitle: 'Secret Roadmap'
      }
    });
    expect(sanitized.message).not.toContain('inst:');
    expect(sanitized.message).not.toContain('ATATT3x');
    expect(sanitized.details).toEqual({ operation: 'getApiDetails' });
  });
  it('redacts ordinary private metadata in service prose and allowed detail keys', () => {
    const sanitized = sanitizeApplicationError({
      code: 'SOURCE_UNAVAILABLE',
      message: 'Private Jira SEC-199 and Confluence acquisition plan inaccessible',
      retryable: false,
      details: {
        operation: 'seedDemo',
        reason: 'Secret acquisition plan',
        field: 'SEC-199',
        retryAfterSeconds: 12345
      }
    }, 'getApiDetails');
    expect(sanitized).toEqual({
      code: 'SOURCE_UNAVAILABLE',
      message: 'Required Jira or Confluence source context is unavailable or inaccessible.',
      retryable: false,
      details: { operation: 'getApiDetails' }
    });
  });

  it('preserves controlled validation fields, rejects unexpected names, and bounds retry hints', () => {
    const invalid = sanitizeApplicationError({
      code: 'VALIDATION_ERROR', message: 'any input', retryable: false,
      details: { operation: 'listApis', field: 'limit' }
    }, 'listApis');
    expect(invalid.details).toEqual({ operation: 'listApis', field: 'limit' });
    const unexpected = sanitizeApplicationError({
      code: 'VALIDATION_ERROR', message: 'private-field-identifier', retryable: false,
      details: { operation: 'listApis', field: 'private-field-identifier' }
    }, 'listApis');
    expect(unexpected.details).toEqual({ operation: 'listApis' });
    expect(unexpected.message).not.toContain('private-field-identifier');
    for (const retryAfterSeconds of [0, -1, Infinity, 90000, '30']) {
      expect(sanitizeApplicationError({
        code: 'RATE_LIMITED', message: 'raw error', retryable: true,
        details: { retryAfterSeconds }
      }).details).toBeUndefined();
    }
    expect(sanitizeApplicationError({
      code: 'RATE_LIMITED', message: 'raw error', retryable: true,
      details: { retryAfterSeconds: 30 }
    }).details).toEqual({ retryAfterSeconds: 30 });
  });

  it('does not authorize or execute when the server-backed identity is inconsistent', async () => {
    const authorizeOperation = vi.fn();
    const checkSourceVisibility = vi.fn();
    const executeOperation = vi.fn();
    const response = await executeResolverPipeline('listApis', {
      payload: {},
      context: { ...TRUSTED_CONTEXT, cloudId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }
    }, {
      governance: { authorizeOperation, checkSourceVisibility, executeOperation },
      identityOptions: { readAppContext: () => null }
    });
    expect(response.ok).toBe(false);
    if (!response.ok) expect(response.error.code).toBe('UNAUTHENTICATED');
    expect(authorizeOperation).not.toHaveBeenCalled();
    expect(checkSourceVisibility).not.toHaveBeenCalled();
    expect(executeOperation).not.toHaveBeenCalled();
  });

  it('MOCKED UNIT TEST: a successful authorized read runs every stage in order', async () => {
    const order: string[] = [];
    const authorizeOperation = vi.fn(async () => {
      order.push('authorize');
      return { allowed: true as const, effectiveRole: 'READER' as const };
    });
    const checkSourceVisibility = vi.fn(async () => {
      order.push('visibility');
      return { visible: true as const };
    });
    const data = { items: [], pagination: { nextCursor: null, hasMore: false, returnedCount: 0 } };
    const executionSpy = vi.fn();
    const resultByOperation: Partial<ResolverResultMap> = { listApis: data };
    // The typed lookup keeps this synthetic port constrained to listApis.
    async function executeOperation<TOp extends ResolverOperation>(
      auth: AuthenticatedAuthContext, role: GovernanceRole,
      operation: TOp, payload: PayloadFor<TOp>
    ): Promise<GovernanceExecutionResult<ResolverResultMap[TOp]>> {
      const result = resultByOperation[operation];
      if (!result) throw new Error('Unexpected test operation');
      order.push('execute');
      executionSpy(auth, role, operation, payload);
      return { ok: true, data: result };
    }
    const response = await executeResolverPipeline('listApis', {
      payload: { limit: 20, includeSynthetic: true }, context: TRUSTED_CONTEXT
    }, {
      governance: { authorizeOperation, checkSourceVisibility, executeOperation },
      identityOptions: { readAppContext: () => null, generateRequestId: () => 'server-synthetic' },
      now: () => '2026-12-18T17:00:00.000Z'
    });
    expect(order).toEqual(['authorize', 'visibility', 'execute']);
    expect(response).toEqual({
      ok: true, data, meta: { requestId: 'server-synthetic', timestamp: '2026-12-18T17:00:00.000Z' }
    });
    expect(executionSpy).toHaveBeenCalledWith(expect.objectContaining({
      accountId: TRUSTED_CONTEXT.accountId,
      installationId: '11111111-1111-4111-8111-111111111111'
    }), 'READER', 'listApis', { limit: 20, includeSynthetic: true });
  });

});
