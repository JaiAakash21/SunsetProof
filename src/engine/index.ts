/**
 * SunsetProof — Pure Deterministic Verification Engine (Phase 0 Scaffold)
 *
 * Owner: Member 2 (Verification Engine)
 * Branch: feat/verification-engine
 *
 * ARCHITECTURAL INVARIANTS (MUST NEVER BE VIOLATED):
 * 1. Pure function: ZERO network calls, ZERO Forge KVS calls, ZERO AI inference,
 *    ZERO hidden clock reads (`Date.now()`, `new Date()`), ZERO UI logic.
 * 2. The evaluation timestamp MUST be supplied explicitly via `input.evaluatedAt`.
 * 3. Missing, inaccessible, incomplete, or unverified required context MUST ALWAYS
 *    produce `BLOCKED` — never `REGISTRY_COMPLETE` or `RETIREMENT_REVIEW_READY`.
 * 4. `RETIREMENT_REVIEW_READY` MUST NOT be returned unless optional qualifying
 *    telemetry is enabled and all conditions are satisfied.
 * 5. SunsetProof supports human review and NEVER asserts absolute safety to retire.
 */

import {
  MANUAL_REGISTRY_COVERAGE_CAVEAT,
  ReadinessInput,
  ReadinessResult,
  SAFETY_DISCLAIMER,
  isValidIsoUtcTimestamp
} from '@sunsetproof/contracts';

/**
 * Evaluates retirement readiness deterministically from pre-fetched,
 * permission-filtered inputs and an explicit evaluation timestamp.
 *
 * Phase 0 status: Fail-closed scaffold. Member 2 will implement the full rule
 * evaluation logic in `src/engine/` on `feat/verification-engine`.
 */
export function evaluateApiReadiness(input: ReadinessInput): ReadinessResult {
  const validTimestamp = isValidIsoUtcTimestamp(input.evaluatedAt);
  const evaluatedAt = validTimestamp
    ? input.evaluatedAt
    : '1970-01-01T00:00:00.000Z';

  return {
    apiId: input.api.apiId,
    state: 'BLOCKED',
    evaluatedAt,
    completenessStatus: 'INCOMPLETE_DATA',
    coverageStatus: 'MANUAL_REGISTRY_ONLY',
    coverageCaveat: MANUAL_REGISTRY_COVERAGE_CAVEAT,
    safetyDisclaimer: SAFETY_DISCLAIMER,
    discoveryEvaluated: false,
    telemetryEvaluated: false,
    specVersionNumber:
      input.spec.availability === 'AVAILABLE' ? input.spec.versionNumber : null,
    specContractHash:
      input.spec.availability === 'AVAILABLE'
        ? input.spec.fingerprint.contractHash
        : null,
    specFullDocumentHash:
      input.spec.availability === 'AVAILABLE'
        ? input.spec.fingerprint.fullDocumentHash
        : null,
    specAlgorithmVersion:
      input.spec.availability === 'AVAILABLE'
        ? input.spec.fingerprint.algorithmVersion
        : null,
    blockers: [
      {
        code: 'CONTEXT_UNAVAILABLE',
        severity: 'BLOCKER',
        message: validTimestamp
          ? 'Verification engine rule evaluation is not yet implemented (Phase 0 scaffold). Failing closed as BLOCKED.'
          : 'Invalid evaluatedAt timestamp supplied to pure readiness engine. Failing closed as BLOCKED.'
      }
    ],
    warnings: [
      {
        code: 'MANUAL_REGISTRY_COVERAGE_CAVEAT',
        severity: 'WARNING',
        message: MANUAL_REGISTRY_COVERAGE_CAVEAT,
        requiresReview: false,
        acknowledged: true
      }
    ],
    consumerEvaluations: [],
    summary: {
      totalConsumers: input.consumers.length,
      passedConsumers: 0,
      blockedConsumers: input.consumers.length,
      blockerCount: 1,
      warningCount: 1,
      unresolvedDiscoveryCount: input.discoveryCandidates.filter(
        (candidate) => candidate.resolutionStatus === 'UNRESOLVED'
      ).length
    },
    engineImplementationStatus: 'SCAFFOLD_NOT_IMPLEMENTED'
  };
}
