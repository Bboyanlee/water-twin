import type { EffluentRow } from '../../lib/vars';
import { fmtNum } from '../../lib/vars';
import { Empty, Panel } from '../Panel';

const SCALE = 1.35; // 橫條右端 = 標準的 1.35 倍，讓超標仍畫得出來

/** 放流水質與標準：先講結論，再列各項 */
export default function EffluentPanel({ rows }: { rows: EffluentRow[] }) {
  const bad = rows.filter((r) => r.state === 'bad');
  const none = rows.every((r) => r.state === 'none');
  return (
    <Panel title="放流水質" className="effluent">
      {rows.length === 0 ? <Empty /> : (
        <>
          <p className={`verdict ${bad.length ? 'bad' : ''}`}>
            {none ? '等待資料' : bad.length ? `${bad.map((r) => r.label).join('、')}超過標準` : '全部符合放流標準'}
          </p>
          <table className="limits">
            <thead><tr><th scope="col">項目</th><th scope="col" className="r">目前</th><th scope="col" aria-label="相對標準" /><th scope="col" className="r">標準</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className={r.state}>
                  <th scope="row">{r.label}</th>
                  <td className="num r v">{fmtNum(r.value, r.value !== null && r.value >= 100 ? 0 : 2)}</td>
                  <td className="bar-cell">{r.lo !== null && r.hi !== null ? <RangeBar r={r} /> : <Bar r={r} />}</td>
                  <td className="num r">{r.lo !== null && r.hi !== null ? `${r.lo}–${r.hi}` : r.hi ?? r.lo}<small>{r.unit === 'pH' ? '' : r.unit.replace(' N/L', '/L').replace(' P/L', '/L')}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Panel>
  );
}

function Bar({ r }: { r: EffluentRow }) {
  const w = Math.min((r.value ?? 0) / ((r.hi ?? r.lo ?? 1) * SCALE), 1) * 100;
  return <div className="bar"><i style={{ width: `${w}%` }} /><u style={{ left: `${100 / SCALE}%` }} /></div>;
}

/** 上下限型（pH）：畫出允許區間與目前位置 */
function RangeBar({ r }: { r: EffluentRow }) {
  const lo = r.lo!, hi = r.hi!, pad = (hi - lo) * 0.35;
  const pos = (v: number) => Math.min(Math.max((v - lo + pad) / (hi - lo + pad * 2), 0), 1) * 100;
  return <div className="bar range"><s style={{ left: `${pos(lo)}%`, right: `${100 - pos(hi)}%` }} />{r.value !== null && <b style={{ left: `${pos(r.value)}%` }} />}</div>;
}
