import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Layout, LayoutUnit, Tag } from '../api/types';
import { checkLimits, fmtNum, pick, unitLabelSpecs } from '../lib/vars';
import { splitName } from '../i18n';
import type { SceneCtx } from './scene';

/** 數字越小越優先顯示；放不下時由後面的先縮成圓點 */
const PRIORITY: Record<string, number> = { effluent: 0, aerobic_tank: 1, influent: 2, clarifier: 3, anoxic_tank: 4, blower: 5, reactor: 5, equalization: 6, filter: 6, ro: 6, pump: 7, sludge: 8, screen: 9, control_room: 9, chem_tank: 10 };
const GAP = 4;
const LEVELS = 5;
const TEXT_MS = 0.25;
/** 畫面較矮時只標主要單元，其餘以圓點表示 */
export const COMPACT_H = 360;
const COMPACT_PRIORITY = 4;

interface Entry { unit: LayoutUnit; box: HTMLButtonElement; val: HTMLElement | null; line: HTMLElement; dot: HTMLElement; anchor: THREE.Vector3; w: number; h: number }

/** 標籤的 DOM（疊在畫布上方），位置由 LabelSolver 計算 */
export function LabelLayer({ layout, layerRef, onSelect, onHover }: { layout: Layout; layerRef: React.RefObject<HTMLDivElement>; onSelect?: (id: string) => void; onHover: (id: string | null) => void }) {
  return (
    <div className="callouts" ref={layerRef}>
      {layout.units.map((u) => (
        <div key={u.id} data-unit={u.id}>
          <i className="callout-dot" /><i className="callout-line" />
          <button type="button" className="callout" tabIndex={-1} onClick={() => onSelect?.(u.id)} onPointerEnter={() => onHover(u.id)} onPointerLeave={() => onHover(null)}>
            <span>{splitName(u.name)[0]}</span><b />
          </button>
        </div>
      ))}
    </div>
  );
}

/**
 * 標籤避讓：把每個單元投影到畫面，依優先順序往上找空位並以引線連回單元；
 * 找不到空位的縮成圓點，滑鼠移到單元上時才展開。
 */
export function LabelSolver({ layout, tags, ctx, layerRef, focusId, topInset }: { layout: Layout; tags: Tag[]; ctx: SceneCtx; layerRef: React.RefObject<HTMLDivElement>; focusId: string | null; topInset: number }) {
  const { camera, size } = useThree();
  const entries = useRef<Entry[]>([]);
  const specs = useMemo(() => new Map(layout.units.map((u) => [u.id, unitLabelSpecs(u, layout, tags)[0]])), [layout, tags]);
  const dirty = useRef(true);
  const acc = useRef(TEXT_MS);
  const lastCam = useRef(new THREE.Matrix4());

  useEffect(() => {
    const root = layerRef.current;
    if (!root) return;
    entries.current = layout.units.map((unit) => {
      const el = root.querySelector<HTMLElement>(`[data-unit="${unit.id}"]`)!;
      const box = el.querySelector<HTMLButtonElement>('.callout')!;
      return { unit, box, val: box.querySelector('b'), line: el.querySelector<HTMLElement>('.callout-line')!, dot: el.querySelector<HTMLElement>('.callout-dot')!, anchor: new THREE.Vector3(unit.position[0], unit.size[1] + 0.4, unit.position[2]), w: 0, h: 0 };
    }).sort((a, b) => (PRIORITY[a.unit.type] ?? 6) - (PRIORITY[b.unit.type] ?? 6));
    dirty.current = true;
  }, [layout, layerRef]);
  useEffect(() => { dirty.current = true; }, [focusId, size.width, size.height, topInset]);

  useFrame((_, dt) => {
    acc.current += dt;
    if (acc.current >= TEXT_MS) {
      acc.current = 0;
      const vars = ctx.getVars();
      for (const e of entries.current) {
        const sp = specs.get(e.unit.id);
        let text = '', alarm = false;
        if (e.unit.type === 'effluent') {                       // 放流井顯示最接近（或超過）標準的項目
          const worst = checkLimits(vars, ctx.limits).filter((c) => c.value !== null && c.side === 'max' && (c.bad || !c.varKey.endsWith('.pH'))).sort((a, b) => b.ratio - a.ratio)[0];
          alarm = !!worst?.bad;
          text = worst ? `${worst.varKey.replace(/^EFF\./, '').replace('SNH', 'NH₄').replace('TSS', 'SS')} ${fmtNum(worst.value, 1)}／標準 ${worst.limit}` : '';
        } else if (sp) text = `${sp.label} ${fmtNum(pick(vars, ...sp.keys), sp.digits)} ${sp.unit}`;
        if (e.val && e.val.textContent !== text) e.val.textContent = text;
        e.box.classList.toggle('is-alarm', alarm);
        const w = e.box.offsetWidth, h = e.box.offsetHeight;
        if (Math.abs(w - e.w) > 3 || h !== e.h) { e.w = w; e.h = h; dirty.current = true; }
      }
    }
    if (!dirty.current && lastCam.current.equals(camera.matrixWorld)) return;
    dirty.current = false;
    lastCam.current.copy(camera.matrixWorld);

    const placed: [number, number, number, number][] = [];
    const free = (x: number, y: number, w: number, h: number) => placed.every(([a, b, c, d]) => x + w + GAP <= a || a + c + GAP <= x || y + h + GAP <= b || b + d + GAP <= y);
    const p = new THREE.Vector3();
    const order = focusId ? [...entries.current].sort((a, b) => Number(b.unit.id === focusId) - Number(a.unit.id === focusId)) : entries.current;
    for (const e of order) {
      p.copy(e.anchor).project(camera);
      const ax = (p.x * 0.5 + 0.5) * size.width, ay = (-p.y * 0.5 + 0.5) * size.height;
      const onScreen = p.z < 1 && ax > 0 && ax < size.width && ay > 0 && ay < size.height;
      let best: [number, number] | null = null;
      const wanted = size.height >= COMPACT_H || (PRIORITY[e.unit.type] ?? 6) <= COMPACT_PRIORITY || e.unit.id === focusId;
      if (onScreen && e.w && wanted) {
        search: for (let lv = 0; lv < LEVELS; lv++) {
          const y = ay - 12 - e.h - lv * (e.h + GAP + 2);
          if (y < topInset) break;
          for (const f of [0.5, 0.15, 0.85]) {
            const x = Math.min(Math.max(ax - e.w * f, 6), size.width - e.w - 6);
            if (ax < x || ax > x + e.w) continue;
            if (free(x, y, e.w, e.h)) { best = [x, y]; break search; }
          }
        }
      }
      e.dot.style.display = onScreen ? '' : 'none';
      e.dot.style.transform = `translate(${ax}px, ${ay}px)`;
      e.box.style.visibility = e.line.style.visibility = best ? 'visible' : 'hidden';
      if (best) {
        const [x, y] = best;
        placed.push([x, y, e.w, e.h]);
        e.box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        e.box.classList.toggle('is-focus', e.unit.id === focusId);
        e.line.style.transform = `translate(${Math.round(ax)}px, ${Math.round(y + e.h)}px)`;
        e.line.style.height = `${Math.max(ay - y - e.h, 0)}px`;
      }
    }
  });
  return null;
}
