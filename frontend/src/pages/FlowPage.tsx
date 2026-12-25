import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { Layout, LayoutUnit, Limits, Plant, Tag } from '../api/types';
import SceneKey, { ColorSwitch } from '../components/SceneKey';
import UnitDrawer from '../components/UnitDrawer';
import type { LiveState } from '../hooks/useLive';
import { splitName, t } from '../i18n';
import { FlowNormalizer, fmtNum, pick, unitColorValue, unitLabelSpecs, violations } from '../lib/vars';
import { KIND_COLOR } from '../theme';
import { doColor, nh4Color } from '../three/colors';
import { routeLink } from '../three/route';
import type { ColorMode } from '../three/scene';

interface Props { plant: Plant; layout: Layout; tags: Tag[]; limits: Limits; live: LiveState }

const VB_W = 1600;
const PAD_X = 80, PAD_TOP = 60, PAD_BOTTOM = 80;
const MAX_H = 840;
const STROKE: Record<string, number> = { water: 7, recycle: 5, sludge: 5, air: 3.5, chemical: 3 };
const textW = (s: string, size: number) => [...s].reduce((w, c) => w + (c.charCodeAt(0) >= 0x2e80 ? size : size * 0.56), 0);

const WET = new Set(['influent', 'screen', 'equalization', 'anoxic_tank', 'aerobic_tank', 'clarifier', 'reactor', 'effluent']);

type Pt = readonly [number, number];
interface Rect { x: number; y: number; w: number; h: number }
interface Placed { anchor: 'middle' | 'start' | 'end'; tx: number; ty: number }

const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** 正交管線段的外框（含線寬） */
const segRect = (p: Pt, q: Pt): Rect => ({ x: Math.min(p[0], q[0]) - 5, y: Math.min(p[1], q[1]) - 5, w: Math.abs(p[0] - q[0]) + 10, h: Math.abs(p[1] - q[1]) + 10 });

/** 依序試下、上、右、左等位置，選最不會壓到管線、單元與其他文字的一個 */
function placeText(u: Rect, w: number, h: number, pipes: Rect[], units: Rect[], texts: Rect[]): { rect: Rect; at: Placed } {
  const cx = u.x + u.w / 2, cy = u.y + u.h / 2, r = u.x + u.w, b = u.y + u.h;
  const opts: { rect: Rect; at: Placed }[] = [
    { rect: { x: cx - w / 2, y: b + 6, w, h }, at: { anchor: 'middle', tx: cx, ty: b + 21 } },
    { rect: { x: cx - w / 2, y: u.y - h - 6, w, h }, at: { anchor: 'middle', tx: cx, ty: u.y - h + 9 } },
    { rect: { x: cx + 9, y: b + 6, w, h }, at: { anchor: 'start', tx: cx + 9, ty: b + 21 } },
    { rect: { x: cx - 9 - w, y: b + 6, w, h }, at: { anchor: 'end', tx: cx - 9, ty: b + 21 } },
    { rect: { x: r + 7, y: cy - h / 2, w, h }, at: { anchor: 'start', tx: r + 7, ty: cy - h / 2 + 15 } },
    { rect: { x: cx + 9, y: u.y - h - 6, w, h }, at: { anchor: 'start', tx: cx + 9, ty: u.y - h + 9 } },
    { rect: { x: u.x - 7 - w, y: cy - h / 2, w, h }, at: { anchor: 'end', tx: u.x - 7, ty: cy - h / 2 + 15 } },
  ];
  const cost = (o: Rect) => pipes.filter((p) => hit(o, p)).length * 2 + units.filter((p) => p !== u && hit(o, p)).length * 3 + texts.filter((p) => hit(o, p)).length * 5;
  return opts.reduce((best, o) => (cost(o.rect) < cost(best.rect) ? o : best));
}

/** 把 3D 配置投影成俯視流程圖的座標 */
function buildGeometry(L: Layout, tags: Tag[]) {
  const xs = L.units.flatMap((u) => [u.position[0] - u.size[0] / 2, u.position[0] + u.size[0] / 2]);
  const zs = L.units.flatMap((u) => [u.position[2] - u.size[2] / 2, u.position[2] + u.size[2] / 2]);
  const minX = Math.min(...xs), minZ = Math.min(...zs);
  const spanX = Math.max(...xs) - minX || 1, spanZ = Math.max(...zs) - minZ || 1;
  const s = Math.min((VB_W - PAD_X * 2) / spanX, (MAX_H - PAD_TOP - PAD_BOTTOM) / spanZ);
  const height = Math.round(spanZ * s + PAD_TOP + PAD_BOTTOM);
  const left = (VB_W - spanX * s) / 2;
  const P = (x: number, z: number): Pt => [(x - minX) * s + left, (z - minZ) * s + PAD_TOP];
  const byId = new Map(L.units.map((u) => [u.id, u]));
  const clip = (u: LayoutUnit, p: Pt, toward: Pt): Pt => {        // 端點裁到單元輪廓外
    const c = P(u.position[0], u.position[2]);
    const dx = toward[0] - p[0], dy = toward[1] - p[1], len = Math.hypot(dx, dy);
    if (len < 1e-3 || Math.hypot(p[0] - c[0], p[1] - c[1]) > 2) return p;
    const nx = dx / len, ny = dy / len, hw = (u.size[0] * s) / 2, hh = (u.size[2] * s) / 2;
    const d = u.shape === 'cylinder' ? hw : Math.min(Math.abs(nx) > 1e-6 ? hw / Math.abs(nx) : Infinity, Math.abs(ny) > 1e-6 ? hh / Math.abs(ny) : Infinity);
    return [p[0] + nx * d, p[1] + ny * d];
  };
  const pipes = L.links.flatMap((link) => {
    const a = byId.get(link.from), b = byId.get(link.to);
    if (!a || !b) return [];
    const pts: Pt[] = [];
    for (const v of routeLink(link, a, b, 10)) {
      const q = P(v.x, v.z), last = pts[pts.length - 1];
      if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.5) pts.push(q);
    }
    if (pts.length < 2) return [];
    pts[0] = clip(a, pts[0], pts[1]);
    pts[pts.length - 1] = clip(b, pts[pts.length - 1], pts[pts.length - 2]);
    const total = pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    return [{ link, pts, total, d: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') }];
  });
  const pipeRects = pipes.flatMap((p) => p.pts.slice(1).map((q, i) => segRect(p.pts[i], q)));
  const texts: Rect[] = [];
  const shapes = L.units.map((u) => {
    const [cx, cy] = P(u.position[0], u.position[2]);
    const w = u.shape === 'cylinder' ? Math.max(u.size[0] * s, 22) : u.size[0] * s, h = u.shape === 'cylinder' ? w : u.size[2] * s;
    return { u, cx, cy, w, h, rect: { x: cx - w / 2, y: cy - h / 2, w, h } };
  });
  const room = (x: typeof shapes[number]) => (x.u.shape === 'cylinder' ? x.w * 0.82 : x.w - 12);
  const fits = (x: typeof shapes[number]) => room(x) > textW(splitName(x.u.name)[0], 17) && x.h > 34;
  const units = shapes.map((sh) => {
    const { u, cx, cy, w, h, rect } = sh;
    const name = splitName(u.name)[0];
    const specs = unitLabelSpecs(u, L, tags);
    const valW = Math.max(0, ...specs.map((sp) => textW(`${sp.label} ${sp.digits === 0 ? '00,000' : sp.digits === 1 ? '00.0' : '0.00'} ${sp.unit}`, 15)));
    // 同類單元的名稱位置一致：有一個放不進框內，就全部放外面
    const nameIn = shapes.filter((x) => x.u.type === u.type && x.u.shape === u.shape).every(fits);
    const valsIn = nameIn && room(sh) > valW && h > 40 + specs.length * 18;
    let at: Placed | null = null;
    if (!nameIn || (!valsIn && specs.length)) {
      const lines = (nameIn ? 0 : 1) + (valsIn ? 0 : specs.length);
      const p = placeText(rect, Math.max(nameIn ? 0 : textW(name, 15), valsIn ? 0 : valW), lines * 18 + 4, pipeRects, shapes.map((x) => x.rect), texts);
      texts.push(p.rect);
      at = p.at;
    }
    return { u, name, cx, cy, w, h, specs, nameIn, valsIn, at };
  });
  return { pipes, units, height };
}

export default function FlowPage({ plant, layout, tags, limits, live }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<ColorMode>('do');
  const geo = useMemo(() => buildGeometry(layout, tags), [layout, tags]);
  const normalizer = useMemo(() => new FlowNormalizer(), [plant.id]);
  const tmp = useMemo(() => new THREE.Color(), []);
  useEffect(() => setSelected(null), [plant.id]);
  const bad = violations(live.vars, limits).length > 0;
  const unit = layout.units.find((u) => u.id === selected);

  return (
    <section className="panel flow-panel" aria-label="製程流程圖">
      <div className="scene-bar">{plant.has_simulator && <ColorSwitch value={colorMode} onChange={setColorMode} />}</div>
      <div className="flow-canvas">
        <svg viewBox={`0 0 ${VB_W} ${geo.height}`} preserveAspectRatio="xMidYMid meet">
          <defs>
            {Object.entries(KIND_COLOR).map(([k, c]) => (
              <marker key={k} id={`arrow-${k}`} viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth={k === 'air' || k === 'chemical' ? 4.5 : 3} markerHeight={k === 'air' || k === 'chemical' ? 4.5 : 3} orient="auto"><path d="M0 0L8 4 0 8z" fill={c} /></marker>
            ))}
          </defs>
          {geo.pipes.map(({ link, d, total }) => {
            const v = link.flow_var ? pick(live.vars, link.flow_var) : null;
            const n = link.flow_var ? normalizer.norm(link.flow_var, v) : 0.3;
            const stopped = link.flow_var !== null && (v === null || n < 0.01);
            const w = STROKE[link.kind] ?? 4;
            return (
              <g key={link.id} className="pipe">
                <path d={d} stroke={KIND_COLOR[link.kind]} strokeWidth={w} markerEnd={total > 26 ? `url(#arrow-${link.kind})` : undefined} />
                {!stopped && <path d={d} className="flowing" strokeWidth={w * 0.42} style={{ animationDuration: `${(0.8 + 2.4 * (1 - n)).toFixed(1)}s` }} />}
                <title>{`${t.linkKind[link.kind] ?? link.kind}：${layout.units.find((u) => u.id === link.from)?.name} → ${layout.units.find((u) => u.id === link.to)?.name}${v !== null && !link.flow_var!.endsWith('KLa') ? `，${fmtNum(v, 0)}` : ''}`}</title>
              </g>
            );
          })}
          {geo.units.map(({ u, name, cx, cy, w, h, specs, nameIn, valsIn, at }) => {
            const wq = unitColorValue(live.vars, u, colorMode);
            const isTank = ['aerobic_tank', 'anoxic_tank'].includes(u.type);
            const fill = isTank && wq !== null ? `#${(colorMode === 'do' ? doColor : nh4Color)(wq, tmp).getHexString()}` : null;
            const alarm = u.type === 'effluent' && bad;
            const vals = specs.map((sp) => ({ k: sp.label, v: `${fmtNum(pick(live.vars, ...sp.keys), sp.digits)} ${sp.unit}` }));
            const nameY = nameIn ? cy + 6 - (valsIn ? (vals.length * 19) / 2 : 0) : at!.ty;
            const valY = valsIn ? nameY + 20 : nameIn ? at?.ty ?? 0 : at!.ty + 19;
            return (
              <g key={u.id} className={`flow-unit ${WET.has(u.type) ? 'wet' : ''} ${alarm ? 'alarm' : ''} ${selected === u.id ? 'selected' : ''}`} role="button" tabIndex={0} aria-label={`${u.name}，開啟詳情`}
                onClick={() => setSelected(u.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(u.id); } }}>
                {u.shape === 'cylinder' ? <circle cx={cx} cy={cy} r={w / 2} /> : <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={2} />}
                {fill && <rect className="water" x={cx - w / 2} y={cy + h / 2 - 9} width={w} height={9} fill={fill} />}
                {u.type === 'clarifier' && u.shape === 'cylinder' && w > 60 && <><circle className="detail" cx={cx} cy={cy} r={w / 2 - 9} /><circle className="detail" cx={cx} cy={cy} r={6} /></>}
                {u.type === 'pump' && <path className="glyph" d={`M${cx - 4} ${cy - 5}L${cx + 6} ${cy}L${cx - 4} ${cy + 5}z`} />}
                <text x={nameIn ? cx : at!.tx} y={nameY} textAnchor={nameIn ? 'middle' : at!.anchor} className={nameIn ? 'name' : 'name out'}>{name}</text>
                {vals.map((x, i) => <text key={x.k} x={valsIn ? cx : at!.tx} y={valY + i * 18} textAnchor={valsIn ? 'middle' : at!.anchor} className={valsIn ? 'val' : 'val out'}><tspan>{x.k} </tspan><tspan className="n">{x.v}</tspan></text>)}
              </g>
            );
          })}
        </svg>
      </div>
      <SceneKey layout={layout} note="線條流動的快慢代表流量，點選單元看量測值" />
      {unit && <UnitDrawer unit={unit} tags={tags.filter((x) => x.unit_id === unit.id)} live={live} onClose={() => setSelected(null)} />}
    </section>
  );
}
