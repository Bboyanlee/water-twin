import type { LayoutUnit, Plant, Tag } from '../../api/types';
import type { LiveState } from '../../hooks/useLive';
import { fmtNum, pick } from '../../lib/vars';
import { Empty, Panel } from '../Panel';

const digits = (unit: string) => (/m³|mV/.test(unit) ? 0 : 1);

/** 進流水質；工業廠沒有單一進流井，改列各調勻池的水量與水質 */
export function InfluentPanel({ tags, units, live }: { tags: Tag[]; units: LayoutUnit[]; live: LiveState }) {
  const type = new Map(units.map((u) => [u.id, u.type]));
  const name = new Map(units.map((u) => [u.id, u.name]));
  const inf = tags.filter((x) => type.get(x.unit_id) === 'influent');
  const list = inf.length ? inf.slice(0, 6) : tags.filter((x) => type.get(x.unit_id) === 'equalization' && x.param === 'Q');
  return (
    <Panel title={inf.length ? '進流' : '各股廢水流量'} className="readings">
      {list.length ? (
        <dl>
          {list.map((tag) => (
            <div key={tag.tag_id}><dt title={name.get(tag.unit_id)}>{tag.name.replace(/^進流/, '').trim() || tag.name}</dt><dd className="num">{fmtNum(live.values[tag.tag_id], digits(tag.eng_unit))}<small>{tag.eng_unit === 'pH' ? '' : tag.eng_unit}</small></dd></div>
          ))}
        </dl>
      ) : <Empty />}
    </Panel>
  );
}

/** 能耗與迴流 */
export function EnergyPanel({ plant, tags, live }: { plant: Plant; tags: Tag[]; live: LiveState }) {
  const aer = pick(live.vars, 'ENERGY.aeration_kW');
  const pump = pick(live.vars, 'ENERGY.pumping_kW');
  const q = pick(live.vars, 'INF.Q');
  if (!plant.has_simulator || aer === null) {
    const list = tags.filter((x) => x.eng_unit === 'kW' || x.param.endsWith('_DOSE'));
    return (
      <Panel title="用電與加藥" className="readings">
        <dl>{list.slice(0, 6).map((x) => <div key={x.tag_id}><dt>{x.name}</dt><dd className="num">{fmtNum(live.values[x.tag_id], 1)}<small>{x.eng_unit}</small></dd></div>)}</dl>
      </Panel>
    );
  }
  const total = aer + (pump ?? 0);
  return (
    <Panel title="用電與迴流" className="readings">
      <div className="split-bar" role="img" aria-label={`曝氣佔 ${Math.round(aer / total * 100)}%`}><i style={{ width: `${aer / total * 100}%` }} /></div>
      <dl>
        <div><dt><span className="sw a" />曝氣</dt><dd className="num">{fmtNum(aer, 0)}<small>kW</small></dd></div>
        <div><dt><span className="sw b" />泵送</dt><dd className="num">{fmtNum(pump, 0)}<small>kW</small></dd></div>
        <div><dt title="總用電 ÷ 進流量">單位用電</dt><dd className="num">{q ? fmtNum(total * 24 / q, 2) : '–'}<small>kWh/m³</small></dd></div>
        <div><dt>內循環</dt><dd className="num">{fmtNum(pick(live.vars, 'FLOW.Qa'), 0)}<small>m³/d</small></dd></div>
        <div><dt>回流汙泥</dt><dd className="num">{fmtNum(pick(live.vars, 'FLOW.Qr'), 0)}<small>m³/d</small></dd></div>
        <div><dt>廢棄汙泥</dt><dd className="num">{fmtNum(pick(live.vars, 'FLOW.Qw'), 0)}<small>m³/d</small></dd></div>
      </dl>
    </Panel>
  );
}
