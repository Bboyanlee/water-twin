import * as THREE from 'three';

type Stop = [number, string];

function ramp(stops: Stop[]) {
  const cs = stops.map(([v, c]) => [v, new THREE.Color(c)] as const);
  return (v: number, out: THREE.Color) => {
    if (v <= cs[0][0]) return out.copy(cs[0][1]);
    for (let i = 1; i < cs.length; i++) {
      if (v <= cs[i][0]) {
        const a = (v - cs[i - 1][0]) / (cs[i][0] - cs[i - 1][0]);
        return out.copy(cs[i - 1][1]).lerp(cs[i][1], a);
      }
    }
    return out.copy(cs[cs.length - 1][1]);
  };
}

/** 溶氧：不足偏紅褐，達 2 mg/L 為正常水色 */
export const DO_STOPS: Stop[] = [[0, '#b24a3c'], [0.5, '#c9764b'], [1.0, '#d9ae62'], [1.5, '#93b9a4'], [2.0, '#4a98a8']];
/** 氨氮：低為正常水色，高偏紅褐 */
export const NH4_STOPS: Stop[] = [[0, '#4a98a8'], [1, '#7fb2a6'], [2.5, '#d9c274'], [4, '#cf8a4a'], [7, '#b24a3c']];

export const doColor = ramp(DO_STOPS);
export const nh4Color = ramp(NH4_STOPS);
/** 沒有對應量測值的水面 */
export const NEUTRAL_WATER = new THREE.Color('#a9bfc9');

export function stopsGradient(stops: Stop[]): string {
  const max = stops[stops.length - 1][0];
  return `linear-gradient(90deg, ${stops.map(([v, c]) => `${c} ${(v / max) * 100}%`).join(', ')})`;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let dot: THREE.Texture | null = null;
export const bubbleTexture = () => (dot ??= canvasTexture(32, 32, (g) => {
  g.beginPath(); g.arc(16, 16, 13, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
}));

let dash: THREE.Texture | null = null;
/** 管線流動貼圖：沿管長方向的白色短劃 */
export function flowTexture(): THREE.Texture {
  if (!dash) {
    dash = canvasTexture(64, 4, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 26, 4); });
    dash.wrapS = dash.wrapT = THREE.RepeatWrapping;
  }
  return dash;
}
