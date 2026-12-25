import type { RunStates, RunSummary } from '../../api/types';
import { t } from '../../i18n';

export interface Comparison { summaries: RunSummary[]; states: RunStates[]; clockOffsetMin: number }

export const ctrlName = (id: string) => t.controller[id] ?? id;

const p2 = (n: number) => String(n).padStart(2, '0');
export function fmtSimTime(min: number) {
  const m = Math.floor(min % 1440);
  return `第 ${Math.floor(min / 1440) + 1} 天 ${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
}

export function signed(v: number, digits = 1) {
  const s = Math.abs(v).toFixed(digits);
  return Number(s) === 0 ? s : `${v > 0 ? '+' : '−'}${s}`;
}

/** 相對變化（%）；基準為 0 時回傳 null */
export function pctChange(a: number | null | undefined, b: number | null | undefined): number | null {
  return typeof a === 'number' && typeof b === 'number' && Math.abs(a) > 1e-9 ? ((b - a) / Math.abs(a)) * 100 : null;
}
