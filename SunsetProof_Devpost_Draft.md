# SunsetProof — Codegeist 2026 Devpost Submission Package

> **Submission Deadline:** December 22, 2026 at 12:00 PM PST (December 23, 2026 at 01:30 AM IST)
> **Category:** Apps for Software Teams
> **Team:** GoodFellas
> **Bonus Claims:** None (MCP, Rovo, automatic API discovery, and production telemetry are **not** implemented or claimed)

---

## 1. Project Name & Tagline

- **Project Name:** SunsetProof
- **Tagline:** Evidence-Driven API Retirement Intelligence — Review attributable migration proof and contract drift before deciding whether to retire an API.

---

## 2. Short Pitch (Devpost Elevator Summary)

A **Done** Jira migration ticket does not prove that the API version a consumer team tested is still the specification documented in Confluence today. **SunsetProof** links Confluence API specifications, Jira consumer migration tickets, and owner-submitted verification evidence inside a Forge-hosted Jira Global Page—computing deterministic dual SHA-256 contract fingerprints so any contractual change automatically invalidates stale attestations.

---

## 3. What It Does

1. **API & Bounded Consumer Registry:** Jira administrators register an API against its governing Confluence specification page ID and UTC sunset date, while API owners/maintainers register downstream consumers (`MANDATORY` or `ADVISORY`) with accountable owners and Jira migration tickets.
2. **Dual SHA-256 Contract Fingerprinting:** Fetches the live Confluence Cloud REST v2 `atlas_doc_format` (ADF) document as the current caller (`api.asUser()`) and computes two deterministic SHA-256 digests (`sha256-adf-v1`):
   - `contractHash`: Recognized contractual sections (with conservative full-body fallback when sections are absent or ambiguous).
   - `fullDocumentHash`: Entire normalized ADF body.
3. **Drift Separation (Contract Drift vs. Doc-Only Drift):**
   - Changes to contractual sections produce `STALE_EVIDENCE_VERSION` (`BLOCKED`) and require fresh verification evidence.
   - Changes outside contractual sections produce `NON_CONTRACT_DOCUMENT_CHANGE`, withholding `REGISTRY_COMPLETE` until an owner explicitly acknowledges the new `fullDocumentHash` or submits fresh evidence.
4. **Live Jira Ticket & Owner Verification:** Reads linked Jira issues via `api.asUser()`, evaluating `statusCategory === 'done'` (plus stable `issueId` binding across Jira issue key moves) and active owner status. A `Done` ticket without matching `PASSED` evidence still reports `BLOCKED`.
5. **Attributable Evidence Revisions & Audit Journal:** Captures immutable-in-application evidence revisions bound to `apiId`, `consumerId`, `linkedIssueId`/`linkedIssueKey`, `ownerAccountId`, `specPageId`, both hashes, `algorithmVersion`, HTTPS artifact link, server-derived `attesterAccountId`, and UTC timestamp, backed by a create-only KVS journal (`FAIL_IF_EXISTS`) and an audit log (latest 100 visible events).

---

## 4. How We Built It

- **Platform:** Atlassian Forge Native (`nodejs24.x`, `arm64`, `256 MB`), registered as `sunsetproof` (`ari:cloud:ecosystem::app/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35`), Runs on Atlassian eligible (`2.0.0`).
- **Frontend:** React 19 + TypeScript Custom UI (`@forge/bridge`) inside a `jira:globalPage` module, sharing a single authoritative contract file (`src/types.ts`) with the backend.
- **Atlassian APIs:** Jira Cloud REST API v3 (`POST /rest/api/3/search/jql`, issue/user/permission reads) and Confluence Cloud REST API v2 (`GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format`), always invoked via `api.asUser()`.
- **Storage & Engine:** Forge KVS (`@forge/kvs`) with installation-scoped create-only journal entries; pure deterministic verification engine (`evaluateApiReadiness(input)`) with zero I/O or hidden clock reads.
- **Quality & CI:** TypeScript strict mode (`noImplicitAny`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vitest (52 unit tests + 18 integration tests), Vite production bundle, secret exposure scan, `forge lint --non-interactive`, and GitHub Actions CI.

---

## 5. Challenges & Explicit Limitations

### Challenges
- Designing a pure, deterministic ADF normalization and dual SHA-256 hashing pipeline that preserves heading hierarchy, paths/methods, code blocks, tables, numbers, links, and case while remaining conservative on unknown nodes.
- Ensuring fail-closed source-level authorization (`api.asUser()`) so restricted Confluence pages or Jira issues never leak identifiers, titles, or hidden counts through KVS caches.
- Implementing bounded create-only KVS revision records without relying on unsupported compare-and-swap inside KVS `transaction.set`.

### Explicit Limitations (Disclosed Honestly)
- **Human Review Only:** SunsetProof reports `BLOCKED` or `REGISTRY_COMPLETE` and **never** asserts that an API is guaranteed safe to retire or shuts down an API automatically.
- **Manual Registry Only:** Evaluates only explicitly registered consumers; automatic API discovery, production traffic telemetry (`RETIREMENT_REVIEW_READY`), Rovo/MCP actions, and automatic demo seeding are **not** shipped in this release (`seedDemo` returns `PRECONDITION_FAILED` with manual setup steps).
- **Attestation Model:** Evidence records attributable human attestations with HTTPS artifact references; SunsetProof does not fetch or independently verify external CI runs.
- **Concurrency & Scale Caveats:** KVS `FAIL_IF_EXISTS` single-record writes prevent silent overwrites on a known revision guard, though live multi-writer tenant race verification and >500-record scaling remain future work (single-writer governance recommended for demo evaluation).
- **Unverified Live Gates:** Live non-admin multi-user permission test on `goodfellas-codegeist.atlassian.net` and clean-site external judge installation verification remain pending Atlassian browser login.

---

## 6. Judge Installation & Testing Instructions

### Installation (Production Release `2.0.0`)
- **Judge Installation URL (verified `HTTP 200 OK`, Jira + Confluence):**
  https://developer.atlassian.com/console/install/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35?signature=AYABeGd%2B9kudlzhbZhh%2FmhMkl0gAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPgMKT%2Bd88GQC0IRhjRBEKb%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIDzV3XoTaRilcDYvMe%2F8dSFYp6zESjngnSpnoiY%2Fr1RW8RCytyog5S%2FsKtZhvqlC83tEuZgDkx56wKzl96kqh57d0%3D&product=jira&product=confluence
- **Privacy Policy:** https://gist.github.com/JaiAakash21/f01a5e8fcde3e04638ac0fbed63596df
- **Support Contact:** `keshvajaiaakash@gmail.com`

1. Open the **Judge Installation URL** above.
2. Select an Atlassian Cloud site that has **both Jira Cloud and Confluence Cloud** linked on the same site.
3. Approve the minimal requested scopes (`storage:app`, `read:jira-work`, `read:jira-user`, `read:page:confluence`, `read:space:confluence`).
4. In Jira, open **Apps → SunsetProof**.

### Manual Synthetic Evaluation Flow (3–5 minutes)
1. **Create Synthetic Sources:**
   - In Confluence, create a page titled `[SYNTHETIC] Payments API v1 retirement` with an `h2` heading **Endpoints & Breaking Changes** (`GET /payments/v1 -> GET /payments/v2; response amount is decimal.`) and a separate `h2` heading **Overview** (`Synthetic example for Codegeist review.`). Note the numeric page ID from the URL.
   - In a sandbox Jira project (e.g., `SPDEMO`), create a task `[SYNTHETIC] Migrate checkout to Payments v2` assigned to your user in **To Do** status. Note its issue key.
2. **Register API & Consumer (`BLOCKED`):**
   - Click **+ Register API** (`payments-v1-demo`, `Payments API v1`, `v1`, page ID, future UTC sunset date, check **Mark as synthetic demo data**).
   - Open the API and click **+ Register consumer** (`checkout-web`, `Checkout Web`, `Checkout`, `MANDATORY`, Jira issue key, your Atlassian account ID).
   - Observe `BLOCKED` due to `TICKET_NOT_DONE` and `MISSING_EVIDENCE`.
3. **Complete Ticket & Attest (`REGISTRY_COMPLETE`):**
   - Transition the Jira issue to **Done** and click **Refresh live context** (still `BLOCKED`: `MISSING_EVIDENCE` proves ticket closure alone is insufficient).
   - Click **Submit evidence** (type `Synthetic fixture`, valid `https://...` synthetic log URL, `Passed`) and observe `REGISTRY_COMPLETE` (with the explicit manual-registry coverage caveat and governance disclaimer).
4. **Non-Contract Doc Drift & Acknowledgment:**
   - Edit only the **Overview** section in Confluence, publish, and refresh -> `BLOCKED` with `NON_CONTRACT_DOCUMENT_CHANGE` warning.
   - Click **Acknowledge docs** -> returns to `REGISTRY_COMPLETE`.
5. **Contract Drift & Automatic Invalidation:**
   - Edit **Endpoints & Breaking Changes** (change `decimal` to `integer`), publish, and refresh -> `BLOCKED` with `STALE_EVIDENCE_VERSION` (contract changes cannot be dismissed; fresh attestation is required).
   - Submit fresh evidence against the updated contract -> `REGISTRY_COMPLETE`, and open **Audit history** to inspect revisioned events and hashes.

---

## 7. Demo Recording Script (Target Runtime: 3:50 — Under 5 Minutes)

> **Important:** Record against the **live** Forge app in Jira (not a static mock), using clearly labeled `[SYNTHETIC]` Jira/Confluence resources, and upload as a **Public** YouTube video.

- **0:00 – 0:30 | Problem & Pitch**
  - *Visual:* Title slide / Jira Global Page header showing SunsetProof.
  - *Narration:* "Teams routinely check off a Jira migration ticket as Done, only for the API contract in Confluence to change later—leaving stale proof before an API retirement. SunsetProof brings live Confluence specifications, Jira migration tickets, and version-bound owner attestations together inside Jira."
- **0:30 – 1:10 | Register API & Consumer (Live `BLOCKED` State)**
  - *Visual:* Show the synthetic Confluence spec (`Endpoints & Breaking Changes` + `Overview`) and Jira task (`To Do`), then register `payments-v1-demo` and `checkout-web` in SunsetProof.
  - *Narration:* "We register the API against its Confluence page ID and register a mandatory consumer linked to its Jira ticket. Live evaluation immediately reports BLOCKED: the ticket is not Done and verification evidence is missing."
- **1:10 – 1:55 | Done Ticket Without Proof → Evidence Attestation (`REGISTRY_COMPLETE`)**
  - *Visual:* Transition the Jira task to Done, refresh SunsetProof (still BLOCKED on `MISSING_EVIDENCE`), then submit `Passed` synthetic fixture evidence and refresh.
  - *Narration:* "Moving the Jira ticket to Done is not enough without attributable proof. Once the consumer owner submits an HTTPS evidence attestation, it binds to the live SHA-256 contract hash and transitions to REGISTRY COMPLETE—explicitly scoped to the manual registry."
- **1:55 – 2:35 | Doc-Only Drift vs. Contractual Drift**
  - *Visual:* Edit `Overview` in Confluence -> refresh (`NON_CONTRACT_DOCUMENT_CHANGE`) -> click **Acknowledge docs** (`REGISTRY_COMPLETE`). Next, edit `Endpoints & Breaking Changes` (`decimal` -> `integer`) -> refresh (`STALE_EVIDENCE_VERSION` / `BLOCKED`).
  - *Narration:* "Dual SHA-256 fingerprinting separates editorial edits from breaking contract changes. A non-contract edit can be acknowledged, but a contractual edit automatically invalidates existing attestations until re-verified."
- **2:35 – 3:15 | Re-Attestation & Append-Only Audit History**
  - *Visual:* Submit fresh evidence against the updated contract -> `REGISTRY_COMPLETE` -> click **Audit history** showing revisions, actor IDs, UTC timestamps, and contract hashes.
  - *Narration:* "After reviewing the updated spec and submitting a new evidence revision, readiness returns to REGISTRY COMPLETE and every revision and drift event is preserved in the audit journal."
- **3:15 – 3:50 | Architecture, Limitations & Closing**
  - *Visual:* Brief architecture/security summary card (`Forge Node 24`, `api.asUser()`, `Forge KVS`, `No external backend`) + footer disclaimer.
  - *Narration:* "SunsetProof runs natively on Atlassian Forge with Node.js 24, React Custom UI, and caller-scoped Jira v3 and Confluence v2 APIs. It supports human review and never claims automatic retirement safety. Thank you."

---

## 8. Official Codegeist 2026 Submission Checklist

- [x] Built on Atlassian Forge (`nodejs24.x`, `jira:globalPage`, Custom UI, `@forge/kvs`)
- [x] Deployed to `production` (`2.0.0`, major version `2`, `forge lint` clean)
- [x] Category selected: **Apps for Software Teams**
- [x] No false bonus claims (MCP, Rovo, telemetry, automatic discovery excluded)
- [x] External **Sharing with anyone** enabled (`GoodFellas`, personal data: `Yes`, public Privacy Policy Gist) and Judge Installation URL verified (`HTTP 200 OK`)
- [ ] Test Judge Installation URL on a clean Jira + Confluence site (provisioning check in progress)
- [ ] Test non-admin restricted-source permissions on `goodfellas-codegeist.atlassian.net`
- [ ] Record live `< 5 min` demo video, upload as **Public** YouTube video, and submit on `codegeist2026.devpost.com` before Dec 22, 12:00 PM PST (Dec 23, 01:30 AM IST)
