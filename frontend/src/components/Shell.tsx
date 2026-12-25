import type { ReactNode } from 'react';
import type { BackendStatus } from '../api/client';
import type { Plant } from '../api/types';
import { fmtDateTime } from '../charts/Chart';
import { splitName, t } from '../i18n';
import Icon, { type IconName } from './Icon';

export const PAGES = ['overview', 'flow', 'compare', 'data', 'lab'] as const;
export type PageKey = typeof PAGES[number];

export function Rail({ page, alarmCount, onAbout }: { page: PageKey; alarmCount: number; onAbout: () => void }) {
  return (
    <nav className="rail" aria-label="主選單">
      <div className="rail-mark" title={t.app.title}>
        {/* 二沉池俯視圖：池壁、中心柱、刮泥橋 */}
        <svg width="30" height="30" viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="15" cy="15" r="11.5" /><circle cx="15" cy="15" r="2.4" fill="currentColor" stroke="none" /><path d="M15 15 23.1 6.9" /></svg>
      </div>
      {PAGES.map((k) => (
        <a key={k} href={`#${k}`} aria-current={page === k ? 'page' : undefined}>
          <Icon name={k as IconName} size={20} /><span>{t.nav[k]}</span>
          {k === 'overview' && alarmCount > 0 && <em aria-label={`${alarmCount} 項告警`}>{alarmCount}</em>}
        </a>
      ))}
      <button type="button" className="rail-about" onClick={onAbout}><Icon name="info" size={20} /><span>關於</span></button>
    </nav>
  );
}

export function TopBar({ page, plants, plant, onPlant, status, liveTs, live, children }: {
  page: PageKey; plants: Plant[]; plant: Plant | undefined; onPlant: (id: string) => void; status: BackendStatus; liveTs: number | null; live: boolean; children?: ReactNode;
}) {
  const demo = status === 'static' || status === 'mock';
  return (
    <header className="topbar">
      <h1>{t.page[page]}</h1>
      {page !== 'compare' && plants.length > 0 && (
        <label className="plant-select">
          <span className="sr-only">廠區</span>
          <select value={plant?.id} onChange={(e) => onPlant(e.target.value)}>
            {plants.map((p) => <option key={p.id} value={p.id}>{splitName(p.name)[0]}</option>)}
          </select>
        </label>
      )}
      {page !== 'compare' && plant && <span className="topbar-note">{splitName(plant.name)[1]}</span>}
      {children}
      <div className="topbar-status">
        {live && liveTs && <span>資料時間 <b className="num">{fmtDateTime(liveTs)}</b></span>}
        <span className={`tag ${status === 'offline' ? 'bad' : ''}`} title={demo ? t.status.staticHint : undefined}>{t.status[status]}</span>
      </div>
    </header>
  );
}
