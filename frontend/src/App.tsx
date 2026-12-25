import { lazy, Suspense, useEffect, useState } from 'react';
import { api, refreshHealth } from './api/client';
import type { Limits, Plant, Tag } from './api/types';
import AboutDialog from './components/AboutDialog';
import ErrorBoundary from './components/ErrorBoundary';
import { OfflineBanner } from './components/OfflineBanner';
import { Empty, Loading } from './components/Panel';
import { PAGES, Rail, TopBar, type PageKey } from './components/Shell';
import { useAlarms } from './hooks/useAlarms';
import { useAsync } from './hooks/useAsync';
import { useBackendStatus, useLive } from './hooks/useLive';
import { t } from './i18n';

// 各頁分開載入：開首頁時不必先下載比較頁與模擬引擎
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const FlowPage = lazy(() => import('./pages/FlowPage'));
const ComparePage = lazy(() => import('./pages/compare/ComparePage'));
const DataPage = lazy(() => import('./pages/DataPage'));
const LabPage = lazy(() => import('./pages/LabPage'));

const NO_TAGS: Tag[] = [];
const NO_LIMITS: Limits = {};

function pageFromHash(): PageKey {
  const h = window.location.hash.slice(1) as PageKey;
  return PAGES.includes(h) ? h : 'overview';
}

export default function App() {
  const [page, setPage] = useState<PageKey>(pageFromHash);
  const [plantId, setPlantId] = useState('muni');
  const [about, setAbout] = useState(false);
  const status = useBackendStatus();

  useEffect(() => {
    void refreshHealth();
    const on = () => setPage(pageFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {                                        // 離線時每 10 秒自動重試
    if (status !== 'offline') return;
    const h = setInterval(() => void refreshHealth(), 10_000);
    return () => clearInterval(h);
  }, [status]);

  const online = status !== 'offline' && status !== 'checking';
  const plants = useAsync<Plant[]>(() => api.plants(), [online]);
  const plant = plants.data?.find((p) => p.id === plantId) ?? plants.data?.[0];
  const layout = useAsync(() => (plant ? api.layout(plant.id) : Promise.reject(new Error('no plant'))), [plant?.id, online]);
  const tagsQ = useAsync(() => (plant ? api.tags(plant.id) : Promise.resolve(NO_TAGS)), [plant?.id, online]);
  const limitsQ = useAsync(() => (plant ? api.limits(plant.id) : Promise.resolve(NO_LIMITS)), [plant?.id, online]);
  // 切換廠區時舊資料可能還在：以 plant_id 過濾，避免新舊混用
  const ready = tagsQ.data?.[0]?.plant_id === plant?.id && layout.data?.plant_id === plant?.id;
  const tags = ready ? tagsQ.data! : NO_TAGS;
  const limits = ready ? limitsQ.data ?? NO_LIMITS : NO_LIMITS;

  const live = useLive(online && ready ? plant?.id : undefined, tags);
  const alarms = useAlarms(plant?.id, live, limits, tags, ready ? layout.data : undefined);
  const activeAlarms = alarms.filter((a) => a.until === null).length;

  let body: React.ReactNode;
  if (!plant || (!ready && page !== 'compare')) {
    body = layout.error && plant ? <Empty error={layout.error} /> : status === 'offline' ? <Empty text={t.status.offlineHint} /> : <Loading />;
  } else if (page === 'overview') body = <OverviewPage plant={plant} layout={layout.data!} tags={tags} limits={limits} live={live} alarms={alarms} />;
  else if (page === 'flow') body = <FlowPage plant={plant} layout={layout.data!} tags={tags} limits={limits} live={live} />;
  else if (page === 'compare') body = <ComparePage plants={plants.data ?? []} currentPlant={plant} />;
  else if (page === 'data') body = <DataPage plant={plant} tags={tags} live={live} />;
  else body = <LabPage plant={plant} units={layout.data!.units} tags={tags} />;

  return (
    <div className="app">
      <Rail page={page} alarmCount={activeAlarms} onAbout={() => setAbout(true)} />
      <TopBar page={page} plants={plants.data ?? []} plant={plant} onPlant={setPlantId} status={status} liveTs={live.ts} live={page !== 'compare' && page !== 'lab'} />
      <main className={`main page-${page}`}>
        {status === 'offline' && <OfflineBanner />}
        <ErrorBoundary key={page}><Suspense fallback={<Loading />}>{body}</Suspense></ErrorBoundary>
      </main>
      {about && <AboutDialog onClose={() => setAbout(false)} />}
    </div>
  );
}
