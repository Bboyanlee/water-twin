import { memo, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { EChartsOption } from 'echarts';
import type { LayoutUnit, Plant, Tag } from '../api/types';
import Chart, { fmtDateTime } from '../charts/Chart';
import { Empty, Loading, Panel } from '../components/Panel';
import { loadFullFont } from '../lib/fonts';
import { fmtNum } from '../lib/vars';
import { addLabSample, listLabSamples, type LabSample } from '../lib/supabase';

interface Props { plant: Plant; units: LayoutUnit[]; tags: Tag[] }

const pad = (n: number) => String(n).padStart(2, '0');
const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const blank = () => ({ unit_id: 'EFF', param: '', value: '', eng_unit: '', sampled_at: localInput(new Date()), note: '' });

function LabPage({ plant, units, tags }: Props) {
  const [rows, setRows] = useState<LabSample[] | null>(null);
  const [loadErr, setLoadErr] = useState<Error | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState(blank);
  const [sel, setSel] = useState<string | null>(null);

  useEffect(loadFullFont, []);
  const reload = useCallback(async () => {
    setLoadErr(null);
    try { setRows(await listLabSamples(plant.id)); } catch (e) { setLoadErr(e as Error); }
  }, [plant.id]);
  useEffect(() => { setRows(null); setSel(null); setMsg(null); void reload(); }, [reload]);

  const unitName = (id: string) => units.find((u) => u.id === id)?.name ?? id;
  const unitTags = useMemo(() => tags.filter((x) => x.unit_id === form.unit_id && !x.is_setpoint), [tags, form.unit_id]);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pickParam = (param: string) => setForm((f) => ({ ...f, param, eng_unit: unitTags.find((x) => x.param === param)?.eng_unit ?? f.eng_unit }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      await addLabSample({
        plant_id: plant.id, unit_id: form.unit_id, param: form.param.trim(), value: Number(form.value),
        eng_unit: form.eng_unit.trim() || null, note: form.note.trim() || null, sampled_at: new Date(form.sampled_at).toISOString(),
      });
      setMsg({ ok: true, text: '已新增' });
      setSel(`${form.unit_id}.${form.param.trim()}`);
      setForm((f) => ({ ...f, value: '', note: '' }));
      await reload();
    } catch (err) {
      setMsg({ ok: false, text: `沒有存成功：${(err as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  // 同一單元、同一參數的歷次結果
  const active = sel ?? (rows?.[0] ? `${rows[0].unit_id}.${rows[0].param}` : null);
  const series = useMemo(() => (rows ?? []).filter((r) => `${r.unit_id}.${r.param}` === active && r.value !== null)
    .map((r) => [new Date(r.sampled_at).getTime(), r.value!] as [number, number]).sort((a, b) => a[0] - b[0]), [rows, active]);
  const option = useMemo<EChartsOption>(() => ({
    animation: false,
    grid: { left: 52, right: 20, top: 16, bottom: 28 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'time', axisLabel: { formatter: (v: number) => fmtDateTime(v), hideOverlap: true }, splitLine: { show: false } },
    yAxis: { type: 'value', scale: true },
    series: [{ type: 'line', data: series, showSymbol: true, symbol: 'circle', symbolSize: 7 }],
  }), [series]);
  const [aUnit, aParam] = active?.split('.') ?? [];

  return (
    <div className="lab-page">
      <Panel title="歷次紀錄" flush extra={rows && !loadErr ? `${rows.length} 筆` : undefined}>
        {loadErr ? (
          <div className="empty" role="alert">
            <b>連不上化驗紀錄資料庫</b>
            <span>可能是網路問題，或 Supabase 專案因長期沒有使用而暫停。管理者可到 Supabase 後台恢復專案。</span>
            <button className="btn" onClick={() => void reload()}>再試一次</button>
          </div>
        ) : !rows ? <Loading /> : rows.length === 0 ? <Empty text="這座廠還沒有化驗紀錄，可以用右邊的表單新增第一筆。" /> : (
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th scope="col">採樣時間</th><th scope="col">單元</th><th scope="col">項目</th><th scope="col" className="r">結果</th><th scope="col">單位</th><th scope="col">備註</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const key = `${r.unit_id}.${r.param}`;
                  return (
                    <tr key={r.id} aria-selected={active === key} onClick={() => setSel(key)}>
                      <td className="num">{fmtDateTime(new Date(r.sampled_at).getTime())}</td>
                      <td>{unitName(r.unit_id)}</td>
                      <td><button type="button" className="row-link">{r.param}</button></td>
                      <td className="num r">{fmtNum(r.value, 2)}</td>
                      <td className="dim">{r.eng_unit}</td>
                      <td className="dim">{r.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="lab-side">
        <Panel title="新增一筆">
          <form className="form" onSubmit={submit}>
            <label>單元<select value={form.unit_id} onChange={(e) => setForm((f) => ({ ...f, unit_id: e.target.value, param: '' }))}>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <label>化驗項目<input list="lab-params" value={form.param} maxLength={32} required placeholder="例如 COD" onChange={(e) => pickParam(e.target.value)} />
              <datalist id="lab-params">{unitTags.map((x) => <option key={x.tag_id} value={x.param}>{x.name}</option>)}</datalist></label>
            <label>結果<input className="num" type="number" step="any" required value={form.value} onChange={set('value')} /></label>
            <label>單位<input value={form.eng_unit} maxLength={16} placeholder="例如 mg/L" onChange={set('eng_unit')} /></label>
            <label className="wide">採樣時間<input type="datetime-local" required value={form.sampled_at} onChange={set('sampled_at')} /></label>
            <label className="wide">備註<input value={form.note} maxLength={200} placeholder="採樣人、方法、異常情形（可不填）" onChange={set('note')} /></label>
            <div className="wide actions">
              <button className="btn primary" type="submit" disabled={saving || !!loadErr}>{saving ? '新增中' : '新增紀錄'}</button>
              {msg && <span role="status" className={msg.ok ? 'ok-text' : 'error-text'}>{msg.text}</span>}
              {!msg && <span className="hint-inline">新增後任何人都看得到，網站上不能修改或刪除。</span>}
            </div>
          </form>
        </Panel>
        <Panel title={active ? `${unitName(aUnit)} ${aParam}` : '歷次趨勢'} flush className="lab-trend">
          {series.length ? <Chart option={option} label={`${active} 歷次化驗趨勢`} /> : <Empty text={rows?.length ? "這個項目沒有數值" : undefined} />}
        </Panel>
      </div>
    </div>
  );
}
export default memo(LabPage);
