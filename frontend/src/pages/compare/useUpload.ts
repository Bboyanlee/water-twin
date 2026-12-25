import { useState } from 'react';
import type { ControllerId } from '../../engine/controllers';
import { parseFile, type FlowUnit, type ParsedUpload } from '../../engine/upload';
import type { WorkerMessage, WorkerRequest } from '../../engine/worker';
import type { Comparison } from './shared';

type Done = Extract<WorkerMessage, { type: 'done' }>;

/** 在 Web Worker 中以瀏覽器模擬引擎執行上傳資料 */
function simulateUpload(up: ParsedUpload, unit: FlowUnit, controllers: string[], onProgress: (f: number) => void) {
  return new Promise<Done>((resolve, reject) => {
    const w = new Worker(new URL('../../engine/worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<WorkerMessage>) => {
      const m = ev.data;
      if (m.type === 'progress') { onProgress(m.frac); return; }
      w.terminate();
      if (m.type === 'done') resolve(m); else reject(new Error(m.message));
    };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message || '模擬引擎載入失敗')); };
    const req: WorkerRequest = {
      rows: up.rows.map((r) => ({ ...r, Q: unit === 'm3h' ? r.Q * 24 : r.Q })),
      controllers: controllers as ControllerId[],
      engineBase: new URL(`${import.meta.env.BASE_URL}data/engine/`, window.location.href).href,
      clockOffsetMin: clockOffset(up),
    };
    w.postMessage(req);
  });
}

const clockOffset = (up: ParsedUpload) => { const d = new Date(up.rows[0].t); return d.getHours() * 60 + d.getMinutes(); };

export function useUpload() {
  const [file, setFile] = useState('');
  const [data, setData] = useState<ParsedUpload | null>(null);
  const [unit, setUnit] = useState<FlowUnit>('m3d');
  const [error, setError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [scale, setScale] = useState<number | null>(null);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setFile(f.name); setData(null); setError(null); setScale(null); setParsing(true);
    try {
      const p = await parseFile(f);
      setData(p);
      setUnit(p.flowUnitGuess);
    } catch (e) { setError((e as Error).message); } finally { setParsing(false); }
  };

  const run = async (controllers: string[], onProgress: (f: number) => void): Promise<Comparison> => {
    if (!data) throw new Error('請先選擇檔案');
    const res = await simulateUpload(data, unit, controllers, onProgress);
    setScale(res.scale);
    const id = (i: number) => ({ run_id: `upload_${i}`, scenario_id: 'upload' });
    return {
      summaries: res.runs.map((r, i) => ({ ...id(i), controller_id: r.controller_id, kpis: r.kpis })),
      states: res.runs.map((r, i) => ({ ...id(i), controller_id: r.controller_id, dt_min: r.dt_min, t_min: r.t_min, series: r.series })),
      clockOffsetMin: clockOffset(data),
    };
  };
  const meanQ = data ? data.rows.reduce((s, r) => s + r.Q, 0) / data.rows.length * (unit === 'm3h' ? 24 : 1) : 0;
  return { file, data, unit, setUnit, error, setError, parsing, scale, meanQ, pick, run };
}
export type Upload = ReturnType<typeof useUpload>;
