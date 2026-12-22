# SunsetProof Installation & Deployment Guide

> **Important:** SunsetProof is an independent Forge application. Do **not** overwrite, repurpose, or uninstall `codegeist-forge-lab`.

> For the integrated candidate, follow the [release handoff](RELEASE_HANDOFF.md) and the manual synthetic demo.

## 1. Prerequisites

- Node.js **24.x** (Forge runtime `nodejs24.x`)
- Atlassian Forge CLI (`npm install -g @forge/cli`, authenticated via `forge login`)
- An Atlassian Cloud site with **Jira Cloud** (required) and **Confluence Cloud** (required functionally as the linked spec repository on the same site)

## 2. Local Setup & Build

```bash
cd sunsetproof
npm install
npm --prefix static/sunsetproof-ui install
npm run validate
```

## 3. Forge Registration & Deployment (Member 1)

`manifest.yml` is registered as the separate **sunsetproof** Forge application (`ari:cloud:ecosystem::app/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35`) inside Developer Space **Codegeist Forge Lab** (`d7e99817-5475-4d60-bb64-f4004bbc7064`). It does **not** share an app ID with `codegeist-forge-lab`.

1. Validate manifest syntax and scopes:
   ```bash
   forge lint --non-interactive
   ```
2. Build UI and deploy to development environment:
   ```bash
   npm run build:ui
   forge deploy -e development
   ```
3. Install on your Jira Cloud site and explicitly link Confluence:
   ```bash
   forge install --product jira --site <your-site>.atlassian.net -e development
   ```
   Follow the multi-app installation flow to approve scopes on both Jira and Confluence on the same site.

## 4. Scopes Declared in Phase 0

Core read and storage scopes in [`manifest.yml`](../manifest.yml):
- `storage:app` — Forge KVS persistence
- `read:jira-work` — Enhanced JQL search (`POST /rest/api/3/search/jql`) and issue reads
- `read:jira-user` — Active user/owner lookup
- `read:page:confluence` — Confluence REST v2 page reads (`GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format`)
- `read:space:confluence` — Space visibility and discovery

**Write scopes rule:** Per Baseline v1.2, write scopes (`write:jira-work`, `write:page:confluence`, etc.) MUST only be added once the corresponding seeder/transition operations are implemented and tested by Member 3.

## 5. Production Deployment & Judge Distribution

- **Production Deployment Status:** Deployed version `2.0.0` (Major Version `2`, `2026-12-22T07:25:53.522Z`) via `forge deploy -e production --non-interactive` with `forge lint --non-interactive` reporting zero issues. Installed on `goodfellas-codegeist.atlassian.net` (`99b0eb00-f256-441d-a487-58fa4291aa24`, Jira required + Confluence connected, Version `2`, `Up-to-date`).
- **External Sharing (`Sharing with anyone`):** Enabled in Atlassian Developer Console (`GoodFellas`, support `keshvajaiaakash@gmail.com`, stores personal data: `Yes`, unlicensed app, Jira + Confluence).
- **Privacy Policy (Public HTTPS):** https://gist.github.com/JaiAakash21/f01a5e8fcde3e04638ac0fbed63596df (repository copy in [PRIVACY.md](PRIVACY.md)).
- **Verified Judge Installation URL (`HTTP 200 OK`):**
  ```text
  https://developer.atlassian.com/console/install/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35?signature=AYABeGd%2B9kudlzhbZhh%2FmhMkl0gAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPgMKT%2Bd88GQC0IRhjRBEKb%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIDzV3XoTaRilcDYvMe%2F8dSFYp6zESjngnSpnoiY%2Fr1RW8RCytyog5S%2FsKtZhvqlC83tEuZgDkx56wKzl96kqh57d0%3D&product=jira&product=confluence
  ```
- **MCP/Rovo:** Excluded; SunsetProof has no MCP/Rovo dependency.
