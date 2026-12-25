// 只註冊用得到的 ECharts 模組（完整版約 1 MB，這樣約省一半）
import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { C, FONT, SERIES } from '../theme';

echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, DataZoomComponent, CanvasRenderer]);

const axis = {
  axisLine: { show: true, lineStyle: { color: C.line } },
  axisTick: { show: false },
  axisLabel: { color: C.text3, fontSize: 12 },
  splitLine: { lineStyle: { color: '#eaedef' } },
  nameTextStyle: { color: C.text3, fontSize: 12 },
};

echarts.registerTheme('plant', {
  color: SERIES,
  backgroundColor: 'transparent',
  textStyle: { fontFamily: FONT, color: C.text2 },
  legend: { textStyle: { color: C.text2, fontSize: 12 }, itemHeight: 2, itemWidth: 14, icon: 'rect', itemGap: 14 },
  tooltip: {
    backgroundColor: C.surface,
    borderColor: C.line,
    borderWidth: 1,
    padding: [6, 10],
    textStyle: { color: C.text, fontSize: 12 },
    extraCssText: 'box-shadow:0 2px 8px rgba(27,37,43,.12);border-radius:3px;',
    axisPointer: { lineStyle: { color: C.text3 } },
  },
  categoryAxis: axis,
  valueAxis: axis,
  timeAxis: axis,
  line: { symbol: 'none', lineStyle: { width: 1.75 } },
});

export { echarts };
