# Integration Tests (Member 3 Ownership)

Owner: **Member 3 — Atlassian Integration and Governance** (`feat/atlassian-governance`)

This directory is reserved for live Atlassian Forge tenant integration tests covering:
- Enhanced Jira issue search (`POST /rest/api/3/search/jql`) with pagination token handling and individual issue reads (`api.asUser()`).
- Confluence v2 page reads (`GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format`) and missing Confluence link detection.
- KVS per-entity optimistic revisioning / `FAIL_IF_EXISTS` race condition tests (two concurrent same-base edits).
- Source-permission isolation (inaccessible Confluence spec or Jira issue returning redacted unavailable models without identifier leakage).
- Resumable demo seeder checkpointing and partial-failure recovery.
- Bounded retry behavior on HTTP 429/5xx responses.

## Governance test harness

`governance.test.ts` exercises the testable Atlassian and governance
boundaries without contacting a live tenant:

- Jira enhanced-search pagination and individual issue reads.
- Jira 404/403 redaction.
- Confluence 404/429 redaction.
- Member 2 ADF fingerprint-engine integration for available Confluence specs.
- bounded 429 retry behavior.
- same-base create-only revision writes.
- stale revision rejection.
- resumable synthetic seeder checkpoint selection.
- synthetic Payment API seed inventory coverage.
- unauthorized governance write rejection.
- create-only audit event append and duplicate event-ID rejection.

The synthetic Payment API scenario and consumer inventory are in
`tests/fixtures/engine/paymentApiFixtures.ts` and must remain distinguished
from live tenant data. It includes Mobile Banking, Customer Portal, Merchant
Dashboard, Reporting Service and Legacy Automation, including stale evidence
and incomplete/missing ticket scenarios.

## Live verification status

Live tenant execution has not been claimed by this harness. A tenant run must
validate `api.asUser()` source permissions, the exact Jira and Confluence
response shapes, 404/429 handling, real tenant documents with the Member 2
fingerprinting adapter, and Forge KVS `FAIL_IF_EXISTS` behavior before it is
treated as evidence of production readiness.

This execution environment currently has no `forge` executable on `PATH`
(despite a separate caller report that Forge CLI is ready), and no valid test
site URL was supplied. Live deployment, tenant seeding, source permission
checks, and KVS concurrency spikes therefore remain external prerequisites.

The governance revision helper is create-only: if two same-base writes reach
the backing store, only the create that wins may succeed. This proves
race-safety only for a store with atomic create-only semantics. Until that
spike is run against Forge KVS, do not claim a shared audit-head
read-modify-write is concurrency-safe.
