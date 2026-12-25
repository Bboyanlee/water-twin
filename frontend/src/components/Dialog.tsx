import { useEffect, useRef, type ReactNode } from 'react';
import Icon from './Icon';

/** 以原生 <dialog> 實作的說明視窗（內建焦點管理與 Esc 關閉） */
export default function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} className="dialog" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-inner">
        <header><h2>{title}</h2><button className="btn icon-only" onClick={onClose} aria-label="關閉"><Icon name="close" /></button></header>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  );
}
