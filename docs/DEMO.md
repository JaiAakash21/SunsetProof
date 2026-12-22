# SunsetProof End-to-End Demo Plan (Release v2.0.0)

> **Synthetic Labeling Rule:** All demo pages, Jira tickets, fixtures, and mock outputs MUST be explicitly labeled `[SYNTHETIC]` (`isSynthetic: true`) and never represented as production CI or live customer telemetry.
> **Scope Notice:** Automated seeding, MCP/Rovo actions, automatic discovery, and production telemetry are **not** shipped in this release. Follow the manual synthetic setup below against the live Jira + Confluence app.

## 1. Live Synthetic Demo Flow (Jira + Confluence)

See [SunsetProof_Devpost_Draft.md](../SunsetProof_Devpost_Draft.md#6-judge-installation--testing-instructions) and [docs/RELEASE_HANDOFF.md](RELEASE_HANDOFF.md#manual-synthetic-demo-no-automated-seeding-or-write-scopes) for the exact step-by-step live Jira + Confluence setup and the `< 5 min` (3:50) YouTube recording script:

1. Create a Confluence page `[SYNTHETIC] Payments API v1 retirement` with `h2` **Endpoints & Breaking Changes** and `h2` **Overview**.
2. Create a sandbox Jira task `[SYNTHETIC] Migrate checkout to Payments v2` in **To Do** status.
3. Register API (`payments-v1-demo`, synthetic checkbox checked) and consumer (`checkout-web`) in SunsetProof -> verify `BLOCKED` (`TICKET_NOT_DONE` + `MISSING_EVIDENCE`).
4. Transition Jira issue to **Done** -> refresh (still `BLOCKED`: `MISSING_EVIDENCE`).
5. Submit `Passed` synthetic fixture attestation -> refresh -> `REGISTRY_COMPLETE` (with explicit manual-registry caveat).
6. Edit only **Overview** -> refresh (`NON_CONTRACT_DOCUMENT_CHANGE`) -> click **Acknowledge docs** -> `REGISTRY_COMPLETE`.
7. Edit **Endpoints & Breaking Changes** -> refresh (`STALE_EVIDENCE_VERSION` / `BLOCKED`) -> submit fresh attestation -> `REGISTRY_COMPLETE` -> inspect **Audit history**.
