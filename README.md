# SunsetProof

**Evidence-Driven API Retirement Intelligence** — *Don't retire an API until you can prove it's safe.*

> **Governance Notice:** SunsetProof supports human review only. It never asserts absolute safety to retire an API and never automatically shuts down an API.

Built by **Team GoodFellas** for **Atlassian Codegeist 2026** (*Apps for Software Teams*).

## Phase 0 Foundation Status

This repository currently contains the **Phase 0 Shared Engineering Foundation** aligned with **SunsetProof — Final Implementation Baseline v1.2**:
- Frozen single-source TypeScript contracts ([`src/types.ts`](src/types.ts)) shared across backend and Custom UI via `@sunsetproof/contracts`.
- Pure deterministic engine interface ([`src/engine/index.ts`](src/engine/index.ts)) and 10 synthetic Payment API fixtures ([`tests/fixtures/engine/paymentApiFixtures.ts`](tests/fixtures/engine/paymentApiFixtures.ts)).
- Explicit `NOT_IMPLEMENTED` Forge resolver scaffolds ([`src/resolvers/index.ts`](src/resolvers/index.ts)) and independent Rovo MCP action contracts ([`src/mcp/index.ts`](src/mcp/index.ts)).
- Atlassian integration, security boundary, and KVS key builder interfaces ([`src/services/index.ts`](src/services/index.ts), [`src/security/index.ts`](src/security/index.ts)).
- React + TypeScript Custom UI shell ([`static/sunsetproof-ui/`](static/sunsetproof-ui/)) with synthetic mock preview sharing the exact backend contracts.

## Quick Commands

```bash
# Install backend + test dependencies
npm install

# Install Custom UI dependencies
npm --prefix static/sunsetproof-ui install

# Validate TypeScript, UI build, unit tests, and secret checks
npm run validate

# Validate Forge manifest
npx --no-install forge lint || forge lint
```

## Documentation

- [AGENTS.md](AGENTS.md) — Mandatory rules for all development agents and contributors
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, frozen stack, KVS concurrency, and MCP separation
- [docs/CONTRACTS.md](docs/CONTRACTS.md) — Shared contracts, readiness semantics, resolver specs, and fixture outcomes
- [docs/SECURITY.md](docs/SECURITY.md) — Authorization model, `api.asUser()`, and source visibility boundaries
- [docs/INSTALLATION.md](docs/INSTALLATION.md) — Forge registration, Jira/Confluence prerequisites, and deployment guide
- [docs/TEAM_WORKFLOW.md](docs/TEAM_WORKFLOW.md) — 4-member ownership, Git branches, and PR workflow
- [docs/DEMO.md](docs/DEMO.md) — End-to-end Payment API demo script and synthetic fallback instructions
- [FOUNDATION_REPORT.md](FOUNDATION_REPORT.md) — Phase 0 validation report and teammate onboarding checklist
