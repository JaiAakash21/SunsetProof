import { useState } from 'react';
import {
  FORGE_RESOLVER_CONTRACTS,
  isForgeHostAvailable,
} from '../clients/forgeClient';
import type { AppError } from '@sunsetproof/contracts';
import {
  BlockedIcon,
  CheckCircleIcon,
  FileIcon,
  InfoIcon,
  LockIcon,
  RefreshIcon,
  WarningIcon,
} from './Icons';

const FORGE_COMMANDS = `npm run build
forge register   # once, or paste your existing app ID into manifest.yml
forge deploy
forge install --product jira
forge tunnel     # optional: test Live Forge resolvers locally`;

export function LoadingPanel({ label = 'Loading records...' }: { label?: string }) {
  return (
    <div className="panel" role="status" aria-live="polite" aria-label={label}>
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3].map((idx) => (
        <div className="skeleton-row" key={idx} aria-hidden="true">
          <div className="skeleton-line" style={{ width: '78%' }} />
          <div className="skeleton-line" style={{ width: '64%' }} />
          <div className="skeleton-line" style={{ width: '60%' }} />
          <div className="skeleton-line" style={{ width: '50%' }} />
          <div className="skeleton-line" style={{ width: '45%' }} />
        </div>
      ))}
    </div>
  );
}

function LiveForgeNotConnectedPanel({
  error,
  onRetry,
  onSwitchSynthetic,
}: {
  error: AppError;
  onRetry?: () => void;
  onSwitchSynthetic?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const hostAvailable = isForgeHostAvailable();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(FORGE_COMMANDS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="panel" role="alert">
      <div className="panel-body forge-diag">
        <div className="forge-diag-header">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span className="state-icon state-icon--info">
              <InfoIcon size={20} />
            </span>
            <div>
              <h2 className="state-title" style={{ marginBottom: 4 }}>
                {hostAvailable
                  ? 'Live Forge resolver not implemented'
                  : 'Live Forge requires an Atlassian Cloud host'}
              </h2>
              <p className="state-message" style={{ textAlign: 'left', maxWidth: '68ch' }}>
                {error.message} SunsetProof never fabricates live Jira,
                Confluence, or Forge responses and never falls back to synthetic
                sample data in Live Forge mode.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {onRetry && (
              <button type="button" className="btn" onClick={onRetry}>
                <RefreshIcon />
                <span>Retry live check</span>
              </button>
            )}
            {onSwitchSynthetic && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onSwitchSynthetic}
              >
                Switch to Synthetic preview
              </button>
            )}
          </div>
        </div>

        <div className="forge-checks" aria-label="Live Forge runtime checks">
          <div className="forge-check">
            <p className="forge-check-label">Forge Bridge SDK</p>
            <p className="forge-check-value text-success">
              <CheckCircleIcon />
              <span>@forge/bridge installed</span>
            </p>
          </div>
          <div className="forge-check">
            <p className="forge-check-label">Atlassian host iframe</p>
            <p
              className={`forge-check-value ${
                hostAvailable ? 'text-success' : 'text-warning'
              }`}
            >
              {hostAvailable ? <CheckCircleIcon /> : <WarningIcon />}
              <span>
                {hostAvailable ? 'Detected' : 'Not detected in browser'}
              </span>
            </p>
          </div>
          <div className="forge-check">
            <p className="forge-check-label">Synthetic fallback</p>
            <p className="forge-check-value">
              <InfoIcon size={14} />
              <span>Disabled (honest mode)</span>
            </p>
          </div>
        </div>

        <div>
          <div className="diag-section-head">
            <h3 className="diag-section-title">
              Run Live Forge inside Jira / Confluence Cloud
            </h3>
            <button type="button" className="copy-btn" onClick={handleCopy}>
              {copied ? 'Copied commands' : 'Copy commands'}
            </button>
          </div>
          <p className="form-hint" style={{ marginBottom: 8 }}>
            A <span className="mono">manifest.yml</span> is included at the
            project root pointing the <span className="mono">sunsetproof-ui</span>{' '}
            resource to <span className="mono">dist/</span>. Once deployed to a
            Forge app with Member 1&apos;s backend resolvers, SunsetProof
            auto-detects the Forge host and boots directly into Live Forge mode.
          </p>
          <pre className="code-block">
            <code>{FORGE_COMMANDS}</code>
          </pre>
        </div>

        <div>
          <h3 className="diag-section-title" style={{ marginBottom: 8 }}>
            Wired @forge/bridge resolver contracts ({FORGE_RESOLVER_CONTRACTS.length})
          </h3>
          <div className="table-scroll" style={{ border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
            <table className="data-table">
              <caption>
                Resolver keys invoked by ForgeSunsetProofClient via @forge/bridge invoke().
              </caption>
              <thead>
                <tr>
                  <th scope="col">Resolver key</th>
                  <th scope="col">Access</th>
                  <th scope="col">Purpose</th>
                </tr>
              </thead>
              <tbody>
                {FORGE_RESOLVER_CONTRACTS.map((item) => (
                  <tr key={item.key}>
                    <td className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                      {item.key}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{item.access}</td>
                    <td>{item.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ErrorStatePanel({
  error,
  onRetry,
  onSwitchSynthetic,
}: {
  error: AppError;
  onRetry?: () => void;
  onSwitchSynthetic?: () => void;
}) {
  if (error.code === 'PERMISSION_DENIED') {
    return (
      <div className="panel state-panel" role="alert">
        <span className="state-icon state-icon--danger">
          <LockIcon size={22} />
        </span>
        <h2 className="state-title">Permission denied</h2>
        <p className="state-message">{error.message}</p>
        <div className="state-actions">
          <a href="#/sandbox" className="btn">
            Review access role
          </a>
          {onRetry && (
            <button type="button" className="btn" onClick={onRetry}>
              <RefreshIcon />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (error.code === 'NOT_IMPLEMENTED') {
    return (
      <LiveForgeNotConnectedPanel
        error={error}
        onRetry={onRetry}
        onSwitchSynthetic={onSwitchSynthetic}
      />
    );
  }

  return (
    <div className="panel state-panel" role="alert">
      <span className="state-icon state-icon--danger">
        <BlockedIcon size={22} />
      </span>
      <h2 className="state-title">
        {error.code === 'NOT_FOUND'
          ? 'Record not found'
          : error.code === 'UNAVAILABLE'
          ? 'Service unavailable'
          : 'Unable to load data'}
      </h2>
      <p className="state-message">{error.message}</p>
      <div className="state-actions">
        {onRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            <RefreshIcon />
            <span>Retry</span>
          </button>
        )}
        <a href="#/" className="btn">
          Back to dashboard
        </a>
      </div>
    </div>
  );
}

export function EmptyStatePanel({
  title,
  message,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  secondaryHref,
}: {
  title: string;
  message: string;
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  secondaryHref?: string;
}) {
  return (
    <div className="panel state-panel">
      <span className="state-icon">
        <FileIcon size={22} />
      </span>
      <h2 className="state-title">{title}</h2>
      <p className="state-message">{message}</p>
      {(primaryLabel || secondaryLabel) && (
        <div className="state-actions">
          {primaryLabel && onPrimary && (
            <button type="button" className="btn btn-primary" onClick={onPrimary}>
              {primaryLabel}
            </button>
          )}
          {secondaryLabel && secondaryHref && (
            <a href={secondaryHref} className="btn">
              {secondaryLabel}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
