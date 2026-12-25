import { FONT } from '../theme';

let ready = false;
/** 圖表畫在 canvas 上，字型到位前就畫會留下替代字型，所以圖表等字型載好再畫（最多等 3 秒）；其他內容不等 */
export const chartFonts: Promise<void> = Promise.race([
  Promise.all(['A0', '水'].map((s) => document.fonts.load(`400 12px ${FONT}`, s))).catch(() => undefined),
  new Promise((r) => setTimeout(r, 3000)),
]).then(() => { ready = true; });
export const chartFontsReady = () => ready;

const FULL = 'https://cdn.jsdelivr.net/npm/@ibm/plex-sans-tc@1.1.1/fonts/split/woff2/hinted/IBMPlexSansTC-';
let loaded = false;
/**
 * 載入 IBM 官方完整字型的切片樣式，供使用者自行輸入的文字（化驗備註、Excel 欄名）使用。
 * 瀏覽器只會下載畫面上真的出現、而子集沒有的字所屬的切片。
 */
export function loadFullFont() {
  if (loaded) return;
  loaded = true;
  for (const w of ['Regular', 'Medium', 'SemiBold']) {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = `${FULL}${w}.css`;
    document.head.append(l);
  }
}
