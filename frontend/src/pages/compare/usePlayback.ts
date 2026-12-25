import { useCallback, useEffect, useRef, useState } from 'react';
import type { RunStates } from '../../api/types';

/** 播放速度：每秒前進幾分鐘的模擬時間 */
export const SPEEDS = [{ value: 1, label: '1 分/秒' }, { value: 10, label: '10 分/秒' }, { value: 60, label: '1 時/秒' }];

/** 時間軸。時間存在 ref（3D 每幀讀取），畫面數字以 tick 每 0.1 秒更新一次。 */
export function usePlayback(run: RunStates | undefined) {
  const tRef = useRef(0);
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(60);
  const tMax = run ? run.t_min[run.t_min.length - 1] : 0;

  useEffect(() => {
    if (!playing || !tMax) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.5);
      last = now;
      tRef.current = Math.min(tRef.current + speed * dt, tMax);
      acc += dt;
      if (tRef.current >= tMax) { setPlaying(false); setTick((x) => x + 1); return; }
      if (acc > 0.1) { acc = 0; setTick((x) => x + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, tMax]);

  const seek = useCallback((m: number) => { tRef.current = m; setTick((x) => x + 1); }, []);
  const toggle = useCallback(() => { if (tRef.current >= tMax) tRef.current = 0; setPlaying((p) => !p); }, [tMax]);
  /** 新結果載入後從頭播放；使用者偏好減少動態時不自動播放 */
  const restart = useCallback(() => { seek(0); setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, [seek]);
  return { tRef, tick, tMax, playing, speed, setSpeed, seek, toggle, restart };
}
export type Playback = ReturnType<typeof usePlayback>;
