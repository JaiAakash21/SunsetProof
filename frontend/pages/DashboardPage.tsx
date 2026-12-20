import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ApiSummary, AppError, ReadinessState } from '@sunsetproof/contracts';
import type { SunsetProofClient } from '../clients/types';
import { InfoIcon, PlusIcon, SearchIcon } from '../components/Icons';
import { ChangeKindBadge, ReadinessBadge } from '../components/StatusBadge';
import {
  EmptyStatePanel,
  ErrorStatePanel,
  LoadingPanel,
} from '../components/ViewState';
import { formatUtcDate, formatUtcDateTime } from '../utils/format';

interface DashboardPageProps {
  client: SunsetProofClient;
  dataVersion: number;
  onSwitchSynthetic: () => void;
  onAnnounce: (message: string) => void;
  onDataChanged: () => void;
}

type FilterOption = 'ALL' | ReadinessState;

export function DashboardPage({
  client,
  dataVersion,
  onSwitchSynthetic,
  onAnnounce,
  onDataChanged,
}: DashboardPageProps) {
  const [apis, setApis] = useState<ApiSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<FilterOption>('ALL');
  const [provisioning, setProvisioning] = useState(false);
  const [actionError, setActionError] = useState<AppError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await client.listApis();
    if (result.ok) {
      setApis(result.data);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleLoadSample = async () => {
    setProvisioning(true);
    setActionError(null);
    const res = await client.seedDemoData();
    setProvisioning(false);
    if (res.ok) {
      onAnnounce('Loaded synthetic Payment API v1 registry scenario.');
      onDataChanged();
    } else {
      setActionError(res.error);
      onAnnounce(res.error.message);
    }
  };

  const metrics = useMemo(() => {
    const blocked = apis.filter((a) => a.readiness.state === 'BLOCKED').length;
    const complete = apis.filter(
      (a) => a.readiness.state === 'REGISTRY_COMPLETE'
    ).length;
    const totalConsumers = apis.reduce((sum, a) => sum + a.totalConsumers, 0);
    const ticketsDone = apis.reduce((sum, a) => sum + a.ticketsDoneCount, 0);
    const currentEvidence = apis.reduce(
      (sum, a) => sum + a.currentEvidenceCount,
      0
    );
    const ticketPct =
      totalConsumers > 0 ? Math.round((ticketsDone / totalConsumers) * 100) : 0;
    const evidencePct =
      totalConsumers > 0
        ? Math.round((currentEvidence / totalConsumers) * 100)
        : 0;
    return {
      total: apis.length,
      blocked,
      complete,
      totalConsumers,
      ticketsDone,
      currentEvidence,
      ticketPct,
      evidencePct,
    };
  }, [apis]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return apis.filter((item) => {
      if (stateFilter !== 'ALL' && item.readiness.state !== stateFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      const hay =
        `${item.api.name} ${item.api.version} ${item.api.replacement} ${item.api.ownerName}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [apis, query, stateFilter]);

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h1 className="page-title">API retirement dashboard</h1>
          <p className="page-subtitle">
            Track deprecated APIs, linked Jira migration tickets, Confluence
            specification drift, and current migration evidence. A completed
            ticket never substitutes for valid evidence.
          </p>
        </div>
        <div className="page-actions">
          <a href="#/apis/new" className="btn btn-primary">
            <PlusIcon />
            <span>Register API</span>
          </a>
        </div>
      </div>

      {actionError && (
        <div className="notice notice--danger mb-md" role="alert">
          <span className="notice-icon">
            <InfoIcon />
          </span>
          <div className="notice-content">
            <p className="notice-title">{actionError.code}</p>
            <p>{actionError.message}</p>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingPanel label="Loading tracked APIs..." />
      ) : error ? (
        <ErrorStatePanel
          error={error}
          onRetry={load}
          onSwitchSynthetic={onSwitchSynthetic}
        />
      ) : (
        <>
          <section className="ledger-band" aria-label="Retirement summary">
            <div className="ledger-cell">
              <p className="kpi-label">APIs tracked</p>
              <p className="kpi-value">{metrics.total}</p>
              <p className="kpi-note">Manual registry entries</p>
            </div>
            <div className="ledger-cell">
              <p className="kpi-label">Blocked</p>
              <p
                className={`kpi-value${
                  metrics.blocked > 0 ? ' kpi-value--danger' : ''
                }`}
              >
                {metrics.blocked}
              </p>
              <p className="kpi-note">Unresolved blockers or drift</p>
            </div>
            <div className="ledger-cell">
              <p className="kpi-label">Registry complete</p>
              <p
                className={`kpi-value${
                  metrics.complete > 0 ? ' kpi-value--success' : ''
                }`}
              >
                {metrics.complete}
              </p>
              <p className="kpi-note">Telemetry not evaluated</p>
            </div>
            <div className="ledger-cell ledger-cell--meter">
              <p className="kpi-label">Ticket progress vs. valid evidence</p>
              <div className="meter-stack">
                <div className="meter-row">
                  <div className="meter-label-line">
                    <span>Jira tickets Done</span>
                    <span className="mono">
                      {metrics.ticketsDone}/{metrics.totalConsumers} (
                      {metrics.ticketPct}%)
                    </span>
                  </div>
                  <div className="meter-track" aria-hidden="true">
                    <div
                      className="meter-fill meter-fill--tickets"
                      style={{ width: `${metrics.ticketPct}%` }}
                    />
                  </div>
                </div>
                <div className="meter-row">
                  <div className="meter-label-line">
                    <span>Current contract evidence</span>
                    <span className="mono">
                      {metrics.currentEvidence}/{metrics.totalConsumers} (
                      {metrics.evidencePct}%)
                    </span>
                  </div>
                  <div className="meter-track" aria-hidden="true">
                    <div
                      className={`meter-fill ${
                        metrics.currentEvidence < metrics.ticketsDone
                          ? 'meter-fill--gap'
                          : 'meter-fill--evidence'
                      }`}
                      style={{ width: `${metrics.evidencePct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {apis.length === 0 ? (
            <EmptyStatePanel
              title="No APIs registered yet"
              message="Register a deprecated API to start tracking consumer tickets and contract-bound migration evidence, or load the synthetic Payment API v1 scenario."
              primaryLabel={
                provisioning ? 'Loading scenario...' : 'Load Payment API v1'
              }
              onPrimary={handleLoadSample}
              secondaryLabel="Register API"
              secondaryHref="#/apis/new"
            />
          ) : (
            <section className="panel" aria-label="Tracked APIs table">
              <div className="toolbar">
                <div className="search-input-wrap">
                  <span className="search-input-icon">
                    <SearchIcon />
                  </span>
                  <label htmlFor="api-search" className="sr-only">
                    Search APIs
                  </label>
                  <input
                    id="api-search"
                    type="search"
                    className="input input--search"
                    placeholder="Search API, replacement, or owner..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>

                <div
                  className="filter-tabs"
                  role="group"
                  aria-label="Filter APIs by readiness state"
                >
                  {(
                    [
                      ['ALL', 'All'],
                      ['BLOCKED', 'Blocked'],
                      ['REGISTRY_COMPLETE', 'Registry complete'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`filter-tab${
                        stateFilter === value ? ' filter-tab--active' : ''
                      }`}
                      aria-pressed={stateFilter === value}
                      onClick={() => setStateFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="state-panel">
                  <h2 className="state-title">No matching APIs</h2>
                  <p className="state-message">
                    Try clearing your search or changing the readiness filter.
                  </p>
                  <div className="state-actions">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setQuery('');
                        setStateFilter('ALL');
                      }}
                    >
                      Reset filters
                    </button>
                  </div>
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <caption>
                      Deprecated APIs evaluated against linked Jira tickets,
                      Confluence contract fingerprints, and attested evidence.
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">API &amp; version</th>
                        <th scope="col">Replacement</th>
                        <th scope="col">Readiness</th>
                        <th scope="col">Tickets Done</th>
                        <th scope="col">Current evidence</th>
                        <th scope="col">Findings</th>
                        <th scope="col">Sunset (UTC)</th>
                        <th scope="col">Last evaluated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((item) => (
                        <tr key={item.api.id}>
                          <td>
                            <a
                              href={`#/apis/${encodeURIComponent(item.api.id)}`}
                              className="table-primary-link"
                            >
                              {item.api.name} {item.api.version}
                            </a>
                            <span className="cell-sub">
                              Owner: {item.api.ownerName}
                            </span>
                            {item.changeKind !== 'none' && (
                              <div style={{ marginTop: 6 }}>
                                <ChangeKindBadge kind={item.changeKind} />
                              </div>
                            )}
                          </td>
                          <td>{item.api.replacement}</td>
                          <td>
                            <ReadinessBadge state={item.readiness.state} />
                          </td>
                          <td className="tabular">
                            {item.ticketsDoneCount} of {item.totalConsumers}{' '}
                            tickets Done
                          </td>
                          <td className="tabular">
                            {item.currentEvidenceCount} of {item.totalConsumers}{' '}
                            with current evidence
                          </td>
                          <td className="tabular">
                            <span
                              className={
                                item.readiness.blockerCount > 0
                                  ? 'text-danger'
                                  : ''
                              }
                            >
                              {item.readiness.blockerCount} blocker
                              {item.readiness.blockerCount === 1 ? '' : 's'}
                            </span>
                            <span className="cell-sub">
                              {item.readiness.warningCount} warning
                              {item.readiness.warningCount === 1 ? '' : 's'}
                            </span>
                          </td>
                          <td className="tabular">
                            <span>{formatUtcDate(item.api.sunsetDateUtc)}</span>
                            <span
                              className={`cell-sub ${
                                item.sunsetBreached ? 'text-danger' : ''
                              }`}
                            >
                              {item.sunsetBreached
                                ? `Breached (${Math.abs(item.daysRemaining)}d ago)`
                                : `${item.daysRemaining}d remaining`}
                            </span>
                          </td>
                          <td className="mono" style={{ fontSize: '12px' }}>
                            {formatUtcDateTime(item.readiness.evaluatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <p className="inline-note">
            <InfoIcon size={14} />
            <span>
              Manual registry only; discovery and telemetry not evaluated.
            </span>
          </p>
        </>
      )}
    </div>
  );
}
