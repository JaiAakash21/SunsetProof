import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppMode, UserIdentity } from '@sunsetproof/contracts';
import {
  ForgeSunsetProofClient,
  isForgeHostAvailable,
  probeForgeContext,
} from './clients/forgeClient';
import { MockSunsetProofClient } from './clients/mockClient';
import { AppShell } from './components/AppShell';
import { useHashRoute } from './hooks/useHashRoute';
import { ApiDetailPage } from './pages/ApiDetailPage';
import { AuditPage } from './pages/AuditPage';
import { DashboardPage } from './pages/DashboardPage';
import { EvidencePage } from './pages/EvidencePage';
import { RegisterApiPage } from './pages/RegisterApiPage';
import { RegisterConsumerPage } from './pages/RegisterConsumerPage';
import { SandboxPage } from './pages/SandboxPage';

const mockClient = new MockSunsetProofClient();
const forgeClient = new ForgeSunsetProofClient();

export default function App() {
  const route = useHashRoute();
  const [mode, setMode] = useState<AppMode>(() =>
    isForgeHostAvailable() ? 'live' : 'synthetic'
  );
  const [identity, setIdentity] = useState<UserIdentity | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  useEffect(() => {
    let active = true;
    probeForgeContext().then((ctx) => {
      if (active && ctx.available) {
        setMode('live');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const client = useMemo(
    () => (mode === 'synthetic' ? mockClient : forgeClient),
    [mode]
  );

  const announce = useCallback((message: string) => {
    setLiveAnnouncement('');
    requestAnimationFrame(() => setLiveAnnouncement(message));
  }, []);

  const bumpData = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const handleModeChange = useCallback(
    (nextMode: AppMode) => {
      setMode(nextMode);
      announce(
        nextMode === 'synthetic'
          ? 'Switched to Synthetic preview mode.'
          : 'Switched to Live Forge mode.'
      );
    },
    [announce]
  );

  const switchSynthetic = useCallback(() => {
    setMode('synthetic');
    announce('Switched to Synthetic preview mode.');
  }, [announce]);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await client.getCurrentIdentity();
      if (!active) return;
      setIdentity(res.ok ? res.data : null);
    })();
    return () => {
      active = false;
    };
  }, [client, dataVersion]);

  // Hash-based route resolution:
  // #/
  // #/apis/new
  // #/apis/:id
  // #/apis/:id/consumers/new
  // #/apis/:id/evidence/:consumerId
  // #/audit?api=ID
  // #/sandbox
  const renderPage = () => {
    const seg = route.segments;

    if (seg.length === 0) {
      return (
        <DashboardPage
          client={client}
          dataVersion={dataVersion}
          onSwitchSynthetic={switchSynthetic}
          onAnnounce={announce}
          onDataChanged={bumpData}
        />
      );
    }

    if (seg[0] === 'audit') {
      return (
        <AuditPage
          client={client}
          selectedApiId={route.query.get('api') ?? ''}
          dataVersion={dataVersion}
          onSwitchSynthetic={switchSynthetic}
        />
      );
    }

    if (seg[0] === 'sandbox') {
      return (
        <SandboxPage
          client={client}
          identity={identity}
          dataVersion={dataVersion}
          onRoleChanged={setIdentity}
          onDataChanged={bumpData}
          onAnnounce={announce}
          onSwitchSynthetic={switchSynthetic}
        />
      );
    }

    if (seg[0] === 'apis') {
      if (seg[1] === 'new' && seg.length === 2) {
        return (
          <RegisterApiPage
            client={client}
            onAnnounce={announce}
            onDataChanged={bumpData}
          />
        );
      }

      if (seg[1]) {
        const apiId = decodeURIComponent(seg[1]);
        if (seg[2] === 'consumers' && seg[3] === 'new') {
          return (
            <RegisterConsumerPage
              apiId={apiId}
              client={client}
              onSwitchSynthetic={switchSynthetic}
              onAnnounce={announce}
              onDataChanged={bumpData}
            />
          );
        }
        if (seg[2] === 'evidence' && seg[3]) {
          const consumerId = decodeURIComponent(seg[3]);
          return (
            <EvidencePage
              apiId={apiId}
              consumerId={consumerId}
              client={client}
              identity={identity}
              dataVersion={dataVersion}
              onSwitchSynthetic={switchSynthetic}
              onAnnounce={announce}
              onDataChanged={bumpData}
            />
          );
        }
        return (
          <ApiDetailPage
            apiId={apiId}
            client={client}
            dataVersion={dataVersion}
            onSwitchSynthetic={switchSynthetic}
            onAnnounce={announce}
            onDataChanged={bumpData}
          />
        );
      }
    }

    return (
      <DashboardPage
        client={client}
        dataVersion={dataVersion}
        onSwitchSynthetic={switchSynthetic}
        onAnnounce={announce}
        onDataChanged={bumpData}
      />
    );
  };

  return (
    <AppShell
      activePath={route.path}
      mode={mode}
      onModeChange={handleModeChange}
      identity={identity}
      liveAnnouncement={liveAnnouncement}
    >
      {renderPage()}
    </AppShell>
  );
}
