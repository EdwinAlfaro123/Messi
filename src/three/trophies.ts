import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type TrophyKind = 'mundial' | 'champions' | 'balon' | 'bota';
type Detail = 'shelf' | 'viewer';
type MatKey = 'gold' | 'oldGold' | 'silver' | 'malachite' | 'stone' | 'dark';

export interface TrophyMaterials {
  all: THREE.MeshStandardMaterial[];
  gold: THREE.MeshStandardMaterial;
  oldGold: THREE.MeshStandardMaterial;
  silver: THREE.MeshStandardMaterial;
  malachite: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
}

export function createTrophyMaterials(env: THREE.Texture): TrophyMaterials {
  const make = (p: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ ...p, envMap: env });
  const gold = make({ color: 0xf0b13c, metalness: 1, roughness: 0.24 });
  const oldGold = make({ color: 0xc99a40, metalness: 0.85, roughness: 0.5, flatShading: true });
  const silver = make({ color: 0xcfd1d6, metalness: 1, roughness: 0.22 });
  const malachite = make({ color: 0x0f5b3a, metalness: 0.1, roughness: 0.3 });
  const stone = make({ color: 0x12100f, metalness: 0, roughness: 0.35 });
  const dark = make({ color: 0x15110e, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide });
  return { all: [gold, oldGold, silver, malachite, stone, dark], gold, oldGold, silver, malachite, stone, dark };
}

/* ------------------------------------------------------------------ utilidades */

const TAU = Math.PI * 2;
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sstep = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b);
const clamp = THREE.MathUtils.clamp;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = THREE.MathUtils.lerp;
  const c = (a: number, b: number, d: number) => hash3(ix + a, iy + b, iz + d);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
    w
  );
}

function fbm(x: number, y: number, z: number, oct = 3) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f, z * f);
    n += a;
    a *= 0.5;
    f *= 2.07;
  }
  return s / n;
}

/** Interpolación Catmull-Rom 1D sobre pares [x, y] ordenados. */
function curve1(keys: [number, number][], x: number) {
  const n = keys.length;
  if (x <= keys[0][0]) return keys[0][1];
  if (x >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0;
  while (x > keys[i + 1][0]) i++;
  const [x0, y0] = keys[i];
  const [x1, y1] = keys[i + 1];
  const h = x1 - x0;
  const t = (x - x0) / h;
  const m0 = (i > 0 ? (y1 - keys[i - 1][1]) / (x1 - keys[i - 1][0]) : (y1 - y0) / h) * h;
  const m1 = (i < n - 2 ? (keys[i + 2][1] - y0) / (keys[i + 2][0] - x0) : (y1 - y0) / h) * h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
}

const spow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p);

interface GridOpts {
  wrapV?: boolean;
  wrapU?: boolean;
  ctr?: (i: number) => THREE.Vector3;
  inward?: boolean;
  skip?: (i: number, j: number) => boolean;
}

/** Malla paramétrica indexada; orienta las normales hacia fuera (o dentro) respecto a ctr(i). */
function grid(
  nu: number,
  nv: number,
  pos: (i: number, j: number, out: THREE.Vector3) => void,
  o: GridOpts = {}
) {
  const rows = o.wrapU ? nu : nu + 1;
  const cols = o.wrapV ? nv : nv + 1;
  const P = new Float32Array(rows * cols * 3);
  const UV = new Float32Array(rows * cols * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      pos(i, j, v);
      const k = i * cols + j;
      P[k * 3] = v.x; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z;
      UV[k * 2] = j / nv; UV[k * 2 + 1] = i / nu;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < nu; i++) {
    const i2 = (i + 1) % rows;
    for (let j = 0; j < nv; j++) {
      if (o.skip && o.skip(i, j)) continue;
      const j2 = o.wrapV ? (j + 1) % nv : j + 1;
      const a = i * cols + j, b = i2 * cols + j, c = i * cols + j2, d = i2 * cols + j2;
      idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (o.ctr) {
    const N = g.getAttribute('normal');
    let s = 0;
    for (let i = 0; i < rows; i++) {
      const c = o.ctr(i);
      for (let j = 0; j < cols; j++) {
        const k = i * cols + j;
        s += N.getX(k) * (P[k * 3] - c.x) + N.getY(k) * (P[k * 3 + 1] - c.y) + N.getZ(k) * (P[k * 3 + 2] - c.z);
      }
    }
    if ((s > 0) === !!o.inward) flipWinding(g);
  }
  return g;
}

function flipWinding(g: THREE.BufferGeometry) {
  const ix = g.getIndex()!;
  for (let i = 0; i < ix.count; i += 3) {
    const b = ix.getX(i + 1);
    ix.setX(i + 1, ix.getX(i + 2));
    ix.setX(i + 2, b);
  }
  ix.needsUpdate = true;
  g.computeVertexNormals();
}

function mirrorX(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i));
  flipWinding(g);
  return g;
}

/** Barrido de una elipse a lo largo de una curva. `fixed` fija el eje ancho de la elipse. */
function sweep(
  curve: THREE.Curve<THREE.Vector3>,
  nu: number,
  nr: number,
  fn: (s: number) => [number, number],
  opt: { fixed?: THREE.Vector3; closed?: boolean } = {}
) {
  const closed = !!opt.closed;
  const rows = closed ? nu : nu + 1;
  const frames = opt.fixed ? null : curve.computeFrenetFrames(nu, closed);
  const P: THREE.Vector3[] = [], A: THREE.Vector3[] = [], B: THREE.Vector3[] = [], R: [number, number][] = [];
  for (let i = 0; i < rows; i++) {
    const s = i / nu;
    const p = curve.getPointAt(s);
    const t = curve.getTangentAt(s);
    let a: THREE.Vector3, b: THREE.Vector3;
    if (opt.fixed) {
      a = opt.fixed.clone().addScaledVector(t, -opt.fixed.dot(t)).normalize();
      b = new THREE.Vector3().crossVectors(t, a).normalize();
    } else {
      a = frames!.normals[i].clone();
      b = frames!.binormals[i].clone();
    }
    P.push(p); A.push(a); B.push(b); R.push(fn(s));
  }
  return grid(
    nu,
    nr,
    (i, j, out) => {
      const ang = (j / nr) * TAU;
      out.copy(P[i])
        .addScaledVector(A[i], Math.cos(ang) * R[i][0])
        .addScaledVector(B[i], Math.sin(ang) * R[i][1]);
    },
    { wrapV: true, wrapU: closed, ctr: (i) => P[i] }
  );
}

const capEnds = (s: number, e = 0.06) => Math.sqrt(clamp(Math.min(s / e, (1 - s) / e, 1), 0, 1));

function lathe(pts: [number, number][], seg: number) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

function splinePts(pts: [number, number][], per: number) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V3(x, y, 0)), false, 'centripetal');
  return c.getPoints((pts.length - 1) * per).map((p) => [p.x, p.y] as [number, number]);
}

/** Deja posición, normal y uv indexados, listo para mergeGeometries. */
function clean(g: THREE.BufferGeometry) {
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').array), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.getAttribute('normal').array), 3));
  const n = g.getAttribute('position').count;
  const uv = g.getAttribute('uv');
  out.setAttribute('uv', new THREE.BufferAttribute(uv ? new Float32Array(uv.array) : new Float32Array(n * 2), 2));
  if (g.index) out.setIndex(Array.from(g.index.array));
  else out.setIndex(Array.from({ length: n }, (_, i) => i));
  return out;
}

interface Part { geo: THREE.BufferGeometry; mat: MatKey }

function fuse(items: Part[]): Part[] {
  const by = new Map<MatKey, THREE.BufferGeometry[]>();
  for (const it of items) {
    const c = clean(it.geo);
    it.geo.dispose();
    if (!by.has(it.mat)) by.set(it.mat, []);
    by.get(it.mat)!.push(c);
  }
  const out: Part[] = [];
  for (const [mat, list] of by) {
    const merged = mergeGeometries(list, false)!;
    list.forEach((g) => g.dispose());
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    out.push({ geo: merged, mat });
  }
  return out;
}

const place = (g: THREE.BufferGeometry, m: THREE.Matrix4) => g.applyMatrix4(m);

/* ------------------------------------------------------------------ balón de oro */

function buildBalon(d: Detail): Part[] {
  const items: Part[] = [];
  const R = 0.215;
  const detail = d === 'shelf' ? 26 : 62;
  const w = d === 'shelf' ? 0.02 : 0.012; // semiancho del surco en unidades de "valor"

  // centros de pentágonos (vértices) y hexágonos (caras) del icosaedro
  const base = new THREE.IcosahedronGeometry(1, 0);
  const bp = base.getAttribute('position');
  const hexC: THREE.Vector3[] = [];
  for (let i = 0; i < bp.count; i += 3) {
    const c = new THREE.Vector3();
    for (let k = 0; k < 3; k++) c.add(V3(bp.getX(i + k), bp.getY(i + k), bp.getZ(i + k)));
    hexC.push(c.normalize());
  }
  const pentC: THREE.Vector3[] = [];
  for (let i = 0; i < bp.count; i++) {
    const v = V3(bp.getX(i), bp.getY(i), bp.getZ(i)).normalize();
    if (!pentC.some((q) => q.distanceTo(v) < 1e-4)) pentC.push(v);
  }
  base.dispose();

  let ico: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  ico = mergeVertices(ico, 1e-5);
  const p = ico.getAttribute('position');
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    let b1 = -9, b2 = -9, pent = false;
    for (const c of pentC) {
      const v = n.dot(c) / 2.327;
      if (v > b1) { b2 = b1; b1 = v; pent = true; } else if (v > b2) b2 = v;
    }
    for (const c of hexC) {
      const v = n.dot(c) / 2.267;
      if (v > b1) { b2 = b1; b1 = v; pent = false; } else if (v > b2) b2 = v;
    }
    const dist = b1 - b2;
    const groove = 1 - sstep(dist, 0, w);
    const panel = sstep(dist, 0, w * 5);
    const r = R * (1 - 0.022 * groove + 0.007 * panel - (pent ? 0.004 : 0));
    p.setXYZ(i, n.x * r, n.y * r, n.z * r);
  }
  ico.computeVertexNormals();
  // un pentágono mirando algo hacia delante y arriba
  place(ico, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.55, 0.3, 0.1)));
  place(ico, new THREE.Matrix4().makeTranslation(0, 0.425, 0));
  items.push({ geo: ico, mat: 'gold' });

  // roca de pirita: base baja facetada + racimos de cubos incrustados
  const rock = new THREE.IcosahedronGeometry(1, d === 'shelf' ? 1 : 2);
  const rp = rock.getAttribute('position');
  const q = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    q.fromBufferAttribute(rp, i).normalize();
    const s = 0.85 + 0.35 * (fbm(q.x * 2.2 + 3, q.y * 2.2, q.z * 2.2 - 2, 2) - 0.35);
    const wide = 1 + 0.14 * (1 - Math.max(q.y, 0));
    rp.setXYZ(i, q.x * 0.21 * s * wide, Math.pow(Math.max(q.y, 0), 0.9) * 0.235 * s, q.z * 0.19 * s * wide);
  }
  rock.computeVertexNormals();
  items.push({ geo: rock, mat: 'oldGold' });

  const rnd = mulberry32(11);
  const centers = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU + rnd() * 0.5, r: 0.07 + rnd() * 0.11 }));
  const ballC = V3(0, 0.425, 0);
  let made = 0;
  for (let tries = 0; tries < 400 && made < 38; tries++) {
    const c = centers[Math.floor(rnd() * centers.length)];
    const ang = c.a + (rnd() - 0.5) * 0.9;
    const rho = clamp(c.r + (rnd() - 0.5) * 0.09, 0.03, 0.21);
    const size = 0.03 + 0.07 * Math.pow(rnd(), 1.7) * (0.6 + rho * 3);
    const surf = 0.25 * Math.sqrt(Math.max(0, 1 - Math.pow(rho / 0.23, 2)));
    const y = surf * (0.4 + 0.65 * rnd()) + size * 0.1;
    const pos = V3(Math.cos(ang) * rho, y, Math.sin(ang) * rho);
    if (pos.distanceTo(ballC) < 0.215 + size * 0.5) continue;
    const m = new THREE.Matrix4().compose(
      pos,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 1.1, rnd() * TAU, rnd() * 1.1)),
      V3(1, 1, 1)
    );
    items.push({ geo: place(new THREE.BoxGeometry(size, size, size), m), mat: 'oldGold' });
    made++;
  }
  // centrado en x, z
  const bb = new THREE.Box3();
  items.forEach((it) => { it.geo.computeBoundingBox(); bb.union(it.geo.boundingBox!); });
  const bc = bb.getCenter(new THREE.Vector3());
  items.forEach((it) => it.geo.translate(-bc.x, 0, -bc.z));
  return fuse(items);
}

/* ------------------------------------------------------------------ champions (orejona) */

function buildChampions(d: Detail): Part[] {
  const items: Part[] = [];
  const seg = d === 'shelf' ? 64 : 112;
  const per = d === 'shelf' ? 4 : 7;
  const add = (g: THREE.BufferGeometry) => items.push({ geo: g, mat: 'silver' });
  const body: THREE.BufferGeometry[] = [];
  const addB = (g: THREE.BufferGeometry) => body.push(g);

  // pie escalonado
  addB(lathe([[0, 0], [0.14, 0]], seg));
  addB(lathe([[0.14, 0], [0.14, 0.013], [0.1375, 0.0175], [0.133, 0.02]], seg));
  addB(lathe([[0.133, 0.02], [0.115, 0.02]], seg));
  addB(lathe([[0.115, 0.02], [0.115, 0.052], [0.1125, 0.0565], [0.108, 0.058]], seg));
  addB(lathe([[0.108, 0.058], [0.092, 0.058]], seg));

  // ánfora esbelta, cuello corto y ancho, labio poco abierto, boca hueca
  const outer: [number, number][] = [
    [0.092, 0.058], [0.078, 0.07], [0.062, 0.095], [0.05, 0.13], [0.046, 0.18], [0.052, 0.25],
    [0.068, 0.33], [0.09, 0.42], [0.112, 0.51], [0.13, 0.58], [0.14, 0.64], [0.14, 0.69],
    [0.134, 0.722], [0.132, 0.748], [0.14, 0.772], [0.152, 0.792], [0.158, 0.805],
    [0.1585, 0.812], [0.1535, 0.8195], [0.1465, 0.8185], [0.1445, 0.808],
    [0.138, 0.785], [0.124, 0.752], [0.118, 0.72], [0.112, 0.69], [0.104, 0.655], [0.097, 0.625], [0.09, 0.605],
  ];
  const prof = splinePts(outer, per);
  addB(lathe(prof, seg));
  addB(lathe([[0.09, 0.605], [0, 0.6]], seg));

  const rAt = (y: number) => {
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      if (y0 <= y && y1 > y) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
    return 0.1;
  };
  for (const y of [0.4, 0.432]) {
    const t = new THREE.TorusGeometry(rAt(y) + 0.0005, 0.0055, d === 'shelf' ? 8 : 12, seg * 2);
    t.rotateX(Math.PI / 2);
    t.translate(0, y, 0);
    addB(t);
  }
  // el cuerpo baja para que el borde del labio quede en 0.765 y las asas lleguen a 0.80
  const sq = new THREE.Matrix4().makeScale(1, 0.9333, 1);
  body.forEach((g) => add(g.applyMatrix4(sq)));

  // asas enormes: nacen en el borde del labio, suben por encima y salen hasta x=±0.285
  const hp: [number, number][] = [
    [0.146, 0.752], [0.185, 0.776], [0.235, 0.755], [0.262, 0.69], [0.264, 0.62],
    [0.252, 0.52], [0.22, 0.4], [0.165, 0.32], [0.108, 0.285], [0.055, 0.28],
  ];
  const hc = new THREE.CatmullRomCurve3(hp.map(([x, y]) => V3(x, y, 0)), false, 'centripetal');
  const handle = sweep(
    hc, d === 'shelf' ? 60 : 160, d === 'shelf' ? 14 : 28,
    (s) => {
      const b = Math.pow(Math.sin(Math.PI * s), 0.5);
      return [0.0165 + 0.002 * b, 0.0185 * (0.8 + 0.2 * b)]; // casi redondo (~0.037 x 0.034) para reflejar claros y oscuros
    },
    { fixed: V3(0, 0, 1) }
  );
  add(handle);
  add(mirrorX(handle.clone()));
  return fuse(items);
}

/* ------------------------------------------------------------------ mundial */

function buildMundial(d: Detail): Part[] {
  const items: Part[] = [];
  const seg = d === 'shelf' ? 56 : 128;
  const gold = (g: THREE.BufferGeometry) => items.push({ geo: g, mat: 'gold' });
  const mal = (g: THREE.BufferGeometry) => items.push({ geo: g, mat: 'malachite' });

  // base: disco de oro con dos bandas de malaquita
  gold(lathe([[0, 0], [0.168, 0]], seg));
  gold(lathe([[0.17, 0], [0.17, 0.016], [0.1665, 0.0195], [0.16, 0.02]], seg));
  mal(lathe([[0.15, 0.02], [0.16, 0.024], [0.1625, 0.037], [0.16, 0.052], [0.15, 0.055]], seg));
  gold(lathe([[0.14, 0.055], [0.162, 0.0555], [0.1675, 0.0625], [0.162, 0.0695], [0.14, 0.07]], seg));
  mal(lathe([[0.14, 0.07], [0.148, 0.074], [0.1505, 0.088], [0.148, 0.101], [0.14, 0.105]], seg));
  gold(lathe([[0.14, 0.105], [0.152, 0.106], [0.153, 0.112], [0.145, 0.121], [0.126, 0.134], [0.119, 0.146]], seg));

  // cuerpo paramétrico r(y, θ)
  const Y0 = 0.12, YT = 0.64, Y1 = 0.7, TW = Math.PI * 1.1;
  const BK: [number, number][] = [[0, 0.115], [0.2, 0.09], [0.45, 0.062], [0.75, 0.066], [1, 0.07]];
  const AK: [number, number][] = [[0, 0.01], [0.35, 0.022], [0.7, 0.045], [1, 0.052]];
  const phi = (y: number) => -TW * (1 - clamp((y - Y0) / (YT - Y0), 0, 1));
  const bodyR = (y: number, th: number) => {
    const t = clamp((y - Y0) / (YT - Y0), 0, 1);
    const a = th - phi(y);
    const lobe = Math.pow(0.5 + 0.5 * Math.cos(2 * a), 1.5);
    const amp = curve1(AK, t);
    const shoulder = 1 - sstep(y, 0.56, 0.665);
    let r = curve1(BK, t) + amp * lobe * (0.25 + 0.75 * shoulder);
    r += 0.12 * amp * Math.cos(4 * a - 5 * t + 1.2); // pliegues secundarios
    r += 0.006 * Math.sin(6 * a + 9 * t) * t;
    r += (0.0016 * Math.sin(11 * a + 16 * t) + 0.0012 * Math.cos(17 * a - 11 * t)) * (0.3 + t);
    if (y > YT) r *= Math.sqrt(Math.max(0, 1 - Math.pow((y - YT) / (Y1 - YT), 2)));
    return r;
  };
  const nu = d === 'shelf' ? 72 : 200;
  const nv = d === 'shelf' ? 56 : 144;
  gold(
    grid(
      nu, nv,
      (i, j, out) => {
        const y = Y0 + ((Y1 - Y0) * i) / nu;
        const th = (j / nv) * TAU;
        const r = bodyR(y, th);
        out.set(Math.cos(th) * r, y, Math.sin(th) * r);
      },
      { wrapV: true, ctr: (i) => V3(0, Y0 + ((Y1 - Y0) * i) / nu, 0) }
    )
  );

  // globo con continentes
  const Cy = 0.77, Rg = 0.1455;
  let globe: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, d === 'shelf' ? 13 : 28);
  globe.deleteAttribute('normal');
  globe.deleteAttribute('uv');
  globe = mergeVertices(globe, 1e-5);
  const gp = globe.getAttribute('position');
  const n = new THREE.Vector3();
  for (let i = 0; i < gp.count; i++) {
    n.fromBufferAttribute(gp, i).normalize();
    const m = fbm(n.x * 1.3 + 5, n.y * 1.3 - 3, n.z * 1.3 + 1, 2);
    const r = Rg * (1 + 0.03 * sstep(m, 0.47, 0.56));
    gp.setXYZ(i, n.x * r, n.y * r + Cy, n.z * r);
  }
  globe.computeVertexNormals();
  gold(globe);

  // dos cabezas entre los brazos, bajo el globo
  for (const sgn of [1, -1]) {
    const h = new THREE.SphereGeometry(0.04, d === 'shelf' ? 16 : 32, d === 'shelf' ? 12 : 24);
    h.translate(0.095 * sgn, 0.625, 0);
    gold(h);
  }

  // cuatro brazos: nacen en los hombros y se pegan a la superficie del globo
  const Rarm = Rg + 0.004;
  const elev = [-50, -22, 8, 38, 62].map((e) => (e * Math.PI) / 180);
  const offs = [0.6, 0.62, 0.66, 0.7, 0.72];
  for (const side of [0, 1]) {
    for (const dl of [-1, 1]) {
      const base = side * Math.PI;
      const cyl = (r: number, y: number, az: number) => V3(Math.cos(az) * r, y, Math.sin(az) * r);
      const pts = [
        cyl(0.05, 0.5, phi(0.5) + base + dl * 0.3),
        cyl(0.1, 0.575, phi(0.575) + base + dl * 0.45),
      ];
      elev.forEach((e, k) => {
        const az = base + dl * offs[k];
        pts.push(V3(Rarm * Math.cos(e) * Math.cos(az), Cy + Rarm * Math.sin(e), Rarm * Math.cos(e) * Math.sin(az)));
      });
      const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      gold(
        sweep(c, d === 'shelf' ? 40 : 100, d === 'shelf' ? 10 : 20, (s) => {
          const r = 0.03 - 0.016 * Math.min(1, s * 1.25);
          const k = Math.sqrt(clamp((1 - s) / 0.03, 0, 1));
          return [r * k, r * k];
        })
      );
      // mano abierta suavizada sobre el globo
      const last = pts[pts.length - 1];
      const nrm = last.clone().sub(V3(0, Cy, 0)).normalize();
      const hand = new THREE.SphereGeometry(0.024, d === 'shelf' ? 12 : 20, d === 'shelf' ? 8 : 14);
      hand.scale(1.25, 0.45, 1.0);
      hand.applyMatrix4(
        new THREE.Matrix4().compose(
          last.clone().addScaledVector(nrm, -0.002),
          new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), nrm),
          V3(1, 1, 1)
        )
      );
      gold(hand);
    }
  }
  return fuse(items);
}

/* ------------------------------------------------------------------ bota */

const PED_H = 0.17;
const FL0 = 0.028; // cara superior de la suela (tacos de 0.018 + suela de 0.010)
const NEXP = 2.2;
const PP = 2 / NEXP;
const HS = 1.0;
const XS = -0.2, XE = -0.05, XC = -0.125, XL = 0.075; // abertura del tobillo

const WK2: [number, number][] = (
  [[-0.23, 0], [-0.215, 0.026], [-0.18, 0.037], [-0.08, 0.034], [0, 0.038], [0.08, 0.049], [0.13, 0.051], [0.18, 0.043], [0.21, 0.028], [0.23, 0]] as [number, number][]
).map(([x, w]) => [x, w * w]);
const TK: [number, number][] = [
  [-0.23, 0.06], [-0.215, 0.135], [-0.19, 0.15], [-0.12, 0.118], [-0.05, 0.15], [0, 0.128],
  [0.05, 0.098], [0.1, 0.074], [0.15, 0.058], [0.19, 0.044], [0.215, 0.028], [0.23, 0.008],
];
const bW = (x: number) => Math.sqrt(Math.max(0, curve1(WK2, x)));
const bTop = (x: number) => curve1(TK, x) * HS;
const bFL = (x: number) => FL0 + 0.012 * Math.pow(sstep(x, 0.05, 0.23), 2);
const bZc = (x: number) => 0.008 * Math.sin((Math.PI * (x + 0.23)) / 0.46);
const bXo = (x: number) => {
  if (x <= XS || x >= XE) return 0;
  const k = (x - XC) / XL;
  return Math.min(0.026, bW(x) * 0.8) * Math.sqrt(Math.max(0, 1 - k * k));
};
/** altura del arco completo y ángulo del borde de la abertura */
function bShape(x: number) {
  const w = bW(x), xo = bXo(x), C = bTop(x);
  if (xo < 1e-5 || w < 1e-5) return { w, H: C, tc: Math.PI / 2, xo: 0 };
  const ratio = xo / w;
  return {
    w,
    H: C / Math.pow(1 - Math.pow(ratio, NEXP), 1 / NEXP),
    tc: Math.acos(Math.min(1, Math.pow(ratio, 1 / PP))),
    xo,
  };
}
function bPt(x: number, t: number, out: THREE.Vector3) {
  const { w, H } = bShape(x);
  out.set(x, bFL(x) + H * Math.pow(Math.abs(Math.sin(t)), PP), w * spow(Math.cos(t), PP) + bZc(x));
  return out;
}
/** altura de la superficie del empeine en (x, z), con el arco ya cerrado */
function bSurf(x: number, z: number) {
  const { w, H } = bShape(x);
  const zz = Math.abs(z - bZc(x));
  if (zz >= w * 0.995) return bFL(x);
  return bFL(x) + H * Math.pow(1 - Math.pow(zz / w, NEXP), 1 / NEXP);
}

function buildBota(d: Detail): Part[] {
  const gold: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const sh = d === 'shelf';
  const N = sh ? 64 : 160;
  const K = sh ? 12 : 30;
  const xAt = (i: number) => -0.23 + 0.46 * (0.5 - 0.5 * Math.cos((Math.PI * i) / N));

  // corte superior (loft por secciones)
  const Nc = 2 * (K + 1);
  const upper = grid(
    N, Nc - 1,
    (i, j, out) => {
      const x = xAt(i);
      const { tc } = bShape(x);
      const t = j <= K ? (tc * j) / K : Math.PI - tc + (tc * (j - K - 1)) / K;
      bPt(x, t, out);
    },
    {
      ctr: (i) => V3(xAt(i), bFL(xAt(i)) + bTop(xAt(i)) * 0.4, bZc(xAt(i))),
      skip: (_i, j) => j === K,
    }
  );
  {
    const Nn = upper.getAttribute('normal');
    const P = upper.getAttribute('position');
    for (let i = 0; i <= N; i++) {
      const a = i * Nc + K, b = i * Nc + K + 1;
      if (Math.abs(P.getZ(a) - P.getZ(b)) < 1e-4) {
        const v = V3(Nn.getX(a) + Nn.getX(b), Nn.getY(a) + Nn.getY(b), Nn.getZ(a) + Nn.getZ(b)).normalize();
        Nn.setXYZ(a, v.x, v.y, v.z);
        Nn.setXYZ(b, v.x, v.y, v.z);
      }
    }
  }
  gold.push(upper);

  // abertura elíptica pequeña: interior oscuro hundido y borde fino
  const rimAt = (x: number) => {
    const { H, tc, w } = bShape(x);
    return { y: bFL(x) + H * Math.pow(Math.sin(tc), PP), z: w * Math.pow(Math.cos(tc), PP) };
  };
  {
    const ND = sh ? 24 : 60, M = sh ? 12 : 24;
    const xr = (i: number) => XS + 0.002 + ((XE - XS - 0.004) * i) / ND;
    dark.push(
      grid(
        ND, M,
        (i, j, out) => {
          const x = xr(i);
          const { y, z } = rimAt(x);
          const q = 1 - (2 * j) / M;
          const yin = bFL(x) + 0.03;
          out.set(x, yin + Math.max(0, y - 0.003 - yin) * Math.pow(Math.abs(q), 2.4), q * Math.max(0, z - 0.003) + bZc(x));
        },
        { ctr: (i) => V3(xr(i), -0.5, 0) }
      )
    );
    const n = sh ? 28 : 48;
    const Rr: THREE.Vector3[] = [], Ll: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const x = XS + 0.003 + ((XE - XS - 0.006) * i) / (n - 1);
      const { y, z } = rimAt(x);
      Rr.push(V3(x, y, z + bZc(x)));
      Ll.push(V3(x, y, -z + bZc(x)));
    }
    const c = new THREE.CatmullRomCurve3([...Rr, ...Ll.slice(0, -1).reverse()], true, 'centripetal');
    gold.push(sweep(c, sh ? 110 : 240, sh ? 6 : 10, () => [0.005, 0.005], { closed: true }));
  }

  // suela de 0.010 que sigue el contorno
  {
    const Ns = sh ? 64 : 160, nv = sh ? 28 : 48;
    const ws = (x: number) => (bW(x) + 0.003) * Math.sqrt(Math.min(1, (0.23 - Math.abs(x)) / 0.008));
    gold.push(
      grid(
        Ns, nv,
        (i, j, out) => {
          const x = xAt(i);
          const a = (j / nv) * TAU;
          out.set(x, bFL(x) - 0.005 + 0.005 * spow(Math.sin(a), 1 / 3), ws(x) * spow(Math.cos(a), 1 / 3) + bZc(x));
        },
        { wrapV: true, ctr: (i) => V3(xAt(i), bFL(xAt(i)) - 0.005, bZc(xAt(i))) }
      )
    );
  }

  // 10 tacos cónicos de 0.018
  const studs: [number, number][] = [
    [-0.18, 0.02], [-0.18, -0.02], [-0.13, 0.024], [-0.13, -0.024], [0.04, 0.03], [0.04, -0.03],
    [0.1, 0.032], [0.1, -0.032], [0.16, 0.026], [0.16, -0.026],
  ];
  for (const [x, z] of studs) {
    const h = bFL(x) - 0.008;
    const g = new THREE.CylinderGeometry(0.008, 0.0045, h, sh ? 12 : 20, 1);
    g.translate(x, h / 2, z + bZc(x));
    gold.push(g);
  }

  const tmpV = new THREE.Vector3();
  const thin = (pts: THREE.Vector3[], r: number, n: number, nr = sh ? 4 : 6) => {
    const c = new THREE.CatmullRomCurve3(pts);
    gold.push(sweep(c, n, nr, (s) => { const k = capEnds(s, 0.05) * r; return [k, k]; }));
  };

  // cordones: 5 barras cortas cruzadas solo sobre el empeine
  [-0.02, 0, 0.02, 0.04, 0.06].forEach((xk, idx) => {
    const dir = idx % 2 ? -1 : 1;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) {
      const q = (k / 6) * 2 - 1;
      const x = xk + dir * 0.006 * q;
      const z = bZc(x) + q * 0.0225;
      pts.push(V3(x, bSurf(x, z) + 0.0033, z));
    }
    thin(pts, 0.003, sh ? 10 : 18, sh ? 6 : 8);
  });
  // lazo pequeño
  for (const sg of [1, -1]) {
    const t = new THREE.TorusGeometry(0.0065, 0.0021, sh ? 5 : 8, sh ? 12 : 20);
    t.rotateX(Math.PI / 2);
    t.scale(1.5, 1, 1);
    t.rotateY(sg * 0.6);
    t.translate(-0.034, bSurf(-0.034, 0) + 0.006, sg * 0.01 + bZc(-0.034));
    gold.push(t);
  }

  // costuras finas (radio 0.0012) y líneas de acolchado en la puntera
  for (const sd of [1, -1]) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 14; k++) {
      const x = -0.15 + (0.3 * k) / 14;
      bPt(x, sd > 0 ? 0.34 : Math.PI - 0.34, tmpV);
      pts.push(tmpV.clone().add(V3(0, 0.0006, sd * 0.0006)));
    }
    thin(pts, 0.0012, sh ? 28 : 60);
  }
  for (const xp of [0.1, 0.155, 0.17, 0.185, 0.2]) {
    const pts: THREE.Vector3[] = [];
    const w = bW(xp);
    for (let k = 0; k <= 10; k++) {
      const z = (k / 10 * 2 - 1) * w * 0.78 + bZc(xp);
      pts.push(V3(xp, bSurf(xp, z) + 0.0007, z));
    }
    thin(pts, 0.0012, sh ? 14 : 30);
  }

  // lengüeta: lámina curva y fina que asoma 0.02
  {
    const tp = (x: number, off: number) => V3(x, bFL(x) + bTop(x) + off, bZc(x));
    const c = new THREE.CatmullRomCurve3([tp(0.035, 0), tp(0.0, 0.004), tp(-0.035, 0.013), tp(-0.062, 0.02)], false, 'centripetal');
    gold.push(
      sweep(c, sh ? 16 : 40, sh ? 10 : 16, (s) => {
        const k = Math.sqrt(clamp((1 - s) / 0.1, 0, 1));
        return [0.021 * (0.8 + 0.2 * s) * (0.35 + 0.65 * k), 0.0028 * k];
      }, { fixed: V3(0, 0, 1) })
    );
  }

  // giro de 18 grados, centrado y sobre la peana
  const rot = new THREE.Matrix4().makeRotationY((-18 * Math.PI) / 180);
  const all = [...gold, ...dark];
  const box = new THREE.Box3();
  for (const g of all) { g.applyMatrix4(rot); g.computeBoundingBox(); box.union(g.boundingBox!); }
  const c = box.getCenter(new THREE.Vector3());
  const shift = new THREE.Matrix4().makeTranslation(-c.x, PED_H, -c.z);
  for (const g of all) g.applyMatrix4(shift);

  const items: Part[] = [
    ...gold.map((geo) => ({ geo, mat: 'gold' as MatKey })),
    ...dark.map((geo) => ({ geo, mat: 'dark' as MatKey })),
  ];

  // peana de piedra negra y placa de oro lisa
  const ped = new RoundedBoxGeometry(0.36, PED_H, 0.24, 4, 0.02);
  ped.translate(0, PED_H / 2, 0);
  items.push({ geo: ped, mat: 'stone' });
  const plate = new RoundedBoxGeometry(0.22, 0.07, 0.006, 2, 0.002);
  plate.translate(0, PED_H / 2, 0.12 + 0.0008);
  items.push({ geo: plate, mat: 'gold' });
  return fuse(items);
}

/* ------------------------------------------------------------------ API */

const cache = new Map<string, Part[]>();

export function buildTrophy(kind: TrophyKind, detail: Detail, mats: TrophyMaterials): THREE.Group {
  const key = `${kind}:${detail}`;
  let parts = cache.get(key);
  if (!parts) {
    parts =
      kind === 'balon' ? buildBalon(detail)
      : kind === 'champions' ? buildChampions(detail)
      : kind === 'mundial' ? buildMundial(detail)
      : buildBota(detail);
    cache.set(key, parts);
  }
  const group = new THREE.Group();
  group.name = `trophy-${kind}`;
  for (const p of parts) {
    const mesh = new THREE.Mesh(p.geo, mats[p.mat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
