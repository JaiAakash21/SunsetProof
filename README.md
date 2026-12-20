# SunsetProof — Frontend (`static/sunsetproof-ui`)

Evidence-driven API retirement governance UI built with **React + TypeScript + Vite**, **plain CSS** (no UI library), and **hash-based routing**.

SunsetProof connects Jira migration tickets, Confluence API specifications, and attributable migration evidence. A completed Jira ticket never proves migration evidence is still valid against the latest specification. It never shuts down an API and never claims an API is "safe to retire."

## Architecture & Swappable Contracts

- **Single contract import (`@sunsetproof/contracts`)**: Every component and client imports types exclusively from `@sunsetproof/contracts`. Right now `tsconfig.json` and `vite.config.ts` alias `@sunsetproof/contracts` to `src/contracts/index.ts` (matching v1.2.0) so this frontend runs standalone. When placed inside `static/sunsetproof-ui/` in Team GoodFellas' monorepo, simply remove that local alias and resolve `@sunsetproof/contracts` from the workspace package.
- `src/clients/types.ts` — Shared `SunsetProofClient` interface returning `Result<T>` (`{ ok: true; data }` | `{ ok: false; error: { code, message } }`).
- `src/clients/mockClient.ts` — In-memory synthetic preview client using real **Web Crypto SHA-256** dual fingerprinting (`contractHash` and `documentHash`), deterministic readiness evaluation, append-only audit events, and simulated role enforcement (`owner`, `viewer`, `none`).
- `src/clients/forgeClient.ts` — Atlassian Forge Custom UI adapter wired to `@forge/bridge` via a **lazy dynamic import** guarded by `isForgeHostAvailable()` so it never throws outside Atlassian Cloud. Inside Jira/Confluence Cloud (or `forge tunnel`), it auto-detects the host via `view.getContext()` and calls the real backend resolvers without ever falling back to synthetic data.
- `src/styles/app.css` — Plain CSS enterprise design system with architectural left sidebar rail, hairline KPI ledger band, Tickets-Done vs. Current-Evidence meter, light/dark mode (`prefers-color-scheme`), reduced-motion compliance, WCAG AA contrast, and responsive mobile navigation.

## Routes (Hash-based)

| Route | Screen |
| --- | --- |
| `#/` | Dashboard (ledger metrics, Tickets vs. Evidence meter, search/filter, API table) |
| `#/apis/new` | Register deprecated API form |
| `#/apis/:id` | API details (Why this status, match/drift SHA-256 comparison, document acknowledgement, consumer table) |
| `#/apis/:id/consumers/new` | Register consumer form |
| `#/apis/:id/evidence/:consumerId` | Submit / re-attest migration evidence & revision history |
| `#/audit` (`?api=ID`) | Audit history (latest 100 events, newest first) |
| `#/sandbox` | Sandbox setup (idempotent Payment API v1 loader, role simulation, guided walkthrough, contract/note editors, ticket progression, spec availability toggle) |

## Seeded Scenario (`Payment API v1`)

- Replacement: `Payment API v2` · Sunset: `2027-03-31` UTC
- Consumers:
  - **Mobile Banking** — Ticket Done, Evidence Current
  - **Customer Portal** — Ticket Done, Evidence Current
  - **Merchant Dashboard** — Ticket Done, Evidence Stale (attested against an earlier contract fingerprint)
  - **Reporting Service** — Ticket In progress, Evidence Missing
  - **Legacy Automation** — No ticket, Evidence Unknown
- Initial result: **BLOCKED** (3 of 5 tickets Done, only 2 of 5 consumers with current evidence)

## Running Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Connecting to Atlassian Forge

`@forge/bridge` is already installed and wired into `src/clients/forgeClient.ts`, and a starter `manifest.yml` is included at the project root pointing `sunsetproof-ui` to `dist/`.

```bash
npm run build
forge register   # once, or paste your existing app ID into manifest.yml
forge deploy
forge install --product jira
forge tunnel     # optional: test Live Forge resolvers locally
```

Ensure backend resolvers (`sunsetproof:listApis`, `sunsetproof:getApiDetail`, `sunsetproof:registerApi`, `sunsetproof:registerConsumer`, `sunsetproof:submitEvidence`, `sunsetproof:refreshLiveContext`, `sunsetproof:acknowledgeDocumentChange`, `sunsetproof:listAuditEvents`, `sunsetproof:getCurrentIdentity`, `sunsetproof:seedDemoData`) return the shared `Result<T>` shape.
