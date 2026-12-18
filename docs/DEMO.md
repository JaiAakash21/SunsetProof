# SunsetProof End-to-End Demo Plan (Baseline v1.2)

> **Synthetic Labeling Rule:** All demo pages, Jira tickets, fixtures, and mock outputs MUST be explicitly labeled `[SYNTHETIC]` (`isSynthetic: true`) and never represented as production CI or live customer telemetry.

## 1. Synthetic Payment API Dataset (5 Consumers)

1. **Mobile Banking** (`mobile-banking`, `PAY-101`) — Initially **Done** with current `PASSED` evidence.
2. **Customer Portal** (`customer-portal`, `PAY-102`) — Initially **Done** with **stale** evidence (`STALE_EVIDENCE_VERSION`).
3. **Merchant Dashboard** (`merchant-dashboard`, `PAY-103`) — Initially **Done** with **missing** evidence (`MISSING_EVIDENCE`).
4. **Reporting Service** (`reporting-service`, `PAY-104`) — Initially **Done** ticket with **missing** proof (`MISSING_EVIDENCE`, demonstrating that ticket closure alone is insufficient).
5. **Legacy Automation** (`legacy-automation`, `PAY-105`) — Initially **In Progress** ticket (`TICKET_NOT_DONE`, `MISSING_EVIDENCE`).

## 2. Live Demo Flow (Target P0 Script)

1. **Seed or Manual Setup:** Run the checkpointed demo seeder (with explicit `confirmSyntheticSeed: true`) to create the synthetic Confluence specification page and 5 Jira migration issues, or follow manual setup instructions if the target Jira workflow lacks a `Done` transition.
2. **Initial Readiness Check:** Open SunsetProof Jira Global Page. Show `BLOCKED` status with mixed verified, stale, incomplete ticket, and Done-without-proof blockers, plus the explicit manual-registry coverage caveat and evaluation timestamp.
3. **Contract Drift & Automatic Invalidation:** Edit a recognized contractual section on the live Confluence specification page (e.g., `Endpoints & Breaking Changes`), save the new Confluence version, and click **Refresh Readiness**. Show `contractHash` change and automatic invalidation (`STALE_EVIDENCE_VERSION`) of previously current consumers (e.g., Mobile Banking).
4. **Re-Attestation & Blocker Resolution:** Submit fresh attributable evidence (HTTPS artifact URL + server-derived attester) for consumers, transition `PAY-105` to `Done` and attest it, then refresh readiness to reach `REGISTRY_COMPLETE`.
5. **Audit History:** Inspect the append-only audit trail showing registration, invalidation/drift events, and new evidence revisions (capped at latest 100 displayed events).
6. **Optional Authenticated MCP Bonus (Only if Spike Passes):** Invoke the read-only `getApiReadiness` MCP action with the same caller identity and verify exact parity with the UI `ReadinessResult`.

## 3. Manual Setup Fallback (If Seeder Preconditions Fail)

If the target site lacks create permissions or an automatic `Done` workflow transition:
1. Create a Confluence page containing headings `Endpoints & Breaking Changes` and `Migration Deadline & Acceptance Criteria`.
2. Create five Jira tasks titled with `[Synthetic]` for the five consumers above and transition four to `Done` while leaving one `In Progress`.
3. Register the API in SunsetProof using the Confluence page ID, register the five consumers with their Jira keys, and submit evidence URLs on the UI.
