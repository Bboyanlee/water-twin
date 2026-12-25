import { useEffect, useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { api } from '../api/client';
import type { LayoutUnit, MeasurementsResponse, Tag } from '../api/types';
import Chart, { fmtTime } from '../charts/Chart';
import { useAsync } from '../hooks/useAsync';
import type { LiveState } from '../hooks/useLive';
import { t } from '../i18n';
import { fmtNum } from '../lib/vars';
import Icon from './Icon';
import { Empty, Loading } from './Panel';

interface Props { unit: LayoutUnit; tags: Tag[]; live: LiveState; onClose: () => void }

/** 單元詳情：目前值清單，點一列看該點位的 24 小時趨勢 */
export default function UnitDrawer({ unit, tags, live, onClose }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => setSel(tags.find((x) => !x.is_setpoint)?.tag_id ?? null), [unit.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  const tag = tags.find((x) => x.tag_id === sel);
  const m = useAsync<MeasurementsResponse>(() => (sel ? api.measurements([sel], { agg: '15m' }) : Promise.resolve({ series: {} })), [sel]);
  const s = sel ? m.data?.series[sel] : undefined;
  const option = useMemo<EChartsOption>(() => {
    const end = s?.t[s.t.length - 1] ?? 0;
    return {
      animation: false,
      grid: { left: 44, right: 12, top: 10, bottom: 24 },
      tooltip: { trigger: 'axis', valueFormatter: (v) => `${fmtNum(v as number, 2)} ${tag?.eng_unit ?? ''}` },
      xAxis: { type: 'time', splitNumber: 4, axisLabel: { formatter: (v: number) => fmtTime(v), hideOverlap: true }, splitLine: { show: false } },
      yAxis: { type: 'value', scale: true, splitNumber: 4 },
      series: [{ name: tag?.name, type: 'line', showSymbol: false, data: (s?.t ?? []).map((tt, i) => [tt, s!.v[i]] as [number, number | null]).filter(([tt]) => tt > end - 86_400_000) }],
    };
  }, [s, tag]);
  const vol = unit.meta?.volume_m3;

  return (
    <aside className="drawer" aria-label={`${unit.name}詳情`}>
      <header>
        <div><h2>{unit.name}</h2><p>{t.unitType[unit.type] ?? unit.type}{typeof vol === 'number' && ` · ${fmtNum(vol, 0)} m³`} · 代號 {unit.id}</p></div>
        <button className="btn icon-only" onClick={onClose} aria-label="關閉"><Icon name="close" /></button>
      </header>
      {tags.length === 0 ? <Empty text="這個單元沒有量測點位" /> : (
        <>
          <ul className="readouts">
            {tags.map((x) => (
              <li key={x.tag_id}><button type="button" aria-pressed={x.tag_id === sel} onClick={() => setSel(x.tag_id)}>
                <span>{x.name}</span><b className="num">{fmtNum(live.values[x.tag_id], 2)}</b><small>{x.eng_unit === 'pH' ? '' : x.eng_unit}</small>
              </button></li>
            ))}
          </ul>
          <h3>{tag?.name}，最近 24 小時</h3>
          <div className="drawer-chart">{m.loading ? <Loading /> : m.error ? <Empty error={m.error} /> : <Chart option={option} label={`${tag?.name} 24 小時趨勢`} />}</div>
        </>
      )}
    </aside>
  );
}
