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

## 5. Production Distribution Checklist (Before Dec 22 Submission)

1. Deploy cleanly to production (`forge deploy -e production`).
2. Enable **Sharing** outside organization in the Atlassian Developer Console (unlicensed app).
3. Verify installation on a clean non-contributor test site with both Jira and Confluence linked (or document site limitation if unavailable).
4. Verify missing-Confluence detection produces a clear `CONFLUENCE_NOT_LINKED` / `SPEC_INACCESSIBLE` state rather than silent failure.
5. Keep MCP/Rovo optional: core Jira Global Page flows must work even if Rovo MCP is disabled or unauthenticated.
