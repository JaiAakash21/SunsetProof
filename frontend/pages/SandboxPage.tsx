import { useCallback, useEffect, useState } from 'react';
import type {
  ApiDetail,
  ApiSummary,
  SimulatedRole,
  UserIdentity,
} from '@sunsetproof/contracts';
import type { SunsetProofClient } from '../clients/types';
import {
  BlockedIcon,
  CheckCircleIcon,
  InfoIcon,
  WarningIcon,
} from '../components/Icons';

interface SandboxPageProps {
  client: SunsetProofClient;
  identity: UserIdentity | null;
  dataVersion: number;
  onRoleChanged: (identity: UserIdentity) => void;
  onDataChanged: () => void;
  onAnnounce: (message: string) => void;
  onSwitchSynthetic: () => void;
}

export function SandboxPage({
  client,
  identity,
  dataVersion,
  onRoleChanged,
  onDataChanged,
  onAnnounce,
  onSwitchSynthetic,
}: SandboxPageProps) {
  const isSynthetic = client.mode === 'synthetic';
  const [apis, setApis] = useState<ApiSummary[]>([]);
  const [selectedApiId, setSelectedApiId] = useState('');
  const [detail, setDetail] = useState<ApiDetail | null>(null);
  const [contractText, setContractText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [selectedConsumerId, setSelectedConsumerId] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger' | 'info';
    text: string;
  } | null>(null);

  const loadApis = useCallback(async () => {
    const res = await client.listApis();
    if (res.ok) {
      setApis(res.data);
      setSelectedApiId((prev) => {
        if (prev && res.data.some((a) => a.api.id === prev)) return prev;
        return res.data[0]?.api.id ?? '';
      });
    } else {
      setApis([]);
      setDetail(null);
    }
  }, [client]);

  const loadDetail = useCallback(
    async (apiId: string) => {
      if (!apiId) {
        setDetail(null);
        return;
      }
      const res = await client.getApiDetail(apiId);
      if (res.ok) {
        setDetail(res.data);
        setContractText(res.data.contractStatus.contractSectionText);
        setNoteText(res.data.contractStatus.nonContractText);
        const notDone = res.data.consumers.find(
          (c) => c.consumer.ticketCategory !== 'done'
        );
        setSelectedConsumerId(
          notDone?.consumer.id ?? res.data.consumers[0]?.consumer.id ?? ''
        );
      } else {
        setDetail(null);
      }
    },
    [client]
  );

  useEffect(() => {
    loadApis();
  }, [loadApis, dataVersion]);

  useEffect(() => {
    loadDetail(selectedApiId);
  }, [selectedApiId, loadDetail, dataVersion]);

  const runAction = async (
    label: string,
    fn: () => Promise<
      | { ok: true; data: unknown }
      | { ok: false; error: { message: string } }
    >
  ) => {
    setFeedback(null);
    const res = await fn();
    if (res.ok) {
      setFeedback({ tone: 'success', text: label });
      onAnnounce(label);
      onDataChanged();
    } else {
      setFeedback({ tone: 'danger', text: res.error.message });
      onAnnounce(res.error.message);
    }
  };

  const handleSeed = async () => {
    const res = await client.seedDemoData();
    if (res.ok) {
      const msg = res.data.alreadySeeded
        ? 'Payment API v1 is already loaded. No duplicate records were created.'
        : 'Loaded synthetic Payment API v1 with 5 consumers (BLOCKED: 3 tickets Done, 2 of 5 current evidence).';
      setFeedback({
        tone: res.data.alreadySeeded ? 'info' : 'success',
        text: msg,
      });
      onAnnounce(msg);
      setSelectedApiId(res.data.apiId);
      onDataChanged();
    } else {
      setFeedback({ tone: 'danger', text: res.error.message });
      onAnnounce(res.error.message);
    }
  };

  const handleClear = async () => {
    const res = await client.clearAllData();
    setConfirmClear(false);
    if (res.ok) {
      const msg = 'All synthetic registry records cleared.';
      setFeedback({ tone: 'info', text: msg });
      onAnnounce(msg);
      setSelectedApiId('');
      setDetail(null);
      onDataChanged();
    } else {
      setFeedback({ tone: 'danger', text: res.error.message });
      onAnnounce(res.error.message);
    }
  };

  const handleRoleChange = async (role: SimulatedRole) => {
    setFeedback(null);
    const res = await client.setSimulatedRole(role);
    if (res.ok) {
      onRoleChanged(res.data);
      const msg = `Simulated role switched to ${
        role === 'owner'
          ? 'Owner (read & write)'
          : role === 'viewer'
          ? 'Viewer (read-only)'
          : 'No access (PERMISSION_DENIED)'
      }.`;
      setFeedback({ tone: 'info', text: msg });
      onAnnounce(msg);
      onDataChanged();
    } else {
      setFeedback({ tone: 'danger', text: res.error.message });
      onAnnounce(res.error.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h1 className="page-title">Sandbox setup</h1>
        </div>
      </div>

      {!isSynthetic && (
        <div className="notice notice--info mb-md" role="status">
          <span className="notice-icon">
            <InfoIcon />
          </span>
          <div className="notice-content">
            <p className="notice-title">Live Forge mode is active</p>
            <p>
              Synthetic editing, ticket updates, bulk clear, and role simulation
              are disabled in Live Forge mode. Switch back to Synthetic preview
              to use these controls.
            </p>
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={onSwitchSynthetic}
              >
                Switch to Synthetic preview
              </button>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`notice notice--${feedback.tone} mb-md`}
          role={feedback.tone === 'danger' ? 'alert' : 'status'}
        >
          <span className="notice-icon">
            {feedback.tone === 'success' ? (
              <CheckCircleIcon />
            ) : feedback.tone === 'danger' ? (
              <BlockedIcon />
            ) : (
              <InfoIcon />
            )}
          </span>
          <div className="notice-content">
            <p>{feedback.text}</p>
          </div>
        </div>
      )}

      <div className="sandbox-grid">
        <section className="panel" aria-labelledby="seed-heading">
          <div className="panel-header">
            <h2 id="seed-heading" className="panel-title">
              Sample registry provisioning
            </h2>
          </div>
          <div className="panel-body stack-md">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSeed}
                disabled={!isSynthetic}
              >
                Load Payment API v1
              </button>
              {!confirmClear ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setConfirmClear(true)}
                  disabled={!isSynthetic}
                >
                  Clear all data
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={handleClear}
                  >
                    Confirm clear
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        <section className="panel" aria-labelledby="role-heading">
          <div className="panel-header">
            <h2 id="role-heading" className="panel-title">
              Access role simulation
            </h2>
          </div>
          <div className="panel-body stack-md">
            <div
              className="role-buttons"
              role="group"
              aria-label="Switch simulated access role"
            >
              {(
                [
                  ['owner', 'Owner (read & write)'],
                  ['viewer', 'Viewer (read-only)'],
                  ['none', 'No access'],
                ] as const
              ).map(([role, label]) => (
                <button
                  key={role}
                  type="button"
                  className={`btn btn-sm${
                    identity?.role === role && isSynthetic ? ' btn-primary' : ''
                  }`}
                  aria-pressed={identity?.role === role && isSynthetic}
                  onClick={() => handleRoleChange(role)}
                  disabled={!isSynthetic}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="panel" aria-labelledby="synthetic-controls-heading">
        <div className="panel-header">
          <div>
            <h2 id="synthetic-controls-heading" className="panel-title">
              Specification &amp; ticket simulation controls
            </h2>
          </div>
          {apis.length > 0 && (
            <select
              aria-label="Target API for synthetic updates"
              className="select"
              style={{ width: 'auto', minWidth: 220 }}
              value={selectedApiId}
              onChange={(e) => setSelectedApiId(e.target.value)}
              disabled={!isSynthetic}
            >
              {apis.map((item) => (
                <option key={item.api.id} value={item.api.id}>
                  {item.api.name} {item.api.version}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="panel-body stack-lg">
          {!detail ? (
            <div className="notice notice--warning">
              <span className="notice-icon">
                <WarningIcon />
              </span>
              <div className="notice-content">
                <p>
                  {identity?.role === 'none'
                    ? 'Switch simulated role back to Owner or Viewer to inspect synthetic APIs.'
                    : 'No API loaded. Click "Load Payment API v1" above to enable simulation controls.'}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="sandbox-grid" style={{ marginBottom: 0 }}>
                <div className="form-field">
                  <label htmlFor="synth-contract" className="form-label">
                    Edit contract section (changes both hashes)
                  </label>
                  <textarea
                    id="synth-contract"
                    className="textarea"
                    value={contractText}
                    onChange={(e) => setContractText(e.target.value)}
                    disabled={!isSynthetic}
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!isSynthetic}
                      onClick={() =>
                        runAction(
                          'Contract section updated. Both SHA-256 fingerprints changed and existing evidence is now stale.',
                          () =>
                            client.updateSyntheticSpec({
                              apiId: detail.api.id,
                              contractSectionText: contractText,
                            })
                        )
                      }
                    >
                      Save contract edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!isSynthetic}
                      onClick={() => {
                        const appended = `${contractText}\n- DELETE /v1/charges/{chargeId} — Removed in v2 (breaking)`;
                        setContractText(appended);
                        runAction(
                          'Simulated breaking endpoint change. Existing evidence is now stale.',
                          () =>
                            client.updateSyntheticSpec({
                              apiId: detail.api.id,
                              contractSectionText: appended,
                            })
                        );
                      }}
                    >
                      Append breaking endpoint
                    </button>
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="synth-note" className="form-label">
                    Edit non-contract text (document hash only)
                  </label>
                  <textarea
                    id="synth-note"
                    className="textarea"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    disabled={!isSynthetic}
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!isSynthetic}
                      onClick={() =>
                        runAction(
                          'Non-contract text updated. Contract hash unchanged; document change now requires acknowledgement.',
                          () =>
                            client.updateSyntheticSpec({
                              apiId: detail.api.id,
                              nonContractText: noteText,
                            })
                        )
                      }
                    >
                      Save non-contract edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!isSynthetic}
                      onClick={() => {
                        const appended = `${noteText}\nEditorial note updated: ${new Date().toISOString().slice(0, 19)}Z`;
                        setNoteText(appended);
                        runAction(
                          'Non-contract editorial note updated. Contract fingerprint remains unchanged.',
                          () =>
                            client.updateSyntheticSpec({
                              apiId: detail.api.id,
                              nonContractText: appended,
                            })
                        );
                      }}
                    >
                      Append editorial note
                    </button>
                  </div>
                </div>
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--border-default)',
                  paddingTop: 18,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: 18,
                }}
              >
                <div className="form-field">
                  <label htmlFor="synth-consumer" className="form-label">
                    Mark a consumer&apos;s Jira ticket Done
                  </label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <select
                      id="synth-consumer"
                      className="select"
                      style={{ flex: 1, minWidth: 180 }}
                      value={selectedConsumerId}
                      onChange={(e) => setSelectedConsumerId(e.target.value)}
                      disabled={!isSynthetic || detail.consumers.length === 0}
                    >
                      {detail.consumers.map((row) => (
                        <option key={row.consumer.id} value={row.consumer.id}>
                          {row.consumer.name} ({row.consumer.ticketStatus})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!isSynthetic || !selectedConsumerId}
                      onClick={() =>
                        runAction(
                          'Marked consumer Jira ticket as Done. Note: ticket completion alone does not satisfy evidence.',
                          () =>
                            client.markSyntheticTicketDone(
                              detail.api.id,
                              selectedConsumerId
                            )
                        )
                      }
                    >
                      Mark ticket Done
                    </button>
                  </div>
                </div>

                <div className="form-field">
                  <span className="form-label">
                    Specification availability simulation
                  </span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!isSynthetic}
                      onClick={() =>
                        runAction(
                          detail.contractStatus.specAvailable
                            ? 'Specification marked unavailable. Readiness is now blocked.'
                            : 'Specification availability restored.',
                          () =>
                            client.updateSyntheticSpec({
                              apiId: detail.api.id,
                              specAvailable:
                                !detail.contractStatus.specAvailable,
                            })
                        )
                      }
                    >
                      {detail.contractStatus.specAvailable
                        ? 'Simulate spec unavailable'
                        : 'Restore spec access'}
                    </button>
                    <a
                      href={`#/apis/${encodeURIComponent(detail.api.id)}`}
                      className="btn btn-sm btn-primary"
                    >
                      Open API details
                    </a>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
