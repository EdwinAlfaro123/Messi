import * as THREE from 'three';

export interface WoodTextures {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
}

// Generador pseudoaleatorio determinista (mulberry32).
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ruido de valores periodico (se repite sin costuras en u,v de 0 a 1).
function makeNoise(nx: number, ny: number, rand: () => number) {
  const g = new Float32Array(nx * ny);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (u: number, v: number) => {
    const x = (((u % 1) + 1) % 1) * nx;
    const y = (((v % 1) + 1) % 1) * ny;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const x1 = (x0 + 1) % nx;
    const y1 = (y0 + 1) % ny;
    const a = g[y0 * nx + x0];
    const b = g[y0 * nx + x1];
    const c = g[y1 * nx + x0];
    const d = g[y1 * nx + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

const STOPS: [number, number, number][] = [
  [0x40, 0x23, 0x11],
  [0x58, 0x32, 0x19],
  [0x70, 0x43, 0x23],
  [0x8a, 0x56, 0x2f],
];

function ramp(t: number): [number, number, number] {
  const k = Math.min(0.9999, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.floor(k);
  const f = k - i;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/**
 * Nogal procedural. La veta corre a lo largo del eje U de la textura.
 * Devuelve mapa de color (sRGB), bump y roughness derivados.
 */
export function createWoodTextures(size = 1024): WoodTextures {
  const rand = rng(1913);
  const W = size;
  const H = size;
  const warp = makeNoise(2, 5, rand);
  const warp2 = makeNoise(5, 11, rand);
  const streak1 = makeNoise(6, 420, rand);
  const streak2 = makeNoise(24, 900, rand);
  const mineral = makeNoise(3, 90, rand);

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const r =
        v * 46 + (warp(u, v) - 0.5) * 2.2 + (warp2(u, v) - 0.5) * 0.8 + 0.3 * Math.sin(2 * Math.PI * (u + v * 0.5));
      const f = r - Math.floor(r);
      // madera temprana clara, tardia oscura y estrecha
      let ring = f < 0.78 ? f / 0.78 : (1 - f) / 0.22;
      ring = ring * ring * (3 - 2 * ring);
      const s = streak1(u, v) * 0.6 + streak2(u, v) * 0.4;
      let t = 0.5 + (ring - 0.5) * 0.3 + (s - 0.5) * 0.6;
      const m = mineral(u, v);
      if (m > 0.62) t -= (m - 0.62) * 0.9;
      const c = ramp(t);
      const o = (y * W + x) * 4;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // poros: trazos cortos y oscuros siguiendo la veta
  for (let i = 0; i < 5200; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 2 + rand() * 8;
    ctx.fillStyle = `rgba(40,20,8,${0.12 + rand() * 0.2})`;
    ctx.fillRect(x, y, len, 1);
    if (x + len > W) ctx.fillRect(x - W, y, len, 1);
  }
  // lineas finas de veta, mas claras
  for (let i = 0; i < 900; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 30 + rand() * 160;
    ctx.fillStyle = `rgba(120,78,46,${0.05 + rand() * 0.08})`;
    ctx.fillRect(x, y, len, 1);
    if (x + len > W) ctx.fillRect(x - W, y, len, 1);
  }

  const src = ctx.getImageData(0, 0, W, H).data;
  const bumpCv = document.createElement('canvas');
  const roughCv = document.createElement('canvas');
  bumpCv.width = roughCv.width = W;
  bumpCv.height = roughCv.height = H;
  const bctx = bumpCv.getContext('2d')!;
  const rctx = roughCv.getContext('2d')!;
  const bi = bctx.createImageData(W, H);
  const ri = rctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const lum = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.5 + src[i * 4 + 2] * 0.2) / 160;
    const b = Math.min(255, Math.max(0, lum * 150));
    const r = Math.min(255, Math.max(0, 255 - lum * 40));
    bi.data[i * 4] = bi.data[i * 4 + 1] = bi.data[i * 4 + 2] = b;
    bi.data[i * 4 + 3] = 255;
    ri.data[i * 4] = ri.data[i * 4 + 1] = ri.data[i * 4 + 2] = r;
    ri.data[i * 4 + 3] = 255;
  }
  bctx.putImageData(bi, 0, 0);
  rctx.putImageData(ri, 0, 0);

  const setup = (cnv: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(cnv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: setup(cv, true), bump: setup(bumpCv, false), rough: setup(roughCv, false) };
}
