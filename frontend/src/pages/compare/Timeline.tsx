import { useMemo } from 'react';
import type { Limits, RunStates } from '../../api/types';
import Icon from '../../components/Icon';
import { limitTag } from '../../lib/vars';
import type { Tag } from '../../api/types';
import { ctrlName, fmtSimTime } from './shared';
import { SPEEDS, type Playback } from './usePlayback';

interface Band { from: number; to: number; what: string }

/** 放流超標的時段（任一項目超過標準即計入） */
function exceedance(run: RunStates, limits: Limits, tags: Tag[]): { bands: Band[]; hours: number } {
  const keys = Object.keys(limits).filter((k) => run.series[k]);
  const label = Object.fromEntries(keys.map((k) => [k, limitTag(k, tags).label]));
  const bands: Band[] = [];
  let n = 0, cur: (Band & { set: Set<string> }) | null = null;
  run.t_min.forEach((tt, i) => {
    const over = keys.filter((k) => (run.series[k][i] ?? 0) > limits[k]);
    if (over.length) {
      n += 1;
      if (!cur) { cur = { from: tt, to: tt, what: '', set: new Set() }; bands.push(cur); }
      cur.to = tt + run.dt_min;
      over.forEach((k) => cur!.set.add(label[k]));
      cur.what = [...cur.set].join('、');
    } else cur = null;
  });
  return { bands, hours: (n * run.dt_min) / 60 };
}

export default function Timeline({ play, runs, limits, tags, clockOffsetMin, children }: { play: Playback; runs: RunStates[]; limits: Limits; tags: Tag[]; clockOffsetMin: number; children?: React.ReactNode }) {
  const { tRef, tMax, playing, speed, setSpeed, seek, toggle } = play;
  const strips = useMemo(() => runs.map((r) => ({ id: r.controller_id, ...exceedance(r, limits, tags) })), [runs, limits, tags]);
  return (
    <section className="panel timeline" aria-label="播放控制">
      <button className="btn primary play" onClick={toggle} aria-label={playing ? '暫停' : '播放'}><Icon name={playing ? 'pause' : 'play'} /></button>
      <select className="speed" aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>{SPEEDS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
      <div className="track">
        {strips.map((s) => (
          <div key={s.id} className="strip">
            <span className="strip-name">{ctrlName(s.id)}</span>
            <div className="strip-bar" role="img" aria-label={`${ctrlName(s.id)}放流超標 ${s.hours.toFixed(1)} 小時`}>
              {s.bands.map((b) => <i key={b.from} title={`${b.what}超標，${fmtSimTime(b.from + clockOffsetMin)} 起 ${((b.to - b.from) / 60).toFixed(1)} 小時`} style={{ left: `${(b.from / tMax) * 100}%`, width: `${((b.to - b.from) / tMax) * 100}%` }} />)}
            </div>
            <span className={`strip-hours num ${s.hours ? '' : 'zero'}`}>{s.hours ? `超標 ${s.hours.toFixed(1)} 小時` : '沒有超標'}</span>
          </div>
        ))}
        <input type="range" min={0} max={tMax || 1} step={1} value={Math.round(tRef.current)} aria-label="模擬時間" aria-valuetext={fmtSimTime(tRef.current + clockOffsetMin)} onChange={(e) => seek(Number(e.target.value))} />
      </div>
      <output className="clock num">{fmtSimTime(tRef.current + clockOffsetMin)}</output>
      {children}
    </section>
  );
}
