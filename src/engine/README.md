# SunsetProof Verification Engine

The verification engine is a pure deterministic module owned by Member 2.

## Public functions

- `normalizeAdf(adf)` returns deterministic normalized ADF text.
- `normalizeAdfDocument(adf)` returns normalized text, recognized contract text, matched section names, fallback status, parser limitations, and unsupported status.
- `computeAdfFingerprints(adf, computedAt)` computes the dual SHA-256 result.
- `fingerprintAdf(adf, computedAt)` returns the `SpecFingerprint` contract.
- `evaluateApiReadiness(input)` evaluates a pre-fetched, permission-filtered readiness input.

## ADF fingerprinting

Normalization preserves heading levels, text case, API paths, HTTP methods, code blocks, lists, numbers, tables, and link destinations. Inline code and strong/emphasis marks are represented explicitly.

Recognized contractual headings match endpoints, breaking changes, migration, deadline, acceptance criteria, contract, sunset, deprecation, and API/HTTP references. When recognized sections exist, the contract hash covers those sections in document order. Otherwise the engine conservatively uses the full normalized document and records fallback limitations.

The algorithm identifier is `sha256-adf-v1`. The contract and full-document hashes are separate SHA-256 digests:

- Contract hash changed: stale evidence and `STALE_EVIDENCE_VERSION`.
- Full-document-only hash changed: `NON_CONTRACT_DOCUMENT_CHANGE`, requiring owner acknowledgment or re-attestation.
- Algorithm mismatch: `FINGERPRINT_ALGORITHM_MISMATCH`.
- Unsupported or malformed input: `UNSUPPORTED_SPEC_INPUT` or the corresponding fail-closed context blocker.

## Readiness algorithm

The engine starts fail-closed and adds deduplicated structured blockers and warnings. Readiness requires:

1. A valid explicit evaluation timestamp.
2. Complete consumer and enabled-discovery inventory reads.
3. A valid UTC sunset date and policy.
4. An accessible specification with a supported algorithm.
5. Every mandatory consumer to have a linked Jira issue in `done`, an active owner, current passed evidence, and matching bindings.
6. No unresolved discovery candidates, empty registry, sunset breach, stale evidence, or unacknowledged document change.

`REGISTRY_COMPLETE` is the highest state for a manual registry. `RETIREMENT_REVIEW_READY` additionally requires a current, consistent, production, qualifying telemetry attestation with a valid bounded window and positive request count.

The engine never reads the network, Forge KVS, AI services, the system clock, or UI state.
