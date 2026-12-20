import { useEffect, useState, type FormEvent } from 'react';
import type { SunsetProofClient } from '../clients/types';
import { BlockedIcon, InfoIcon } from '../components/Icons';
import { ErrorStatePanel, LoadingPanel } from '../components/ViewState';
import type { ApiDetail, AppError } from '@sunsetproof/contracts';
import { navigateHash } from '../hooks/useHashRoute';
import { isValidJiraTicketKey } from '../utils/format';

interface RegisterConsumerPageProps {
  apiId: string;
  client: SunsetProofClient;
  onSwitchSynthetic: () => void;
  onAnnounce: (message: string) => void;
  onDataChanged: () => void;
}

interface FieldErrors {
  name?: string;
  ticketKey?: string;
}

export function RegisterConsumerPage({
  apiId,
  client,
  onSwitchSynthetic,
  onAnnounce,
  onDataChanged,
}: RegisterConsumerPageProps) {
  const [apiDetail, setApiDetail] = useState<ApiDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<AppError | null>(null);

  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerAccountId, setOwnerAccountId] = useState('');
  const [ticketKey, setTicketKey] = useState('');
  const [mandatory, setMandatory] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<AppError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await client.getApiDetail(apiId);
      if (!active) return;
      if (res.ok) {
        setApiDetail(res.data);
      } else {
        setLoadError(res.error);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [client, apiId]);

  if (loading) {
    return <LoadingPanel label="Loading API context..." />;
  }

  if (loadError || !apiDetail) {
    return (
      <ErrorStatePanel
        error={
          loadError ?? { code: 'NOT_FOUND', message: 'API record not found.' }
        }
        onSwitchSynthetic={onSwitchSynthetic}
      />
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const errors: FieldErrors = {};
    if (!name.trim()) {
      errors.name = 'Consumer name is required.';
    }
    const cleanedTicket = ticketKey.trim().toUpperCase();
    if (cleanedTicket && !isValidJiraTicketKey(cleanedTicket)) {
      errors.ticketKey =
        'Ticket key must match pattern PROJECT-123 (for example, PAY-123).';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      onAnnounce('Please fix the highlighted validation errors.');
      return;
    }

    setSubmitting(true);
    const res = await client.registerConsumer(apiId, {
      name,
      ownerName,
      ownerAccountId: ownerAccountId.trim() || undefined,
      ticketKey: cleanedTicket || undefined,
      mandatory,
    });
    setSubmitting(false);

    if (res.ok) {
      onAnnounce(`Registered consumer ${res.data.name}.`);
      onDataChanged();
      navigateHash(`#/apis/${encodeURIComponent(apiId)}`);
    } else {
      setSubmitError(res.error);
      onAnnounce(res.error.message);
    }
  };

  return (
    <div className="form-layout">
      <div className="page-header">
        <div className="page-header-text">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <a href="#/">Dashboard</a>
            <span aria-hidden="true">/</span>
            <a href={`#/apis/${encodeURIComponent(apiId)}`}>
              {apiDetail.api.name} {apiDetail.api.version}
            </a>
            <span aria-hidden="true">/</span>
            <span>Add consumer</span>
          </nav>
          <h1 className="page-title">Register consumer</h1>
          <p className="page-subtitle">
            Record a downstream service or client that depends on{' '}
            {apiDetail.api.name} {apiDetail.api.version}.
          </p>
        </div>
      </div>

      <div className="notice notice--info mb-md">
        <span className="notice-icon">
          <InfoIcon />
        </span>
        <div className="notice-content">
          <p>
            Missing Jira tickets or missing owners are permitted during
            registration so gaps stay visible. They will be reported as blockers
            during readiness evaluation.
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

      <form className="panel" onSubmit={handleSubmit} noValidate>
        <div className="panel-body">
          <div className="form-grid">
            <div className="form-field form-field--full">
              <label htmlFor="consumer-name" className="form-label">
                Consumer name
              </label>
              <input
                id="consumer-name"
                type="text"
                className={`input${fieldErrors.name ? ' input--invalid' : ''}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Partner Webhook Relay"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={
                  fieldErrors.name ? 'consumer-name-error' : undefined
                }
                required
              />
              {fieldErrors.name && (
                <p id="consumer-name-error" className="form-error">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="consumer-owner" className="form-label">
                Owner name (optional)
              </label>
              <input
                id="consumer-owner"
                type="text"
                className="input"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g., Meera Krishnan"
                aria-describedby="consumer-owner-hint"
              />
              <p id="consumer-owner-hint" className="form-hint">
                Leaving this blank adds an owner blocker.
              </p>
            </div>

            <div className="form-field">
              <label htmlFor="consumer-owner-id" className="form-label">
                Owner account ID (optional)
              </label>
              <input
                id="consumer-owner-id"
                type="text"
                className="input mono"
                value={ownerAccountId}
                onChange={(e) => setOwnerAccountId(e.target.value)}
                placeholder="e.g., acc-meera-krishnan"
              />
            </div>

            <div className="form-field form-field--full">
              <label htmlFor="consumer-ticket" className="form-label">
                Jira ticket key (optional)
              </label>
              <input
                id="consumer-ticket"
                type="text"
                className={`input mono${
                  fieldErrors.ticketKey ? ' input--invalid' : ''
                }`}
                value={ticketKey}
                onChange={(e) => setTicketKey(e.target.value)}
                placeholder="PAY-123"
                aria-invalid={Boolean(fieldErrors.ticketKey)}
                aria-describedby={
                  fieldErrors.ticketKey
                    ? 'consumer-ticket-hint consumer-ticket-error'
                    : 'consumer-ticket-hint'
                }
              />
              <p id="consumer-ticket-hint" className="form-hint">
                Pattern: PROJECT-123 (e.g., PAY-204). Leave blank to track a
                consumer without a migration ticket yet.
              </p>
              {fieldErrors.ticketKey && (
                <p id="consumer-ticket-error" className="form-error">
                  {fieldErrors.ticketKey}
                </p>
              )}
            </div>

            <div className="form-field form-field--full">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={mandatory}
                  onChange={(e) => setMandatory(e.target.checked)}
                />
                <span>
                  <strong>Mandatory consumer</strong>
                  <span className="cell-sub">
                    Mandatory consumers must have a Done ticket, active owner,
                    and current attested evidence before this API can reach
                    Registry complete.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Adding consumer...' : 'Register consumer'}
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
    </div>
  );
}
