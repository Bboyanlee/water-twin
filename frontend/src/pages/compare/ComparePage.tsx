import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, LOCAL_DATA } from '../../api/client';
import type { Plant, RunStates, Tag, VarDict } from '../../api/types';
import ErrorBoundary from '../../components/ErrorBoundary';
import Icon from '../../components/Icon';
import { Collapsible, Empty, Loading, Segmented } from '../../components/Panel';
import { ColorSwitch } from '../../components/SceneKey';
import { useAsync } from '../../hooks/useAsync';
import { checkLimits, FlowNormalizer, fmtNum, sampleStates } from '../../lib/vars';
import PlantScene from '../../three/PlantScene';
import { createCameraLink, type ColorMode } from '../../three/scene';
import DiffCharts, { DIFF_LABELS } from './DiffCharts';
import KpiTable, { kpiSentence } from './KpiTable';
import ModelDialog from './ModelDialog';
import Savings from './Savings';
import { ctrlName, type Comparison } from './shared';
import Timeline from './Timeline';
import UploadStart from './UploadStart';
import { usePlayback } from './usePlayback';
import { useUpload } from './useUpload';

type Source = 'preset' | 'upload';

// 下方三個可收合區塊（狀態記在瀏覽器，下次開啟沿用）
type Sections = { kpi: boolean; savings: boolean; charts: boolean };
const SECTIONS: [keyof Sections, string][] = [['kpi', '成效'], ['savings', '效益'], ['charts', '曲線']];
const SECTIONS_KEY = 'wt.compare.sections.v1';
function loadSections(): Sections {
  try {
    const v = JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? 'null');
    if (typeof v?.kpi === 'boolean') return { kpi: v.kpi, savings: !!v.savings, charts: !!v.charts };
  } catch { /* 無痕視窗等情況 */ }
  return { kpi: true, savings: false, charts: false };
}

const NO_TAGS: Tag[] = [];
const NO_LIMITS = {};

function ComparePage({ plants, currentPlant }: { plants: Plant[]; currentPlant: Plant }) {
  const plant = currentPlant.has_simulator ? currentPlant : plants.find((p) => p.has_simulator);
  const scenarios = useAsync(() => api.scenarios(), []);
  const controllers = useAsync(() => api.controllers(), []);
  const kpiMeta = useAsync(() => api.kpiMeta(), []);
  const layout = useAsync(() => (plant ? api.layout(plant.id) : Promise.reject(new Error('沒有可模擬的廠區'))), [plant?.id]);
  const tags = useAsync(() => (plant ? api.tags(plant.id) : Promise.resolve(NO_TAGS)), [plant?.id]).data ?? NO_TAGS;
  const limits = useAsync(() => (plant ? api.limits(plant.id) : Promise.resolve(NO_LIMITS)), [plant?.id]).data ?? NO_LIMITS;

  const [source, setSource] = useState<Source>('preset');
  const [scenario, setScenario] = useState('dry');
  const [ctrl, setCtrl] = useState<[string, string]>(['pid', 'ai_mpc']);
  const [days, setDays] = useState(1);
  const [results, setResults] = useState<Partial<Record<Source, Comparison>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<ColorMode>('do');
  const [open, setOpen] = useState(loadSections);
  const [showModel, setShowModel] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const up = useUpload();
  const seq = useRef(0);

  const result = results[source];
  const play = usePlayback(result?.states[0]);
  const { restart } = play;

  const run = useCallback(async (src: Source, job: () => Promise<Comparison>, label: string) => {
    const my = ++seq.current;
    setBusy(label); setError(null);
    try {
      const r = await job();
      if (my !== seq.current) return;
      setResults((prev) => ({ ...prev, [src]: r }));
      restart();
    } catch (e) {
      if (my === seq.current) setError((e as Error).message);
    } finally {
      if (my === seq.current) setBusy(null);
    }
  }, [restart]);

  const runPreset = useCallback(() => plant && run('preset', async () => {
    const res = await api.compare({ plant_id: plant.id, scenario_id: scenario, controller_ids: ctrl, days });
    const summaries = ctrl.map((c) => res.runs.find((r) => r.controller_id === c)!);
    return { summaries, states: await Promise.all(summaries.map((r) => api.states(r.run_id, 1))), clockOffsetMin: 0 };
  }, LOCAL_DATA ? '載入結果' : '模擬中，每個控制方式約需 3 到 8 秒'), [plant, run, scenario, ctrl, days]);
  const runUpload = () => run('upload', () => up.run(ctrl, (f) => setBusy(`模擬中 ${Math.round(f * 100)}%`)), '模擬中');

  // 預設情境的結果已預先算好：進頁面或改選項就直接顯示，不需要再按按鈕
  useEffect(() => { if (LOCAL_DATA && source === 'preset') void runPreset(); }, [scenario, ctrl, plant?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // 上傳資料已跑過一次後，換控制方式就自動重算（約 1 秒）
  useEffect(() => { if (source === 'upload' && results.upload) void runUpload(); }, [ctrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (k: keyof Sections) => setOpen((o) => {
    const n = { ...o, [k]: !o[k] };
    try { localStorage.setItem(SECTIONS_KEY, JSON.stringify(n)); } catch { /* ignore */ }
    return n;
  });

  const link = useMemo(createCameraLink, []);
  const normalizer = useMemo(() => {
    const n = new FlowNormalizer();
    result?.states.forEach((s) => n.seedFromRun(s));
    return n;
  }, [result]);

  if (!plant) return <Empty text="沒有可以模擬的廠區" />;
  const pickCtrl = (i: 0 | 1) => (e: { target: { value: string } }) => setCtrl((c) => (i ? [c[0], e.target.value] : [e.target.value, c[1]]));
  const ctrlSelect = (i: 0 | 1, label: string) => (
    <label className={i ? 'alt' : 'base'}>{label}
      <select value={ctrl[i]} onChange={pickCtrl(i)}>
        {(controllers.data ?? []).map((c) => <option key={c.id} value={c.id} disabled={c.id === ctrl[1 - i]}>{ctrlName(c.id)}</option>)}
      </select>
    </label>
  );
  const sc = scenarios.data?.find((s) => s.id === scenario);

  return (
    <div className="compare">
      <section className="panel setup" aria-label="模擬設定">
        <Segmented size="lg" label="資料來源" value={source} onChange={(v) => { setSource(v); setError(null); }}
          options={[{ value: 'preset', label: '預設情境' }, { value: 'upload', label: <><Icon name="upload" size={16} />上傳我的資料（Excel）</> }]} />
        {source === 'preset' ? (
          <label title={sc?.description}>情境<select value={scenario} onChange={(e) => setScenario(e.target.value)}>{(scenarios.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        ) : result && (
          <span className="file-chip"><b>{up.file}</b><span className="num">平均 {fmtNum(up.meanQ, 0)} m³/d{up.scale !== null && `，標準廠的 ${fmtNum(up.scale, 2)} 倍規模`}</span>
            <button className="btn quiet" onClick={() => setResults((r) => ({ ...r, upload: undefined }))}>更換檔案</button></span>
        )}
        {ctrlSelect(0, '基準')}
        {ctrlSelect(1, '對照')}
        {source === 'preset' && !LOCAL_DATA && (
          <>
            <label>天數<input className="num" type="number" min={0.5} max={3} step={0.5} value={days} onChange={(e) => setDays(Math.max(0.5, Math.min(3, Number(e.target.value) || 1)))} /></label>
            <button className="btn primary" disabled={!!busy} onClick={() => void runPreset()}>{busy ? '模擬中' : '開始模擬'}</button>
          </>
        )}
        <span className="spacer" />
        {result && <><ColorSwitch value={colorMode} onChange={setColorMode} /><button className="btn quiet" onClick={() => setResetKey((k) => k + 1)}><Icon name="reset" />重設視角</button></>}
        <button className="btn quiet" onClick={() => setShowModel(true)}><Icon name="info" />控制方式說明</button>
      </section>
      {error && <div className="notice bad" role="alert"><p>{error}</p></div>}

      {source === 'upload' && !result ? (
        busy ? <section className="panel wait"><Loading text={busy} /></section> : <UploadStart up={up} onRun={() => void runUpload()} />
      ) : !result || !layout.data ? (
        <section className="panel wait">{busy || layout.loading ? <Loading text={busy ?? undefined} /> : <Empty text={layout.error ? layout.error.message : '選好情境與控制方式後，按「開始模擬」'} />}</section>
      ) : (
        <>
          <div className="split">
            {result.states.map((s, i) => (
              <section key={i} className={`panel scene-panel ${i ? 'alt' : 'base'}`} aria-label={`${ctrlName(s.controller_id)} 3D 圖`}>
                <SideHead run={s} play={play} limits={limits} alt={!!i} busy={!!busy} />
                <ErrorBoundary>
                  <Side run={s} tRef={play.tRef}>{(getVars) => <PlantScene layout={layout.data!} tags={tags} getVars={getVars} normalizer={normalizer} limits={limits} colorMode={colorMode} link={link} resetKey={resetKey} />}</Side>
                </ErrorBoundary>
              </section>
            ))}
          </div>
          <Timeline play={play} runs={result.states} limits={limits} tags={tags} clockOffsetMin={result.clockOffsetMin}>
            <div className="section-toggles" role="group" aria-label="展開或收合下方區塊">
              {SECTIONS.map(([k, label]) => <button key={k} type="button" className="btn" aria-pressed={open[k]} onClick={() => toggle(k)}>{label}</button>)}
            </div>
          </Timeline>
          <Collapsible title="成效比較" open={open.kpi} onToggle={() => toggle('kpi')} summary={kpiSentence(result.summaries[0], result.summaries[1])} extra={kpiSentence(result.summaries[0], result.summaries[1])}>
            {kpiMeta.data ? <KpiTable meta={kpiMeta.data} a={result.summaries[0]} b={result.summaries[1]} /> : <Loading />}
          </Collapsible>
          <Savings summaries={result.summaries} states={result.states} open={open.savings} onToggle={() => toggle('savings')} />
          <Collapsible title="變化曲線" open={open.charts} onToggle={() => toggle('charts')} flush summary={DIFF_LABELS}
            extra={<><span className="key base">{ctrlName(result.states[0].controller_id)}</span><span className="key alt">{ctrlName(result.states[1].controller_id)}</span><span className="key limit">放流標準</span></>}>
            <DiffCharts runs={result.states} limits={limits} play={play} />
          </Collapsible>
        </>
      )}
      {showModel && <ModelDialog onClose={() => setShowModel(false)} />}
    </div>
  );
}

/** 提供 3D 場景讀取某時刻的狀態（同一時間點只內插一次） */
function Side({ run, tRef, children }: { run: RunStates; tRef: React.MutableRefObject<number>; children: (getVars: () => VarDict) => React.ReactNode }) {
  const cache = useRef<{ run: RunStates | null; t: number; v: VarDict }>({ run: null, t: NaN, v: {} });
  const getVars = useCallback(() => {
    const t = tRef.current;
    if (cache.current.run !== run || cache.current.t !== t) cache.current = { run, t, v: sampleStates(run, t) };
    return cache.current.v;
  }, [run, tRef]);
  return <>{children(getVars)}</>;
}

function SideHead({ run, play, limits, alt, busy }: { run: RunStates; play: ReturnType<typeof usePlayback>; limits: Record<string, number>; alt: boolean; busy: boolean }) {
  const v = sampleStates(run, play.tRef.current);
  const bad = new Set(checkLimits(v, limits).filter((c) => c.bad).map((c) => c.key));
  const item = (label: string, key: string, unit: string, digits: number) => <div className={bad.has(key) ? 'bad' : ''}><dt>{label}</dt><dd className="num">{fmtNum(v[key], digits)}<small>{unit}</small></dd></div>;
  return (
    <header className={`side-head ${alt ? 'alt' : 'base'}`} aria-busy={busy}>
      <h2>{ctrlName(run.controller_id)}</h2>
      <dl>
        {item('放流氨氮', 'EFF.SNH', 'mg/L', 2)}
        {item('放流總氮', 'EFF.TN', 'mg/L', 1)}
        {item('溶氧', 'R5.SO', 'mg/L', 2)}
        {item('曝氣', 'ENERGY.aeration_kW', 'kW', 0)}
      </dl>
    </header>
  );
}

export default memo(ComparePage);
