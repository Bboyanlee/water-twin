import { api } from '../../api/client';
import Dialog from '../../components/Dialog';
import { Empty, Loading } from '../../components/Panel';
import { useAsync } from '../../hooks/useAsync';

interface Metrics { r2: number; mae: number }
interface Surrogate { samples?: number; holdout_metrics?: Record<string, Metrics> }
const TARGET: Record<string, [string, string]> = { snh: ['好氧槽末端氨氮', 'mg/L'], sno: ['好氧槽末端硝酸氮', 'mg/L'], kw: ['曝氣用電', 'kW'] };

export default function ModelDialog({ onClose }: { onClose: () => void }) {
  const q = useAsync(() => api.models(), []);
  const m = (q.data as Record<string, Surrogate> | undefined)?.ai_mpc_surrogate;
  return (
    <Dialog title="三種控制方式怎麼運作" onClose={onClose}>
      <dl className="explain">
        <dt>固定出力</dt><dd>操作員設定鼓風機出力後就不再調整，不管進流負荷高低。</dd>
        <dt>PID 控制</dt><dd>三座好氧槽各有一組迴路，自動調整曝氣量，讓溶氧維持在 2.0 mg/L。</dd>
        <dt>AI 控制</dt><dd>每 15 分鐘預測未來 2 小時的氨氮、硝酸氮與用電，挑出整體代價最低的溶氧設定值與內循環流量，再交給 PID 迴路執行。</dd>
      </dl>
      <h3>AI 預測得準不準</h3>
      {q.loading ? <Loading /> : !m?.holdout_metrics ? <Empty text="沒有模型資訊" /> : (
        <>
          <p>用沒看過的模擬資料測試，訓練樣本 {m.samples} 筆：</p>
          <table className="table">
            <thead><tr><th scope="col">預測項目</th><th scope="col" className="r">平均誤差</th><th scope="col" className="r">R²</th></tr></thead>
            <tbody>{Object.entries(m.holdout_metrics).map(([k, v]) => <tr key={k}><td>{TARGET[k]?.[0] ?? k}</td><td className="num r">{v.mae.toFixed(2)} {TARGET[k]?.[1]}</td><td className="num r">{v.r2.toFixed(3)}</td></tr>)}</tbody>
          </table>
        </>
      )}
      <h3>用在真實廠區之前</h3>
      <p>模型只用模擬資料訓練過。要用在實際的廠，得先以現場資料重新校正，並且先只給建議、不直接控制設備，確認可靠後再接手。</p>
    </Dialog>
  );
}
