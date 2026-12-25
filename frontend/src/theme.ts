// 顏色的唯一來源（JS 端：圖表、SVG、3D）。CSS 端對應 styles/tokens.css，兩邊需一致。
// 原則取自 ISA-101：平常用灰階，只有「接近標準」與「超過標準」才使用警示色。
export const C = {
  bg: '#eceff0',
  surface: '#ffffff',
  line: '#d8dde0',
  text: '#1b252b',
  text2: '#52606a',
  text3: '#6c7a84',
  accent: '#0b659e',
  good: '#1d7a52',
  warn: '#a86400',
  bad: '#bf2f2a',
  /** 比較頁：基準方案為灰、對照方案為藍 */
  base: '#7b8891',
  alt: '#0b659e',
} as const;

/** 一般圖表序列（同圖最多四條線） */
export const SERIES = ['#0b659e', '#5f9ea8', '#a9803f', '#7a6a9b', '#4f7a5b', '#8a5b52'];

export const KIND_COLOR: Record<string, string> = {
  water: '#3b83b0',
  recycle: '#7a6a9b',
  sludge: '#8c6239',
  air: '#93a1a9',
  chemical: '#a99022',
};

/** 圖表文字用；需與 styles/tokens.css 的 --font 一致 */
export const FONT = "'WT Sans', 'IBM Plex Sans TC', 'Microsoft JhengHei', sans-serif";
