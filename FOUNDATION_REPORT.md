# SunsetProof — Phase 0 Foundation Report

**Team:** GoodFellas | **Event:** Atlassian Codegeist 2026 | **Baseline:** v1.2 (18 December 2026 IST)
**Review Status:** **PENDING CODEX REVIEW** *(Do NOT declare approved for parallel feature development until Codex review is complete.)*

> **Scope Notice:** This report documents the Phase 0 shared engineering foundation only. Full product features are intentionally left unimplemented (`NOT_IMPLEMENTED` / fail-closed scaffolds) and parallel feature development must wait for Codex foundation review sign-off.

---

## 1. Files Created

- **Root & Config:** `manifest.yml`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.mts`, `.gitignore`, `README.md`, `AGENTS.md`, `FOUNDATION_REPORT.md`
- **CI:** `.github/workflows/ci.yml`
- **Backend & Shared Contracts (`src/`):**
  - `src/types.ts` (authoritative shared contracts consumed via `@sunsetproof/contracts`)
  - `src/index.ts`
  - `src/engine/index.ts`
  - `src/security/index.ts`
  - `src/services/index.ts`
  - `src/resolvers/contracts.ts`
  - `src/resolvers/index.ts`
  - `src/mcp/index.ts`
- **Custom UI Frontend (`static/sunsetproof-ui/`):**
  - `static/sunsetproof-ui/package.json`, `static/sunsetproof-ui/package-lock.json`, `static/sunsetproof-ui/tsconfig.json`, `static/sunsetproof-ui/vite.config.ts`, `static/sunsetproof-ui/index.html`
  - `static/sunsetproof-ui/src/main.tsx`, `static/sunsetproof-ui/src/App.tsx`
  - `static/sunsetproof-ui/src/api/bridgeClient.ts`
  - `static/sunsetproof-ui/src/components/ReadinessBadge.tsx`
  - `static/sunsetproof-ui/src/hooks/useSunsetProofData.ts`
  - `static/sunsetproof-ui/src/mocks/paymentApiMocks.ts`
  - `static/sunsetproof-ui/src/views/DashboardShell.tsx`
- **Tests & Fixtures (`tests/`):**
  - `tests/fixtures/engine/paymentApiFixtures.ts` (5-consumer synthetic Payment API dataset, 10 scenarios)
  - `tests/unit/engine/engineScaffold.test.ts`
  - `tests/integration/README.md`
- **Documentation (`docs/`):**
  - `docs/ARCHITECTURE.md`, `docs/SunsetProof_Baseline_v1.2.md`, `docs/CONTRACTS.md`, `docs/SECURITY.md`, `docs/INSTALLATION.md`, `docs/TEAM_WORKFLOW.md`, `docs/DEMO.md`

---

## 2. Shared Contracts Defined (`src/types.ts`)

All 18 required contracts are strictly typed with zero `any`:
- `ApiRegistry`, `RegisteredConsumer`, `VerificationEvidence`, `SpecFingerprint`
- `LiveJiraIssue` (discriminated union `AVAILABLE | UNAVAILABLE`), `LiveConfluenceSpec` (discriminated union `AVAILABLE | INACCESSIBLE`)
- `ReadinessInput`, `ReadinessResult`, `ReadinessBlocker`, `ReadinessWarning`
- `AuditEvent`, `DiscoveryCandidate` (discriminated union `UNRESOLVED | LINKED_TO_CONSUMER | DISMISSED_FALSE_POSITIVE`), `TelemetryAttestation`
- `UserAuthorizationContext` (discriminated union `authenticated: true | false`)
- `ResolverRequest` (discriminated union), `ResolverResponse<TData>` (discriminated union), `ApplicationError`, `DemoSeedResult` (discriminated union)

Readiness states (`BLOCKED`, `REGISTRY_COMPLETE`, `RETIREMENT_REVIEW_READY`), all 15 blocker codes, 5 warning codes, shared validation guards (`isValidBoundedId`, `isValidSha256Hex`, `isValidDateOnlyUtc`, `isValidIsoUtcTimestamp`, `isValidHttpsUrl`), and explicit disclaimers (`SAFETY_DISCLAIMER`, `MANUAL_REGISTRY_COVERAGE_CAVEAT`) are frozen in `src/types.ts`.

---

## 3. Resolver Contracts

Defined in `src/resolvers/contracts.ts` and scaffolded in `src/resolvers/index.ts` (all returning explicit `NOT_IMPLEMENTED`, never fabricated success):
- `listApis` (cursor-paginated `1..50`, default `25`)
- `getApiDetails` (loads full consumer pagination + propagates `consumersComplete`)
- `registerApi` (admin/platform owner + live spec read check)
- `registerConsumer` (API owner/maintainer + live Jira access if issue linked)
- `getApiReadiness` (live spec + `api.asUser()` Jira reads + full pagination)
- `submitEvidence` (consumer owner or API owner/maintainer; server-derived `attesterAccountId`)
- `acknowledgeDocChange` (consumer owner or API owner/maintainer; binds `acknowledgedDocHash`)
- `getAuditHistory` (cursor-paginated append-only query, latest 100 displayed)
- `seedDemo` (admin + `confirmSyntheticSeed: true`, checkpointed)

---

## 4. Module Ownership

| Member | Branch | Owned Paths |
| :--- | :--- | :--- |
| Member 1 — Platform & Integration | `feat/platform-integration` | `manifest.yml`, `src/index.ts`, `src/types.ts`, `src/resolvers/`, `src/mcp/`, `.github/workflows/` |
| Member 2 — Verification Engine | `feat/verification-engine` | `src/engine/`, `tests/unit/engine/`, `tests/fixtures/engine/` |
| Member 3 — Atlassian Integration & Governance | `feat/atlassian-governance` | `src/services/`, `src/security/`, `tests/integration/` |
| Member 4 — Frontend | `feat/frontend` | `static/sunsetproof-ui/` |

---

## 5. Build and Validation Results

Observed after final edits on `2026-12-18`:
- **Root dependency install:** `npm install` — 86 packages installed (`@forge/api@^8.6.1`, `@forge/kvs@^2.1.5`, `@forge/resolver@^2.0.2`, `typescript@^5.9.3`, `vitest@^4.0.0`, `@types/node@^24.0.0`).
- **UI dependency install:** `npm --prefix static/sunsetproof-ui install` — 171 packages audited (`@forge/bridge@^7.5.1`, `react@^19.2.0`, `react-dom@^19.2.0`, `vite@^7.3.0`).
- **Backend TypeScript check (`npm run typecheck`):** Passed (exit code 0, 0 errors).
- **Frontend TypeScript check (`npm run typecheck:ui`):** Passed (exit code 0, 0 errors).
- **Frontend Vite production build (`npm run build:ui`):** Passed in 1.58s (`build/index.html`, `build/assets/index-*.js`).
- **Unit test scaffold (`npm run test:unit`):** Passed — 1 test file (`tests/unit/engine/engineScaffold.test.ts`), 4 tests passed (0 skipped).
- **Secret exposure scan (`npm run check:secrets`):** Passed — 0 matches.
- **Deployment status:** Not deployed to Jira/Confluence tenant in Phase 0 (registration only; no deployment claimed).

---

## 6. Manifest Validation Results

- Registered as a **brand-new separate app** (`sunsetproof`, `ari:cloud:ecosystem::app/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35`) inside Developer Space `Codegeist Forge Lab` (`d7e99817-5475-4d60-bb64-f4004bbc7064`). Existing `codegeist-forge-lab` was not modified.
- `forge lint --non-interactive` passed with **No issues found.** (Forge CLI `16.1.0`; CLI noted `16.2.0` is available).
- Validated configuration in `manifest.yml`:
  - `jira:globalPage` (`sunsetproof-global-page`) wired to `sunsetproof-ui` resource and `sunsetproof-resolver` function (`index.handler`).
  - `app.runtime.name: nodejs24.x` (`memoryMB: 256`, `architecture: arm64`).
  - `app.compatibility`: `jira.required: true`, `confluence.required: false`.
  - Minimal read + storage scopes: `storage:app`, `read:jira-work`, `read:jira-user`, `read:page:confluence`, `read:space:confluence`.
  - Core manifest does **not** depend on `rovo:mcp` or `action` availability (documented separately in `docs/ARCHITECTURE.md`).

---

## 7. Dependency Advisories

- **Root (`npm audit`):** `0 vulnerabilities`.
- **Custom UI (`npm --prefix static/sunsetproof-ui audit`):** `5 high severity vulnerabilities` in transitive dependency `prosemirror-view <1.42.3` (`GHSA-c8x8-7fp4-3x9w`, paste-handling XSS) pulled through `@forge/bridge@^7.5.1` -> `@atlaskit/adf-schema` -> `@atlaskit/editor-prosemirror`.
  - **Impact & Mitigation:** SunsetProof Custom UI does not instantiate ProseMirror rich-text paste editors. Running `npm audit fix --force` would downgrade `@forge/bridge` to `5.8.0` (breaking change); track upstream `@forge/bridge` / `@atlaskit/adf-schema` patches before release.

---

## 8. Remaining Blockers / Platform Gates (To Execute Next)

1. **Tenant Deployment & Multi-App Install Gate:** Run `forge deploy -e development` and `forge install --product jira --site <site> -e development` (linking Confluence on the same site) to verify live Jira + Confluence compatibility and `CONFLUENCE_NOT_LINKED` detection.
2. **KVS Optimistic Concurrency Spike (Member 3):** Verify actual Forge KVS `FAIL_IF_EXISTS` / transaction behavior under two concurrent same-base writes before claiming race protection.
3. **Authenticated Rovo MCP Spike (Member 1, time-boxed):** Verify authenticated `rovo:mcp` + GET `action` invocation and non-permitted user isolation separately from core UI; if lab OAuth consent remains blocked after 60 minutes, keep MCP decoupled and disclose.
4. **Production Sharing & Non-Contributor Install Check:** Validate unlicensed production sharing link and clean-site installation before Dec 21 freeze.

---

## 9. Commands Required for Teammates to Start

```bash
cd sunsetproof
git fetch --all
git checkout <your-feature-branch>   # e.g. feat/verification-engine
npm install
npm --prefix static/sunsetproof-ui install
npm run validate
forge lint --non-interactive
```

---

## 10. Explicit List of Unfinished Functionality

- `src/engine/index.ts`: `evaluateApiReadiness` is a fail-closed Phase 0 scaffold returning `BLOCKED` (`SCAFFOLD_NOT_IMPLEMENTED`); full rule evaluation, UTC sunset boundary checks, and telemetry gating remain for Member 2.
- `src/services/index.ts`: KVS optimistic revision persistence, Jira REST v3 (`POST /rest/api/3/search/jql` + individual issue reads with bounded 429/5xx retries), Confluence REST v2 (`GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format`), SHA-256 ADF dual fingerprinting, and checkpointed demo seeder are interface definitions only (Member 3).
- `src/security/index.ts`: Live role lookup (`ADMIN`, `API_OWNER`, `API_MAINTAINER`, `CONSUMER_OWNER`) and permission boundary wiring are scaffolds (Member 3).
- `src/resolvers/index.ts`: All 9 resolvers return explicit `NOT_IMPLEMENTED` responses until wired to `src/services/`, `src/security/`, and `src/engine/` (Member 1).
- `src/mcp/index.ts`: Read-only MCP actions (`getApiReadiness`, `listRetirementBlockers`, `checkEvidenceFreshness`, `getAuditHistory`) return `NOT_IMPLEMENTED` and are not yet registered in `manifest.yml` pending the authenticated MCP spike (Member 1).
- `static/sunsetproof-ui/`: Full interactive views (API registration, consumer registration, evidence submission modal, doc-change acknowledgment, audit timeline, demo seeder UI, accessibility audit) remain for Member 4.
- `tests/integration/`: Live Atlassian tenant integration tests remain for Member 3.
