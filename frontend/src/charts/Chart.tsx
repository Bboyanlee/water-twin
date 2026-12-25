import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { chartFonts, chartFontsReady } from '../lib/fonts';
import { echarts } from './echarts';

export type ChartInstance = ReturnType<typeof echarts.init>;
interface Props { option: EChartsOption; label?: string }

/** ECharts 的最小 React 包裝：容器尺寸改變時自動重繪 */
const Chart = forwardRef<{ instance: () => ChartInstance | null }, Props>(function Chart({ option, label }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<ChartInstance | null>(null);
  const [ready, setReady] = useState(chartFontsReady);
  useEffect(() => { if (!ready) void chartFonts.then(() => setReady(true)); }, [ready]);
  useImperativeHandle(ref, () => ({ instance: () => chart.current }), []);

  useEffect(() => {
    if (!ready) return;
    const c = echarts.init(box.current!, 'plant');
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(box.current!);
    return () => { ro.disconnect(); c.dispose(); chart.current = null; };
  }, [ready]);
  useEffect(() => { chart.current?.setOption(option, { notMerge: true }); }, [option, ready]);

  return <div ref={box} className="chart" role="img" aria-label={label} />;
});
export default Chart;

const p2 = (n: number) => String(n).padStart(2, '0');
export const fmtTime = (ms: number) => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const fmtDateTime = (ms: number) => { const d = new Date(ms); return `${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${fmtTime(ms)}`; };
