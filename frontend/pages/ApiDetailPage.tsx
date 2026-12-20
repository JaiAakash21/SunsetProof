import { useCallback, useEffect, useState } from 'react';
import type { SunsetProofClient } from '../clients/types';
import {
  BlockedIcon,
  CheckCircleIcon,
  ExternalIcon,
  PlusIcon,
  RefreshIcon,
  WarningIcon,
} from '../components/Icons';
import {
  ChangeKindBadge,
  EvidenceBadge,
  JiraStatusBadge,
  ReadinessBadge,
} from '../components/StatusBadge';
import { ErrorStatePanel, LoadingPanel } from '../components/ViewState';
import type { ApiDetail, AppError } from '@sunsetproof/contracts';
import { shortHash } from '../utils/crypto';
import { formatUtcDate, formatUtcDateTime } from '../utils/format';

interface ApiDetailPageProps {
  apiId: string;
  client: SunsetProofClient;
  dataVersion: number;
  onSwitchSynthetic: () => void;
  onAnnounce: (message: string) => void;
  onDataChanged: () => void;
}

export function ApiDetailPage({
  apiId,
  client,
  dataVersion,
  onSwitchSynthetic,
  onAnnounce,
  onDataChanged,
}: ApiDetailPageProps) {
  const [detail, setDetail] = useState<ApiDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [markingConsumerId, setMarkingConsumerId] = useState<string | null>(
    null
  );
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'danger';
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await client.getApiDetail(apiId);
    if (res.ok) {
      setDetail(res.data);
    } else {
      setError(res.error);
    }
    setLoading(false);
  }, [client, apiId]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setActionBanner(null);
    const res = await client.refreshLiveContext(apiId);
    setRefreshing(false);
    if (res.ok) {
      setDetail(res.data);
      const msg = `Context refreshed at ${formatUtcDateTime(res.data.readiness.evaluatedAt)}.`;
      setActionBanner({ tone: 'success', text: msg });
      onAnnounce(msg);
      onDataChanged();
    } else {
      setActionBanner({ tone: 'danger', text: res.error.message });
      onAnnounce(res.error.message);
    }
  };

  const handleAcknowledge = async () => {
    setAcknowledging(true);
    setActionBanner(null);
    const res = await client.acknowledgeDocumentChange(apiId);
    setAcknowledging(false);
    if (res.ok) {
      const msg =
        'Non-contract document change acknowledged. Re-evaluating readiness status.';
      setActionBanner({ tone: 'success', text: msg });
      onAnnounce(msg);
      onDataChanged();
      await load();
    } else {
      setActionBanner({ tone: 'danger', text: res.error.message });
      onAnnounce(res.error.message);
    }
  };

  const handleMarkTicketDone = async (
    consumerId: string,
    consumerName: string
  ) => {
    setMarkingConsumerId(consumerId);
    setActionBanner(null);
    const res = await client.markSyntheticTicketDone(apiId, consumerId);
    setMarkingConsumerId(null);
    if (res.ok) {
      const msg = `Marked ${consumerName}'s Jira ticket (${res.data.ticketKey ?? 'assigned'}) as Done.`;
      setActionBanner({ tone: 'success', text: msg });
      onAnnounce(msg);
      onDataChanged();
      await load();
    } else {
      setActionBanner({ tone: 'danger', text: res.error.message });
      onAnnounce(res.error.message);
    }
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      onAnnounce('Fingerprint copied to clipboard.');
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onAnnounce('Unable to copy fingerprint automatically.');
    }
  };

  if (loading) {
    return <LoadingPanel label="Loading API retirement details..." />;
  }

  if (error || !detail) {
    return (
      <ErrorStatePanel
        error={
          error ?? { code: 'NOT_FOUND', message: 'API record not found.' }
        }
        onRetry={load}
        onSwitchSynthetic={onSwitchSynthetic}
      />
    );
  }

  const blockers = detail.readiness.findings.filter(
    (f) => f.severity === 'blocker'
  );
  const warnings = detail.readiness.findings.filter(
    (f) => f.severity === 'warning'
  );

  // Pick a representative attested hash for side-by-side comparison (first consumer with evidence, preferring a stale one if present)
  const comparisonRow =
    detail.consumers.find(
      (r) => r.evidenceStatus === 'stale' && r.latestEvidence
    ) ??
    detail.consumers.find((r) => r.latestEvidence !== null) ??
    null;

  const attestedHash = comparisonRow?.latestEvidence?.contractHash ?? null;
  const currentHash = detail.contractStatus.currentContractHash;
  const hashMatches = attestedHash !== null && attestedHash === currentHash;

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <a href="#/">Dashboard</a>
            <span aria-hidden="true">/</span>
            <span>
              {detail.api.name} {detail.api.version}
            </span>
          </nav>

          <div className="title-row">
            <h1 className="page-title">
              {detail.api.name} {detail.api.version}
            </h1>
            <ReadinessBadge state={detail.readiness.state} />
          </div>

          <div className="meta-line">
            <span>Replacement: {detail.api.replacement}</span>
            <span className="meta-sep" aria-hidden="true">
              ·
            </span>
            <span className={detail.sunsetBreached ? 'text-danger' : ''}>
              Sunset: {formatUtcDate(detail.api.sunsetDateUtc)} UTC (
              {detail.sunsetBreached
                ? `breached ${Math.abs(detail.daysRemaining)}d ago`
                : `${detail.daysRemaining}d remaining`}
              )
            </span>
            <span className="meta-sep" aria-hidden="true">
              ·
            </span>
            <span>Owner: {detail.api.ownerName}</span>
            <span className="meta-sep" aria-hidden="true">
              ·
            </span>
            <a
              href={detail.contractStatus.specUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>Confluence spec</span>
              <ExternalIcon />
            </a>
          </div>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshIcon />
            <span>
              {refreshing ? 'Refreshing...' : 'Refresh live context'}
            </span>
          </button>
          <a
            href={`#/apis/${encodeURIComponent(detail.api.id)}/consumers/new`}
            className="btn btn-primary"
          >
            <PlusIcon />
            <span>Add consumer</span>
          </a>
        </div>
      </div>

      {actionBanner && (
        <div
          className={`notice notice--${actionBanner.tone} mb-md`}
          role={actionBanner.tone === 'danger' ? 'alert' : 'status'}
        >
          <span className="notice-icon">
            {actionBanner.tone === 'success' ? (
              <CheckCircleIcon />
            ) : (
              <BlockedIcon />
            )}
          </span>
          <div className="notice-content">
            <p>{actionBanner.text}</p>
          </div>
        </div>
      )}

      <div className="detail-grid">
        <section className="panel" aria-labelledby="why-status-heading">
          <div className="panel-header">
            <div>
              <h2 id="why-status-heading" className="panel-title">
                Why this status
              </h2>
              <p className="panel-subtitle tabular">
                {detail.ticketsDoneCount} of {detail.consumers.length} tickets
                Done · {detail.currentEvidenceCount} of{' '}
                {detail.consumers.length} with current evidence
              </p>
            </div>
            <a
              href={`#/audit?api=${encodeURIComponent(detail.api.id)}`}
              className="btn btn-sm"
            >
              View audit log
            </a>
          </div>

          <div className="panel-body">
            <div className="findings-group">
              <h3
                className={`findings-heading ${
                  blockers.length > 0
                    ? 'findings-heading--danger'
                    : ''
                }`}
              >
                {blockers.length > 0 ? (
                  <BlockedIcon size={15} />
                ) : (
                  <CheckCircleIcon size={15} />
                )}
                <span>Blockers ({blockers.length})</span>
              </h3>

              {blockers.length === 0 ? (
                <p className="form-hint">
                  No blockers detected. All registered mandatory consumers have
                  Done tickets, active owners, and current attested evidence.
                  Because telemetry is not evaluated, the highest state is
                  Registry complete.
                </p>
              ) : (
                <ul className="findings-list">
                  {blockers.map((finding, idx) => (
                    <li
                      key={`${finding.code}-${finding.consumerId ?? idx}`}
                      className="finding-item finding-item--blocker"
                    >
                      <div>{finding.message}</div>
                      <div className="finding-meta">
                        <span className="finding-code">{finding.code}</span>
                        {finding.consumerId && (
                          <a
                            href={`#/apis/${encodeURIComponent(
                              detail.api.id
                            )}/evidence/${encodeURIComponent(
                              finding.consumerId
                            )}`}
                          >
                            Review evidence
                          </a>
                        )}
                        {!finding.consumerId && finding.sourceUrl && (
                          <a
                            href={finding.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open source
                          </a>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="findings-group">
              <h3 className="findings-heading findings-heading--warning">
                <WarningIcon size={15} />
                <span>Warnings ({warnings.length})</span>
              </h3>
              <ul className="findings-list">
                {warnings.map((finding, idx) => (
                  <li
                    key={`${finding.code}-${idx}`}
                    className="finding-item finding-item--warning"
                  >
                    <div>{finding.message}</div>
                    <div className="finding-meta">
                      <span className="finding-code">{finding.code}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="panel" aria-labelledby="contract-status-heading">
          <div className="panel-header">
            <div>
              <h2 id="contract-status-heading" className="panel-title">
                Contract status
              </h2>
              <p className="panel-subtitle tabular">
                Page ID {detail.contractStatus.specPageId} · Version v
                {detail.contractStatus.pageVersion}
              </p>
            </div>
            <ChangeKindBadge kind={detail.contractStatus.changeKind} />
          </div>

          <div className="panel-body stack-md">
            <div
              className={`notice ${
                detail.contractStatus.changeKind === 'unavailable'
                  ? 'notice--danger'
                  : detail.contractStatus.changeKind === 'none'
                  ? 'notice--success'
                  : 'notice--warning'
              }`}
            >
              <span className="notice-icon">
                {detail.contractStatus.changeKind === 'unavailable' ? (
                  <BlockedIcon />
                ) : detail.contractStatus.changeKind === 'none' ? (
                  <CheckCircleIcon />
                ) : (
                  <WarningIcon />
                )}
              </span>
              <div className="notice-content">
                <p>{detail.contractStatus.summaryMessage}</p>
              </div>
            </div>

            {detail.contractStatus.changeKind === 'document_only' && (
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleAcknowledge}
                  disabled={acknowledging}
                >
                  {acknowledging
                    ? 'Acknowledging...'
                    : 'Acknowledge document change'}
                </button>
              </div>
            )}

            <dl className="kv-grid">
              <div className="kv-item">
                <dt>Algorithm</dt>
                <dd className="mono">{detail.contractStatus.algorithmVersion}</dd>
              </div>
              <div className="kv-item">
                <dt>Last checked</dt>
                <dd className="mono" style={{ fontSize: '12px' }}>
                  {formatUtcDateTime(detail.contractStatus.lastCheckedAt)}
                </dd>
              </div>
              <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                <dt>Current contract fingerprint (SHA-256)</dt>
                <dd>
                  <div className="hash-row">
                    <span className="hash-value">
                      {detail.contractStatus.currentContractHash}
                    </span>
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() =>
                        handleCopy(
                          'contract',
                          detail.contractStatus.currentContractHash
                        )
                      }
                    >
                      {copiedKey === 'contract' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </dd>
              </div>
              <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                <dt>Current full-document fingerprint (SHA-256)</dt>
                <dd>
                  <div className="hash-row">
                    <span className="hash-value">
                      {detail.contractStatus.currentDocumentHash}
                    </span>
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() =>
                        handleCopy(
                          'document',
                          detail.contractStatus.currentDocumentHash
                        )
                      }
                    >
                      {copiedKey === 'document' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="panel-title" style={{ fontSize: 14, marginBottom: 4 }}>
                Attested vs current contract fingerprint
              </h3>
              <p className="form-hint">
                {comparisonRow
                  ? `Comparing latest attestation for ${comparisonRow.consumer.name} (rev #${comparisonRow.latestEvidence?.revision}) against the live specification fingerprint.`
                  : 'No consumer evidence has been attested yet.'}
              </p>

              <div className="hash-compare-grid">
                <div
                  className={`hash-box${
                    attestedHash
                      ? hashMatches
                        ? ' hash-box--match'
                        : ' hash-box--drift'
                      : ''
                  }`}
                >
                  <p className="hash-box-label">
                    <span>Attested contract hash</span>
                    {attestedHash && (
                      <span
                        className={hashMatches ? 'text-success' : 'text-warning'}
                      >
                        {hashMatches ? 'MATCH' : 'STALE'}
                      </span>
                    )}
                  </p>
                  <span className="hash-value">
                    {attestedHash ?? 'None attested'}
                  </span>
                </div>
                <div
                  className={`hash-box${
                    attestedHash
                      ? hashMatches
                        ? ' hash-box--match'
                        : ' hash-box--drift'
                      : ''
                  }`}
                >
                  <p className="hash-box-label">
                    <span>Current contract hash</span>
                    {attestedHash && (
                      <span
                        className={hashMatches ? 'text-success' : 'text-warning'}
                      >
                        {hashMatches ? 'MATCH' : 'DRIFT'}
                      </span>
                    )}
                  </p>
                  <span className="hash-value">{currentHash}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="panel" aria-labelledby="consumers-table-heading">
        <div className="panel-header">
          <div>
            <h2 id="consumers-table-heading" className="panel-title">
              Consumer readiness
            </h2>
            <p className="panel-subtitle tabular">
              {detail.consumers.length} registered consumer
              {detail.consumers.length === 1 ? '' : 's'} ({detail.mandatoryConsumers}{' '}
              mandatory)
            </p>
          </div>
          <a
            href={`#/apis/${encodeURIComponent(detail.api.id)}/consumers/new`}
            className="btn btn-sm"
          >
            <PlusIcon />
            <span>Add consumer</span>
          </a>
        </div>

        {detail.consumers.length === 0 ? (
          <div className="state-panel">
            <h3 className="state-title">No consumers registered</h3>
            <p className="state-message">
              Add at least one mandatory consumer. An empty registry is always
              reported as BLOCKED.
            </p>
            <div className="state-actions">
              <a
                href={`#/apis/${encodeURIComponent(detail.api.id)}/consumers/new`}
                className="btn btn-primary"
              >
                Add first consumer
              </a>
            </div>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <caption>
                Consumer migration status, Jira ticket category, and
                contract-bound evidence for {detail.api.name}{' '}
                {detail.api.version}.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Consumer</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Jira ticket</th>
                  <th scope="col">Ticket status</th>
                  <th scope="col">Evidence</th>
                  <th scope="col">Attested by</th>
                  <th scope="col" className="text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {detail.consumers.map((row) => {
                  const hasEvidence = Boolean(row.latestEvidence);
                  const actionLabel = hasEvidence
                    ? 'Re-attest'
                    : 'Submit evidence';
                  return (
                    <tr key={row.consumer.id}>
                      <td>
                        <strong>{row.consumer.name}</strong>
                        <span className="cell-sub">
                          {row.consumer.mandatory ? 'Mandatory' : 'Optional'}
                        </span>
                      </td>
                      <td>
                        {row.consumer.ownerName ? (
                          <>
                            <span>{row.consumer.ownerName}</span>
                            {!row.consumer.ownerActive && (
                              <span className="cell-sub text-danger">
                                Inactive owner
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-danger">Missing owner</span>
                        )}
                      </td>
                      <td>
                        {row.consumer.ticketKey && row.consumer.ticketUrl ? (
                          <a
                            href={row.consumer.ticketUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mono"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: '12.5px',
                            }}
                          >
                            <span>{row.consumer.ticketKey}</span>
                            <ExternalIcon />
                          </a>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td>
                        <JiraStatusBadge
                          category={row.consumer.ticketCategory}
                          label={row.consumer.ticketStatus}
                        />
                      </td>
                      <td>
                        <EvidenceBadge status={row.evidenceStatus} />
                        {row.latestEvidence && (
                          <span className="cell-sub mono">
                            rev #{row.latestEvidence.revision} ·{' '}
                            {shortHash(row.latestEvidence.contractHash, 10)}
                          </span>
                        )}
                      </td>
                      <td>
                        {row.latestEvidence ? (
                          <>
                            <span>{row.latestEvidence.attesterName}</span>
                            <span
                              className="cell-sub mono"
                              style={{ fontSize: '11.5px' }}
                            >
                              {formatUtcDateTime(row.latestEvidence.attestedAt)}
                            </span>
                          </>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="text-right">
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          {client.mode === 'synthetic' &&
                            row.consumer.ticketCategory !== 'done' && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={markingConsumerId === row.consumer.id}
                                onClick={() =>
                                  handleMarkTicketDone(
                                    row.consumer.id,
                                    row.consumer.name
                                  )
                                }
                              >
                                {markingConsumerId === row.consumer.id
                                  ? 'Updating...'
                                  : 'Mark Done'}
                              </button>
                            )}
                          <a
                            href={`#/apis/${encodeURIComponent(
                              detail.api.id
                            )}/evidence/${encodeURIComponent(row.consumer.id)}`}
                            className={`btn btn-sm${
                              row.evidenceStatus === 'current'
                                ? ''
                                : ' btn-primary'
                            }`}
                          >
                            {actionLabel}
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
