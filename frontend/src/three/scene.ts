import type { Layout, Limits, VarDict } from '../api/types';
import type { FlowNormalizer } from '../lib/vars';

export type ColorMode = 'do' | 'nh4';

/** 場景內各元件在 useFrame 中讀取的共享狀態（不經 React state） */
export interface SceneCtx {
  getVars: () => VarDict;
  normalizer: FlowNormalizer;
  limits: Limits;
  colorMode: ColorMode;
}

/** 高度誇張倍率：廠區長約 230 m、槽深僅 4.5 m，等比例會看不出槽體 */
export const V_SCALE = 1.5;

export const exaggerate = (l: Layout): Layout => ({ ...l, units: l.units.map((u) => ({ ...u, size: [u.size[0], u.size[1] * V_SCALE, u.size[2]] })) });

/** 兩個場景共用視角：轉動其中一個，另一個跟著動 */
export interface CameraLink { version: number; from: symbol | null; position: [number, number, number]; target: [number, number, number] }
export const createCameraLink = (): CameraLink => ({ version: 0, from: null, position: [0, 0, 0], target: [0, 0, 0] });

export function bounds(layout: Layout) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const u of layout.units) {
    const [x, , z] = u.position;
    const [w, , d] = u.size;
    minX = Math.min(minX, x - w / 2); maxX = Math.max(maxX, x + w / 2);
    minZ = Math.min(minZ, z - d / 2); maxZ = Math.max(maxZ, z + d / 2);
  }
  if (!Number.isFinite(minX)) return { cx: 0, cz: 0, sx: 50, sz: 50 };
  return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, sx: maxX - minX, sz: maxZ - minZ };
}
