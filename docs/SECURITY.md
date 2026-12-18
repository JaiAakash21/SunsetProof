# SunsetProof Security & Authorization Model

## 1. Identity & Principal Derivation

- Caller identity (`accountId`), tenant installation (`installationId`), and site (`siteId`) MUST be derived exclusively from Forge server-side invocation context.
- Any client-supplied `accountId`, `role`, or `attesterAccountId` field is rejected or ignored by contract design.
- [`buildFailClosedAuthContext`](../src/security/index.ts) fails closed (`authenticated: false`) whenever principal, installation, or site context is missing.

## 2. Role & Governance Matrix

| Operation | Required Authorization |
| :--- | :--- |
| `registerApi`, `seedDemo` | Explicitly authorized site/app administrator (plus spec read access for `registerApi`) |
| `registerConsumer` | API owner or designated maintainer for `apiId` |
| `submitEvidence`, `acknowledgeDocChange` | Assigned `consumer.ownerAccountId` OR API owner/maintainer |
| `listApis`, `getApiDetails`, `getApiReadiness`, `getAuditHistory` | Authenticated user with live Atlassian source permissions |
| MCP Tools (`getApiReadiness`, `listRetirementBlockers`, `checkEvidenceFreshness`, `getAuditHistory`) | Strictly read-only (`GET`); identical user-context boundary as Custom UI |

## 3. Source Visibility Boundary (`api.asUser()`)

- All Jira REST v3 and Confluence REST v2 reads MUST execute via `api.asUser()`, never `api.asApp()`, when serving user requests or evaluating readiness.
- Stored KVS records (consumer titles, audit summaries, artifact links) MUST NOT leak information about restricted Jira issues or Confluence pages:
  - If the Confluence specification page returns 403/404 or Confluence is unlinked, return `LiveConfluenceSpec` (`availability: 'INACCESSIBLE'`) without exposing page title, space, or body metadata.
  - If a Jira issue returns 403/404, return `LiveJiraIssue` (`availability: 'UNAVAILABLE'`) without exposing summary, status, or assignee.
  - Inaccessible sources always trigger `BLOCKED` (`SPEC_INACCESSIBLE` or `TICKET_UNAVAILABLE`).

## 4. Artifact URL & Input Hygiene

- `artifactUrl` and `specPageUrl` MUST use `https://` and stay within `CONTRACT_LIMITS.MAX_URL_LENGTH` (2048 characters).
- The backend NEVER fetches arbitrary external artifact URLs (e.g., CI logs or PR URLs); artifacts are recorded as human-attested references, not independently authenticated by external network calls.
- Identifiers (`BoundedId`) are bounded (`3..64` chars, `[a-z0-9_-]`), and no credentials, API tokens, or private tenant data may appear in code, artifacts, or logs.

## 5. KVS Storage & Concurrency Threat Model

- Keys are isolated by `installationId`.
- KVS is **not** claimed to be immutable or tamper-proof.
- Competing edits against the same entity revision must fail with `CONFLICT_REVISION` using tested per-entity optimistic revision keys (`FAIL_IF_EXISTS` where supported), never silent last-write-wins overwrites or shared audit-head read-modify-write.
