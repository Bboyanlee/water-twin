import type { ReactNode } from 'react';
import { t } from '../i18n';
import Icon from './Icon';

interface PanelProps {
  title?: ReactNode;
  extra?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** 內容不加內距（圖表、表格用） */
  flush?: boolean;
}

export function Panel({ title, extra, children, className = '', flush = false }: PanelProps) {
  return (
    <section className={`panel ${className}`}>
      {title !== undefined && (
        <header className="panel-head">
          <h2>{title}</h2>
          {extra && <div className="panel-extra">{extra}</div>}
        </header>
      )}
      <div className={`panel-body ${flush ? 'flush' : ''}`}>{children}</div>
    </section>
  );
}

/** 可收合面板：收合時標題列右側仍顯示一行摘要 */
export function Collapsible({ title, summary, extra, open, onToggle, children, flush }: {
  title: ReactNode; summary: ReactNode; extra?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode; flush?: boolean;
}) {
  return (
    <section className={`panel collapsible ${open ? 'is-open' : ''}`}>
      <header className="panel-head">
        <h2><button type="button" aria-expanded={open} onClick={onToggle}><Icon name="chevron" size={14} />{title}</button></h2>
        <div className="panel-extra">{open ? extra : <span className="panel-summary">{summary}</span>}</div>
      </header>
      {open && <div className={`panel-body ${flush ? 'flush' : ''}`}>{children}</div>}
    </section>
  );
}

/** 單選切換鈕 */
export function Segmented<T extends string | number>({ value, options, onChange, label, size }: {
  value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string; size?: 'lg';
}) {
  return (
    <div className={`segmented ${size ?? ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Loading({ text = t.status.loading }: { text?: string }) {
  return <div className="empty" role="status"><span className="spinner" />{text}</div>;
}

export function Empty({ text = t.status.noData, error, children }: { text?: ReactNode; error?: Error; children?: ReactNode }) {
  return (
    <div className="empty" role={error ? 'alert' : undefined}>
      <span>{error ? t.status.error : text}</span>
      {error && <span className="error-text">{error.message}</span>}
      {children}
    </div>
  );
}
