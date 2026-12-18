# SunsetProof — Final Implementation Baseline v1.2
**Codegeist 2026 | GoodFellas | 18 December 2026 IST**

Supersedes the uploaded architecture review v1.1 where requirements conflict. The problem statement, category, solution and frozen stack are unchanged. This is a design baseline, not a report of completed implementation.

## 1. Product contract
**Evidence-Driven API Retirement Intelligence** — Don't retire an API until you can prove it's safe. The tagline is aspirational; the software supports human review and never asserts absolute safety or shuts down an API. Category: Apps for Software Teams. Bonus target: Atlassian MCP. Primary users: API owners and platform engineering teams.

Retirement evidence is attributable human attestation of migration, not independent validation of external CI or telemetry. The application evaluates a bounded registered consumer inventory, not every possible API caller.

### End-to-end demo
Create a real synthetic Confluence specification and five Jira migration tasks. Initially show a mixture of verified, stale and missing evidence, including a Done ticket with missing proof. Edit a contractual specification section on the real page, refresh readiness and demonstrate automatic invalidation of existing attestations. Re-attest one consumer, resolve the remaining blockers and show REGISTRY_COMPLETE; show history and, if verified, an authenticated MCP action returning the same result. If an executable test fixture is added, label its outputs synthetic and distinguish them from production CI. No hardcoded final status or pretend API calls.

## 2. Frozen stack and boundaries
- Forge Node.js 24, TypeScript, React TypeScript Custom UI, Jira global page, Forge KVS (@forge/kvs).
- Jira Cloud REST v3 and Confluence Cloud REST v2; use authenticated user context for source reads.
- One deterministic engine shared by UI and MCP. No paid LLMs, Teamwork Graph, SQL, external backend, or background triggers in P0.
- Separate application from codegeist-forge-lab. Separate dev/prod deployment. Do not modify unrelated projects.
- User-driven refresh at P0; show evaluation timestamp. Do not claim continuous monitoring or real-time updates without implemented triggers.

## 3. Platform gates — initiate today
1. Create minimum Forge manifest, validate and install on lab tenant. Use Jira as required compatibility app and Confluence as optional linked app in multi-app compatibility declaration; make the Confluence connection a functional prerequisite and clearly detect missing connection. Verify the actual CLI/install workflow and shared storage across products. Do not assume successful deployment alone proves multi-app distribution.
2. Use enhanced POST /rest/api/3/search/jql, paginate with returned token, bounded queries and individual issue reads as needed; never fall back to deprecated search endpoints. Confluence GET /wiki/api/v2/pages/{id} with supported ADF body-format, parse the actual response and version together.
3. Validate minimal scopes for reads, storage and seeding (including storage:app); add write scopes only for implemented operations. Verify page/issue creation and status transitions through the actual site workflows.
4. Spike a single authenticated read-only MCP action FIRST. Verify discovery and real invocation with trusted user identity; test another user without source access. Use documented rovo:mcp and action modules, GET verbs and typed inputs. Add app.rovo metadata now: tag <=8 chars, description <=100 chars, total keyword length <=50 chars. Example tag sunsetpr; description "Verify API migration evidence and retirement readiness."; keywords ["API retirement","migration","evidence"].
5. Previous lab OAuth consent failed; troubleshoot for at most 60 minutes using official client flow. API token auth is an admin-controlled option, not a bypass. Do not turn on external exposure, paid features or organization settings without authorization. If unresolved, decouple MCP from submission-critical main UI and disclose bonus verification blocker. SKILL.md is optional but useful for documented tool usage.
6. Test production sharing and non-contributor install early (by Dec 19). Unlicensed app, Sharing status outside organization, production deployment, same site with Jira and Confluence; installation guide with all configuration and permission steps. If unable to get a second site, test non-contributor access to the extent possible and state limitation.

## 4. Data and authorization
Store API, consumer, evidence, telemetry, discovery and audit data independently. Use immutable-in-application evidence revisions; superseded evidence remains in history. Define bounded identifiers, typed schemas, URL length/HTTPS checks, UTC timestamps, installation scope, schemaVersion, content limits, and no credentials/tokens in artifacts or logs.

Evidence binds apiId, consumerId, linked issue ID/key (ID is stable; key can change), owner account ID, spec page ID, current contract hash, full document hash, algorithm version, artifact type/URL, trusted server-derived attester, attestedAt, and explicit verification outcome. A changed binding requires fresh evidence. Reference deployment/revision only when actually supplied; do not confuse a Confluence document version with deployed code revision. An inaccessible artifact is not independently authenticated. Do not fetch arbitrary URLs.

Governance writes are restricted to owners/maintainers; evidence writes to assigned owner or authorized maintainer; creation/bootstrap to an explicitly authorized administrator. Use server-side identity and source permission checks for every operation. KVS stored records, including audit metadata and artifact links, must not bypass source restrictions. Require access to the governing spec and relevant issues before showing details; if any required source is inaccessible, return a generic unavailable outcome without revealing hidden identifiers or counts. MCP uses the same boundary. Never accept caller identity or roles from request payload; unknown identity fails closed. Read-only tool does not imply safe disclosure. No GET tool can mutate governance or create records.

## 5. Storage and concurrency
Use keys such as api:<id>, consumer:<api>:<id>, evidence:<api>:<consumer>:<revision>, audit:<api>:<event>, seed:<installation>. Avoid arrays of all consumers, all evidence or all audit entries. Prefix queries are paginated and incomplete results cannot yield a positive result.

KVS transactions atomically commit grouped writes but documented transaction.set does not expose compare-and-swap. Do not implement a shared audithead read-modify-write and call it concurrency-safe. Use uniquely keyed, append-only audit events with entity revision, actor, event ID, request ID, timestamp, hashes and mutation outcome. For P0 implement a tested per-entity optimistic revision strategy using create-only keys (FAIL_IF_EXISTS) where supported; reject same-base competing edits rather than silently overwrite. Store canonical versioned mutation and its audit details together in the accepted revision record; derive latest entity state from versioned records and handle incomplete reads by failing closed. Validate actual KVS behavior and same-base race with integration tests. If this spike fails, limit demo to explicitly disclosed single-writer governance, retain independent records and do not claim concurrency safety. No global hash-chain claim until atomic head update is proven. Optional P1 per-entity hash chaining and verification with explicit threat model. Display latest 100 events without deleting history. Do not label KVS immutable or tamper-proof.

## 6. Fingerprint and rule engine
Pure evaluateApiReadiness(input, evaluatedAt) with no I/O or time side effects. Read current spec and permission-filtered Jira data at evaluation; attach source versions and freshness. Return structured findings, evidence status, completeness status, reason codes and evaluation timestamp.

Fingerprint the normalized entire ADF body plus recognized contractual sections in stable order via SHA-256 and explicit algorithm version. Preserve heading hierarchy, API paths/methods, code blocks, numbers, meaningful link destinations, tables and case. Use a conservative full-body fallback when sections are absent, ambiguous or unsupported; report parser limitations. Do not treat arbitrary unexpected nodes or failed parsing as cosmetic.

- Both fingerprints unchanged: no normalized drift.
- Contract changed: stale evidence blocker.
- Only full document changed: review-required warning; do not represent change as harmless. Require owner acknowledgment for review-ready state (or fresh attestation if material); in P0 show warning and withhold positive readiness until acknowledged or re-attested.
- Unsupported input or missing source: unavailable, blocker.
- Changed fingerprint algorithm version: require migration/re-attestation rather than compare incompatible hashes.

Retain original rules from v1.1 plus explicit outcome/freshness checks:
MISSING_TICKET, TICKET_NOT_DONE, MISSING_OR_INACTIVE_OWNER, MISSING_EVIDENCE, EVIDENCE_FAILED, STALE_EVIDENCE_VERSION, EVIDENCE_BINDING_MISMATCH, SPEC_INACCESSIBLE, TICKET_UNAVAILABLE, CONTEXT_UNAVAILABLE, UNRESOLVED_DISCOVERED_CONSUMER, EMPTY_REGISTRY, SUNSET_DATE_BREACHED; NON_CONTRACT_DOCUMENT_CHANGE requires review. Not Done is statusCategory, not display-name strings. Distinguish absent key from inaccessible linked issue. Owner can be inactive/unknown; do not infer existence from a name. API errors, pagination limits, 429, malformed responses and partial read must not become positive readiness. Retry bounded 429/5xx with backoff where appropriate. UTC date semantics and explicit policy for date-only sunset dates; test boundaries.

Readiness state machine:
- BLOCKED: any unresolved blocker or required review/unknown/incomplete context.
- REGISTRY_COMPLETE: every registered mandatory consumer passes, required reviews handled, known discoveries reconciled, but coverage not proven.
- RETIREMENT_REVIEW_READY (P1 only): registry complete plus qualifying, current telemetry attestation and declared inventory review (source/environment/endpoints/window/request count/artifact/actor/time/contract fingerprint). Configured observation window must match workload patterns; no default claim that zero traffic proves safety. Human owner makes final decision outside automatic engine.
If discovery/telemetry are omitted in P0, clearly mark "Manual registry only; discovery and telemetry not evaluated" and cap at REGISTRY_COMPLETE with explicit coverage caveat. An unresolved candidate, if discovery is enabled, must block.

## 7. MVP workflow and UI
Global page: API list, readiness summary, register API/consumer, consumer evidence table, source-linked reason/work item detail, refresh, attestation, audit history and demo setup. Use accessible layout, keyboard navigation, clear state labels and confidence/coverage caveats. IssueContext, Jira comment posting and assignment optional after P0. Do not add a generic chatbot or new analytics.

Seeder: explicit confirmation, discover accessible project/space, verify create permissions, issue type/transition choices and owner; use synthetic names and label. Persist per-resource creation checkpoints, deterministic demo identifiers and reconciliation of uncertain creates; no blind retry after timeout. If one step fails, resume without duplicates; a partial demo cannot be reported successful. If workflow has no suitable Done transition, offer manual setup instructions. No alteration of existing unrelated issues. Provide manual setup fallback.

MCP tools (if authenticated spike passes): getApiReadiness, listRetirementBlockers, checkEvidenceFreshness, getAuditHistory; read-only, bounded outputs, source references and same server-side visibility as UI. Add optional SKILL.md. At least one real tool must work end-to-end before claiming MCP integration.

## 8. Tests and release acceptance
Unit: deterministic normalizations, contract and out-of-section changes, code/table/link changes, parser unknowns, no evidence, wrong binding, stale evidence, empty registry, date and status boundaries, unknown context, disabled telemetry, unresolved candidate. Integration: real paginated Jira/Confluence reads, evidence write, permissions, two concurrent edits, audit consistency, seeder retry, rate limits/404 and inaccessible records. MCP: discovery, invocation, identity isolation, read-only proof and parity with UI. Demo: edit real spec -> invalidate -> re-attest -> refresh and show history. Record actual test counts/logs; no fabricated claim.

A release is acceptable only if a non-contributor judge can install using instructions, seed or manually configure a synthetic example, execute the core flow without paid services, and see accurate outputs. Ensure clean build, forge lint, deployment, installed version, production sharing link, dependency audit review, no secrets, and documented gaps. Main app is the submission; optional feature failures do not justify shipping broken scope.
