import { useState, type FormEvent } from 'react';
import type { SunsetProofClient } from '../clients/types';
import { BlockedIcon } from '../components/Icons';
import type { AppError } from '@sunsetproof/contracts';
import { navigateHash } from '../hooks/useHashRoute';
import { isValidHttpsUrl } from '../utils/format';

interface RegisterApiPageProps {
  client: SunsetProofClient;
  onAnnounce: (message: string) => void;
  onDataChanged: () => void;
}

interface FieldErrors {
  name?: string;
  version?: string;
  replacement?: string;
  sunsetDate?: string;
  specUrl?: string;
  ownerName?: string;
}

export function RegisterApiPage({
  client,
  onAnnounce,
  onDataChanged,
}: RegisterApiPageProps) {
  const [name, setName] = useState('');
  const [version, setVersion] = useState('v1');
  const [replacement, setReplacement] = useState('');
  const [sunsetDate, setSunsetDate] = useState('2027-06-30');
  const [specUrl, setSpecUrl] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerAccountId, setOwnerAccountId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<AppError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    if (!name.trim()) errors.name = 'API name is required.';
    if (!version.trim()) errors.version = 'API version is required.';
    if (!replacement.trim())
      errors.replacement = 'Specify the replacement API or migration target.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sunsetDate.trim())) {
      errors.sunsetDate = 'Choose a valid sunset date (YYYY-MM-DD).';
    }
    if (!specUrl.trim()) {
      errors.specUrl = 'Confluence specification link is required.';
    } else if (!isValidHttpsUrl(specUrl)) {
      errors.specUrl = 'Enter a valid https:// URL for the Confluence page.';
    }
    if (!ownerName.trim()) {
      errors.ownerName = 'Authorized API owner name is required.';
    }
    return errors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      onAnnounce('Please fix the highlighted validation errors.');
      return;
    }

    setSubmitting(true);
    const res = await client.registerApi({
      name,
      version,
      replacement,
      sunsetDate,
      specUrl,
      ownerName,
      ownerAccountId: ownerAccountId.trim() || undefined,
    });
    setSubmitting(false);

    if (res.ok) {
      onAnnounce(`Registered ${res.data.name} ${res.data.version}.`);
      onDataChanged();
      navigateHash(`#/apis/${encodeURIComponent(res.data.id)}`);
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
            <span>Register API</span>
          </nav>
          <h1 className="page-title">Register deprecated API</h1>
          <p className="page-subtitle">
            Create a manual retirement registry entry linked to its Confluence
            specification. Newly registered APIs start as Blocked until
            mandatory consumers and evidence are verified.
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
            <div className="form-field">
              <label htmlFor="api-name" className="form-label">
                API name
              </label>
              <input
                id="api-name"
                type="text"
                className={`input${fieldErrors.name ? ' input--invalid' : ''}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Billing API"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={
                  fieldErrors.name ? 'api-name-error' : undefined
                }
                required
              />
              {fieldErrors.name && (
                <p id="api-name-error" className="form-error">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="api-version" className="form-label">
                Version
              </label>
              <input
                id="api-version"
                type="text"
                className={`input${
                  fieldErrors.version ? ' input--invalid' : ''
                }`}
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="e.g., v1"
                aria-invalid={Boolean(fieldErrors.version)}
                aria-describedby={
                  fieldErrors.version ? 'api-version-error' : undefined
                }
                required
              />
              {fieldErrors.version && (
                <p id="api-version-error" className="form-error">
                  {fieldErrors.version}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="api-replacement" className="form-label">
                Replacement
              </label>
              <input
                id="api-replacement"
                type="text"
                className={`input${
                  fieldErrors.replacement ? ' input--invalid' : ''
                }`}
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="e.g., Billing API v2"
                aria-invalid={Boolean(fieldErrors.replacement)}
                aria-describedby={
                  fieldErrors.replacement ? 'api-replacement-error' : undefined
                }
                required
              />
              {fieldErrors.replacement && (
                <p id="api-replacement-error" className="form-error">
                  {fieldErrors.replacement}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="api-sunset" className="form-label">
                Sunset date (end of day UTC)
              </label>
              <input
                id="api-sunset"
                type="date"
                className={`input tabular${
                  fieldErrors.sunsetDate ? ' input--invalid' : ''
                }`}
                value={sunsetDate}
                onChange={(e) => setSunsetDate(e.target.value)}
                aria-invalid={Boolean(fieldErrors.sunsetDate)}
                aria-describedby={
                  fieldErrors.sunsetDate
                    ? 'api-sunset-hint api-sunset-error'
                    : 'api-sunset-hint'
                }
                required
              />
              <p id="api-sunset-hint" className="form-hint">
                Evaluated against 23:59:59 UTC on the selected date.
              </p>
              {fieldErrors.sunsetDate && (
                <p id="api-sunset-error" className="form-error">
                  {fieldErrors.sunsetDate}
                </p>
              )}
            </div>

            <div className="form-field form-field--full">
              <label htmlFor="api-spec-url" className="form-label">
                Confluence specification URL (https)
              </label>
              <input
                id="api-spec-url"
                type="url"
                className={`input${
                  fieldErrors.specUrl ? ' input--invalid' : ''
                }`}
                value={specUrl}
                onChange={(e) => setSpecUrl(e.target.value)}
                placeholder="https://your-org.atlassian.net/wiki/spaces/API/pages/123456/Spec"
                aria-invalid={Boolean(fieldErrors.specUrl)}
                aria-describedby={
                  fieldErrors.specUrl
                    ? 'api-spec-hint api-spec-error'
                    : 'api-spec-hint'
                }
                required
              />
              <p id="api-spec-hint" className="form-hint">
                Must start with https://. SunsetProof stores the page binding
                for contract fingerprinting.
              </p>
              {fieldErrors.specUrl && (
                <p id="api-spec-error" className="form-error">
                  {fieldErrors.specUrl}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="api-owner" className="form-label">
                Owner name
              </label>
              <input
                id="api-owner"
                type="text"
                className={`input${
                  fieldErrors.ownerName ? ' input--invalid' : ''
                }`}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g., Priya Nair"
                aria-invalid={Boolean(fieldErrors.ownerName)}
                aria-describedby={
                  fieldErrors.ownerName ? 'api-owner-error' : undefined
                }
                required
              />
              {fieldErrors.ownerName && (
                <p id="api-owner-error" className="form-error">
                  {fieldErrors.ownerName}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="api-owner-id" className="form-label">
                Owner account ID (optional)
              </label>
              <input
                id="api-owner-id"
                type="text"
                className="input mono"
                value={ownerAccountId}
                onChange={(e) => setOwnerAccountId(e.target.value)}
                placeholder="e.g., 712020:a1b2c3d4"
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Registering...' : 'Register API'}
            </button>
            <a href="#/" className="btn">
              Cancel
            </a>
          </div>
        </div>
      </form>
    </div>
  );
}
