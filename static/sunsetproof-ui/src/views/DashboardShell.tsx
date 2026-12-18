/**
 * SunsetProof — Phase 0 Dashboard Shell View
 *
 * Owner: Member 4 (Frontend)
 * Branch: feat/frontend
 */

import { useState } from 'react';
import { ReadinessBadge } from '../components/ReadinessBadge';
import { useSunsetProofData } from '../hooks/useSunsetProofData';

export function DashboardShell() {
  const [showSyntheticMock, setShowSyntheticMock] = useState(true);
  const { loading, mode, bridgeStatusMessage, details } =
    useSunsetProofData(showSyntheticMock);

  return (
    <main
      style={{
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        maxWidth: '960px',
        margin: '0 auto',
        padding: '24px',
        color: '#172B4D'
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid #DFE1E6',
          paddingBottom: '16px',
          marginBottom: '16px'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '22px' }}>
            SunsetProof — API Retirement Intelligence
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#5E6C84' }}>
            Phase 0 Shared Engineering Foundation • Team GoodFellas
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSyntheticMock((prev) => !prev)}
          style={{
            padding: '8px 12px',
            borderRadius: '4px',
            border: '1px solid #0052CC',
            backgroundColor: showSyntheticMock ? '#0052CC' : '#FFFFFF',
            color: showSyntheticMock ? '#FFFFFF' : '#0052CC',
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          {showSyntheticMock
            ? 'Mode: Synthetic Mock Preview'
            : 'Mode: Live Forge Resolver'}
        </button>
      </header>

      <section
        aria-label="Status banner"
        style={{
          padding: '12px 16px',
          borderRadius: '6px',
          backgroundColor:
            mode === 'SYNTHETIC_MOCK_PREVIEW' ? '#FFFAE6' : '#F4F5F7',
          border: '1px solid #DFE1E6',
          marginBottom: '16px',
          fontSize: '13px'
        }}
      >
        <strong>{mode}:</strong> {bridgeStatusMessage}
      </section>

      {loading && <p>Loading SunsetProof workspace...</p>}

      {!loading && details && (
        <section aria-label="Synthetic API readiness overview">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              marginBottom: '12px'
            }}
          >
            <h2 style={{ margin: 0, fontSize: '18px' }}>{details.api.name}</h2>
            <ReadinessBadge state={details.readiness.state} />
            {details.api.isSynthetic && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: '4px',
                  backgroundColor: '#EAE6FF',
                  color: '#403294'
                }}
              >
                SYNTHETIC DATA
              </span>
            )}
          </div>

          <p style={{ fontSize: '13px', color: '#42526E' }}>
            <strong>Coverage caveat:</strong> {details.readiness.coverageCaveat}
          </p>
          <p style={{ fontSize: '13px', color: '#42526E' }}>
            <strong>Governance notice:</strong>{' '}
            {details.readiness.safetyDisclaimer}
          </p>
          <p style={{ fontSize: '12px', color: '#5E6C84' }}>
            Evaluated at: <code>{details.readiness.evaluatedAt}</code>
          </p>

          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              marginTop: '12px',
              fontSize: '13px'
            }}
          >
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '2px solid #DFE1E6' }}>
                <th style={{ padding: '8px' }}>Consumer</th>
                <th style={{ padding: '8px' }}>Jira Ticket</th>
                <th style={{ padding: '8px' }}>Evidence Status</th>
                <th style={{ padding: '8px' }}>Blockers</th>
              </tr>
            </thead>
            <tbody>
              {details.readiness.consumerEvaluations.map((consumer) => (
                <tr
                  key={consumer.consumerId}
                  style={{ borderBottom: '1px solid #EBECF0' }}
                >
                  <td style={{ padding: '8px', fontWeight: 600 }}>
                    {consumer.consumerName}
                  </td>
                  <td style={{ padding: '8px' }}>
                    {consumer.linkedIssueKey ?? 'None'}
                  </td>
                  <td style={{ padding: '8px' }}>{consumer.evidenceStatus}</td>
                  <td style={{ padding: '8px' }}>
                    {consumer.blockerCodes.length > 0
                      ? consumer.blockerCodes.join(', ')
                      : 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
