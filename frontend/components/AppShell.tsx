import type { ReactNode } from 'react';
import type { AppMode, UserIdentity } from '@sunsetproof/contracts';
import {
  GridIcon,
  InfoIcon,
  ListIcon,
  PlusIcon,
  ShieldIcon,
  SlidersIcon,
} from './Icons';

interface AppShellProps {
  activePath: string;
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  identity: UserIdentity | null;
  liveAnnouncement: string;
  children: ReactNode;
}

export function AppShell({
  activePath,
  mode,
  onModeChange,
  identity,
  liveAnnouncement,
  children,
}: AppShellProps) {
  const isRegisterApi = activePath === '/apis/new';
  const isAudit = activePath.startsWith('/audit');
  const isSandbox = activePath.startsWith('/sandbox');
  const isDashboard =
    !isRegisterApi &&
    !isAudit &&
    !isSandbox &&
    (activePath === '/' || activePath.startsWith('/apis'));

  const currentSection = isRegisterApi
    ? 'Registry / Register API'
    : isAudit
    ? 'Governance / Audit history'
    : isSandbox
    ? 'Verification / Sandbox setup'
    : activePath.includes('/evidence/')
    ? 'Registry / Evidence attestation'
    : activePath.includes('/consumers/new')
    ? 'Registry / Add consumer'
    : activePath.startsWith('/apis/')
    ? 'Registry / API assessment'
    : 'Overview / Retirement dashboard';

  return (
    <div className="workspace-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <aside className="sidebar-rail" aria-label="Workspace navigation">
        <div className="rail-brand">
          <a href="#/" className="brand-link">
            <span className="brand-mark">
              <ShieldIcon size={16} />
            </span>
            <span>SunsetProof</span>
          </a>
        </div>

        <nav className="rail-nav" aria-label="Primary navigation">
          <div className="rail-section-label">Governance</div>
          <a
            href="#/"
            className={`rail-link${isDashboard ? ' rail-link--active' : ''}`}
            aria-current={isDashboard ? 'page' : undefined}
          >
            <GridIcon />
            <span>Dashboard</span>
          </a>
          <a
            href="#/apis/new"
            className={`rail-link${isRegisterApi ? ' rail-link--active' : ''}`}
            aria-current={isRegisterApi ? 'page' : undefined}
          >
            <PlusIcon size={15} />
            <span>Register API</span>
          </a>
          <a
            href="#/audit"
            className={`rail-link${isAudit ? ' rail-link--active' : ''}`}
            aria-current={isAudit ? 'page' : undefined}
          >
            <ListIcon />
            <span>Audit history</span>
          </a>

          <div className="rail-section-label">Verification</div>
          <a
            href="#/sandbox"
            className={`rail-link${isSandbox ? ' rail-link--active' : ''}`}
            aria-current={isSandbox ? 'page' : undefined}
          >
            <SlidersIcon />
            <span>Sandbox setup</span>
          </a>
        </nav>

      </aside>

      <div className="workspace-column">
        <header className="topbar">
          <div className="topbar-left">
            <a href="#/" className="brand-link topbar-mobile-brand">
              <span className="brand-mark">
                <ShieldIcon size={15} />
              </span>
              <span>SunsetProof</span>
            </a>
            <span className="topbar-section">{currentSection}</span>
          </div>

          <div className="topbar-right">
            <div
              className="mode-switch"
              role="group"
              aria-label="Data source mode"
            >
              <button
                type="button"
                className={`mode-switch-btn${
                  mode === 'synthetic' ? ' mode-switch-btn--active' : ''
                }`}
                aria-pressed={mode === 'synthetic'}
                onClick={() => onModeChange('synthetic')}
              >
                Synthetic preview
              </button>
              <button
                type="button"
                className={`mode-switch-btn${
                  mode === 'live' ? ' mode-switch-btn--active' : ''
                }`}
                aria-pressed={mode === 'live'}
                onClick={() => onModeChange('live')}
              >
                Live Forge
              </button>
            </div>
          </div>
        </header>

        <nav className="mobile-nav" aria-label="Mobile navigation">
          <a
            href="#/"
            className={`mobile-nav-link${
              isDashboard ? ' mobile-nav-link--active' : ''
            }`}
          >
            Dashboard
          </a>
          <a
            href="#/apis/new"
            className={`mobile-nav-link${
              isRegisterApi ? ' mobile-nav-link--active' : ''
            }`}
          >
            Register API
          </a>
          <a
            href="#/audit"
            className={`mobile-nav-link${
              isAudit ? ' mobile-nav-link--active' : ''
            }`}
          >
            Audit history
          </a>
          <a
            href="#/sandbox"
            className={`mobile-nav-link${
              isSandbox ? ' mobile-nav-link--active' : ''
            }`}
          >
            Sandbox setup
          </a>
        </nav>

        {mode === 'live' && (
          <div
            className="mode-banner mode-banner--live"
            role="region"
            aria-label="Live Forge mode notice"
          >
            <div className="mode-banner-inner">
              <span className="mode-banner-text">
                <InfoIcon size={14} />
                <span>
                  Live Forge mode. Requests call Atlassian Forge resolvers via{' '}
                  <span className="mono">@forge/bridge</span> and never fall
                  back to synthetic data.
                </span>
              </span>
            </div>
          </div>
        )}

        <main id="main-content" className="app-main" tabIndex={-1}>
          {children}
        </main>

        <footer className="app-footer">
          <div className="footer-inner">
            <p className="footer-disclaimer">
              SunsetProof supports an authorized owner&apos;s retirement review.
              It never shuts down an API and never guarantees an API is safe to
              retire.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
