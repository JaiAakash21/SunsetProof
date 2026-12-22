# SunsetProof

**Evidence-Driven API Retirement Intelligence** — Review attributable migration proof and contract drift before deciding whether to retire an API.

Built by **Team GoodFellas** for Atlassian Codegeist 2026 · **Apps for Software Teams**.

SunsetProof brings Jira migration tickets, Confluence API specifications, owner attestations, and evidence revisions together in a Forge-hosted Jira global page. A deterministic dual SHA-256 fingerprint detects contractual changes separately from broader editorial changes. Readiness is recalculated from the caller's live authorized sources (`api.asUser()`), not cached checkboxes or Jira ticket status alone.

> **Governance & Scope Notice:** **Supports human review only.** SunsetProof reports `BLOCKED` or `REGISTRY_COMPLETE`; it never asserts absolute retirement safety, never auto-retires an API, and never independently verifies external CI artifacts. Manual registry only; automatic discovery, telemetry, Rovo/MCP, and automated demo seeding are not shipped in this release.

## Production Release Status

- **Forge App ID:** `ari:cloud:ecosystem::app/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35` (separate from `codegeist-forge-lab`)
- **Production Deployment:** Version `2.0.0` (Major Version `2`, deployed `2026-12-22T07:25:53.522Z`, `Runs on Atlassian` eligible)
- **External Sharing:** Enabled (`Sharing with anyone`, unlicensed Forge app for Jira + Confluence)
- **Privacy Policy:** https://gist.github.com/JaiAakash21/f01a5e8fcde3e04638ac0fbed63596df (source copy in [docs/PRIVACY.md](docs/PRIVACY.md))
- **Judge Installation URL (Jira + Confluence):**
  https://developer.atlassian.com/console/install/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35?signature=AYABeGd%2B9kudlzhbZhh%2FmhMkl0gAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPgMKT%2Bd88GQC0IRhjRBEKb%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIDzV3XoTaRilcDYvMe%2F8dSFYp6zESjngnSpnoiY%2Fr1RW8RCytyog5S%2FsKtZhvqlC83tEuZgDkx56wKzl96kqh57d0%3D&product=jira&product=confluence

## Installing SunsetProof (Judges & Site Admins)

1. Open the **Judge Installation URL** above (verified `HTTP 200 OK`, displays `sunsetproof`, `For Jira, Confluence`, and all 5 scopes).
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
