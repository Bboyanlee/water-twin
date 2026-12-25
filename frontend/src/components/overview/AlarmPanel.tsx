import { fmtTime } from '../../charts/Chart';
import type { Alarm } from '../../hooks/useAlarms';
import { fmtNum } from '../../lib/vars';
import { Panel } from '../Panel';

export default function AlarmPanel({ alarms, onSelect }: { alarms: Alarm[]; onSelect: (unitId: string) => void }) {
  const active = alarms.filter((a) => a.until === null).length;
  return (
    <Panel title="告警" className="alarms" flush extra={active ? `${active} 項發生中` : undefined}>
      {alarms.length === 0 ? <p className="hint">目前沒有告警。放流水質接近或超過標準時會列在這裡。</p> : (
        <ul>
          {alarms.map((a) => (
            <li key={`${a.key}-${a.since}`} className={a.until === null ? a.level : 'cleared'}>
              <button type="button" onClick={() => onSelect(a.unitId)} title="在廠區圖上顯示">
                <span className="what">{a.text}</span>
                <span className="num val">{a.until === null ? <>{fmtNum(a.value, 2)}<small>{a.unit.replace(' N/L', '/L')}</small></> : '已恢復'}</span>
                <span className="when num">{fmtTime(a.since)}{a.until === null ? ' 起' : `–${fmtTime(a.until)}`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
