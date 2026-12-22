# SunsetProof

**Evidence-Driven API Retirement Intelligence** — Review attributable migration proof and contract drift before deciding whether to retire an API.

Built by **Team GoodFellas** for Atlassian Codegeist 2026 · **Apps for Software Teams**.

SunsetProof brings Jira migration tickets, Confluence API specifications, owner attestations, and evidence revisions together in a Forge-hosted Jira global page. A deterministic dual SHA-256 fingerprint detects contractual changes separately from broader editorial changes. Readiness is recalculated from the caller's live authorized sources (`api.asUser()`), not cached checkboxes or Jira ticket status alone.

> **Governance & Scope Notice:** **Supports human review only.** SunsetProof reports `BLOCKED` or `REGISTRY_COMPLETE`; it never asserts absolute retirement safety, never auto-retires an API, and never independently verifies external CI artifacts. Manual registry only; automatic discovery, telemetry, Rovo/MCP, and automated demo seeding are not shipped in this release.

## Production Release Status

- **Forge App ID:** `ari:cloud:ecosystem::app/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35` (separate from `codegeist-forge-lab`)
- **Production Deployment:** Version `2.0.0` (Major Version `2`, deployed `2026-12-22T07:25:53.522Z`, `Runs on Atlassian` eligible)
- **Judge Installation URL:** *Pending external sharing activation in Atlassian Developer Console (`https://developer.atlassian.com/console/myapps/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35/manage/distribution`)*

## Installing SunsetProof (Judges & Site Admins)

1. Open the **Judge Installation URL** once external sharing is enabled in the Atlassian Developer Console (see [docs/INSTALLATION.md](docs/INSTALLATION.md)).
2. Choose an Atlassian Cloud site with **both Jira Cloud and Confluence Cloud** connected on the same site.
3. Approve the five minimal scopes (`storage:app`, `read:jira-work`, `read:jira-user`, `read:page:confluence`, `read:space:confluence`).
4. In Jira, navigate to **Apps → SunsetProof**.
5. Follow the 5-minute manual synthetic evaluation walkthrough in [SunsetProof_Devpost_Draft.md](SunsetProof_Devpost_Draft.md#6-judge-installation--testing-instructions) or [docs/RELEASE_HANDOFF.md](docs/RELEASE_HANDOFF.md#manual-synthetic-demo-no-automated-seeding-or-write-scopes).

## Local Build & Validation

Requires Node.js 24 and Atlassian Forge CLI authenticated with a contributor account:

```bash
npm ci
npm --prefix static/sunsetproof-ui ci
npm run validate
forge lint --non-interactive
```

## Documentation

- [Devpost Submission Package & `<5m` Demo Script](SunsetProof_Devpost_Draft.md)
- [Release Handoff, Manual Demo & Checklist](docs/RELEASE_HANDOFF.md)
- [Installation & Production Distribution Guide](docs/INSTALLATION.md)
- [Architecture](docs/ARCHITECTURE.md) & [Shared Contracts](docs/CONTRACTS.md)
- [Approved Baseline v1.2](docs/SunsetProof_Baseline_v1.2.md)
- [Security Model](docs/SECURITY.md) & [Team Workflow](docs/TEAM_WORKFLOW.md)
