import { useEffect, useRef, useState } from 'react';
import type { Layout, Limits, Tag } from '../api/types';
import { effluentRows, pick } from '../lib/vars';
import type { LiveState } from './useLive';

export interface Alarm {
  key: string;
  level: 'bad' | 'near';
  text: string;
  value: number | null;
  unit: string;
  unitId: string;
  since: number;
  /** null 表示仍在發生 */
  until: number | null;
}

/** 恢復後短時間內再次發生視為同一事件，避免感測雜訊造成洗版 */
const REOPEN_MS = 20 * 60_000;
const LOW_DO = 0.5;

/** 依即時值判斷告警。放在 App 層級，切換頁面不會遺失。 */
export function useAlarms(plantId: string | undefined, live: LiveState, limits: Limits, tags: Tag[], layout: Layout | undefined): Alarm[] {
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const lastTs = useRef(0);
  useEffect(() => { setAlarms([]); lastTs.current = 0; }, [plantId]);

  useEffect(() => {
    const ts = live.ts;
    if (!ts || !layout) return;
    const restarted = ts < lastTs.current;                 // 重播回到起點
    lastTs.current = ts;

    const now = new Map<string, Omit<Alarm, 'since' | 'until'>>();
    for (const r of effluentRows(live.vars, limits, tags)) {
      if (r.state !== 'bad' && r.state !== 'near') continue;
      const std = r.lo !== null && r.hi !== null ? `${r.lo}–${r.hi}` : `${r.hi ?? r.lo}`;
      now.set(`${r.key}:${r.state}`, { key: `${r.key}:${r.state}`, level: r.state, text: r.state === 'bad' ? `放流${r.label}超過標準 ${std}` : `放流${r.label}接近標準 ${std}`, value: r.value, unit: r.unit, unitId: 'EFF' });
    }
    for (const u of layout.units) {
      if (u.type !== 'aerobic_tank') continue;
      const v = pick(live.vars, `${u.id}.SO`, `${u.id}.DO`);
      if (v !== null && v < LOW_DO) now.set(`DO:${u.id}`, { key: `DO:${u.id}`, level: 'near', text: `${u.name}溶氧低於 ${LOW_DO}`, value: v, unit: 'mg/L', unitId: u.id });
    }

    setAlarms((prev) => {
      const base = restarted ? [] : prev;
      const seen = new Set<string>();
      const next = base.map((a): Alarm => {
        const cur = now.get(a.key);
        if (cur && !seen.has(a.key) && (a.until === null || ts - a.until < REOPEN_MS)) { seen.add(a.key); return { ...a, ...cur, until: null }; }
        return a.until === null ? { ...a, until: ts } : a;
      });
      for (const [k, cur] of now) if (!seen.has(k)) next.unshift({ ...cur, since: ts, until: null });
      return next.sort((a, b) => Number(a.until !== null) - Number(b.until !== null) || Number(b.level === 'bad') - Number(a.level === 'bad') || b.since - a.since).slice(0, 40);
    });
  }, [live.ts]); // eslint-disable-line react-hooks/exhaustive-deps

  return alarms;
}
