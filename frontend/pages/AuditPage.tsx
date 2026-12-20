import { useCallback, useEffect, useState } from 'react';
import type { SunsetProofClient } from '../clients/types';
import { InfoIcon, RefreshIcon } from '../components/Icons';
import {
  EmptyStatePanel,
  ErrorStatePanel,
  LoadingPanel,
} from '../components/ViewState';
import type { ApiSummary, AppError, AuditEvent } from '@sunsetproof/contracts';
import { navigateHash } from '../hooks/useHashRoute';
import { formatUtcDateTime } from '../utils/format';

interface AuditPageProps {
  client: SunsetProofClient;
  selectedApiId: string;
  dataVersion: number;
  onSwitchSynthetic: () => void;
}

export function AuditPage({
  client,
  selectedApiId,
  dataVersion,
  onSwitchSynthetic,
}: AuditPageProps) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [apis, setApis] = useState<ApiSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [eventsRes, apisRes] = await Promise.all([
      client.listAuditEvents(selectedApiId || undefined),
      client.listApis(),
    ]);
    if (!eventsRes.ok) {
      setError(eventsRes.error);
      setLoading(false);
      return;
    }
    setEvents(eventsRes.data);
    if (apisRes.ok) {
      setApis(apisRes.data);
    }
    setLoading(false);
  }, [client, selectedApiId]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const handleFilterChange = (nextApiId: string) => {
    if (nextApiId) {
      navigateHash(`#/audit?api=${encodeURIComponent(nextApiId)}`);
    } else {
      navigateHash('#/audit');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h1 className="page-title">Audit history</h1>
          <p className="page-subtitle">
            Showing the latest 100 governance events newest first, without
            deleting history.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn" onClick={load}>
            <RefreshIcon />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="notice notice--info mb-md">
        <span className="notice-icon">
          <InfoIcon />
        </span>
        <div className="notice-content">
          <p>Application-level append-only log, not immutable storage.</p>
        </div>
      </div>

      {loading ? (
        <LoadingPanel label="Loading audit events..." />
      ) : error ? (
        <ErrorStatePanel
          error={error}
          onRetry={load}
          onSwitchSynthetic={onSwitchSynthetic}
        />
      ) : (
        <section className="panel" aria-label="Audit events">
          <div className="toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label htmlFor="audit-api-filter" className="form-label">
                Filter by API
              </label>
              <select
                id="audit-api-filter"
                className="select"
                style={{ width: 'auto', minWidth: 220 }}
                value={selectedApiId}
                onChange={(e) => handleFilterChange(e.target.value)}
              >
                <option value="">All APIs</option>
                {apis.map((item) => (
                  <option key={item.api.id} value={item.api.id}>
                    {item.api.name} {item.api.version}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-muted tabular" style={{ fontSize: 13 }}>
              {events.length} event{events.length === 1 ? '' : 's'} shown
            </span>
          </div>

          {events.length === 0 ? (
            <EmptyStatePanel
              title="No audit events recorded"
              message={
                selectedApiId
                  ? 'No governance events have been recorded for the selected API yet.'
                  : 'Register an API or submit migration evidence to generate audit events.'
              }
              secondaryLabel={selectedApiId ? 'Show all APIs' : 'Open sandbox setup'}
              secondaryHref={selectedApiId ? '#/audit' : '#/sandbox'}
            />
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <caption>
                  Latest 100 governance events ordered newest first.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">When (UTC)</th>
                    <th scope="col">Who</th>
                    <th scope="col">Action</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id}>
                      <td className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                        {formatUtcDateTime(event.timestamp)}
                      </td>
                      <td>
                        <span>{event.actorName}</span>
                        <span className="cell-sub mono" style={{ fontSize: 11.5 }}>
                          {event.actorAccountId}
                        </span>
                      </td>
                      <td>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                          {event.action}
                        </span>
                      </td>
                      <td>
                        <div>{event.details}</div>
                        {(event.apiName || event.consumerName) && (
                          <span className="cell-sub">
                            {event.apiId ? (
                              <a href={`#/apis/${encodeURIComponent(event.apiId)}`}>
                                {event.apiName ?? event.apiId}
                              </a>
                            ) : (
                              event.apiName
                            )}
                            {event.consumerName ? ` · ${event.consumerName}` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
