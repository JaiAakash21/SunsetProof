# SunsetProof Phase 0 foundation review

**Decision: GO for four-member parallel development.** Reviewed baseline `2f165693dd050a3d0e5c02c13a809c7f8b9edb86` on `develop` on 18 December 2026. The shared interfaces and platform smoke test are usable for independent work after the corrections below. This review does not approve release or claim concurrency safety.

## Critical findings and corrections

1. **Forge deployment blocker fixed.** Root `tsconfig.json` set `noEmit: true`, causing Forge CLI's TypeScript loader to fail with “TypeScript emitted no output” for `src/index.ts`. Removed that setting. `npm run typecheck` still invokes `tsc --noEmit`. A subsequent development deployment succeeded.
2. **Source authorization contract gap fixed.** `src/resolvers/contracts.ts` and `docs/CONTRACTS.md` now require live governing Confluence spec and relevant linked Jira access before returning API details, readiness counts, or audit data, and for consumer/evidence writes. Inaccessible required sources must produce generic unavailable outcomes without hidden identifiers or counts. This is a contract correction; the handlers still return `NOT_IMPLEMENTED`.
3. **KVS concurrency claim narrowed.** `docs/ARCHITECTURE.md` now marks the per-entity revision strategy as unproven. `kvs.set(..., { keyPolicy: 'FAIL_IF_EXISTS' })` is documented, but KVS `transaction.set` has no conditional or compare-and-swap option. The scaffold `api`/`consumer` keys are unversioned; default overwrites cannot reject same-base edits. Member 3 must prove versioned create-only records and consistent audit semantics with two concurrent same-base writes before any concurrency claim. Until then, only a disclosed single-writer governance demo is permitted.

## Contract and architecture assessment

- **Shared version:** `SCHEMA_VERSION = 1.2.0`; `FINGERPRINT_ALGORITHM_VERSION = sha256-adf-v1`. Both projects resolve `@sunsetproof/contracts` directly to `src/types.ts`; no duplicate frontend definitions were found. Strict TypeScript checks include `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- **Readiness:** `BLOCKED`, `REGISTRY_COMPLETE`, and `RETIREMENT_REVIEW_READY` plus 15 blocker and 5 warning codes are shared. The engine scaffold takes `evaluatedAt` as input, performs no I/O or clock read, and always returns `BLOCKED` with `INCOMPLETE_DATA`. Positive states require Member 2's rules and tests. `RETIREMENT_REVIEW_READY` remains forbidden without qualifying telemetry.
- **Evidence:** Shared records bind API, consumer, stable Jira issue ID and key, owner, spec page, both SHA-256 hashes, algorithm version, artifact, server-derived attester, timestamp, and outcome. The fingerprint interface includes parser limitations and conservative fallback. Actual normalization/fingerprinting is unimplemented, so its correctness is not yet validated.
- **Resolvers and identity:** All nine resolver operations have typed payload/data contracts and currently return explicit `NOT_IMPLEMENTED` (or validation failure for an unconfirmed seed); there is no fabricated resolver success. The auth scaffold fails closed for missing principal, installation, or site. Live Forge context extraction and `api.asUser()` source checks remain implementation gates.
- **Ownership:** Member 1 owns manifest, shared contracts and resolvers; Member 2 owns engine and fixtures; Member 3 owns services/security and integration tests; Member 4 owns UI. Changes to `src/types.ts` or resolver signatures require Member 1 coordination. The interfaces permit parallel work, with Member 3's concurrency result and Member 1's resolver wiring as integration points.
- **Manifest/platform:** Forge `nodejs24.x`, Jira global page, Custom UI, resolver, Jira required/Confluence optional compatibility, `storage:app`, Jira read and Confluence page/space read scopes pass Forge lint. The documented Jira enhanced `POST /rest/api/3/search/jql` pagination token and Confluence v2 page `body-format=atlas_doc_format` are supported; service calls are still scaffolds. Write scopes will be needed only when seeding or other source writes are implemented.

## Actual validation and platform smoke test

| Check | Result |
| --- | --- |
| Backend typecheck, UI typecheck, UI production build, unit scaffold, secret scan | Passed in the final `npm run validate` run after corrections: 0 TypeScript errors, Vite built 254 modules, 4/4 scaffold tests, 0 secret matches. |
| Forge lint | Passed, no issues, with CLI 16.1.0. |
| Development deploy | First attempt failed on root `noEmit`; retry after correction succeeded. Forge reported development app version `2.0.0`. |
| Jira/Confluence install | Installed to the authorized `goodfellas-codegeist.atlassian.net` site in development. Forge CLI listed `Jira (Required), Confluence`, app version 2, `Up-to-date`. Install prompts displayed `read:page:confluence`, `read:space:confluence`, `read:jira-work`, `read:jira-user`, and `storage:app`. Existing `codegeist-forge-lab` was untouched. |
| UI/resolver connection | Opened the SunsetProof Jira global page. Its embedded Custom UI loaded with a clearly labeled synthetic preview. Switching to Live Forge Resolver showed `Backend resolver returned NOT_IMPLEMENTED` from `getApiDetails`, confirming bridge-to-resolver connectivity and fail-closed scaffold behavior. |

The machine's global Forge CLI was broken (`tslib` missing), and Node 24.12.0 was below the CLI's supported Node 24 range. CLI 16.1.0 and Node 24.22.1 were run from isolated, ignored `.forge/` directories for lint and deployment; repository dependencies were not changed.

## Dependency advisory assessment

Current UI `npm audit --json` reports **five high findings, zero critical**, all from the single [`GHSA-c8x8-7fp4-3x9w`](https://github.com/advisories/GHSA-c8x8-7fp4-3x9w) ProseMirror paste XSS advisory. The installed path is `@forge/bridge@7.5.1` → `@atlaskit/adf-schema@56.7.3` → editor ProseMirror packages → `prosemirror-view@1.41.5/1.41.9` (affected below 1.42.3). The current UI source does not import or instantiate a ProseMirror editor, and a search of the production JS assets found no ProseMirror editor/paste symbols. This lowers current runtime applicability, but the vulnerable packages remain in the lockfile. `@forge/bridge@7.5.1` is the latest published Bridge version checked; npm's offered fix is a major downgrade to 5.8.0. Do not force that downgrade. Reassess if an editor is added or a supported Bridge/Atlaskit patch appears.

## Remaining platform gates

1. Member 3: prove or reject same-base KVS write conflict behavior and audit consistency in an integration test before enabling concurrent governance writes. Never infer compare-and-swap from KVS transaction atomicity.
2. Before release, verify live `api.asUser()` Jira and Confluence permission boundaries, pagination/429/404 behavior, dual fingerprint behavior, and installation/sharing on a non-contributor account. The install's displayed scopes verify requested permissions, not successful source-level API access. Optional MCP remains independent and is outside this review.

## Member start instructions

All four members branch from updated `develop`, install root/UI dependencies, and use `npm run validate` before PR. Work only within the owned paths in `AGENTS.md`; coordinate contract/resolver changes through Member 1.

- **Member 1 — `feat/platform-integration`:** Wire trusted Forge invocation identity, resolver validation, source-visibility checks, and typed responses. Preserve `NOT_IMPLEMENTED` until each operation is real. The Jira/Confluence install and live resolver smoke gate passed; next verify source-level permissions with real accessible/inaccessible records.
- **Member 2 — `feat/verification-engine`:** Implement the pure deterministic engine against `src/types.ts`; cover every listed fail-closed and UTC/status boundary with synthetic fixtures clearly marked `isSynthetic: true`.
- **Member 3 — `feat/atlassian-governance`:** Implement per-user Jira/Confluence reads, fingerprinting, authorization, and storage. Run the KVS concurrency spike first; keep a single-writer limitation if it fails. Add write scopes only with implemented seeding/source writes through Member 1.
- **Member 4 — `feat/frontend`:** Build on `@sunsetproof/contracts` and the typed bridge client. Keep synthetic previews visibly labeled and do not display a positive live readiness state until the real resolver returns one.

Platform references: [Forge KVS set and conflict policy](https://developer.atlassian.com/platform/forge/storage-reference/kvs-api/), [Forge KVS transactions](https://developer.atlassian.com/platform/forge/storage-reference/kvs-transactions/), [Forge multi-app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/), [Jira enhanced JQL search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/), [Confluence v2 pages](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page).
