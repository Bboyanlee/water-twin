import { useEffect, useMemo, useRef } from 'react';
import type { EChartsOption } from 'echarts';
import type { Limits, RunStates } from '../../api/types';
import Chart, { type ChartInstance } from '../../charts/Chart';
import { fmtNum } from '../../lib/vars';
import { C } from '../../theme';
import { ctrlName } from './shared';
import type { Playback } from './usePlayback';

const VARS = [
  { key: 'EFF.SNH', label: '放流氨氮', unit: 'mg/L' },
  { key: 'EFF.TN', label: '放流總氮', unit: 'mg/L' },
  { key: 'ENERGY.aeration_kW', label: '曝氣用電', unit: 'kW' },
  { key: 'R5.SO', label: '好氧槽 3 溶氧', unit: 'mg/L' },
];
export const DIFF_LABELS = VARS.map((v) => v.label).join('、');
const COLORS = [C.base, C.alt];

function DiffChart({ def, runs, limit, play }: { def: typeof VARS[number]; runs: RunStates[]; limit?: number; play: Playback }) {
  const ref = useRef<{ instance: () => ChartInstance | null }>(null);
  const hours = runs[0].t_min[runs[0].t_min.length - 1] / 60;
  const mark = (h: number) => ({
    symbol: 'none', silent: true, animation: false, label: { show: false },
    data: [{ xAxis: h, lineStyle: { color: C.text, width: 1, type: 'solid' as const } }, ...(limit === undefined ? [] : [{ yAxis: limit, lineStyle: { color: C.bad, width: 1, type: 'dashed' as const } }])],
  });
  const option = useMemo<EChartsOption>(() => ({
    animation: false,
    grid: { left: 36, right: 18, top: 6, bottom: 20 },
    tooltip: { trigger: 'axis', valueFormatter: (v) => `${fmtNum(v as number, 2)} ${def.unit}` },
    xAxis: { type: 'value', min: 0, max: hours, interval: hours <= 24 ? 6 : 24, axisLabel: { formatter: (v: number) => `${v.toFixed(0)}h` }, splitLine: { show: false } },
    yAxis: { type: 'value', scale: true, splitNumber: 3 },
    series: runs.map((r, i) => ({
      id: `s${i}`, name: ctrlName(r.controller_id), type: 'line', showSymbol: false, sampling: 'lttb',
      lineStyle: { width: 1.75, color: COLORS[i] }, itemStyle: { color: COLORS[i] },
      data: (r.series[def.key] ?? []).map((v, k) => [r.t_min[k] / 60, v]),
      markLine: i === 0 ? mark(play.tRef.current / 60) : undefined,
    })),
  }), [def, runs, limit, hours]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                       // 只更新時間游標，不重畫資料
    ref.current?.instance()?.setOption({ series: [{ id: 's0', markLine: mark(play.tRef.current / 60) }] }, { lazyUpdate: true });
  }, [play.tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <figure>
      <figcaption>{def.label}<small>{def.unit}</small>{limit !== undefined && <span className="limit-note">標準 {limit}</span>}</figcaption>
      <Chart ref={ref} option={option} label={`${def.label}比較圖`} />
    </figure>
  );
}

export default function DiffCharts({ runs, limits, play }: { runs: RunStates[]; limits: Limits; play: Playback }) {
  return <div className="diff-charts">{VARS.map((d) => <DiffChart key={d.key} def={d} runs={runs} limit={limits[d.key]} play={play} />)}</div>;
}
