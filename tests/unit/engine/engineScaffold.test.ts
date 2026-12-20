import { describe, expect, it } from 'vitest';
import {
  CONTRACT_LIMITS,
  FINGERPRINT_ALGORITHM_VERSION,
  isValidBoundedId,
  isValidDateOnlyUtc,
  isValidHttpsUrl,
  isValidIsoUtcTimestamp,
  isValidSha256Hex
} from '@sunsetproof/contracts';
import { evaluateApiReadiness } from '../../../src/engine';
import {
  PAYMENT_API_FIXTURES,
  buildAllGreenReadinessInput
} from '../../fixtures/engine/paymentApiFixtures';

describe('SunsetProof Phase 0 Engine & Fixture Scaffold', () => {
  it('contains all 10 required synthetic Payment API scenarios', () => {
    expect(PAYMENT_API_FIXTURES).toHaveLength(10);

    const ids = PAYMENT_API_FIXTURES.map((fixture) => fixture.id);
    expect(ids).toEqual([
      'current-evidence-all-consumers',
      'stale-evidence',
      'missing-evidence',
      'incomplete-migration-ticket',
      'missing-migration-ticket',
      'inaccessible-jira-issue',
      'changed-confluence-contract',
      'non-contract-document-change',
      'empty-consumer-registry',
      'unresolved-discovery-candidate'
    ]);

    for (const fixture of PAYMENT_API_FIXTURES) {
      expect(fixture.isSynthetic).toBe(true);
      expect(fixture.input.api.isSynthetic).toBe(true);
      expect(isValidBoundedId(fixture.input.api.apiId)).toBe(true);
      expect(isValidIsoUtcTimestamp(fixture.input.evaluatedAt)).toBe(true);
      expect(isValidDateOnlyUtc(fixture.input.api.sunsetDate)).toBe(true);
      expect(fixture.input.expectedAlgorithmVersion).toBe(
        FINGERPRINT_ALGORITHM_VERSION
      );
    }
  });

  it('base synthetic Payment API fixture includes exactly the five required consumers', () => {
    const base = buildAllGreenReadinessInput();
    expect(base.consumers.map((c) => c.name)).toEqual([
      'Mobile Banking',
      'Customer Portal',
      'Merchant Dashboard',
      'Reporting Service',
      'Legacy Automation'
    ]);
  });

  it('engine implementation fails closed for fixtures and never asserts absolute safety', () => {
    for (const fixture of PAYMENT_API_FIXTURES) {
      const result = evaluateApiReadiness(fixture.input);
      expect(result.state).toBe(fixture.expected.state);
      expect(result.completenessStatus).toBe(
        fixture.expected.completenessStatus
      );
      expect(
        [...new Set(result.blockers.map((blocker) => blocker.code))].sort(),
        fixture.id
      ).toEqual([...fixture.expected.expectedBlockerCodes].sort());
      expect(result.warnings.map((warning) => warning.code)).toEqual(
        expect.arrayContaining([
          ...fixture.expected.expectedWarningCodes
        ])
      );
      expect(result.engineImplementationStatus).toBe('IMPLEMENTED');
      expect(result.safetyDisclaimer).toContain('never asserts absolute safety');
      expect(result.evaluatedAt).toBe(fixture.input.evaluatedAt);
    }
  });

  it('validates shared contract guard helpers', () => {
    expect(isValidBoundedId('payments-v1-legacy')).toBe(true);
    expect(isValidBoundedId('Bad ID')).toBe(false);
    expect(isValidSha256Hex('a'.repeat(64))).toBe(true);
    expect(isValidSha256Hex('not-a-hash')).toBe(false);
    expect(isValidDateOnlyUtc('2026-12-31')).toBe(true);
    expect(isValidDateOnlyUtc('2026-02-30')).toBe(false);
    expect(isValidHttpsUrl('https://example.atlassian.net/browse/PAY-1')).toBe(
      true
    );
    expect(isValidHttpsUrl('http://insecure.example.com')).toBe(false);
    expect(
      isValidHttpsUrl(`https://example.com/${'a'.repeat(CONTRACT_LIMITS.MAX_URL_LENGTH)}`)
    ).toBe(false);
  });
});
