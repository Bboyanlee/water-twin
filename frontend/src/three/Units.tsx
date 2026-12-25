import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import * as THREE from 'three';
import type { Layout, LayoutUnit } from '../api/types';
import { pick, unitBlanket, unitColorValue, unitDriveVar, unitKLa, violations } from '../lib/vars';
import { C } from '../theme';
import { bubbleTexture, doColor, NEUTRAL_WATER, nh4Color } from './colors';
import { V_SCALE, type SceneCtx } from './scene';

const CONCRETE = '#d3d7d8';
const STEEL = '#8d99a0';
const WALL_T = 0.55;
const MAX_BUBBLES = 220;
const TANKS = new Set(['influent', 'screen', 'equalization', 'anoxic_tank', 'aerobic_tank', 'reactor', 'effluent']);

interface UnitProps { unit: LayoutUnit; layout: Layout; ctx: SceneCtx; selected: boolean; hovered: boolean; onHover: (id: string | null) => void; onSelect?: (id: string) => void }

/** 好氧槽曝氣：氣泡數量與上升速度跟著 KLa */
function Bubbles({ unit, ctx, waterY }: { unit: LayoutUnit; ctx: SceneCtx; waterY: number }) {
  const [w, , d] = unit.size;
  const { geo, speeds } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_BUBBLES * 3);
    for (let i = 0; i < MAX_BUBBLES; i++) {
      pos[i * 3] = (Math.random() - 0.5) * w * 0.9;
      pos[i * 3 + 1] = Math.random();
      pos[i * 3 + 2] = (Math.random() - 0.5) * d * 0.85;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setDrawRange(0, 0);
    return { geo: g, speeds: Float32Array.from({ length: MAX_BUBBLES }, () => 0.6 + Math.random() * 0.8) };
  }, [w, d]);
  useFrame((_, dt) => {
    const frac = Math.min(Math.max((unitKLa(ctx.getVars(), unit.id) ?? 0) / 240, 0), 1.3);
    const n = frac <= 0 ? 0 : Math.max(6, Math.round(MAX_BUBBLES * Math.min(frac, 1)));
    geo.setDrawRange(0, n);
    if (!n) return;
    const attr = geo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const rise = (0.4 + 1.1 * frac) * Math.min(dt, 0.1);
    for (let i = 0; i < n; i++) {
      const k = i * 3 + 1;
      arr[k] += rise * speeds[i];                             // 0→1：在水面上冒出後散開
      if (arr[k] > 1) { arr[k] = 0; arr[k - 1] = (Math.random() - 0.5) * w * 0.9; arr[k + 1] = (Math.random() - 0.5) * d * 0.85; }
    }
    attr.needsUpdate = true;
  });
  return (
    <points geometry={geo} position={[0, waterY + 0.05, 0]} frustumCulled={false}>
      <pointsMaterial map={bubbleTexture()} size={0.75} sizeAttenuation transparent opacity={0.8} depthWrite={false} color="#ffffff" />
    </points>
  );
}

/** 泵與鼓風機的轉動部件，轉速跟著對應流量 */
function Rotor({ unit, ctx, layout, axis = 'y', radius }: { unit: LayoutUnit; ctx: SceneCtx; layout: Layout; axis?: 'x' | 'y'; radius: number }) {
  const ref = useRef<THREE.Group>(null);
  const drive = useMemo(() => unitDriveVar(unit, layout), [unit, layout]);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const vars = ctx.getVars();
    const ns = drive.map((k) => [k, pick(vars, k)] as const).filter(([, v]) => v !== null).map(([k, v]) => ctx.normalizer.norm(k, v));
    const n = drive.length ? (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0) : 0.35;
    ref.current.rotation[axis] += n * 9 * Math.min(dt, 0.1);
  });
  return (
    <group ref={ref}>
      {[0, 1].map((i) => (
        <mesh key={i} rotation={axis === 'x' ? [(i * Math.PI) / 2, 0, 0] : [0, (i * Math.PI) / 2, 0]}>
          <boxGeometry args={axis === 'x' ? [0.2, radius * 1.8, 0.4] : [radius * 1.8, 0.2, 0.5]} />
          <meshStandardMaterial color="#eef1f2" roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

/** 攪拌機：槽頂橫梁與慢速攪拌葉 */
function Mixer({ height, radius }: { height: number; radius: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += 1.2 * Math.min(dt, 0.1); });
  return (
    <group>
      <mesh position={[0, height + 0.15, 0]} castShadow><boxGeometry args={[radius * 2, 0.3, 0.7]} /><meshStandardMaterial color={STEEL} roughness={0.6} /></mesh>
      <mesh position={[0, height * 0.7, 0]}><cylinderGeometry args={[0.16, 0.16, height * 0.6, 8]} /><meshStandardMaterial color={STEEL} roughness={0.6} /></mesh>
      <mesh ref={ref} position={[0, height * 0.88, 0]}><boxGeometry args={[radius * 1.1, 0.14, 0.5]} /><meshStandardMaterial color="#eef1f2" roughness={0.6} /></mesh>
    </group>
  );
}

// 二沉池剖面：朝鏡頭方向切開 80°，露出池內的清水層與汙泥層
const CUT_FROM = THREE.MathUtils.degToRad(-22);
const CUT_TO = THREE.MathUtils.degToRad(58);
const KEEP = Math.PI * 2 - (CUT_TO - CUT_FROM);

/** 有剖面的圓柱體（高度 1，底面在 y=0；用 scale.y 改變高度） */
function Sector({ r, color, matRef, opacity = 1 }: { r: number; color: string; matRef?: React.Ref<THREE.MeshStandardMaterial>; opacity?: number }) {
  const mat = <meshStandardMaterial ref={matRef} color={color} roughness={0.5} side={THREE.DoubleSide} transparent={opacity < 1} opacity={opacity} />;
  return (
    <>
      <mesh position={[0, 0.5, 0]} receiveShadow><cylinderGeometry args={[r, r, 1, 72, 1, false, CUT_TO, KEEP]} />{mat}</mesh>
      {[CUT_TO, CUT_FROM].map((a) => (
        <mesh key={a} position={[Math.sin(a) * r / 2, 0.5, Math.cos(a) * r / 2]} rotation={[0, a - Math.PI / 2, 0]}><planeGeometry args={[r, 1]} />{mat}</mesh>
      ))}
    </>
  );
}

function Clarifier({ unit, ctx, wall }: { unit: LayoutUnit; ctx: SceneCtx; wall: THREE.Material }) {
  const [dia, h] = unit.size;
  const r = dia / 2;
  const sludge = useRef<THREE.Group>(null);
  const water = useRef<THREE.Group>(null);
  const waterTop = h * 0.9;
  useFrame(() => {
    const b = (unitBlanket(ctx.getVars(), unit.id) ?? 0.5) * V_SCALE;
    const hb = Math.min(Math.max(b, 0.1), waterTop * 0.95);
    if (sludge.current) sludge.current.scale.y = hb;
    if (water.current) { water.current.position.y = hb; water.current.scale.y = waterTop - hb; }
  });
  return (
    <group>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[r, 72]} /><meshStandardMaterial color="#b9c0c3" roughness={0.9} /></mesh>
      <mesh position={[0, h / 2, 0]} material={wall} castShadow><cylinderGeometry args={[r, r, h, 72, 1, true, CUT_TO, KEEP]} /></mesh>
      <mesh position={[0, h, 0]} rotation={[-Math.PI / 2, 0, 0]} material={wall}><ringGeometry args={[r - WALL_T * 1.6, r, 72, 1, CUT_TO - Math.PI / 2, KEEP]} /></mesh>
      <group ref={sludge} position={[0, 0.08, 0]}><Sector r={r - WALL_T} color="#8c6a48" /></group>
      <group ref={water}><Sector r={r - WALL_T} color="#a3c3cf" /></group>
      <mesh position={[0, h / 2, 0]} castShadow><cylinderGeometry args={[1.6, 1.6, h + 0.8, 24]} /><meshStandardMaterial color={CONCRETE} roughness={0.9} /></mesh>
      <Scraper r={r} y={h + 0.6} />
    </group>
  );
}

/** 刮泥機橋架（半徑長，繞中心慢速旋轉） */
function Scraper({ r, y }: { r: number; y: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += 0.12 * Math.min(dt, 0.1); });
  return (
    <group ref={ref} position={[0, y, 0]}>
      <mesh position={[r / 2, 0, 0]} castShadow><boxGeometry args={[r, 0.5, 1.4]} /><meshStandardMaterial color={STEEL} roughness={0.6} /></mesh>
    </group>
  );
}

/** 方形水池：四面有厚度的池壁 */
function BoxWalls({ w, h, d, mat, edge }: { w: number; h: number; d: number; mat: THREE.Material; edge: string | null }) {
  const t = WALL_T;
  const walls: [number, number, number, number][] = [[0, d / 2 - t / 2, w, t], [0, -d / 2 + t / 2, w, t], [w / 2 - t / 2, 0, t, d - 2 * t], [-w / 2 + t / 2, 0, t, d - 2 * t]];
  return (
    <>
      {walls.map(([x, z, sx, sz], i) => <mesh key={i} position={[x, h / 2, z]} material={mat} castShadow receiveShadow><boxGeometry args={[sx, h, sz]} /></mesh>)}
      {edge && <mesh position={[0, h / 2, 0]}><boxGeometry args={[w + 0.3, h + 0.3, d + 0.3]} /><meshBasicMaterial visible={false} /><Edges color={edge} lineWidth={2} /></mesh>}
    </>
  );
}

function RoundWalls({ r, h, mat, edge }: { r: number; h: number; mat: THREE.Material; edge: string | null }) {
  return (
    <>
      <mesh position={[0, h / 2, 0]} material={mat} castShadow><cylinderGeometry args={[r, r, h, 48, 1, true]} /></mesh>
      <mesh position={[0, h / 2, 0]}><cylinderGeometry args={[r - WALL_T, r - WALL_T, h, 48, 1, true]} /><meshStandardMaterial color="#bcc3c6" roughness={0.9} side={THREE.BackSide} /></mesh>
      <mesh position={[0, h, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat}><ringGeometry args={[r - WALL_T, r, 48]} /></mesh>
      {edge && <mesh position={[0, h / 2, 0]}><cylinderGeometry args={[r + 0.2, r + 0.2, h + 0.3, 48]} /><meshBasicMaterial visible={false} /><Edges color={edge} threshold={30} lineWidth={2} /></mesh>}
    </>
  );
}

function Building({ w, h, d, mat, edge, windows }: { w: number; h: number; d: number; mat: THREE.Material; edge: string | null; windows?: boolean }) {
  return (
    <>
      <mesh position={[0, h / 2, 0]} material={mat} castShadow receiveShadow><boxGeometry args={[w, h, d]} />{edge && <Edges color={edge} lineWidth={2} />}</mesh>
      <mesh position={[0, h + 0.2, 0]} castShadow><boxGeometry args={[w + 0.9, 0.4, d + 0.9]} /><meshStandardMaterial color="#a9b3b8" roughness={0.9} /></mesh>
      {windows && <mesh position={[0, h * 0.58, d / 2 + 0.03]}><planeGeometry args={[w * 0.82, h * 0.26]} /><meshStandardMaterial color="#5d6f79" roughness={0.3} /></mesh>}
    </>
  );
}

export function Unit({ unit, layout, ctx, selected, hovered, onHover, onSelect }: UnitProps) {
  const [w, h, d] = unit.size;
  const { type } = unit;
  const r = w / 2;
  const round = unit.shape === 'cylinder';
  const isTank = TANKS.has(type);
  const waterY = h * 0.84;
  const water = useRef<THREE.MeshStandardMaterial>(null);
  const tmp = useMemo(() => new THREE.Color(), []);
  const wall = useMemo(() => new THREE.MeshStandardMaterial({ color: type === 'pump' ? '#5b7482' : type === 'chem_tank' ? '#e6e0cc' : CONCRETE, roughness: 0.9, side: type === 'clarifier' ? THREE.DoubleSide : THREE.FrontSide }), [type]);
  const base = useMemo(() => wall.color.clone(), [wall]);
  const alarmColor = useMemo(() => new THREE.Color('#d9786f'), []);
  const edge = selected ? C.accent : hovered ? '#7fa9c2' : null;

  useFrame(() => {
    const vars = ctx.getVars();
    if (water.current) {
      const v = unitColorValue(vars, unit, ctx.colorMode);
      water.current.color.copy(v === null ? NEUTRAL_WATER : (ctx.colorMode === 'nh4' ? nh4Color : doColor)(v, tmp));
    }
    // 放流超標：池壁轉紅（不閃爍，避免長時間干擾判讀）
    if (type === 'effluent') wall.color.copy(violations(vars, ctx.limits).length ? alarmColor : base);
  });

  const pointer = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(unit.id); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { onHover(null); document.body.style.cursor = ''; },
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect?.(unit.id); },
  };

  let body: React.ReactNode;
  if (type === 'clarifier' && round) body = <Clarifier unit={unit} ctx={ctx} wall={wall} />;
  else if (type === 'pump') {
    const pr = r * 1.1;
    body = (
      <>
        <mesh position={[0, 0.2, 0]} receiveShadow castShadow><boxGeometry args={[w * 2, 0.4, w * 1.5]} /><meshStandardMaterial color={CONCRETE} roughness={0.9} /></mesh>
        <mesh position={[0, pr + 0.4, 0]} rotation={[0, 0, Math.PI / 2]} material={wall} castShadow><cylinderGeometry args={[pr, pr, w * 1.4, 24]} />{edge && <Edges color={edge} threshold={30} lineWidth={2} />}</mesh>
        <group position={[w * 0.7 + 0.15, pr + 0.4, 0]}><Rotor unit={unit} ctx={ctx} layout={layout} axis="x" radius={pr * 0.85} /></group>
      </>
    );
  } else if (type === 'blower') {
    body = (
      <>
        <Building w={w} h={h} d={d} mat={wall} edge={edge} />
        {[-w / 4, w / 4].map((x) => (
          <group key={x} position={[x, h + 0.45, 0]}>
            <mesh><cylinderGeometry args={[d * 0.34, d * 0.34, 0.3, 32]} /><meshStandardMaterial color="#5d6f79" roughness={0.7} /></mesh>
            <group position={[0, 0.25, 0]}><Rotor unit={unit} ctx={ctx} layout={layout} radius={d * 0.3} /></group>
          </group>
        ))}
      </>
    );
  } else if (isTank || (type === 'clarifier' && !round)) {
    const surface = <meshStandardMaterial ref={water} color={NEUTRAL_WATER} roughness={0.35} />;
    body = round ? (
      <>
        <RoundWalls r={r} h={h} mat={wall} edge={edge} />
        <mesh position={[0, waterY, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[r - WALL_T, 48]} />{surface}</mesh>
        {h < 9 && <Mixer height={h} radius={r} />}
      </>
    ) : (
      <>
        <BoxWalls w={w} h={h} d={d} mat={wall} edge={edge} />
        <mesh position={[0, waterY, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[w - WALL_T * 2, d - WALL_T * 2]} />{surface}</mesh>
        {type === 'anoxic_tank' && <Mixer height={h} radius={d / 2} />}
      </>
    );
  } else if (round) {
    body = (
      <>
        <mesh position={[0, h / 2, 0]} material={wall} castShadow><cylinderGeometry args={[r, r, h, 40]} />{edge && <Edges color={edge} threshold={30} lineWidth={2} />}</mesh>
        <mesh position={[0, h, 0]} scale={[1, 0.35, 1]} material={wall}><sphereGeometry args={[r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      </>
    );
  } else body = <Building w={w} h={h} d={d} mat={wall} edge={edge} windows={type === 'control_room'} />;

  return (
    <group position={unit.position} {...pointer}>
      {body}
      {type === 'aerobic_tank' && <Bubbles unit={unit} ctx={ctx} waterY={waterY} />}
    </group>
  );
}
