import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { t } from '../i18n';
import Dialog from './Dialog';

export default function AboutDialog({ onClose }: { onClose: () => void }) {
  const licenses = useAsync(() => api.licenses(), []);
  return (
    <Dialog title={`關於${t.app.title}`} onClose={onClose}>
      <h3>這裡的數字從哪裡來</h3>
      <ul>
        <li>製程模擬採用 IWA 的 BSM1 標準廠與 ASM1 生物反應模型，開環穩態與文獻值相差約 1–4%。</li>
        <li>市政廠的感測資料由模擬器產生，再加上雜訊、漂移與斷線。半導體廠與 PCB 廠只有統計式的合成資料，沒有製程模型。</li>
        <li>半導體廠與 PCB 廠的放流標準是示範值，實際請以許可證為準。</li>
        <li>你上傳的檔案只在瀏覽器裡計算，不會傳到伺服器。</li>
      </ul>
      <h3>使用的開源軟體</h3>
      <p>React、three.js、react-three-fiber、ECharts、SheetJS、supabase-js。</p>
      <h3>字型</h3>
      <p>IBM Plex Sans 與 IBM Plex Sans TC，採 SIL Open Font License 1.1。網站載入的是只含所需字元的子集，依授權條款改名為 WT Sans，字形未更動。</p>
      <h3>第三方 3D 素材</h3>
      {licenses.data?.length
        ? <ul>{licenses.data.map((l, i) => <li key={i}>{Object.values(l).filter(Boolean).join('、')}</li>)}</ul>
        : <p>沒有使用。廠區模型由程式依槽體尺寸產生。</p>}
    </Dialog>
  );
}
