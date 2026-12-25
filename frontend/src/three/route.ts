import * as THREE from 'three';
import type { LayoutLink, LayoutUnit } from '../api/types';

const PIPE_Y: Record<string, number> = { water: 1.6, recycle: 1.0, sludge: 1.0, air: 0, chemical: 0 };

/** 射線自單元中心往 dir 方向離開底面輪廓的距離 */
function exitDist(u: LayoutUnit, dx: number, dz: number): number {
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len, nz = dz / len;
  if (u.shape === 'cylinder') return u.size[0] / 2;
  const hx = u.size[0] / 2, hz = u.size[2] / 2;
  const tx = Math.abs(nx) > 1e-6 ? hx / Math.abs(nx) : Infinity;
  const tz = Math.abs(nz) > 1e-6 ? hz / Math.abs(nz) : Infinity;
  return Math.min(tx, tz);
}

function clipToward(u: LayoutUnit, center: THREE.Vector3, toward: THREE.Vector3): THREE.Vector3 {
  const dx = toward.x - center.x, dz = toward.z - center.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return center.clone();
  const d = Math.min(exitDist(u, dx, dz) + 0.2, len);
  return new THREE.Vector3(center.x + (dx / len) * d, center.y, center.z + (dz / len) * d);
}

/** 依連結計算正交折線路徑（與 2D 流程圖共用規則） */
export function routeLink(link: LayoutLink, a: LayoutUnit, b: LayoutUnit, overheadY: number): THREE.Vector3[] {
  const kind = link.kind;
  const [ax, , az] = a.position;
  const [bx, , bz] = b.position;
  const overhead = kind === 'air' || kind === 'chemical';
  const y = overhead ? overheadY + (kind === 'chemical' ? 0.8 : 0) : PIPE_Y[kind] ?? 1;
  const A = new THREE.Vector3(ax, y, az);
  const B = new THREE.Vector3(bx, y, bz);
  let mids: THREE.Vector3[] = [];
  if (Math.abs(az - bz) > 0.5 && Math.abs(ax - bx) > 0.5) {
    // 選擇離主軸較遠（|z| 較大）的轉角，避開主流程槽體
    const c1 = new THREE.Vector3(ax, y, bz);
    const c2 = new THREE.Vector3(bx, y, az);
    mids = [Math.abs(c1.z) >= Math.abs(c2.z) ? c1 : c2];
  }
  let pts: THREE.Vector3[];
  if (overhead) {
    const start = new THREE.Vector3(ax, a.size[1], az);
    const end = new THREE.Vector3(bx, b.size[1] - 0.3, bz);
    pts = [start, A, ...mids, B, end];
  } else {
    const first = clipToward(a, A, mids[0] ?? B);
    const last = clipToward(b, B, mids[mids.length - 1] ?? A);
    pts = [first, ...mids, last];
  }
  // 去除重複點
  return pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.05);
}
