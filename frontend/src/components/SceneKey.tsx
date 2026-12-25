import type { Layout } from '../api/types';
import { t } from '../i18n';
import { KIND_COLOR } from '../theme';
import { DO_STOPS, NH4_STOPS, stopsGradient } from '../three/colors';
import type { ColorMode } from '../three/scene';
import { Segmented } from './Panel';

/** 水面著色切換，色階就放在旁邊 */
export function ColorSwitch({ value, onChange }: { value: ColorMode; onChange: (m: ColorMode) => void }) {
  const isDo = value === 'do';
  return (
    <div className="color-switch">
      <span>水面顏色</span>
      <Segmented label="水面顏色" value={value} onChange={onChange} options={[{ value: 'do', label: '溶氧' }, { value: 'nh4', label: '氨氮' }]} />
      <span className="scale num">0<i style={{ background: stopsGradient(isDo ? DO_STOPS : NH4_STOPS) }} />{isDo ? '≥2' : '≥7'} mg/L</span>
    </div>
  );
}

/** 管線圖例：只列出這座廠實際有的管線 */
export default function SceneKey({ layout, note }: { layout: Layout; note?: string }) {
  const kinds = Object.keys(KIND_COLOR).filter((k) => layout.links.some((l) => l.kind === k));
  return (
    <div className="scene-key">
      {kinds.map((k) => <span key={k}><i style={{ background: KIND_COLOR[k] }} />{t.linkKind[k]}</span>)}
      {note && <span className="note">{note}</span>}
    </div>
  );
}
