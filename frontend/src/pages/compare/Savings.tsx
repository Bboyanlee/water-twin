import { useEffect, useMemo, useState } from 'react';
import type { RunStates, RunSummary } from '../../api/types';
import { Collapsible } from '../../components/Panel';
import { fmtNum } from '../../lib/vars';
import { ctrlName, pctChange, signed } from './shared';

// 預設值可在畫面上修改。
// 電價：台電 2025 年工業用電平均 4.27 元/度。
// 排碳係數：能源署 2026 年 6 月公布，114 年度產業電力 0.466 kgCO2e/度。
const DEFAULTS = { price: 4.27, ef: 0.466 };
const KEY = 'wt.savings.v1';

function loadPrefs(): typeof DEFAULTS {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof v?.price === 'number' && typeof v?.ef === 'number') return v;
  } catch { /* 無痕視窗等情況 */ }
  return DEFAULTS;
}

export default function Savings({ summaries: [a, b], states, open, onToggle }: { summaries: RunSummary[]; states: RunStates[]; open: boolean; onToggle: () => void }) {
  const [prefs, setPrefs] = useState(loadPrefs);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignore */ } }, [prefs]);
  const simQ = useMemo(() => {
    const v = (states[0]?.series['INF.Q'] ?? []).filter((x): x is number => typeof x === 'number');
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
  }, [states]);
  const [flow, setFlow] = useState(Math.round(simQ));
  useEffect(() => setFlow(Math.round(simQ)), [simQ]);

  const eA = a.kpis.total_energy_kWh_d ?? NaN, eB = b.kpis.total_energy_kWh_d ?? NaN;
  const kwhDay = (eA - eB) * (simQ > 0 && flow > 0 ? flow / simQ : 1);   // 正值 = 對照方案較省；用電依處理量等比例換算
  const kwhYear = kwhDay * 365;
  const money = kwhYear * prefs.price, co2 = kwhYear * prefs.ef / 1000;
  const save = kwhDay >= 0;
  const tone = save ? 'good' : 'worse';
  const eqi = pctChange(a.kpis.EQI, b.kpis.EQI);
  const wan = fmtNum(Math.abs(money) / 10000, 1), ton = fmtNum(Math.abs(co2), 1);

  const field = (label: string, unit: string, value: number, step: number, on: (n: number) => void) => (
    <label>{label}<span className="with-unit"><input className="num" type="number" min={0} step={step} value={value} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0) on(n); }} /><small>{unit}</small></span></label>
  );
  const changed = prefs.price !== DEFAULTS.price || prefs.ef !== DEFAULTS.ef || flow !== Math.round(simQ);

  return (
    <Collapsible title="效益估算" open={open} onToggle={onToggle}
      summary={`每年${save ? '省' : '多花'}電費 NT$ ${wan} 萬，${save ? '減' : '增'}碳 ${ton} tCO₂e`}
      extra={`${ctrlName(b.controller_id)}與${/^[A-Z]/.test(ctrlName(a.controller_id)) ? ' ' : ''}${ctrlName(a.controller_id)}相比，以模擬期間的日平均乘以 365 天`}>
      <div className="savings">
        <dl className="figures">
          <div className={tone}><dt>每年{save ? '省下' : '多花'}電費</dt><dd className="num"><small className="pre">NT$</small>{wan}<small>萬</small></dd></div>
          <div className={tone}><dt>每年{save ? '減少' : '增加'}碳排</dt><dd className="num">{ton}<small>tCO₂e</small></dd></div>
          <div className={tone}><dt>每年{save ? '省下' : '多用'}電力</dt><dd className="num">{fmtNum(Math.abs(kwhYear) / 1000, 1)}<small>MWh</small></dd></div>
          {eqi !== null && <div className={Math.abs(eqi) < 0.5 ? 'flat' : eqi < 0 ? 'good' : 'worse'}><dt title="EQI，未換算成金額">放流汙染負荷</dt><dd className="num">{signed(eqi)}<small>%</small></dd></div>}
        </dl>
        <div className="savings-inputs">
          {field('電價', '元/度', prefs.price, 0.01, (price) => setPrefs((p) => ({ ...p, price })))}
          {field('排碳係數', 'kgCO₂e/度', prefs.ef, 0.001, (ef) => setPrefs((p) => ({ ...p, ef })))}
          {field('處理量', 'm³/d', flow, 100, setFlow)}
          {changed && <button className="btn quiet" onClick={() => { setPrefs(DEFAULTS); setFlow(Math.round(simQ)); }}>還原預設</button>}
          <p>預設電價為台電 2025 年工業平均；排碳係數為能源署 114 年度產業電力。</p>
        </div>
      </div>
    </Collapsible>
  );
}
