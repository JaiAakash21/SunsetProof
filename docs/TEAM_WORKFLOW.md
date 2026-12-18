# Team Workflow & Module Ownership (GoodFellas)

## 1. Branch Strategy

| Branch | Purpose | Protection Rule |
| :--- | :--- | :--- |
| `main` | Stable, submission-ready releases | PRs only from `develop` after full validation |
| `develop` | Shared integration branch | Feature PRs merge here; CI must pass |
| `feat/platform-integration` | Member 1 feature branch | Resolvers, manifest, types coordination, MCP, CI |
| `feat/verification-engine` | Member 2 feature branch | Pure deterministic engine, unit tests, fixtures |
| `feat/atlassian-governance` | Member 3 feature branch | KVS persistence, Jira/Confluence APIs, security, integration tests |
| `feat/frontend` | Member 4 feature branch | Custom UI views, components, hooks, mocks |

**Rules:**
- Never commit directly to `main` or force-push any shared branch.
- Never commit credentials, API tokens, `.env` files, or private tenant data.

## 2. Workstream Ownership

### Member 1 — Platform & Integration (`feat/platform-integration`)
- `manifest.yml`
- `src/index.ts`
- `src/types.ts` (shared contract steward)
- `src/resolvers/`
- `src/mcp/`
- `.github/workflows/`

### Member 2 — Verification Engine (`feat/verification-engine`)
- `src/engine/`
- `tests/unit/engine/`
- `tests/fixtures/engine/`

### Member 3 — Atlassian Integration & Governance (`feat/atlassian-governance`)
- `src/services/`
- `src/security/`
- `tests/integration/`

### Member 4 — Frontend (`feat/frontend`)
- `static/sunsetproof-ui/`

## 3. Shared Contract Change Protocol

1. All types in [`src/types.ts`](../src/types.ts) are frozen at Phase 0.
2. If Member 2, 3, or 4 needs a new field or error code, open a small PR targeting `develop` (or coordinate directly with Member 1) updating `src/types.ts` and `docs/CONTRACTS.md` first.
3. Both backend (`npm run typecheck`) and frontend (`npm run typecheck:ui && npm run build:ui`) must pass before merging any contract update.
