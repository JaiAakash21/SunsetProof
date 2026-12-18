# SunsetProof Architecture (Baseline v1.2)

## 1. Product & Scope

**SunsetProof** — *Evidence-Driven API Retirement Intelligence* — is an Atlassian Forge native application for Jira Cloud and Confluence Cloud.

- **Problem focus:** API owners and platform engineering teams lack verifiable proof that registered downstream consumers have migrated off an API specification before retirement review.
- **Evidence model:** Attributable human attestation (`VerificationEvidence`) bound to a Jira issue ID/key, owner account ID, Confluence spec page ID, dual SHA-256 contract/document hashes, fingerprint algorithm version, HTTPS artifact reference, and server-derived attester/timestamp.
- **Inventory scope:** Evaluates a bounded registered consumer inventory (`RegisteredConsumer`), not every possible caller in an enterprise.
- **Non-claims:** SunsetProof supports human review only; it never claims an API is guaranteed safe to retire and never automatically disables or shuts down an API.

## 2. Frozen Technology Stack

| Layer | Choice | Notes |
| :--- | :--- | :--- |
| Platform | Atlassian Forge Native (`nodejs24.x`) | `arm64`, `256 MB` memory |
| Backend | TypeScript + `@forge/resolver` + `@forge/api` | Entrypoint [`src/index.ts`](../src/index.ts) |
| Persistence | Forge KVS (`@forge/kvs`) | Installation-scoped independent keys |
| Frontend | React 19 + TypeScript Custom UI (`@forge/bridge`) | [`static/sunsetproof-ui/`](../static/sunsetproof-ui/) |
| Jira API | Jira Cloud REST API v3 | `POST /rest/api/3/search/jql` + individual issue reads |
| Confluence API | Confluence Cloud REST API v2 | `GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format` |
| Bonus Capability | Atlassian Rovo MCP (`rovo:mcp` + `action`) | Independent; core UI does not depend on MCP |

**Explicitly excluded:** External backend servers, paid LLM services/trials, Forge SQL, Teamwork Graph, and background triggers in P0.

## 3. Repository Module Layout

```text
sunsetproof/
├── manifest.yml              # Core Forge manifest (Jira globalPage + Custom UI + KVS/read scopes)
├── src/
│   ├── index.ts              # Forge backend handler export
│   ├── types.ts              # Single authoritative shared contracts (@sunsetproof/contracts)
│   ├── engine/               # Pure deterministic readiness engine (Member 2)
│   ├── services/             # KVS storage, Jira/Confluence APIs, fingerprinting, seeder (Member 3)
│   ├── security/             # Server-side auth context & source visibility boundary (Member 3)
│   ├── resolvers/            # Typed Forge resolver contracts & handlers (Member 1)
│   └── mcp/                  # Independent read-only Rovo MCP action contracts (Member 1)
├── static/sunsetproof-ui/    # React + TypeScript Custom UI (Member 4)
└── tests/
    ├── unit/engine/          # Pure engine unit tests (Member 2)
    ├── fixtures/engine/      # Shared 5-consumer Payment API synthetic fixtures (Member 2)
    └── integration/          # Tenant integration tests (Member 3)
```

## 4. Storage & Concurrency Design (KVS)

To prevent unbounded array contention and lost updates:
- Store API, consumer, evidence, audit, and seed records independently using installation-scoped keys defined in [`KvsKeys`](../src/services/index.ts):
  - `inst:<installationId>:api:<apiId>`
  - `inst:<installationId>:consumer:<apiId>:<consumerId>`
  - `inst:<installationId>:evidence:<apiId>:<consumerId>:<revision>`
  - `inst:<installationId>:audit:<apiId>:<eventId>`
  - `inst:<installationId>:seed`
- Prefix queries are paginated (`PaginatedReadResult<T>`). Incomplete reads set `complete: false` and force `BLOCKED`.
- **Concurrency gate:** Forge KVS `kvs.set` documents `FAIL_IF_EXISTS`, but KVS `transaction.set` does not expose that option or compare-and-swap. The unversioned `api` and `consumer` key builders above are only scaffold keys; writing revisions through them with default last-write-wins would lose concurrent edits. Member 3 must first prove a versioned create-only record design under two same-base writes and define how audit data is committed consistently. Until that spike passes, governance writes are limited to a disclosed single-writer demo and no optimistic-concurrency guarantee is claimed. Never use a shared audit-head read-modify-write.
- **Audit display:** Show the latest 100 events (`CONTRACT_LIMITS.MAX_AUDIT_DISPLAY_LIMIT`) without deleting historical records. KVS is never labeled immutable or tamper-proof.

## 5. Dual Contract Fingerprinting

- Normalizes Confluence ADF (`atlas_doc_format`) preserving heading hierarchy, API paths/methods, code blocks, numbers, meaningful link destinations, tables, and case.
- Computes two SHA-256 hashes under `FINGERPRINT_ALGORITHM_VERSION` (`sha256-adf-v1`):
  1. `contractHash`: Recognized contractual sections in stable order (falls back conservatively to full body when sections are absent, ambiguous, or unsupported, and reports parser limitations).
  2. `fullDocumentHash`: Entire normalized ADF body.
- **Drift semantics:**
  - Both hashes unchanged: No normalized drift.
  - `contractHash` changed: `STALE_EVIDENCE_VERSION` blocker.
  - Only `fullDocumentHash` changed: `NON_CONTRACT_DOCUMENT_CHANGE` warning requiring owner review/acknowledgment (`acknowledgedDocHash`) or re-attestation; positive readiness is withheld as `BLOCKED` until resolved.
  - `algorithmVersion` changed: `FINGERPRINT_ALGORITHM_MISMATCH` blocker requiring re-attestation.

## 6. Independent Rovo MCP Configuration (Bonus Capability)

Per Baseline v1.2, the core Custom UI app is **not** coupled to Rovo or MCP availability. Therefore, `rovo:mcp` and `action` modules are omitted from the Phase 0 core `manifest.yml` until the time-boxed authenticated MCP spike passes on the lab tenant.

When Member 1 runs the authenticated MCP spike, add the following independent configuration to `manifest.yml` (referencing [`src/mcp/index.ts`](../src/mcp/index.ts)):

```yaml
app:
  rovo:
    tag: sunsetpr          # <= 8 chars
    description: Verify API migration evidence and retirement readiness. # <= 100 chars
    keywords:              # total character length <= 50 chars (31 chars)
      - API retirement
      - migration
      - evidence

modules:
  action:
    - key: get-api-readiness
      name: Get API Retirement Readiness
      function: sunsetproof-resolver
      actionVerb: GET
      description: Evaluate migration readiness for a registered API using caller permissions.
      inputs:
        apiId:
          title: API ID
          type: string
          required: true
          description: Bounded identifier of the registered API.
  rovo:mcp:
    - key: sunsetproof-mcp
      name: SunsetProof MCP Tools
      tools:
        - get-api-readiness
```

All MCP actions MUST remain `actionVerb: GET` (read-only), execute under `api.asUser()`, and invoke the exact same authorization boundary and pure engine as Custom UI resolvers.
