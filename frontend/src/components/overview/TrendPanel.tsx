import { useEffect, useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { api } from '../../api/client';
import type { LayoutUnit, Tag } from '../../api/types';
import Chart, { fmtTime } from '../../charts/Chart';
import type { LiveState } from '../../hooks/useLive';
import { fmtNum } from '../../lib/vars';
import { Empty, Panel } from '../Panel';

const SEED_MS = 6 * 3600_000;
interface Group { title: string; unit: string; tags: Tag[] }

/** 選出要畫的點位：市政廠看各槽溶氧與末槽氨氮，其他廠取放流端前兩種水質 */
function chooseGroups(tags: Tag[], units: LayoutUnit[]): Group[] {
  const dos = tags.filter((x) => x.param === 'DO');
  if (dos.length) {
    const nh = tags.find((x) => x.sim_var === 'R5.SNH');
    return [{ title: '好氧槽溶氧', unit: 'mg/L', tags: dos }, ...(nh ? [{ title: nh.name, unit: 'mg/L', tags: [nh] }] : [])];
  }
  const eff = units.find((u) => u.type === 'effluent')?.id;
  return tags.filter((x) => x.unit_id === eff && (x.category === 'industrial' || x.category === 'water_quality') && x.param !== 'pH').slice(0, 2)
    .map((x) => ({ title: x.name, unit: x.eng_unit, tags: [x] }));
}

export default function TrendPanel({ tags, units, live }: { tags: Tag[]; units: LayoutUnit[]; live: LiveState }) {
  const groups = useMemo(() => chooseGroups(tags, units), [tags, units]);
  const ids = useMemo(() => groups.flatMap((g) => g.tags.map((x) => x.tag_id)), [groups]);
  const [seed, setSeed] = useState<Record<string, [number, number | null][]>>({});

  // 以即時資料第一筆的時間為準，往前補 6 小時歷史（15 分鐘平均）
  const anchor = live.history.current.t[0] ?? null;
  useEffect(() => {
    setSeed({});
    if (!ids.length || anchor === null) return;
    let alive = true;
    api.measurements(ids, { start: anchor - SEED_MS, end: anchor - 1, agg: '15m' }).then((m) => {
      if (!alive) return;
      setSeed(Object.fromEntries(ids.map((id) => [id, (m.series[id]?.t ?? []).map((tt, i) => [tt, m.series[id].v[i]] as [number, number | null])])));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [ids, anchor]);

  return (
    <Panel title="趨勢" className="trend" flush>
      {groups.length === 0 ? <Empty /> : groups.map((g) => <TrendChart key={g.title} group={g} seed={seed} live={live} />)}
    </Panel>
  );
}

function TrendChart({ group, seed, live }: { group: Group; seed: Record<string, [number, number | null][]>; live: LiveState }) {
  const option = useMemo<EChartsOption>(() => {
    const h = live.history.current;
    return {
      animation: false,
      grid: { left: 38, right: 12, top: 8, bottom: 22 },
      tooltip: { trigger: 'axis', valueFormatter: (v) => `${fmtNum(v as number, 2)} ${group.unit}` },
      xAxis: { type: 'time', splitNumber: 4, axisLabel: { formatter: (v: number) => fmtTime(v), hideOverlap: true }, splitLine: { show: false } },
      yAxis: { type: 'value', splitNumber: 3 },
      series: group.tags.map((tag) => ({
        name: tag.name, type: 'line', showSymbol: false,
        data: [...(seed[tag.tag_id] ?? []), ...h.t.map((tt, i) => [tt, h.v[tag.tag_id]?.[i] ?? null] as [number, number | null])],
      })),
    };
  }, [live.tick, seed, group]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <figure>
      <figcaption>{group.title}<small>{group.unit}</small>
        {group.tags.length > 1 && group.tags.map((tag, i) => <span key={tag.tag_id} className={`key k${i}`}>{tag.name.replace(/溶氧$/, '').trim()}</span>)}
      </figcaption>
      <Chart option={option} label={`${group.title}趨勢圖`} />
    </figure>
  );
}
