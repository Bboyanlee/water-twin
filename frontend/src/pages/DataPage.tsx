import { useEffect, useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { api } from '../api/client';
import type { Agg, MeasurementsResponse, Plant, Tag } from '../api/types';
import Chart, { fmtDateTime } from '../charts/Chart';
import Icon from '../components/Icon';
import { Empty, Loading, Panel, Segmented } from '../components/Panel';
import { useAsync } from '../hooks/useAsync';
import type { LiveState } from '../hooks/useLive';
import { t } from '../i18n';
import { fmtNum } from '../lib/vars';
import { C } from '../theme';

interface Props { plant: Plant; tags: Tag[]; live: LiveState }

const RANGES: { value: Agg; label: string; title: string }[] = [
  { value: 'raw', label: '1 分鐘', title: '最近 24 小時的原始值' },
  { value: '15m', label: '15 分鐘', title: '3 天，15 分鐘平均' },
  { value: '1h', label: '1 小時', title: '3 天，每小時平均' },
];

export default function DataPage({ plant, tags, live }: Props) {
  const [cat, setCat] = useState('all');
  const [sel, setSel] = useState<string>(tags[0]?.tag_id ?? '');
  const [agg, setAgg] = useState<Agg>('15m');
  const [q, setQ] = useState('');
  useEffect(() => { setSel(tags[0]?.tag_id ?? ''); setCat('all'); setQ(''); }, [plant.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const cats = useMemo(() => [...new Set(tags.map((x) => x.category))], [tags]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return tags.filter((x) => (cat === 'all' || x.category === cat) && (!s || `${x.tag_id} ${x.name}`.toLowerCase().includes(s)));
  }, [tags, cat, q]);
  const tag = tags.find((x) => x.tag_id === sel);
  const m = useAsync<MeasurementsResponse>(() => (sel ? api.measurements([sel], { agg }) : Promise.resolve({ series: {} })), [sel, agg]);
  const s = m.data?.series[sel];
  const stats = useMemo(() => {
    const v = (s?.v ?? []).filter((x): x is number => typeof x === 'number');
    return v.length ? { min: Math.min(...v), max: Math.max(...v), avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null;
  }, [s]);
  const option = useMemo<EChartsOption>(() => ({
    animation: false,
    grid: { left: 60, right: 20, top: 14, bottom: 58 },
    tooltip: { trigger: 'axis', valueFormatter: (v) => `${fmtNum(v as number, 3)} ${tag?.eng_unit ?? ''}` },
    xAxis: { type: 'time', axisLabel: { formatter: (v: number) => fmtDateTime(v), hideOverlap: true }, splitLine: { show: false } },
    yAxis: { type: 'value', scale: true },
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 20, bottom: 8, borderColor: C.line, fillerColor: 'rgba(11,101,158,0.10)', handleStyle: { color: C.surface, borderColor: C.text3 }, moveHandleSize: 0, dataBackground: { lineStyle: { color: C.text3 }, areaStyle: { color: C.bg } }, selectedDataBackground: { lineStyle: { color: C.accent }, areaStyle: { color: '#dce8ef' } }, textStyle: { color: C.text3 } }],
    series: [{ name: tag?.name, type: 'line', showSymbol: false, sampling: 'lttb', data: (s?.t ?? []).map((tt, i) => [tt, s!.v[i]]) }],
  }), [s, tag]);
  const digits = stats && stats.max >= 1000 ? 0 : 2;

  return (
    <div className="data-page">
      <Panel title="點位" flush extra={`${list.length} / ${tags.length} 個`}>
        <div className="filters">
          <label className="search"><Icon name="search" size={16} /><input type="search" placeholder="搜尋名稱或代碼" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <Segmented label="分類" value={cat} onChange={setCat} options={[{ value: 'all', label: '全部' }, ...cats.map((c) => ({ value: c, label: t.category[c] ?? c }))]} />
        </div>
        {list.length === 0 ? <Empty text="沒有符合的點位" /> : (
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th scope="col">名稱</th><th scope="col">代碼</th><th scope="col">分類</th><th scope="col" className="r">目前值</th><th scope="col">單位</th></tr></thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.tag_id} aria-selected={sel === x.tag_id} onClick={() => setSel(x.tag_id)}>
                    <td><button type="button" className="row-link">{x.name}</button></td>
                    <td className="dim code">{x.tag_id.slice(plant.id.length + 1)}</td>
                    <td className="dim">{x.is_setpoint ? '設定值' : t.category[x.category] ?? x.category}</td>
                    <td className="num r">{fmtNum(live.values[x.tag_id], 2)}</td>
                    <td className="dim">{x.eng_unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title={tag?.name ?? '趨勢'} className="tag-detail" flush extra={<Segmented label="資料粒度" value={agg} onChange={setAgg} options={RANGES} />}>
        {!tag ? <Empty text="從左側選一個點位" /> : (
          <>
            <dl className="stat-row">
              <div><dt>目前</dt><dd className="num">{fmtNum(live.values[tag.tag_id], digits)}<small>{tag.eng_unit}</small></dd></div>
              <div><dt>平均</dt><dd className="num">{fmtNum(stats?.avg, digits)}</dd></div>
              <div><dt>最小</dt><dd className="num">{fmtNum(stats?.min, digits)}</dd></div>
              <div><dt>最大</dt><dd className="num">{fmtNum(stats?.max, digits)}</dd></div>
              <div><dt>儀表範圍</dt><dd className="num">{tag.lo ?? '–'} 至 {tag.hi?.toLocaleString('zh-TW') ?? '–'}</dd></div>
            </dl>
            <div className="tag-chart">{m.loading ? <Loading /> : m.error ? <Empty error={m.error} /> : s?.t.length ? <Chart option={option} label={`${tag.name}趨勢`} /> : <Empty />}</div>
          </>
        )}
      </Panel>
    </div>
  );
}
