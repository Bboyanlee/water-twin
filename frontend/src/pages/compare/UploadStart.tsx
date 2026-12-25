import { useEffect, useRef, useState } from 'react';
import { fmtDateTime } from '../../charts/Chart';
import Icon from '../../components/Icon';
import { Segmented } from '../../components/Panel';
import { downloadTemplate } from '../../engine/upload';
import { loadFullFont } from '../../lib/fonts';
import { fmtNum } from '../../lib/vars';
import type { Upload } from './useUpload';

const SAMPLE = [
  ['時間', '流量 (m³/d)', 'COD (mg/L)', '氨氮 (mg/L)', 'SS (mg/L)'],
  ['2026/10/06 08:00', '4,320', '385', '34.2', '210'],
  ['2026/10/06 08:15', '4,480', '392', '34.9', '214'],
  ['2026/10/06 08:30', '4,610', '401', '35.7', '219'],
  ['2026/10/06 08:45', '4,750', '408', '36.3', '222'],
];

/** 上傳自有資料的起始畫面：選檔 → 檢查解析結果 → 開始模擬 */
export default function UploadStart({ up, onRun }: { up: Upload; onRun: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  useEffect(loadFullFont, []);
  const template = () => void downloadTemplate().catch((e) => up.setError(`範本下載失敗：${(e as Error).message}`));
  const d = up.data;

  return (
    <div className="upload">
      <section
        className={`panel drop ${over ? 'over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void up.pick(e.dataTransfer.files[0]); }}
      >
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { void up.pick(e.target.files?.[0]); e.target.value = ''; }} />
        {d ? (
          <div className="parsed">
            <h2>{up.file}</h2>
            <dl>
              <div><dt>資料期間</dt><dd className="num">{fmtDateTime(d.start)} 至 {fmtDateTime(d.end)}（{fmtNum((d.end - d.start) / 3_600_000, 1)} 小時）</dd></div>
              <div><dt>筆數</dt><dd className="num">{d.rows.length.toLocaleString('zh-TW')}</dd></div>
              <div><dt>辨識到的欄位</dt><dd>{[d.columns.time, d.columns.Q, d.columns.COD, d.columns.NH4, d.columns.TSS].filter(Boolean).join('、')}</dd></div>
              <div><dt>流量單位</dt><dd><Segmented label="流量單位" value={up.unit} onChange={up.setUnit} options={[{ value: 'm3d', label: 'm³/d' }, { value: 'm3h', label: 'm³/h' }]} /></dd></div>
              <div><dt>平均流量</dt><dd className="num">{fmtNum(up.meanQ, 0)} m³/d</dd></div>
            </dl>
            {d.warnings.map((w) => <p key={w} className="warn-text">{w}</p>)}
            <div className="actions">
              <button className="btn primary lg" onClick={onRun}>開始模擬</button>
              <button className="btn lg" onClick={() => input.current?.click()}>換一個檔案</button>
            </div>
          </div>
        ) : (
          <div className="drop-idle">
            <Icon name="upload" size={34} />
            <h2>{up.parsing ? `正在讀取 ${up.file}` : '把 Excel 或 CSV 拖到這裡'}</h2>
            <p>檔案只在這個瀏覽器裡計算，不會上傳到伺服器。</p>
            {up.error && <p className="error-text" role="alert">{up.error}</p>}
            <div className="actions">
              <button className="btn primary lg" disabled={up.parsing} onClick={() => input.current?.click()}>選擇檔案</button>
              <button className="btn lg" onClick={template}><Icon name="download" />下載範本</button>
            </div>
          </div>
        )}
      </section>
      <section className="panel upload-help">
        <header className="panel-head"><h2>檔案格式</h2></header>
        <div className="panel-body">
          <table className="sheet">
            <thead><tr>{SAMPLE[0].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{SAMPLE.slice(1).map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className="num">{c}</td>)}</tr>)}</tbody>
          </table>
          <ul>
            <li>第一列放欄位名稱，中文或英文都認得，順序不拘。</li>
            <li>時間間隔 1 分鐘到 1 小時都可以，至少 2 小時，建議 1 到 7 天。</li>
            <li>流量可用 m³/d 或 m³/h，讀取後能切換。氨氮以 N 計。SS 可以省略。</li>
          </ul>
          <h3>結果怎麼看</h3>
          <p>模擬用的是標準活性汙泥廠，依你的平均流量等比例縮放，不是你廠裡實際的池體配置。電子業或化工廢水的 COD 與氨氮常超出這個模型的範圍，結果只能參考趨勢。</p>
        </div>
      </section>
    </div>
  );
}
