# 前端開發筆記

## 啟動
```
cd frontend
npm install
npm run dev           # 接後端（/api、/ws → 127.0.0.1:8000）；沒有後端可加 ?mock=1
npm run dev:static    # 靜態展示版，讀 public/data 的預先匯出資料
npm run build:static  # GitHub Pages 用
npm run verify:engine # 瀏覽器模擬引擎必須與 Python 結果一致
```
頁面用 hash 直達：`#overview`、`#flow`、`#compare`、`#data`、`#lab`。

## 設計原則（2026-12 改版）
參考 Autodesk Info360 這類水務營運軟體的版面，以及 ISA-101 高效能 HMI 的用色規則：
- **平常用灰階，顏色只留給狀態。** 琥珀＝接近標準，紅＝超過標準；綠只用在「比較後有改善」。
- 比較頁固定以灰色代表基準、藍色代表對照。
- 不用發光、漸層、毛玻璃、裝飾邊角、表情符號。數字用等寬數字（tabular-nums），不用等寬字型。
- 先講結論再給數據，例如「氨氮、總氮超過標準」「用電少 4.3%」。

顏色只有兩個來源且需一致：`src/theme.ts`（圖表、SVG、3D）與 `src/styles/tokens.css`（CSS）。

## 字型
全站只用 **IBM Plex**：西文與數字用 IBM Plex Sans，中文用 IBM Plex Sans TC，字重 400／500／600，字級 12／13／14／16／20／28 六種（`tokens.css` 的 `--fs-*`）。

- 官方繁中字型每個字重約 2.5 MB，所以網站載入的是只含所需字元的子集（六個檔共約 350 KB），放在 `src/assets/fonts/`。
- 子集的字型名稱是「WT Sans」。IBM Plex 採 SIL OFL 1.1 並保留「Plex」名稱，修改版（含子集）不可沿用；字形本身沒有更動。
- **介面新增文字後**，若用到子集沒有的字，`npm run build:static` 會失敗並列出缺字，這時執行：
  `../backend/.venv/Scripts/python.exe scripts/build_fonts.py`
- 使用者自行輸入的罕見字（化驗備註、Excel 欄名）由 `lib/fonts.ts` 按需載入官方完整版。

## 結構
- `App.tsx`：載入廠區資料、即時串流、告警；各頁以 lazy 分開載入
- `components/`：`Shell`（導覽列、標題列）、`Panel`（面板、可收合、分段切換）、`Dialog`、`UnitDrawer`、`overview/*`
- `pages/compare/`：`ComparePage` 只負責組裝；`usePlayback`（時間軸）、`useUpload`（Excel 與 Web Worker）、`Timeline`、`KpiTable`、`Savings`、`DiffCharts`、`UploadStart`
- `three/`：`PlantScene`（取景、光影、視角同步）、`Units`（槽體幾何）、`Pipes`、`route`（管線走向，與流程圖共用）、`Labels`（標籤避讓）
- `hooks/useAlarms`：由即時值判斷告警；20 分鐘內再次發生視為同一事件
- `engine/`：由 Python 逐行移植的模擬器，改動後務必跑 `verify:engine`

## 容易誤會的地方
- 3D 高度放大 1.5 倍（`V_SCALE`），否則 230 公尺長的廠看不出 4.5 公尺深的槽。
- 依溶氧上色只套用在好氧槽。缺氧槽的溶氧本來就該接近 0，不是異常。
- 靜態版的「即時」資料是重播，1 秒 = 1 分鐘，從資料起點開始。
- 告警在前端計算，重新整理就會清空；後端目前沒有告警 API。
