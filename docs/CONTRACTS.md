# SunsetProof Contracts & Engine Reference

All shared TypeScript contracts live in [`src/types.ts`](../src/types.ts) and are imported by both backend and frontend via `@sunsetproof/contracts`.

> Integration update: registerApi accepts optional boolean syntheticDemo (administrator-supplied label, inherited by consumers/evidence). getApiDetails can return caller-verified live issues and latest evidence. See [release handoff](RELEASE_HANDOFF.md).

## 1. Core Shared Types (18 Required Contracts)

1. `ApiRegistry` — Registered API metadata, `specPageId`, `sunsetDate` (`YYYY-MM-DD`), `sunsetDatePolicy` (`END_OF_DAY_UTC_INCLUSIVE`), `revision`, `isSynthetic`.
2. `RegisteredConsumer` — Consumer identity, `criticality` (`MANDATORY | ADVISORY`), `ownerAccountId`, stable `linkedIssueId` + `linkedIssueKey`, `latestEvidenceRevision`, `acknowledgedDocHash`.
3. `VerificationEvidence` — Immutable revisioned attestation binding `apiId`, `consumerId`, `linkedIssueId`/`linkedIssueKey`, `ownerAccountId`, `specPageId`, `contractHash`, `fullDocumentHash`, `algorithmVersion`, HTTPS `artifactUrl`, optional `deploymentRevision`, server-derived `attesterAccountId`, `attestedAt`, and `outcome` (`PASSED | FAILED`).
4. `SpecFingerprint` — `algorithmVersion`, `contractHash`, `fullDocumentHash`, `matchedContractSections`, `usedFullBodyFallback`, `parserLimitations`, `computedAt`.
5. `LiveJiraIssue` — Discriminated union (`AVAILABLE | UNAVAILABLE`), evaluated via `statusCategory` (`done` vs `new`/`indeterminate`/`undefined`).
6. `LiveConfluenceSpec` — Discriminated union (`AVAILABLE | INACCESSIBLE`), returning redacted reason codes without leaking hidden metadata.
7. `ReadinessInput` — Pure engine input including explicit `evaluatedAt: IsoUtcTimestamp`, `consumersComplete`, `discoveryCandidatesComplete`, and `expectedAlgorithmVersion`.
8. `ReadinessResult` — Pure engine output with `state`, `completenessStatus`, `coverageStatus`, `coverageCaveat`, `safetyDisclaimer`, `blockers`, `warnings`, and `consumerEvaluations`.
9. `ReadinessBlocker` — Structured blocker entry (`code`, `severity: 'BLOCKER'`, `message`, optional entity IDs).
10. `ReadinessWarning` — Structured warning entry (`code`, `severity: 'WARNING'`, `requiresReview`, `acknowledged`).
11. `AuditEvent` — Append-only event record (`eventId`, `requestId`, `action`, `outcome`, `entityType`, `entityId`, `entityRevision`, `actorAccountId`, `occurredAt`, optional hashes).
12. `DiscoveryCandidate` — Discriminated union (`UNRESOLVED | LINKED_TO_CONSUMER | DISMISSED_FALSE_POSITIVE`).
13. `TelemetryAttestation` — Optional P1 telemetry attestation (`environment`, `observationWindowHours`, `observedRequestCount`, `contractHash`, `qualifiesForReview`).
14. `UserAuthorizationContext` — Discriminated union (`authenticated: true` with `accountId`, `installationId`, `siteId`, `role`, `channel`, `requestId` vs `authenticated: false`).
15. `ResolverRequest` — Discriminated union of all 9 typed resolver operations and payloads.
16. `ResolverResponse<TData>` — Discriminated union (`ok: true, data, meta` vs `ok: false, error, meta`).
17. `ApplicationError` — Structured error (`code`, `message`, `retryable`, `details`).
18. `DemoSeedResult` — Discriminated union (`COMPLETED | ALREADY_SEEDED | PARTIAL_FAILURE | PRECONDITION_FAILED`) with per-resource `DemoSeedCheckpoint[]` and manual fallback instructions.

## 2. Readiness States & Rules

- `BLOCKED`: Any unresolved blocker, unacknowledged `NON_CONTRACT_DOCUMENT_CHANGE`, unknown/inactive owner, unavailable/inaccessible source, incomplete pagination, or unsupported input.
- `REGISTRY_COMPLETE`: Every mandatory registered consumer has a `Done` Jira ticket (`statusCategory === 'done'`), active owner, matching current `contractHash` and `algorithmVersion`, `PASSED` evidence, no unacknowledged doc changes, and no unresolved discovery candidates (when discovery is enabled). Always carries `MANUAL_REGISTRY_COVERAGE_CAVEAT` when telemetry is not evaluated.
- `RETIREMENT_REVIEW_READY`: **Must NOT be returned** unless optional qualifying telemetry is enabled and all telemetry + registry conditions pass. Never asserts absolute safety to retire.

### Blocker Codes (`ReadinessBlockerCode`)

`MISSING_TICKET`, `TICKET_NOT_DONE`, `MISSING_OR_INACTIVE_OWNER`, `MISSING_EVIDENCE`, `EVIDENCE_FAILED`, `STALE_EVIDENCE_VERSION`, `EVIDENCE_BINDING_MISMATCH`, `SPEC_INACCESSIBLE`, `TICKET_UNAVAILABLE`, `CONTEXT_UNAVAILABLE`, `UNRESOLVED_DISCOVERED_CONSUMER`, `EMPTY_REGISTRY`, `SUNSET_DATE_BREACHED`, `FINGERPRINT_ALGORITHM_MISMATCH`, `UNSUPPORTED_SPEC_INPUT`.

### Warning Codes (`ReadinessWarningCode`)

`NON_CONTRACT_DOCUMENT_CHANGE`, `PARSER_FALLBACK_USED`, `MANUAL_REGISTRY_COVERAGE_CAVEAT`, `APPROACHING_SUNSET_DATE`, `TELEMETRY_WINDOW_SHORT`.

### Pure Engine Signature

```ts
export function evaluateApiReadiness(input: ReadinessInput): ReadinessResult
```

`evaluateApiReadiness` performs zero I/O, zero KVS calls, zero AI inference, and zero hidden clock reads (`evaluatedAt` is supplied explicitly via `input.evaluatedAt`).

## 3. Resolver Contracts

Authoritative machine-readable specs are exported by [`RESOLVER_CONTRACTS`](../src/resolvers/contracts.ts).

| Operation | Mutating | Authorization | Pagination | Error Codes |
| :--- | :--- | :--- | :--- | :--- |
| `listApis` | No | Live spec and linked Jira visibility per returned item; omit inaccessible items and hidden counts | Cursor-paginated (`limit` 1..50, default 25) | `UNAUTHENTICATED`, `VALIDATION_ERROR`, `UPSTREAM_ERROR`, `NOT_IMPLEMENTED` |
| `getApiDetails` | No | Live Confluence spec and all linked Jira issue access via `api.asUser()`; generic unavailable response on inaccessible sources | Full consumer pagination (`consumersComplete`) | `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `SOURCE_UNAVAILABLE`, `CONFLUENCE_NOT_LINKED`, `VALIDATION_ERROR`, `NOT_IMPLEMENTED` |
| `registerApi` | Yes | Admin or authorized platform owner + live spec read access | None | `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_ERROR`, `CONFLICT_REVISION`, `SOURCE_UNAVAILABLE`, `CONFLUENCE_NOT_LINKED`, `NOT_IMPLEMENTED` |
| `registerConsumer` | Yes | API owner/maintainer + live spec and linked Jira access | None | `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT_REVISION`, `SOURCE_UNAVAILABLE`, `NOT_IMPLEMENTED` |
| `getApiReadiness` | No | Live Confluence spec and linked Jira visibility; generic unavailable response on inaccessible required sources | Full consumer & discovery pagination | `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `SOURCE_UNAVAILABLE`, `CONFLUENCE_NOT_LINKED`, `RATE_LIMITED`, `UPSTREAM_ERROR`, `NOT_IMPLEMENTED` |
| `submitEvidence` | Yes | Assigned consumer owner or API owner/maintainer + live spec and linked Jira access; server-derived attester | None | `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT_REVISION`, `SOURCE_UNAVAILABLE`, `CONFLUENCE_NOT_LINKED`, `NOT_IMPLEMENTED` |
| `acknowledgeDocChange` | Yes | Consumer owner or API owner/maintainer + live spec and linked Jira access | None | `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT_REVISION`, `NOT_IMPLEMENTED` |
| `getAuditHistory` | No | Live spec and referenced Jira issue access; generic unavailable response on inaccessible required sources | Cursor-paginated, display cap 100 | `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `NOT_IMPLEMENTED` |
| `seedDemo` | Yes | Explicitly authorized admin + `confirmSyntheticSeed: true` | None (checkpointed) | `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_ERROR`, `CONFLUENCE_NOT_LINKED`, `SEED_PARTIAL_FAILURE`, `RATE_LIMITED`, `UPSTREAM_ERROR`, `NOT_IMPLEMENTED` |

## 4. Synthetic Payment API Fixture Expectations

Defined in [`tests/fixtures/engine/paymentApiFixtures.ts`](../tests/fixtures/engine/paymentApiFixtures.ts) with consumers: **Mobile Banking**, **Customer Portal**, **Merchant Dashboard**, **Reporting Service**, and **Legacy Automation**.

| Fixture ID | Expected `state` | Expected `completenessStatus` | Expected Blocker Codes | Expected Warning Codes |
| :--- | :--- | :--- | :--- | :--- |
| `current-evidence-all-consumers` | `REGISTRY_COMPLETE` | `COMPLETE` | *(none)* | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `stale-evidence` | `BLOCKED` | `COMPLETE` | `STALE_EVIDENCE_VERSION` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `missing-evidence` | `BLOCKED` | `COMPLETE` | `MISSING_EVIDENCE` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `incomplete-migration-ticket` | `BLOCKED` | `COMPLETE` | `TICKET_NOT_DONE` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `missing-migration-ticket` | `BLOCKED` | `COMPLETE` | `MISSING_TICKET`, `MISSING_EVIDENCE` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `inaccessible-jira-issue` | `BLOCKED` | `INCOMPLETE_DATA` | `TICKET_UNAVAILABLE` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `changed-confluence-contract` | `BLOCKED` | `COMPLETE` | `STALE_EVIDENCE_VERSION` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `non-contract-document-change` | `BLOCKED` | `COMPLETE` | *(none)* | `NON_CONTRACT_DOCUMENT_CHANGE`, `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `empty-consumer-registry` | `BLOCKED` | `COMPLETE` | `EMPTY_REGISTRY` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
| `unresolved-discovery-candidate` | `BLOCKED` | `COMPLETE` | `UNRESOLVED_DISCOVERED_CONSUMER` | `MANUAL_REGISTRY_COVERAGE_CAVEAT` |
