import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { SunsetProofClient } from '../clients/types';
import {
  BlockedIcon,
  ExternalIcon,
  WarningIcon,
} from '../components/Icons';
import { EvidenceBadge, JiraStatusBadge } from '../components/StatusBadge';
import { ErrorStatePanel, LoadingPanel } from '../components/ViewState';
import type {
  ApiDetail,
  AppError,
  ArtifactType,
  ConsumerReadinessRow,
  EvidenceOutcome,
  UserIdentity,
} from '@sunsetproof/contracts';
import { navigateHash } from '../hooks/useHashRoute';
import { shortHash } from '../utils/crypto';
import {
  artifactTypeLabel,
  formatUtcDateTime,
  isValidHttpsUrl,
} from '../utils/format';

interface EvidencePageProps {
  apiId: string;
  consumerId: string;
  client: SunsetProofClient;
  identity: UserIdentity | null;
  dataVersion: number;
  onSwitchSynthetic: () => void;
  onAnnounce: (message: string) => void;
  onDataChanged: () => void;
}

export function EvidencePage({
  apiId,
  consumerId,
  client,
  identity,
  dataVersion,
  onSwitchSynthetic,
  onAnnounce,
  onDataChanged,
}: EvidencePageProps) {
  const [detail, setDetail] = useState<ApiDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);

  const [artifactType, setArtifactType] = useState<ArtifactType>('ci_run');
  const [artifactUrl, setArtifactUrl] = useState('');
  const [outcome, setOutcome] = useState<EvidenceOutcome>('passed');
  const [deploymentRevision, setDeploymentRevision] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<AppError | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  if (loading) {
    return <LoadingPanel label="Loading consumer evidence binding..." />;
  }

  if (error || !detail) {
    return (
      <ErrorStatePanel
        error={error ?? { code: 'NOT_FOUND', message: 'API not found.' }}
        onRetry={load}
        onSwitchSynthetic={onSwitchSynthetic}
      />
    );
  }

  const row: ConsumerReadinessRow | undefined = detail.consumers.find(
    (c) => c.consumer.id === consumerId
  );

  if (!row) {
    return (
      <ErrorStatePanel
        error={{
          code: 'NOT_FOUND',
          message: 'The requested consumer could not be found for this API.',
        }}
        onSwitchSynthetic={onSwitchSynthetic}
      />
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setUrlError(null);

    if (!artifactUrl.trim()) {
      setUrlError('Artifact HTTPS URL is required.');
      onAnnounce('Artifact HTTPS URL is required.');
      return;
    }
    if (!isValidHttpsUrl(artifactUrl)) {
      setUrlError(
        'Artifact URL must start with https://. SunsetProof stores the link and never fetches it.'
      );
      onAnnounce('Please enter a valid https:// artifact URL.');
      return;
    }

    setSubmitting(true);
    const res = await client.submitEvidence({
      apiId,
      consumerId,
      artifactType,
      artifactUrl,
      outcome,
      deploymentRevision: deploymentRevision.trim() || undefined,
    });
    setSubmitting(false);

    if (res.ok) {
      onAnnounce(
        `Submitted evidence revision #${res.data.revision} (${res.data.outcome}) for ${row.consumer.name}.`
      );
      onDataChanged();
      navigateHash(`#/apis/${encodeURIComponent(apiId)}`);
    } else {
      setSubmitError(res.error);
      onAnnounce(res.error.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <a href="#/">Dashboard</a>
            <span aria-hidden="true">/</span>
            <a href={`#/apis/${encodeURIComponent(apiId)}`}>
              {detail.api.name} {detail.api.version}
            </a>
            <span aria-hidden="true">/</span>
            <span>{row.consumer.name} evidence</span>
          </nav>

          <div className="title-row">
            <h1 className="page-title">
              {row.latestEvidence ? 'Re-attest evidence' : 'Submit evidence'} —{' '}
              {row.consumer.name}
            </h1>
            <EvidenceBadge status={row.evidenceStatus} />
          </div>
          <p className="page-subtitle">
            Bind a verifiable HTTPS artifact link and explicit outcome to the
            current contract and document fingerprints.
          </p>
        </div>
      </div>

      <div className="notice notice--warning mb-md">
        <span className="notice-icon">
          <WarningIcon />
        </span>
        <div className="notice-content">
          <p>
            Evidence is a human attestation, not independently authenticated CI
            or telemetry. SunsetProof stores the artifact URL and never fetches
            external links.
          </p>
        </div>
      </div>

      {submitError && (
        <div className="notice notice--danger mb-md" role="alert">
          <span className="notice-icon">
            <BlockedIcon />
          </span>
          <div className="notice-content">
            <p className="notice-title">{submitError.code}</p>
            <p>{submitError.message}</p>
          </div>
        </div>
      )}

      <div className="detail-grid">
        <form className="panel" onSubmit={handleSubmit} noValidate>
          <div className="panel-header">
            <h2 className="panel-title">Attestation details</h2>
          </div>
          <div className="panel-body stack-md">
            <div className="form-field">
              <label htmlFor="ev-artifact-type" className="form-label">
                Artifact type
              </label>
              <select
                id="ev-artifact-type"
                className="select"
                value={artifactType}
                onChange={(e) =>
                  setArtifactType(e.target.value as ArtifactType)
                }
              >
                <option value="ci_run">CI run</option>
                <option value="test_report">Test report</option>
                <option value="deployment_record">Deployment record</option>
                <option value="pull_request">Pull request</option>
                <option value="other">Other artifact</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="ev-artifact-url" className="form-label">
                Artifact HTTPS URL
              </label>
              <input
                id="ev-artifact-url"
                type="url"
                className={`input${urlError ? ' input--invalid' : ''}`}
                value={artifactUrl}
                onChange={(e) => setArtifactUrl(e.target.value)}
                placeholder="https://ci.example.com/pipelines/service/runs/4822"
                aria-invalid={Boolean(urlError)}
                aria-describedby={
                  urlError ? 'ev-url-hint ev-url-error' : 'ev-url-hint'
                }
                required
              />
              <p id="ev-url-hint" className="form-hint">
                Validated as https:// only. The app records this reference link
                without fetching it.
              </p>
              {urlError && (
                <p id="ev-url-error" className="form-error">
                  {urlError}
                </p>
              )}
            </div>

            <fieldset
              className="form-field"
              style={{ border: 'none', padding: 0, margin: 0 }}
            >
              <legend className="form-label" style={{ marginBottom: 6 }}>
                Attestation outcome
              </legend>
              <div className="radio-group">
                <label className="radio-option">
                  <input
                    type="radio"
                    name="evidence-outcome"
                    value="passed"
                    checked={outcome === 'passed'}
                    onChange={() => setOutcome('passed')}
                  />
                  <span>Passed</span>
                </label>
                <label className="radio-option">
                  <input
                    type="radio"
                    name="evidence-outcome"
                    value="failed"
                    checked={outcome === 'failed'}
                    onChange={() => setOutcome('failed')}
                  />
                  <span>Failed</span>
                </label>
              </div>
            </fieldset>

            <div className="form-field">
              <label htmlFor="ev-deploy-rev" className="form-label">
                Deployment revision (optional)
              </label>
              <input
                id="ev-deploy-rev"
                type="text"
                className="input mono"
                value={deploymentRevision}
                onChange={(e) => setDeploymentRevision(e.target.value)}
                placeholder="e.g., merchant-ui@3.5.0"
              />
            </div>

            <div className="form-actions" style={{ marginTop: 8 }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting
                  ? 'Saving attestation...'
                  : row.latestEvidence
                  ? 'Submit new revision'
                  : 'Submit evidence'}
              </button>
              <a
                href={`#/apis/${encodeURIComponent(apiId)}`}
                className="btn"
              >
                Cancel
              </a>
            </div>
          </div>
        </form>

        <section className="panel" aria-labelledby="binding-heading">
          <div className="panel-header">
            <div>
              <h2 id="binding-heading" className="panel-title">
                What this attestation is bound to
              </h2>
              <p className="panel-subtitle">
                Read-only values captured automatically on submit
              </p>
            </div>
          </div>
          <div className="panel-body stack-md">
            <dl className="kv-grid">
              <div className="kv-item">
                <dt>Attester (signed-in identity)</dt>
                <dd>
                  {identity
                    ? `${identity.displayName} (${identity.accountId})`
                    : 'Verified invocation identity'}
                </dd>
              </div>
              <div className="kv-item">
                <dt>Jira ticket</dt>
                <dd>
                  {row.consumer.ticketKey ? (
                    <span className="mono">{row.consumer.ticketKey}</span>
                  ) : (
                    <span className="text-danger">No ticket linked</span>
                  )}{' '}
                  <span style={{ display: 'inline-block', marginTop: 4 }}>
                    <JiraStatusBadge
                      category={row.consumer.ticketCategory}
                      label={row.consumer.ticketStatus}
                    />
                  </span>
                </dd>
              </div>
              <div className="kv-item">
                <dt>Consumer owner</dt>
                <dd>
                  {row.consumer.ownerName || 'Missing'}
                  {row.consumer.ownerAccountId && (
                    <span className="cell-sub mono">
                      {row.consumer.ownerAccountId}
                    </span>
                  )}
                </dd>
              </div>
              <div className="kv-item">
                <dt>Specification page ID</dt>
                <dd className="mono">
                  {detail.contractStatus.specPageId} (v
                  {detail.contractStatus.pageVersion})
                </dd>
              </div>
              <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                <dt>Algorithm version</dt>
                <dd className="mono">
                  {detail.contractStatus.algorithmVersion}
                </dd>
              </div>
              <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                <dt>Current contract fingerprint</dt>
                <dd className="hash-value">
                  {detail.contractStatus.currentContractHash}
                </dd>
              </div>
              <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                <dt>Current full-document fingerprint</dt>
                <dd className="hash-value">
                  {detail.contractStatus.currentDocumentHash}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </div>

      <section className="panel" aria-labelledby="history-heading">
        <div className="panel-header">
          <div>
            <h2 id="history-heading" className="panel-title">
              Evidence revision history
            </h2>
            <p className="panel-subtitle tabular">
              {row.evidenceHistory.length} revision
              {row.evidenceHistory.length === 1 ? '' : 's'} recorded
            </p>
          </div>
        </div>
        <div className="panel-body">
          {row.evidenceHistory.length === 0 ? (
            <p className="form-hint">
              No evidence revisions have been submitted for {row.consumer.name}{' '}
              yet.
            </p>
          ) : (
            <ul className="history-list">
              {row.evidenceHistory.map((ev, index) => {
                const matchesCurrent =
                  ev.contractHash === detail.contractStatus.currentContractHash;
                return (
                  <li className="history-item" key={ev.id}>
                    <div className="history-head">
                      <div>
                        <strong>Revision #{ev.revision}</strong>{' '}
                        <span className="text-muted">
                          · {artifactTypeLabel(ev.artifactType)} ·{' '}
                          <span
                            className={
                              ev.outcome === 'passed'
                                ? 'text-success'
                                : 'text-danger'
                            }
                          >
                            {ev.outcome}
                          </span>
                          {index === 0 ? ' · Latest' : ''}
                        </span>
                      </div>
                      <span className="mono text-muted" style={{ fontSize: 12 }}>
                        {formatUtcDateTime(ev.attestedAt)}
                      </span>
                    </div>
                    <div className="meta-line" style={{ marginTop: 4 }}>
                      <span>Attested by {ev.attesterName}</span>
                      <span className="meta-sep" aria-hidden="true">
                        ·
                      </span>
                      <span className="mono">
                        contract {shortHash(ev.contractHash)}{' '}
                        {matchesCurrent ? '(matches current)' : '(superseded)'}
                      </span>
                      {ev.deploymentRevision && (
                        <>
                          <span className="meta-sep" aria-hidden="true">
                            ·
                          </span>
                          <span className="mono">{ev.deploymentRevision}</span>
                        </>
                      )}
                      <span className="meta-sep" aria-hidden="true">
                        ·
                      </span>
                      <a
                        href={ev.artifactUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span>Artifact link</span>
                        <ExternalIcon />
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
