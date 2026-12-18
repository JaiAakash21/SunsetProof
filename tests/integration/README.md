# Integration Tests (Member 3 Ownership)

Owner: **Member 3 — Atlassian Integration and Governance** (`feat/atlassian-governance`)

This directory is reserved for live Atlassian Forge tenant integration tests covering:
- Enhanced Jira issue search (`POST /rest/api/3/search/jql`) with pagination token handling and individual issue reads (`api.asUser()`).
- Confluence v2 page reads (`GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format`) and missing Confluence link detection.
- KVS per-entity optimistic revisioning / `FAIL_IF_EXISTS` race condition tests (two concurrent same-base edits).
- Source-permission isolation (inaccessible Confluence spec or Jira issue returning redacted unavailable models without identifier leakage).
- Resumable demo seeder checkpointing and partial-failure recovery.
- Bounded retry behavior on HTTP 429/5xx responses.
