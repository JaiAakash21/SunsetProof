# SunsetProof Privacy Policy

**Effective Date:** December 22, 2026
**Vendor / Team:** GoodFellas
**Atlassian Forge App ID:** `ari:cloud:ecosystem::app/c9935dcb-4cd3-4f6a-b592-bd2b0c6dfa35`
**Support & Privacy Contact:** `keshvajaiaakash@gmail.com`

This Privacy Policy describes how **SunsetProof** (an Atlassian Forge native application for Jira Cloud and Confluence Cloud) accesses, processes, stores, and retains data based on its actual implementation.

## 1. Platform & Hosting

SunsetProof runs natively on **Atlassian Forge** (`nodejs24.x`, `arm64`, Runs on Atlassian eligible). It uses **no external backend servers**, **no third-party analytics SDKs**, **no AI/LLM services**, and declares **no external egress URLs** in `manifest.yml`. All persistent app data is stored inside **Atlassian-hosted Forge Key-Value Store (`@forge/kvs`)**, logically scoped by `installationId`.

## 2. Permissions (Manifest Scopes)

SunsetProof declares only read and app-storage scopes (no Jira or Confluence write scopes):

- `storage:app` — Persist app registry, consumer, evidence, revision guard, and audit journal records in Forge KVS.
- `read:jira-work` — Read linked Jira issue status/metadata, caller permissions (`/rest/api/3/mypermissions`), and site base URL (`/rest/api/3/serverInfo`) under caller context (`api.asUser()`).
- `read:jira-user` — Verify whether a referenced consumer owner account ID is active (`/rest/api/3/user?accountId=...`) under caller context (`api.asUser()`).
- `read:page:confluence` — Read governing Confluence REST v2 page metadata and `atlas_doc_format` (ADF) body content under caller context (`api.asUser()`).
- `read:space:confluence` — Required for Confluence space-level read access.

## 3. Data Accessed vs. Data Stored

### Personal Data Stored in Forge KVS
SunsetProof **does** store Atlassian Account IDs (`accountId`) longer than 24 hours inside Forge KVS records:
- **API Registry (`ApiRegistry`):** `ownerAccountId`, `maintainerAccountIds`, `createdBy`, `updatedBy`.
- **Consumers (`RegisteredConsumer`):** `ownerAccountId`, `acknowledgedDocBy`, `createdBy`, `updatedBy`.
- **Verification Evidence (`VerificationEvidence`):** `ownerAccountId`, `attesterAccountId`.
- **Audit Events (`AuditEvent`):** `actorAccountId`.

SunsetProof does **not** store user email addresses, display names, passwords, API tokens, or OAuth credentials in Forge KVS.

### Operational / Governance Metadata Stored in Forge KVS
- API metadata (`apiId`, `name`, `versionLabel`, optional `description`, `lifecycleStatus`, `specPageId`, `specPageUrl`, `sunsetDate`, `isSynthetic`, UTC timestamps, revision).
- Consumer metadata (`consumerId`, `name`, `teamName`, `criticality`, `linkedIssueId`, `linkedIssueKey`, `latestEvidenceRevision`, `acknowledgedDocHash`, UTC timestamps, revision).
- Evidence metadata (`artifactType`, HTTPS `artifactUrl`, optional `deploymentRevision`, optional `notes`, `outcome`, `contractHash`, `fullDocumentHash`, `algorithmVersion`, `attestedAt`).
- Audit metadata (`eventId`, `requestId`, `action`, `outcome`, `entityType`, `entityId`, `entityRevision`, `occurredAt`, optional hashes, `summary`).

### Data Read Live (Not Persisted)
- **Confluence page bodies (ADF)** are read live via `api.asUser()` solely to compute SHA-256 digests (`contractHash` and `fullDocumentHash`). Full page bodies are not stored in KVS.
- **Jira issue summaries, statuses, and user active flags** are read live via `api.asUser()` on request and are not persisted in KVS.
- **External artifact URLs** are stored as HTTPS strings for human reference only. SunsetProof does **not** fetch or crawl external artifact URLs.

## 4. How Data Is Used

Data is used exclusively to display the API retirement registry, calculate deterministic readiness findings, enforce server-side role and source-visibility checks (`api.asUser()`), and record application audit history inside the SunsetProof Jira Global Page.

## 5. Retention & Deletion Limitations

- **Retention:** SunsetProof persists application records inside an append-only Forge KVS journal (`FAIL_IF_EXISTS` key policy) scoped to the installation. There is **no automatic TTL expiration** and **no in-app automated purge, export, or self-service erasure workflow** in this MVP release.
- **Display vs. Storage:** The Audit History UI shows up to the latest 100 visible events; underlying journal entries remain in Forge KVS.
- **Uninstall / Removal Requests:** Uninstalling SunsetProof removes access to the app from your Atlassian site; persistent Forge KVS storage lifecycle and deletion follow Atlassian Forge platform policies. For questions or data inquiries, contact `keshvajaiaakash@gmail.com`.

## 6. Security & Access Controls

- Caller identity (`accountId`, `installationId`, `siteId`) is derived server-side from Forge runtime context and never trusted from client payloads.
- Atlassian source reads run under `api.asUser()` so restricted Confluence pages or Jira issues are omitted or fail closed without revealing hidden titles, identifiers, or counts.
- Error responses are sanitized to strip stack traces, internal KVS keys, and token-like patterns.
- No claim is made that Forge KVS storage is cryptographically tamper-proof or independently audited by external security certifications.

## 7. Changes & Contact

This policy reflects SunsetProof production version `2.0.0`. Updates will be published to this URL. For privacy or support questions, email **GoodFellas** at `keshvajaiaakash@gmail.com`.
