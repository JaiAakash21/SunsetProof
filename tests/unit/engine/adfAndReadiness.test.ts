import { describe, expect, it } from 'vitest';

import {
  FINGERPRINT_ALGORITHM_VERSION,
  TelemetryAttestation
} from '@sunsetproof/contracts';
import {
  computeAdfFingerprints,
  evaluateApiReadiness,
  normalizeAdf,
  normalizeAdfDocument
} from '../../../src/engine';
import {
  buildAllGreenReadinessInput,
  HASH_CONTRACT_V1
} from '../../fixtures/engine/paymentApiFixtures';

describe('ADF normalization and fingerprinting', () => {
  const adf = {
    version: 1,
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Endpoints & Breaking Changes' }]
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'POST /v1/payments' },
          {
            type: 'text',
            text: 'contract',
            marks: [
              { type: 'code' },
              {
                type: 'link',
                attrs: { href: 'https://example.com/api/payments' }
              }
            ]
          }
        ]
      },
      {
        type: 'codeBlock',
        attrs: { language: 'json' },
        content: [{ type: 'text', text: '{"limit":25,"enabled":true}' }]
      },
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableHeader',
                content: [{ type: 'text', text: 'Status' }]
              },
              {
                type: 'tableHeader',
                content: [{ type: 'text', text: 'Count' }]
              }
            ]
          },
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableCell',
                content: [{ type: 'text', text: 'Done' }]
              },
              {
                type: 'tableCell',
                content: [{ type: 'text', text: '25' }]
              }
            ]
          }
        ]
      }
    ]
  };

  it('normalizes ADF deterministically and preserves paths, code, links, numbers and headings', () => {
    const first = normalizeAdf(adf);
    const second = normalizeAdf(adf);

    expect(first).toBe(second);
    expect(first).toContain('h2:Endpoints & Breaking Changes');
    expect(first).toContain('POST /v1/payments');
    expect(first).toContain('codeBlock[json]');
    expect(first).toContain('25');
    expect(first).toContain('[link=https://example.com/api/payments]');
    expect(first).toContain('table:[');
  });

  it('detects contractual sections and fingerprints them separately from the full document', () => {
    const one = computeAdfFingerprints(adf, '2026-12-18T12:00:00.000Z');
    const changedNumber = {
      ...adf,
      content: adf.content.map((node) =>
        node.type === 'codeBlock'
          ? {
              ...node,
              content: [{ type: 'text', text: '{"limit":26,"enabled":true}' }]
            }
          : node
      )
    };
    const two = computeAdfFingerprints(
      changedNumber,
      '2026-12-18T12:00:00.000Z'
    );

    expect(one.supported).toBe(true);
    expect(one.normalizedDocument.usedFullBodyFallback).toBe(false);
    expect(one.normalizedDocument.matchedContractSections).toContain(
      'Endpoints & Breaking Changes'
    );
    expect(one.fingerprint.contractHash).not.toBe(
      two.fingerprint.contractHash
    );
    expect(one.fingerprint.fullDocumentHash).not.toBe(
      two.fingerprint.fullDocumentHash
    );
  });

  it('changes only the full-document fingerprint for non-contract ADF text', () => {
    const original = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Endpoints & Breaking Changes' }]
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'POST /v1/payments' }]
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Implementation Notes' }]
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Editorial note one' }]
        }
      ]
    };
    const changedEditorial = {
      type: 'doc',
      content: [
        original.content[0],
        original.content[1],
        original.content[2],
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Editorial note two' }]
        }
      ]
    };

    const before = computeAdfFingerprints(
      original,
      '2026-12-18T12:00:00.000Z'
    );
    const after = computeAdfFingerprints(
      changedEditorial,
      '2026-12-18T12:00:00.000Z'
    );

    expect(before.fingerprint.contractHash).toBe(
      after.fingerprint.contractHash
    );
    expect(before.fingerprint.fullDocumentHash).not.toBe(
      after.fingerprint.fullDocumentHash
    );
  });

  it('uses no-contract full-body fallback and reports parser limitations', () => {
    const body = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 3 },
          content: [{ type: 'text', text: 'Implementation Notes' }]
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Internal formatting only.' }]
        }
      ]
    };
    const result = normalizeAdfDocument(body);

    expect(result.usedFullBodyFallback).toBe(true);
    expect(result.contractText).toBe(result.normalizedText);
  });

  it('blocks unsupported and malformed ADF inputs conservatively', () => {
    expect(normalizeAdf(null)).toBe('');
    expect(normalizeAdfDocument({ type: 'paragraph', content: [] }).usedFullBodyFallback).toBe(true);

    const malformed = normalizeAdfDocument({
      type: 'doc',
      content: [{ type: 'mysteryNode', attrs: { x: 1 } }]
    });
    expect(malformed.parserLimitations.join(' ')).toContain(
      'Unsupported ADF node'
    );
  });
});

describe('deterministic readiness rules', () => {
  it('is stable on UTC sunset date and UTC status boundaries', () => {
    const onSunset = buildAllGreenReadinessInput();
    onSunset.api.sunsetDate = '2026-12-18';
    expect(evaluateApiReadiness(onSunset).state).toBe('REGISTRY_COMPLETE');

    const breached = buildAllGreenReadinessInput();
    breached.api.sunsetDate = '2026-12-17';
    const breachedResult = evaluateApiReadiness(breached);
    expect(breachedResult.blockers.map((blocker) => blocker.code)).toContain(
      'SUNSET_DATE_BREACHED'
    );
    expect(breachedResult.state).toBe('BLOCKED');

    const invalidTimestamp = buildAllGreenReadinessInput();
    invalidTimestamp.evaluatedAt = 'not-a-timestamp';
    const invalidResult = evaluateApiReadiness(invalidTimestamp);
    expect(invalidResult.state).toBe('BLOCKED');
    expect(invalidResult.completenessStatus).toBe('INCOMPLETE_DATA');
  });

  it('handles 30/31-day sunset boundaries and invalid calendar dates', () => {
    const atThirty = buildAllGreenReadinessInput();
    atThirty.evaluatedAt = '2026-12-18T12:00:00.000Z';
    atThirty.api.sunsetDate = '2027-01-17';
    expect(
      evaluateApiReadiness(atThirty).warnings
        .map((warning) => warning.code)
    ).toContain('APPROACHING_SUNSET_DATE');

    const withinThirty = buildAllGreenReadinessInput();
    withinThirty.api.sunsetDate = '2027-01-15';
    expect(
      evaluateApiReadiness(withinThirty).warnings
        .map((warning) => warning.code)
    ).toContain('APPROACHING_SUNSET_DATE');

    const atThirtyOne = buildAllGreenReadinessInput();
    atThirtyOne.api.sunsetDate = '2027-01-18';
    expect(
      evaluateApiReadiness(atThirtyOne).warnings
        .map((warning) => warning.code)
    ).not.toContain('APPROACHING_SUNSET_DATE');

    const invalid = buildAllGreenReadinessInput();
    invalid.api.sunsetDate = '2026-02-30';
    const invalidResult = evaluateApiReadiness(invalid);
    expect(invalidResult.state).toBe('BLOCKED');
    expect(invalidResult.blockers.map((blocker) => blocker.code)).toContain(
      'CONTEXT_UNAVAILABLE'
    );
  });

  it('blocks non-done Jira status categories and ignores advisory consumer readiness blockers', () => {
    for (const statusCategory of ['new', 'indeterminate', 'undefined'] as const) {
      const input = buildAllGreenReadinessInput();
      input.issuesByConsumerId = {
        ...input.issuesByConsumerId,
        'mobile-banking': {
          availability: 'AVAILABLE',
          issueId: '10001',
          issueKey: 'PAY-101',
          summary: '[Synthetic] Migrate Mobile Banking',
          statusName: statusCategory,
          statusCategory,
          assigneeAccountId: 'acct-dev-mobile',
          assigneeActive: true,
          updatedAt: '2026-12-16T10:00:00.000Z',
          webUrl: 'https://example-synthetic.atlassian.net/browse/PAY-101'
        }
      };
      expect(evaluateApiReadiness(input).state).toBe('BLOCKED');
      expect(
        evaluateApiReadiness(input).blockers.map((blocker) => blocker.code)
      ).toContain('TICKET_NOT_DONE');
    }

    const advisory = buildAllGreenReadinessInput();
    advisory.consumers = advisory.consumers.map((consumer) =>
      consumer.consumerId === 'mobile-banking'
        ? { ...consumer, criticality: 'ADVISORY' }
        : consumer
    );
    advisory.latestEvidenceByConsumerId = {
      ...advisory.latestEvidenceByConsumerId,
      'mobile-banking': null
    };
    const result = evaluateApiReadiness(advisory);
    expect(result.state).toBe('REGISTRY_COMPLETE');
  });

  it('rejects future or invalid evidence attestation timestamps', () => {
    const future = buildAllGreenReadinessInput();
    future.latestEvidenceByConsumerId = {
      ...future.latestEvidenceByConsumerId,
      'mobile-banking': {
        ...future.latestEvidenceByConsumerId['mobile-banking']!,
        attestedAt: '2027-01-01T12:00:00.000Z'
      }
    };
    expect(
      evaluateApiReadiness(future).blockers
        .map((blocker) => blocker.code)
    ).toContain('STALE_EVIDENCE_VERSION');
  });

  it('requires acknowledgment for non-contract document changes', () => {
    const input = buildAllGreenReadinessInput();
    input.spec = {
      availability: 'AVAILABLE',
      pageId: '9001001',
      spaceId: 'ARCH',
      title: 'Payments Core API v1 Retirement Contract [SYNTHETIC]',
      versionNumber: 5,
      updatedAt: '2026-12-18T11:30:00.000Z',
      webUrl:
        'https://example-synthetic.atlassian.net/wiki/spaces/ARCH/pages/9001001',
      fingerprint: {
        algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
        contractHash: '1111111111111111111111111111111111111111111111111111111111111111',
        fullDocumentHash:
          '5555555555555555555555555555555555555555555555555555555555555555',
        matchedContractSections: [],
        usedFullBodyFallback: false,
        parserLimitations: [],
        computedAt: '2026-12-18T12:00:00.000Z'
      },
      parserWarnings: []
    };
    input.consumers = input.consumers.map((consumer) => ({
      ...consumer,
      acknowledgedDocHash: null
    }));

    const blocked = evaluateApiReadiness(input);
    expect(blocked.state).toBe('BLOCKED');
    expect(blocked.warnings.map((warning) => warning.code)).toContain(
      'NON_CONTRACT_DOCUMENT_CHANGE'
    );

    input.consumers = input.consumers.map((consumer) => ({
      ...consumer,
      acknowledgedDocHash:
        '5555555555555555555555555555555555555555555555555555555555555555'
    }));
    const acknowledged = evaluateApiReadiness(input);
    expect(acknowledged.state).toBe('REGISTRY_COMPLETE');
  });

  it('fails closed for missing owners and inactive owners', () => {
    const missing = buildAllGreenReadinessInput();
    missing.consumers = missing.consumers.map((consumer) =>
      consumer.consumerId === 'mobile-banking'
        ? { ...consumer, ownerAccountId: null }
        : consumer
    );
    expect(
      evaluateApiReadiness(missing).blockers
        .map((blocker) => blocker.code)
        .filter((code) => code === 'MISSING_OR_INACTIVE_OWNER')
    ).not.toHaveLength(0);

    const inactive = buildAllGreenReadinessInput();
    inactive.ownerDirectoryByAccountId = {
      ...inactive.ownerDirectoryByAccountId,
      'acct-dev-mobile': {
        accountId: 'acct-dev-mobile',
        active: false
      }
    };
    expect(
      evaluateApiReadiness(inactive).blockers
        .map((blocker) => blocker.code)
    ).toContain('MISSING_OR_INACTIVE_OWNER');
  });

  it('fails closed for unavailable specifications, incomplete reads and unknown context', () => {
    const unavailable = buildAllGreenReadinessInput();
    unavailable.spec = {
      availability: 'INACCESSIBLE',
      pageId: '9001001',
      reasonCode: 'FORBIDDEN',
      checkedAt: '2026-12-18T12:00:00.000Z'
    };
    let result = evaluateApiReadiness(unavailable);
    expect(result.blockers.map((blocker) => blocker.code)).toContain(
      'SPEC_INACCESSIBLE'
    );
    expect(result.completenessStatus).toBe('INCOMPLETE_DATA');

    const incomplete = buildAllGreenReadinessInput();
    incomplete.consumersComplete = false;
    incomplete.discoveryCandidatesComplete = false;
    result = evaluateApiReadiness(incomplete);
    expect(result.state).toBe('BLOCKED');
    expect(result.completenessStatus).toBe('INCOMPLETE_DATA');
  });

  it('detects algorithm mismatch and unsupported parser input', () => {
    const mismatch = buildAllGreenReadinessInput();
    mismatch.expectedAlgorithmVersion = 'sha256-adf-v2';
    let result = evaluateApiReadiness(mismatch);
    expect(result.blockers.map((blocker) => blocker.code)).toContain(
      'FINGERPRINT_ALGORITHM_MISMATCH'
    );

    const unsupported = buildAllGreenReadinessInput();
    unsupported.spec = {
      availability: 'AVAILABLE',
      pageId: '9001001',
      spaceId: 'ARCH',
      title: 'Payments Core API v1 Retirement Contract [SYNTHETIC]',
      versionNumber: 5,
      updatedAt: '2026-12-18T11:30:00.000Z',
      webUrl:
        'https://example-synthetic.atlassian.net/wiki/spaces/ARCH/pages/9001001',
      fingerprint: {
        algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
        contractHash: HASH_CONTRACT_V1,
        fullDocumentHash: '2222222222222222222222222222222222222222222222222222222222222222',
        matchedContractSections: [],
        usedFullBodyFallback: true,
        parserLimitations: ['Malformed ADF: content must be an array'],
        computedAt: '2026-12-18T12:00:00.000Z'
      },
      parserWarnings: []
    };
    result = evaluateApiReadiness(unsupported);
    expect(result.blockers.map((blocker) => blocker.code)).toContain(
      'UNSUPPORTED_SPEC_INPUT'
    );
  });

  it('handles evidence binding mismatches and failed evidence', () => {
    const binding = buildAllGreenReadinessInput();
    binding.latestEvidenceByConsumerId = {
      ...binding.latestEvidenceByConsumerId,
      'mobile-banking': {
        ...binding.latestEvidenceByConsumerId['mobile-banking']!,
        consumerId: 'wrong-consumer'
      }
    };
    let result = evaluateApiReadiness(binding);
    expect(result.blockers.map((blocker) => blocker.code)).toContain(
      'EVIDENCE_BINDING_MISMATCH'
    );

    const failed = buildAllGreenReadinessInput();
    failed.latestEvidenceByConsumerId = {
      ...failed.latestEvidenceByConsumerId,
      'mobile-banking': {
        ...failed.latestEvidenceByConsumerId['mobile-banking']!,
        outcome: 'FAILED'
      }
    };
    result = evaluateApiReadiness(failed);
    expect(result.blockers.map((blocker) => blocker.code)).toContain(
      'EVIDENCE_FAILED'
    );
  });

  it('returns REGISTRY_COMPLETE with manual coverage and never claims P1 without telemetry', () => {
    const input = buildAllGreenReadinessInput();
    input.api.sunsetDate = '2027-12-31';
    const result = evaluateApiReadiness(input);

    expect(result.state).toBe('REGISTRY_COMPLETE');
    expect(result.telemetryEvaluated).toBe(false);
    expect(result.coverageStatus).toBe('MANUAL_REGISTRY_ONLY');
    expect(result.warnings.map((warning) => warning.code)).toContain(
      'MANUAL_REGISTRY_COVERAGE_CAVEAT'
    );
  });

  it('supports only a fully qualifying current telemetry attestation for P1', () => {
    const input = buildAllGreenReadinessInput();
    input.api.telemetryEnabled = true;
    input.telemetryAttestation = {
      schemaVersion: '1.2.0',
      installationId: 'synthetic-inst-codegeist-2026',
      apiId: input.api.apiId,
      attestationId: 'synthetic-telemetry-1',
      revision: 1,
      environment: 'PRODUCTION',
      sourceSystem: 'SYNTHETIC_GATEWAY',
      monitoredEndpoints: ['/v1/payments'],
      observationWindowStart: '2026-12-17T12:00:00.000Z',
      observationWindowEnd: '2026-12-18T12:00:00.000Z',
      observationWindowHours: 24,
      observedRequestCount: 100,
      artifactUrl: 'https://example-synthetic.internal/telemetry/1',
      contractHash: '1111111111111111111111111111111111111111111111111111111111111111',
      algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
      attesterAccountId: 'acct-owner-alice',
      attestedAt: '2026-12-18T12:00:00.000Z',
      qualifiesForReview: true,
      isSynthetic: true
    } satisfies TelemetryAttestation;

    const result = evaluateApiReadiness(input);
    expect(result.state).toBe('RETIREMENT_REVIEW_READY');
    expect(result.coverageStatus).toBe('TELEMETRY_ATTESTED');
  });

  it('does not qualify telemetry when window or attestation is inconsistent or stale', () => {
    const input = buildAllGreenReadinessInput();
    input.api.telemetryEnabled = true;
    input.telemetryAttestation = {
      schemaVersion: '1.2.0',
      installationId: 'synthetic-inst-codegeist-2026',
      apiId: input.api.apiId,
      attestationId: 'synthetic-telemetry-stale',
      revision: 1,
      environment: 'PRODUCTION',
      sourceSystem: 'SYNTHETIC_GATEWAY',
      monitoredEndpoints: ['/v1/payments'],
      observationWindowStart: '2026-12-17T12:00:00.000Z',
      observationWindowEnd: '2026-12-19T12:00:00.000Z',
      observationWindowHours: 24,
      observedRequestCount: 100,
      artifactUrl: 'https://example-synthetic.internal/telemetry/stale',
      contractHash: '1111111111111111111111111111111111111111111111111111111111111111',
      algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
      attesterAccountId: 'acct-owner-alice',
      attestedAt: '2026-12-20T12:00:00.000Z',
      qualifiesForReview: true,
      isSynthetic: true
    };

    const result = evaluateApiReadiness(input);
    expect(result.state).toBe('REGISTRY_COMPLETE');
    expect(result.telemetryEvaluated).toBe(false);
  });
});
