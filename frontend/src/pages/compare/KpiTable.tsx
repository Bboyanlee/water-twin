import type { KpiMeta, RunSummary } from '../../api/types';
import { fmtNum } from '../../lib/vars';
import { ctrlName, pctChange, signed } from './shared';

/** points：差異以百分點表示；neutral：變多變少沒有好壞之分 */
const GROUPS: { title: string; points?: boolean; keys: string[] }[] = [
  { title: '用電與操作', keys: ['total_energy_kWh_d', 'AE_kWh_d', 'PE_kWh_d', 'setpoint_changes'] },
  { title: '放流平均濃度', keys: ['eff_SNH_avg', 'eff_TN_avg', 'eff_COD_avg', 'eff_BOD5_avg', 'eff_TSS_avg', 'EQI'] },
  { title: '超標時間比例', points: true, keys: ['viol_SNH_pct', 'viol_TN_pct', 'viol_COD_pct', 'viol_BOD5_pct', 'viol_TSS_pct'] },
];
const NEUTRAL = new Set(['setpoint_changes']);
/** 差異小於此值視為持平，不上色 */
const FLAT = 0.5;

const short = (m: KpiMeta) => m.label_zh.replace(/^放流\s*/, '').replace(/(平均|超標時間比例)$/, '').replace('出水品質指標 EQI', 'EQI 汙染負荷').trim();

export default function KpiTable({ meta, a, b }: { meta: KpiMeta[]; a: RunSummary; b: RunSummary }) {
  const by = new Map(meta.map((m) => [m.key, m]));
  return (
    <div className="kpi-groups">
      {GROUPS.map((g) => (
        <table key={g.title} className="kpi-table">
          <thead><tr><th scope="col">{g.title}</th><th scope="col" className="r base">{ctrlName(a.controller_id)}</th><th scope="col" className="r alt">{ctrlName(b.controller_id)}</th><th scope="col" className="r">{g.points ? '差異（百分點）' : '差異'}</th></tr></thead>
          <tbody>
            {g.keys.flatMap((k) => {
              const m = by.get(k);
              if (!m) return [];
              const va = a.kpis[k], vb = b.kpis[k];
              const d = g.points || NEUTRAL.has(k) ? (typeof va === 'number' && typeof vb === 'number' ? vb - va : null) : pctChange(va, vb);
              const flat = d === null || Math.abs(d) < FLAT || NEUTRAL.has(k);
              const good = d !== null && (m.better === 'higher' ? d > 0 : d < 0);
              const digits = g.points ? 1 : NEUTRAL.has(k) || Math.max(va ?? 0, vb ?? 0) >= 100 ? 0 : 2;
              return [(
                <tr key={k}>
                  <th scope="row">{short(m)}<small>{g.points ? '%' : m.unit.replace('kg 汙染單位/d', 'kg/d')}</small></th>
                  <td className="num r">{fmtNum(va, digits)}</td>
                  <td className="num r strong">{fmtNum(vb, digits)}</td>
                  <td className={`num r diff ${flat ? '' : good ? 'good' : 'worse'}`}>{d === null ? '–' : `${signed(d, NEUTRAL.has(k) ? 0 : 1)}${g.points || NEUTRAL.has(k) ? '' : '%'}`}</td>
                </tr>
              )];
            })}
          </tbody>
        </table>
      ))}
    </div>
  );
}

/** 一句話結論：用電變化與有超標的項目 */
export function kpiSentence(a: RunSummary, b: RunSummary) {
  const e = pctChange(a.kpis.total_energy_kWh_d, b.kpis.total_energy_kWh_d);
  const parts = e === null ? [] : [Math.abs(e) < FLAT ? '用電持平' : `用電${e < 0 ? '少' : '多'} ${Math.abs(e).toFixed(1)}%`];
  for (const [k, n] of [['viol_SNH_pct', '氨氮'], ['viol_TN_pct', '總氮']]) {
    const va = a.kpis[k], vb = b.kpis[k];
    if (typeof va === 'number' && typeof vb === 'number' && (va > 0 || vb > 0)) parts.push(`${n}超標時間 ${va.toFixed(0)}% → ${vb.toFixed(0)}%`);
  }
  return parts.join('，');
}
