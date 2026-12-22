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

- **Production Deployment Status:** Deployed version `2.0.0` (Major Version `2`, `2026-12-22T07:25:53.522Z`) via `forge deploy -e production --non-interactive` with `forge lint --non-interactive` reporting zero issues.
- **External Sharing (Judge Installation URL):**
  1. Sign in to the Atlassian Developer Console and open [Distribution Settings](https://developer.atlassian.com/console/myapps/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35/manage/distribution).
  2. Switch distribution status from **Not sharing** to **Sharing** (outside organization, unlicensed app) and complete required app details (vendor/team name, support URL, privacy policy URL, personal data declaration).
  3. Copy the generated Judge Installation URL and add it to `README.md`, `SunsetProof_Devpost_Draft.md`, and the Devpost submission form.
  4. Verify installation on a separate clean Jira + Confluence Cloud site (if available), confirming **Apps → SunsetProof** loads and missing-Confluence detection fails closed cleanly.
  5. Keep MCP/Rovo excluded: SunsetProof has no MCP/Rovo dependency.
