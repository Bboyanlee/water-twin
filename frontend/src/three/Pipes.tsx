import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Layout, LayoutLink, LayoutUnit } from '../api/types';
import { pick } from '../lib/vars';
import { KIND_COLOR } from '../theme';
import { flowTexture } from './colors';
import { routeLink } from './route';
import type { SceneCtx } from './scene';

const RADIUS: Record<string, number> = { water: 0.75, recycle: 0.55, sludge: 0.55, air: 0.38, chemical: 0.32 };
const DASH_M = 6; // 每段短劃的長度（公尺）

function buildPath(pts: THREE.Vector3[]) {
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
  return path;
}

function Pipe({ link, a, b, overheadY, ctx }: { link: LayoutLink; a: LayoutUnit; b: LayoutUnit; overheadY: number; ctx: SceneCtx }) {
  const color = KIND_COLOR[link.kind] ?? KIND_COLOR.water;
  const r = RADIUS[link.kind] ?? 0.4;
  const { geo, flowGeo, length } = useMemo(() => {
    const path = buildPath(routeLink(link, a, b, overheadY));
    const length = path.getLength();
    const seg = Math.max(16, Math.round(length * 2));
    return { geo: new THREE.TubeGeometry(path, seg, r, 10, false), flowGeo: new THREE.TubeGeometry(path, seg, r * 1.06, 10, false), length };
  }, [link, a, b, overheadY, r]);
  const tex = useMemo(() => {
    const t = flowTexture().clone();
    t.needsUpdate = true;
    t.repeat.set(Math.max(1, length / DASH_M), 1);
    return t;
  }, [length]);
  const flowMat = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((_, dt) => {
    let speed = 0.3, alpha = 0.45;            // 沒有流量變數的管線：固定慢速
    if (link.flow_var) {
      const v = pick(ctx.getVars(), link.flow_var);
      const n = ctx.normalizer.norm(link.flow_var, v);
      speed = v === null ? 0 : n;
      alpha = v === null || n < 0.01 ? 0 : 0.35 + 0.3 * n;
    }
    tex.offset.x -= (speed * 9 / DASH_M) * Math.min(dt, 0.1);
    if (flowMat.current) flowMat.current.opacity = alpha;
  });

  return (
    <group>
      <mesh geometry={geo} castShadow><meshStandardMaterial color={color} roughness={0.7} /></mesh>
      <mesh geometry={flowGeo}><meshBasicMaterial ref={flowMat} map={tex} transparent depthWrite={false} /></mesh>
    </group>
  );
}

export function Pipes({ layout, ctx }: { layout: Layout; ctx: SceneCtx }) {
  const byId = useMemo(() => new Map(layout.units.map((u) => [u.id, u])), [layout]);
  const overheadY = useMemo(() => Math.max(...layout.units.map((u) => Math.min(u.size[1], 10)), 3) + 1.6, [layout]);
  return (
    <group>
      {layout.links.map((link) => {
        const a = byId.get(link.from), b = byId.get(link.to);
        return a && b ? <Pipe key={link.id} link={link} a={a} b={b} overheadY={overheadY} ctx={ctx} /> : null;
      })}
    </group>
  );
}
