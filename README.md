# SunsetProof

**Evidence-Driven API Retirement Intelligence** — Don't retire an API until you can prove it's safe.

Built by **Team GoodFellas** for Atlassian Codegeist 2026 · Apps for Software Teams.

SunsetProof brings Jira migration tickets, Confluence API specifications, owner attestations and evidence revisions together in a Forge-hosted Jira global page. A deterministic dual SHA-256 fingerprint detects changes to the contract separately from broader documentation changes. Readiness is recalculated from the caller's live authorized sources, not just previous checkboxes or a ticket's status.

**Supports human review only.** The MVP reports BLOCKED or REGISTRY COMPLETE; it never asserts absolute retirement safety, auto-retires an API, or independently verifies an external artifact. Manual registry only; discovery and telemetry are not evaluated.

## Integration candidate

The four member implementations are integrated using the registered Forge manifest and shared TypeScript contracts. The actual resolver now invokes governance, Jira/Confluence readers, KVS journal storage and the engine. The frontend runs inside Forge by default. Automatic seeding and MCP are not shipped; synthetic demo data is configured manually and explicitly labeled.

Local validation is not evidence of a real tenant deployment. See [Release handoff](docs/RELEASE_HANDOFF.md) for the exact release gates and limitations.

## Build

Requires Node.js 24 and Forge CLI authenticated with a contributor account.

```bash
npm ci
npm --prefix static/sunsetproof-ui ci
npm run validate
forge lint --non-interactive
```

- [Release handoff, manual demo and submission checklist](docs/RELEASE_HANDOFF.md)
- [Architecture](docs/ARCHITECTURE.md) and [shared contracts](docs/CONTRACTS.md)
- [Approved baseline v1.2](docs/SunsetProof_Baseline_v1.2.md)
- [Installation](docs/INSTALLATION.md)
- [Security](docs/SECURITY.md)
- [Team workflow](docs/TEAM_WORKFLOW.md)
