# AGENTS.md — SunsetProof Engineering Rules

Every developer and AI coding agent MUST read this file completely before modifying any file in `sunsetproof/`.

## 1. Project Purpose

**SunsetProof** is an Atlassian Forge native application providing **Evidence-Driven API Retirement Intelligence** for Jira Cloud and Confluence Cloud.

Core principles:
- Retirement evidence is **attributable human attestation of migration**, not independent validation of external CI or production telemetry.
- SunsetProof evaluates a **bounded registered consumer inventory**, not every possible API caller.
- SunsetProof **supports human review** and **never claims an API is guaranteed safe to retire** or shuts down an API automatically.

## 2. Architecture Constraints (Frozen Baseline v1.2)

- **Platform:** Atlassian Forge native application (`nodejs24.x`).
- **Backend:** TypeScript (`src/`), `@forge/resolver`, `@forge/api`, `@forge/kvs`.
- **Frontend:** React + TypeScript Custom UI (`static/sunsetproof-ui/`) using `@forge/bridge`.
- **APIs:**
  - Jira Cloud REST API v3 (`POST /rest/api/3/search/jql` with pagination token + individual issue reads; NEVER deprecated search endpoints).
  - Confluence Cloud REST API v2 (`GET /wiki/api/v2/pages/{id}` with `body-format=atlas_doc_format`).
- **Fingerprinting:** Deterministic SHA-256 dual contract fingerprinting (`contractHash` + `fullDocumentHash`) with explicit `algorithmVersion`.
- **Engine:** Pure deterministic `evaluateApiReadiness(input: ReadinessInput): ReadinessResult`.
- **Bonus MCP:** Independent read-only capability (`src/mcp/`); core UI MUST NOT depend on MCP or Rovo availability.
- **Prohibited Stack Elements:**
  - NO external backend servers.
  - NO paid LLM services or trials.
  - NO Forge SQL.
  - NO Teamwork Graph.
  - NO background triggers in P0.
  - Do NOT modify, overwrite, repurpose, or uninstall `codegeist-forge-lab`.

## 3. Module Ownership

Each developer works strictly within their assigned modules on their dedicated feature branch:

| Member | Role | Branch | Owned Paths |
| :--- | :--- | :--- | :--- |
| Member 1 | Platform & Integration | `feat/platform-integration` | `manifest.yml`, `src/index.ts`, `src/types.ts`, `src/resolvers/`, `src/mcp/`, `.github/workflows/` |
| Member 2 | Verification Engine | `feat/verification-engine` | `src/engine/`, `tests/unit/engine/`, `tests/fixtures/engine/` |
| Member 3 | Atlassian Integration & Governance | `feat/atlassian-governance` | `src/services/`, `src/security/`, `tests/integration/` |
| Member 4 | Frontend | `feat/frontend` | `static/sunsetproof-ui/` |

**Rule:** Do NOT modify files outside your assigned workstream unless coordinated via pull request and reviewed by the owning member.

## 4. Shared Interface Rules

1. `src/types.ts` (`@sunsetproof/contracts`) is the **single authoritative contract definition** for both backend and Custom UI.
2. **Do not duplicate types** inside `static/sunsetproof-ui/` or other subdirectories.
3. **Never use `any`** as a shortcut. Strict TypeScript flags (`strict`, `noImplicitAny`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) are enabled across both projects.
4. Any modification to `src/types.ts` or resolver signatures MUST be coordinated with **Member 1** before merging.
5. Unfinished resolvers MUST return explicit `NOT_IMPLEMENTED` responses — never fabricated success.
6. The pure engine (`src/engine/`) MUST NOT perform network calls, Forge KVS calls, AI inference, hidden clock reads (`Date.now()`, `new Date()`), or UI logic.

## 5. Testing Requirements

- **Member 2 (Engine):** Unit tests for deterministic normalization, contract vs. non-contract changes, code/table/link changes, parser fallbacks, missing/stale/failed/mismatched evidence, empty registry, UTC date-only and statusCategory boundaries, unknown/incomplete context, disabled telemetry, and unresolved discovery candidates.
- **Member 3 (Integration & Governance):** Integration tests for paginated Jira/Confluence reads, evidence persistence, permission boundaries, two concurrent same-base optimistic revision edits, audit consistency, resumable seeder retries, and HTTP 429/404 handling.
- **Member 1 (Platform & MCP):** Resolver contract verification; if MCP spike passes, discovery, authenticated invocation, identity isolation, read-only proof, and UI parity tests.
- **Member 4 (Frontend):** TypeScript typecheck, Vite production build, accessibility/keyboard checks, and contract parity with `@sunsetproof/contracts`.
- Synthetic fixtures and mock data MUST be explicitly marked `isSynthetic: true` and distinguished from live tenant data.

## 6. Security Requirements

1. **Never trust client-supplied identity, accountId, or roles.** Derive caller identity exclusively from Forge invocation context. Unknown principal or missing installation fails closed.
2. **Source-level permission checks (`api.asUser()`):** Require live access to the governing Confluence spec and linked Jira issues before returning details. Never bypass Jira/Confluence restrictions using stored KVS metadata or artifact links.
3. **Zero identifier leakage on inaccessible sources:** Return redacted unavailable models (`SPEC_INACCESSIBLE` / `TICKET_UNAVAILABLE`) without leaking titles, summaries, assignees, or hidden counts.
4. **No arbitrary URL fetching:** Validate HTTPS URLs (`<= 2048` chars); never fetch arbitrary external artifact URLs from the backend.
5. **No secrets or private tenant data in repo, logs, or artifacts.** Run secret scans before pushing.
6. **GET / MCP tools MUST be strictly read-only** and enforce the exact same authorization boundary as UI resolvers.

## 7. Definition of Done

A feature branch PR is ready to merge into `develop` only when:
- [ ] Only owned module files (or coordinated contract changes) are modified.
- [ ] `npm run typecheck` and `npm run typecheck:ui` pass with 0 errors.
- [ ] `npm run build:ui` succeeds cleanly.
- [ ] Relevant unit/integration tests pass without skipped or relaxed assertions.
- [ ] `npm run check:secrets` passes with 0 matches.
- [ ] `forge lint` passes cleanly on `manifest.yml` changes.
- [ ] Documentation in `docs/` is updated if behavior or installation steps changed.

## 8. Prohibited Scope Changes

- Do NOT introduce external backends, databases, Forge SQL, Teamwork Graph, or paid LLM APIs.
- Do NOT claim `RETIREMENT_REVIEW_READY` unless the optional qualifying telemetry workflow is implemented and all conditions pass.
- Do NOT represent KVS as immutable or tamper-proof, and do NOT implement a shared audit-head read-modify-write claiming concurrency safety.
- Do NOT force-push to `main` or `develop`, and do NOT alter `codegeist-forge-lab`.
