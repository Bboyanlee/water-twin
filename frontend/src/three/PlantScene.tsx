import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import type { Layout, Limits, Tag, VarDict } from '../api/types';
import type { FlowNormalizer } from '../lib/vars';
import { COMPACT_H, LabelLayer, LabelSolver } from './Labels';
import { Pipes } from './Pipes';
import { bounds, exaggerate, V_SCALE, type CameraLink, type ColorMode, type SceneCtx } from './scene';
import { Unit } from './Units';

interface Props {
  layout: Layout;
  tags: Tag[];
  getVars: () => VarDict;
  normalizer: FlowNormalizer;
  limits: Limits;
  colorMode?: ColorMode;
  showLabels?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** 改變數值即重設視角 */
  resetKey?: number;
  /** 兩個場景同步視角用 */
  link?: CameraLink;
  /** 標籤不得高於此距離（避開上方工具列） */
  topInset?: number;
}

const VIEW_DIR = new THREE.Vector3(0.2, 0.62, 0.8).normalize();

/** 依畫布長寬比自動取景，讓整個廠區連同標籤入鏡 */
function FitCamera({ cx, cz, sx, sz, resetKey, topInset }: { cx: number; cz: number; sx: number; sz: number; resetKey: number; topInset: number }) {
  const { camera, size, controls } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.aspect = size.width / Math.max(size.height, 1);
    cam.updateProjectionMatrix();
    const corners: THREE.Vector3[] = [];
    for (const x of [cx - sx / 2, cx + sx / 2]) for (const z of [cz - sz / 2, cz + sz / 2]) for (const y of [0, 5 * V_SCALE]) corners.push(new THREE.Vector3(x, y, z));
    const target = new THREE.Vector3(cx, 0, cz);
    const place = (d: number) => { cam.position.copy(target).addScaledVector(VIEW_DIR, d); cam.lookAt(target); cam.updateMatrixWorld(); };
    // 上方留給工具列與標籤
    const topMax = 1 - (2 * (topInset + (size.height < COMPACT_H ? 46 : 72))) / Math.max(size.height, 1);
    const span = () => corners.reduce((m, p) => { const q = p.clone().project(cam); return { x: Math.max(m.x, Math.abs(q.x)), lo: Math.min(m.lo, q.y), hi: Math.max(m.hi, q.y) }; }, { x: 0, lo: 9, hi: -9 });
    let lo = 20, hi = 1500;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      place(mid);
      const s = span();
      if (s.x < 0.95 && s.hi - s.lo < Math.max(topMax + 0.88, 0.5)) hi = mid; else lo = mid;
    }
    place(hi);
    // 垂直置中於可用範圍
    const s = span();
    const shift = ((topMax - 0.88) / 2 - (s.hi + s.lo) / 2) * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * hi;
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(-shift);
    cam.position.add(up); target.add(up);
    cam.far = hi * 5;
    cam.updateProjectionMatrix();
    const c = controls as unknown as OrbitControlsImpl | null;
    if (c?.target) { c.target.copy(target); c.update(); } else cam.lookAt(target);
  }, [camera, size.width, size.height, controls, cx, cz, sx, sz, resetKey, topInset]);
  return null;
}

/** 光源固定，陰影只需在開頭算幾次 */
function StaticShadows() {
  const n = useRef(0);
  useFrame(({ gl }) => { if (n.current < 12) { n.current += 1; gl.shadowMap.autoUpdate = true; } else gl.shadowMap.autoUpdate = false; });
  return null;
}

function LinkCamera({ link }: { link: CameraLink }) {
  const { camera, controls } = useThree();
  const id = useMemo(() => Symbol('scene'), []);
  const seen = useRef(0);
  useEffect(() => {
    const c = controls as unknown as OrbitControlsImpl | null;
    if (!c) return;
    // 最後被操作的場景為主；放開滑鼠後的慣性滑動也會同步
    const start = () => { link.from = id; };
    const change = () => { if (link.from === id) { link.version += 1; link.position = camera.position.toArray(); link.target = c.target.toArray() as [number, number, number]; } };
    c.addEventListener('start', start); c.addEventListener('change', change);
    return () => { c.removeEventListener('start', start); c.removeEventListener('change', change); };
  }, [camera, controls, id, link]);
  useFrame(() => {
    const c = controls as unknown as OrbitControlsImpl | null;
    if (!c || link.version === seen.current) return;
    seen.current = link.version;
    if (link.from === id) return;
    camera.position.fromArray(link.position);
    c.target.fromArray(link.target);
    c.update();
  });
  return null;
}

function PlantScene({ layout, tags, getVars, normalizer, limits, colorMode = 'do', showLabels = true, selectedId = null, onSelect, resetKey = 0, link, topInset = 8 }: Props) {
  const L = useMemo(() => exaggerate(layout), [layout]);
  const b = useMemo(() => bounds(L), [L]);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const ctx: SceneCtx = useMemo(() => ({ getVars, normalizer, limits, colorMode }), [getVars, normalizer, limits, colorMode]);
  const select = useCallback((id: string) => onSelect?.(id), [onSelect]);
  const R = Math.max(b.sx, b.sz) * 0.62;

  return (
    <div className={`scene ${showLabels ? '' : 'no-labels'}`}>
      <Canvas
        key={L.plant_id}
        flat
        shadows="soft"
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ position: [b.cx, 200, b.cz + 200], fov: 26, near: 1, far: 3000 }}
        onPointerMissed={() => onSelect?.(null)}
      >
        <ambientLight intensity={1.35} />
        <hemisphereLight args={['#ffffff', '#c9d0d3', 0.7]} />
        <directionalLight
          position={[b.cx - R * 0.55, R * 1.1, b.cz + R * 0.5]}
          intensity={1.7}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-R} shadow-camera-right={R} shadow-camera-top={R} shadow-camera-bottom={-R}
          shadow-camera-near={1} shadow-camera-far={R * 4}
          shadow-bias={-0.0006} shadow-normalBias={0.25}
        />
        <mesh position={[b.cx, -0.05, b.cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[b.sx + 22, b.sz + 22]} />
          <meshStandardMaterial color="#c3cacc" roughness={1} />
        </mesh>
        <Pipes layout={L} ctx={ctx} />
        {L.units.map((u) => (
          <Unit key={u.id} unit={u} layout={L} ctx={ctx} selected={selectedId === u.id} hovered={hoverId === u.id} onHover={setHoverId} onSelect={onSelect ? select : undefined} />
        ))}
        <StaticShadows />
        <OrbitControls makeDefault enableDamping dampingFactor={0.12} rotateSpeed={0.5} maxPolarAngle={Math.PI / 2.1} minDistance={25} maxDistance={900} />
        <FitCamera cx={b.cx} cz={b.cz} sx={b.sx} sz={b.sz} resetKey={resetKey} topInset={topInset} />
        {link && <LinkCamera link={link} />}
        <LabelSolver layout={L} tags={tags} ctx={ctx} layerRef={layerRef} focusId={hoverId ?? selectedId} topInset={topInset} />
      </Canvas>
      <LabelLayer layout={L} layerRef={layerRef} onSelect={onSelect ? select : undefined} onHover={setHoverId} />
    </div>
  );
}

/** 上層每秒更新即時值；場景自行在 useFrame 讀取，不需要跟著重繪 */
export default memo(PlantScene);
