# SunsetProof — integration candidate and release handoff

**Status: PR #6 merged to `develop` & `main`; production `2.0.0` deployed (`2026-12-22T07:25:53.522Z`) and installed on `goodfellas-codegeist.atlassian.net` (`Jira` + `Confluence`); external sharing enabled (`Sharing with anyone`) with verified Judge Installation URL and public Privacy Policy Gist; Devpost form submission, `< 5 min` demo video upload, non-admin permission test, and clean-site install check remain.** Team GoodFellas · Codegeist 2026 · Apps for Software Teams. The [official Codegeist rules](https://codegeist2026.devpost.com/rules) set the deadline at noon PST on 22 Dec 2026 (01:30 IST on 23 Dec 2026).

## What was integrated

- Member 1: trusted invocation identity, payload validation, error sanitization, resolver pipeline and GitHub Actions.
- Member 2: deterministic normalized ADF contract/full-document SHA-256 fingerprints and readiness engine.
- Member 3: caller-scoped Jira issue/Confluence v2 reads, storage and integration primitives. The live resolver connects these to the engine and enforces administrator / owner / maintainer / assigned-owner roles.
- Member 4: frontend design system and components adapted to the approved shared contracts, with live registry, details, forms, evidence, refresh and audit screens. The incompatible alternate frontend manifest, package, resolver keys and duplicate contracts were deliberately not merged.
- Original app ID and read/storage scopes preserved. No changes to codegeist-forge-lab. No paid services, external backend, telemetry or automated retirement.

### Storage and permission boundary

New governance mutations persist a single create-only KVS journal key containing the canonical revision, evidence (when applicable) and corresponding audit event. A new consumer revision uses a deterministic guard keyed by installation/API/consumer/revision; a competing same-base write cannot intentionally overwrite it. The adapter projects the highest revision from complete bounded prefix scans. It does not use a mutable audit head. Queries are eventually consistent; refresh after a mutation. The prototype fails closed after ten 50-item query pages per installation instead of presenting incomplete inventories as complete. Larger installations require a more scalable journal/index strategy. Records are application-append-only, not tamper-proof. Actual Forge FAIL_IF_EXISTS race behavior is still unverified; use a single writer until verified.

Caller identity is obtained from Forge server context, not the client. All Jira/Confluence requests use current-invocation asUser(). Admin registration uses Jira ADMINISTER permission; associated owners/maintainers can manage consumers, and the assigned consumer owner can attest. Source-inaccessible APIs are omitted from the list; detail/audit/mutations fail closed if governing sources cannot be accessed. Owner directory lookup is fail-closed. No arbitrary artifact URL fetch. Evidence is a human attestation to the live fingerprint, not proof that a CI run actually passed.

## Local validation

- Root and Custom UI TypeScript checks, production Vite build, 52 unit tests, 18 integration tests and secret scan passed locally.
- Integrated tests exercise register → missing evidence → owner attestation → registry complete → change API contract → stale evidence → re-attest → audit; doc-only acknowledgment, reopened tickets, restricted source access, unauthorized writer, same-base mock guard and explicit seed fallback.
- These are controlled fixtures, not tenant evidence. Forge CLI authentication is not available in the integration environment. Re-run Forge lint in authenticated Codex before deployment. Prior known Bridge/ProseMirror advisory remains: no new dependency added, but re-run both npm audits and review current advisory before release.

## Live release runbook (Member 1, run in authenticated Windows Codex)

From the team's real local clone (not codegeist-forge-lab), ensure all local work is committed and no unrelated work is present. Fetch the integration branch; use it for live development testing before merging.

```powershell
git fetch origin
git switch --track origin/feat/final-integration
npm ci
npm --prefix static/sunsetproof-ui ci
npm run validate
forge lint --non-interactive
forge deploy -e development
forge install list
```

Use the already-installed SunsetProof app at **goodfellas-codegeist.atlassian.net**. If an install upgrade is requested, use the authenticated CLI's documented installation upgrade flow and ensure Jira and Confluence on the same site are linked. Do not re-register the app. Open Jira Apps → SunsetProof. If authentication, context or Confluence linkage fails, capture sanitized logs and fix only the SunsetProof app. Do not expose API tokens, real user identifiers, project issues or private Confluence data.

### Manual synthetic demo (no automated seeding or write scopes)

1. Create a sandbox Jira project (e.g. SPDEMO) and a Confluence page titled **[SYNTHETIC] Payments API v1 retirement**. Publish the page with a level-two heading **Endpoints & Breaking Changes** and paragraph `GET /payments/v1 → GET /payments/v2; response amount is decimal.` Add a separate level-two heading **Overview** and a paragraph such as `Synthetic example for the hackathon.` Do not use real customer data.
2. Copy the numeric page ID from the Confluence page URL. Create a Jira issue titled `[SYNTHETIC] Migrate checkout to Payments v2`. Record its issue key. Leave its status To Do initially; assign the admin/current user.
3. In SunsetProof, Register API: ID `payments-v1-demo`, name `Payments API v1`, version `v1`, page ID, a future date (e.g. 2027-02-01); tick synthetic demo. Register consumer: ID `checkout-web`, name `Checkout Web`, team `Checkout`, Mandatory, actual Jira issue key, active owner account ID (form pre-fills the current user's ID).
4. Open API details and demonstrate BLOCKED, missing evidence and unfinished ticket. Transition the real sandbox Jira issue to Done. Refresh.
5. Submit verification evidence: type Synthetic fixture, HTTPS link to a synthetic test artifact or test log (do not claim real CI), outcome Passed; refresh. Expect REGISTRY COMPLETE, not retirement safety.
6. Edit only Overview text, publish; refresh, expect document review required. Acknowledge the exact current document hash; refresh.
7. Edit contractual paragraph (e.g. change decimal to integer), publish; refresh, expect stale evidence / BLOCKED. Do not acknowledge a contract change. Submit fresh evidence after reviewing the new contract, refresh: REGISTRY COMPLETE.
8. Open audit history and show evidence revisions and hashes. Reopen Jira issue; verify BLOCKED. Return it to Done.
9. Attempt the same with a restricted non-admin user. Ensure unreadable source details and counts are not shown; unauthorized writes fail.
10. In two tabs, open the same consumer revision and submit two different attestations nearly simultaneously. Exactly one revision must be accepted, other a conflict; inspect audit count after query consistency catches up. If not demonstrated, disclose single-writer limitation.

If a live step fails, fix it before recording the demo or claiming it works. Recording must show live app, not mock preview. No auto-seed claim; no MCP bonus claim (optional MCP authentication never passed). No discovery/telemetry claim.

## Submission package (prepare after successful live verification)

- **Project name:** SunsetProof — Evidence-Driven API Retirement Intelligence.
- **Category:** Apps for Software Teams.
- **Short pitch:** A Done migration ticket doesn't prove that the API version its consumer tested is still the version documented today. SunsetProof connects Jira tickets and Confluence specs, binds consumer-owned evidence to deterministic contract fingerprints, and exposes stale verification and decision history directly inside Jira.
- **What it does:** Register APIs and consumers; read Jira ticket and owner status and Confluence specs as the caller; capture version-bound human attestations; distinguish contract drift from documentation drift; display blockers and audit history. Manual registry only, no automatic retirement.
- **How we built it:** Forge Node.js 24, TypeScript, Jira global page + React Custom UI, Jira REST v3, Confluence REST v2 ADF, Forge KVS, SHA-256, GitHub Actions and Vitest.
- **Challenges:** Fail-closed source-level access, stable fingerprint normalization, explicit human attestations and create-only revision records.
- **What's next:** Live KVS race verification, scalable journal projection, complete permission and non-contributor tests, optional discovery/telemetry/MCP after authentication.
- **Required live deliverables:** authenticated Forge lint and production deploy; enable unlicensed sharing on Developer Console; actual production installation link tested in a non-contributor Jira + Confluence site; installation and manual synthetic demo steps; publicly visible YouTube demo video as required by Devpost (keep under five minutes); final description, screenshots, selected category, team details and source access if required. Check exact Devpost fields and submission rules before publishing. Do not substitute a Vercel demo for the Forge install link.
- **Video storyboard (3–4 minutes):** 0:00 problem and pitch; 0:30 live registry/spec/ticket; 1:00 blocked → Done + attestation → registry complete; 1:45 change contract → stale evidence; 2:30 re-attest + audit trail; 3:10 architecture/permissions, limitations and closing.
- **Final gate:** Merge reviewed integration PR into develop only after CI and agreed checks; production deployment from reviewed release commit; verify clean-site installation and freeze code; manually submit and confirm Devpost receipt. Keep source private unless the contest requires public source and team approves visibility change.

## Unverified / deliberately excluded

- Authenticated Forge deploy/lint of this candidate, actual tenant API response and identity shape, KVS create-only race, access-boundary proof, production sharing and judge installation.
- Automatic seed operation returns a controlled PRECONDITION_FAILED with manual instructions; optional MCP/Rovo not shipped. No Teamwork Graph, AI, telemetry, or direct API execution.
- No assertion of external artifact verification, absolute safety, tamper-proof audit or production-scale concurrency/performance.
