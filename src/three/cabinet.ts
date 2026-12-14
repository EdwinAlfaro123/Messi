import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createWoodTextures } from './wood';

export interface Cabinet {
  group: THREE.Group;
  setDoors(left: number, right: number): void;
  setShelfLight(index: number, value: number): void;
  dispose(): void;
}

type Axis = 'x' | 'y' | 'z';
const AX: Axis[] = ['x', 'y', 'z'];

// medidas (ver docs/diseno.md)
const SHELF_Y = [3.02, 2.12, 1.22, 0.36];
const SHELF_T = 0.05;
const CEIL = 4.12;
const BODY_FRONT = 0.4;
const BODY_BACK = -0.45;
const BACK_Z = -0.37; // cara interior de la trasera
const DOOR_T = 0.04;
const DOOR_Z = 0.446; // plano de bisagra (cara delantera)
const DOOR_W = 1.797;
const DOOR_Y0 = 0.3;
const DOOR_Y1 = 4.16;
const OPEN_ANGLE = (112 * Math.PI) / 180;

const BULB = '#FFD6A0';
const SPOT_INTENSITY = 8;

// Contenido de cada balda para las sombras de contacto: [x, ancho]
const BLOBS: [number, number, number][][] = [
  [[-1.28, 0.58, 0.44], [-0.64, 0.58, 0.44], [0, 0.44, 0.44], [0.64, 0.58, 0.44], [1.28, 0.58, 0.44]],
  [[-1.2, 0.54, 0.54], [-0.4, 0.54, 0.54], [0.4, 0.54, 0.54], [1.2, 0.54, 0.54]],
  [[-1.2, 0.54, 0.54], [-0.4, 0.54, 0.54], [0.4, 0.54, 0.54], [1.2, 0.54, 0.54]],
  [[-1.35, 0.58, 0.42], [-0.81, 0.58, 0.42], [-0.27, 0.58, 0.42], [0.27, 0.58, 0.42], [0.81, 0.58, 0.42], [1.35, 0.58, 0.42]],
];

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// UV a escala de mundo: la veta (eje U de la textura) sigue el eje `grain`.
function mapUV(g: THREE.BufferGeometry, grain: Axis, seed: number) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const SU = 0.62; // tiles por metro a lo largo de la veta
  const SV = 0.95; // tiles por metro a lo ancho
  const ox = hash(seed) * 10;
  const oy = hash(seed + 7.7) * 10;
  const gi = AX.indexOf(grain);
  const p = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    const dom = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
    let a: number;
    let b: number;
    if (dom !== gi) {
      a = gi;
      b = 3 - dom - gi;
    } else {
      a = (dom + 1) % 3;
      b = (dom + 2) % 3;
    }
    p[0] = pos.getX(i);
    p[1] = pos.getY(i);
    p[2] = pos.getZ(i);
    uv[i * 2] = p[a] * SU + ox;
    uv[i * 2 + 1] = p[b] * SV + oy;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function merge(list: THREE.BufferGeometry[]) {
  const arr = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    }
    return n;
  });
  const m = mergeGeometries(arr, false)!;
  for (const g of list) g.dispose();
  return m;
}

function radialTexture(stops: [number, string][], size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture() {
  // baño de luz en la trasera: claro arriba, se apaga abajo, algo mas suave en los extremos
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  const v = x.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, 'rgba(255,201,138,1)');
  v.addColorStop(0.18, 'rgba(255,190,120,0.7)');
  v.addColorStop(0.55, 'rgba(240,160,90,0.25)');
  v.addColorStop(1, 'rgba(200,120,60,0)');
  x.fillStyle = v;
  x.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCabinet(env: THREE.Texture): Cabinet {
  const group = new THREE.Group();
  group.name = 'cabinet';
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(o: T) => {
    disposables.push(o);
    return o;
  };

  // ---------- materiales ----------
  const wood = createWoodTextures(1024);
  track(wood.map);
  track(wood.bump);
  track(wood.rough);
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bump,
      bumpScale: 0.25,
      roughnessMap: wood.rough,
      roughness: 0.55,
      metalness: 0,
      envMap: env,
      envMapIntensity: 0.25,
    }),
  );
  const backMat = track(woodMat.clone());
  backMat.color.set('#6e4f3c');
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: '#8a6a28',
      metalness: 0.85,
      roughness: 0.42,
      envMap: env,
      envMapIntensity: 0.15,
    }),
  );
  const profMat = track(
    new THREE.MeshStandardMaterial({ color: '#6e5424', metalness: 0.5, roughness: 0.85, envMap: env, envMapIntensity: 0.1 }),
  );
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0c0c0c',
      transparent: true,
      opacity: 0.1,
      roughness: 0.05,
      metalness: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMap: env,
      envMapIntensity: 1,
    }),
  );

  // ---------- helpers de piezas ----------
  let seed = 1;
  const box = (
    list: THREE.BufferGeometry[],
    w: number,
    h: number,
    d: number,
    cx: number,
    cy: number,
    cz: number,
    grain: Axis | null,
    round = 0,
  ) => {
    const g: THREE.BufferGeometry = round
      ? new RoundedBoxGeometry(w, h, d, 3, round)
      : new THREE.BoxGeometry(w, h, d);
    g.translate(cx, cy, cz);
    if (grain) mapUV(g, grain, seed++);
    list.push(g);
  };
  const cyl = (
    list: THREE.BufferGeometry[],
    r: number,
    len: number,
    cx: number,
    cy: number,
    cz: number,
    axis: Axis,
  ) => {
    const g = new THREE.CylinderGeometry(r, r, len, 14, 1);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(cx, cy, cz);
    list.push(g);
  };

  // ---------- cuerpo ----------
  const bodyWood: THREE.BufferGeometry[] = [];
  const bodyBack: THREE.BufferGeometry[] = [];
  const bodyBrass: THREE.BufferGeometry[] = [];

  const depth = BODY_FRONT - BODY_BACK; // 0.85
  const zc = (BODY_FRONT + BODY_BACK) / 2;
  const bodyH = 4.25 - 0.26;
  // laterales
  for (const s of [-1, 1]) {
    box(bodyWood, 0.18, bodyH, depth, s * 1.71, 0.26 + bodyH / 2, zc, 'y');
  }
  // techo y faldon inferior
  box(bodyWood, 3.6, 4.25 - CEIL, depth, 0, (4.25 + CEIL) / 2, zc, 'x');
  box(bodyWood, 3.6, 0.05, depth, 0, 0.285, zc, 'x');
  // zocalo con retranqueo
  box(bodyWood, 3.44, 0.26, 0.74, 0, 0.13, -0.03, 'x');
  box(bodyWood, 3.5, 0.03, 0.78, 0, 0.275, -0.03, 'x'); // moldura de remate
  box(bodyWood, 3.52, 0.02, 0.8, 0, 0.01, -0.03, 'x'); // base
  // trasera de madera oscura
  box(bodyBack, 3.26, 3.86, 0.03, 0, 0.31 + 1.93, BACK_Z - 0.015, 'y');
  // baldas con canto redondeado
  const shelfD = BODY_FRONT - BACK_Z - 0.012;
  const shelfZ = BACK_Z + shelfD / 2;
  for (let i = 0; i < 4; i++) {
    box(bodyWood, 3.26, SHELF_T, shelfD, 0, SHELF_Y[i] - SHELF_T / 2, shelfZ, 'x', 0.012);
    // cantonera: listón biselado delantero
    box(bodyWood, 3.26, 0.065, 0.02, 0, SHELF_Y[i] - 0.0325, BODY_FRONT - 0.016, 'x', 0.008);
  }

  // cornisa moldurada: perfil (z, y) extruido a lo ancho
  const prof: [number, number][] = [
    [-0.45, 4.25],
    [0.45, 4.25],
    [0.45, 4.275],
    [0.49, 4.285],
    [0.49, 4.3],
  ];
  for (let k = 1; k <= 8; k++) {
    const a = -Math.PI / 2 - (k / 8) * (Math.PI / 2);
    prof.push([0.49 + 0.08 * Math.cos(a), 4.38 + 0.08 * Math.sin(a)]);
  }
  prof.push([0.43, 4.39], [0.5, 4.395], [0.5, 4.41], [0.48, 4.42], [-0.45, 4.42]);
  const shape = new THREE.Shape();
  prof.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
  shape.closePath();
  const cornice = new THREE.ExtrudeGeometry(shape, { depth: 3.72, bevelEnabled: false, curveSegments: 4 });
  cornice.rotateY(-Math.PI / 2);
  cornice.translate(1.86, 0, 0);
  const cn = cornice;
  mapUV(cn, 'x', seed++);
  bodyWood.push(cn);

  // perfiles de latón y tiras LED por compartimento
  const compCeil = SHELF_Y.map((_, i) => (i === 0 ? CEIL : SHELF_Y[i - 1] - SHELF_T));
  const compH = SHELF_Y.map((s, i) => compCeil[i] - s);
  const stripMats: THREE.MeshBasicMaterial[] = [];
  const stripOff = new THREE.Color(0.012, 0.007, 0.003);
  const stripOn = new THREE.Color('#FFF1DE').multiplyScalar(3.2);
  for (let i = 0; i < 4; i++) {
    const y = compCeil[i];
    box(bodyBrass, 3.1, 0.02, 0.05, 0, y - 0.01, 0.33, null);
    const m = track(new THREE.MeshBasicMaterial({ color: stripOff.clone() }));
    stripMats.push(m);
    const sg: THREE.BufferGeometry[] = [];
    box(sg, 3.0, 0.014, 0.014, 0, y - 0.027, 0.345, null);
    const smesh = new THREE.Mesh(merge(sg), m);
    track(smesh.geometry);
    smesh.name = `strip${i}`;
    group.add(smesh);
  }

  const addMesh = (parent: THREE.Object3D, geos: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
    const mesh = new THREE.Mesh(merge(geos), mat);
    mesh.name = name;
    track(mesh.geometry);
    parent.add(mesh);
    return mesh;
  };
  addMesh(group, bodyWood, woodMat, 'bodyWood');
  addMesh(group, bodyBack, backMat, 'bodyBack');
  addMesh(group, bodyBrass, profMat, 'bodyBrass');

  // ---------- puertas ----------
  const doors: THREE.Group[] = [];
  const doorSigns = [1, -1]; // lado de la hoja respecto a la bisagra
  const buildDoor = (s: number) => {
    const g = new THREE.Group();
    const dw: THREE.BufferGeometry[] = [];
    const db: THREE.BufferGeometry[] = [];
    const dg: THREE.BufferGeometry[] = [];
    const H = DOOR_Y1 - DOOR_Y0;
    const cy = (DOOR_Y0 + DOOR_Y1) / 2;
    const stile = 0.13;
    const rail = 0.15;
    const cz = -DOOR_T / 2;
    // largueros (veta vertical)
    box(dw, stile, H, DOOR_T, s * (stile / 2), cy, cz, 'y', 0.004);
    box(dw, stile, H, DOOR_T, s * (DOOR_W - stile / 2), cy, cz, 'y', 0.004);
    // travesaños (veta horizontal)
    const iw = DOOR_W - 2 * stile;
    box(dw, iw, rail, DOOR_T, s * (DOOR_W / 2), DOOR_Y0 + rail / 2, cz, 'x', 0.004);
    box(dw, iw, rail, DOOR_T, s * (DOOR_W / 2), DOOR_Y1 - rail / 2, cz, 'x', 0.004);
    // junquillo de latón
    const oy0 = DOOR_Y0 + rail;
    const oy1 = DOOR_Y1 - rail;
    const oh = oy1 - oy0;
    const f = 0.013;
    box(db, iw, f, 0.012, s * (DOOR_W / 2), oy0 + f / 2, -0.02, null);
    box(db, iw, f, 0.012, s * (DOOR_W / 2), oy1 - f / 2, -0.02, null);
    box(db, f, oh, 0.012, s * (stile + f / 2), (oy0 + oy1) / 2, -0.02, null);
    box(db, f, oh, 0.012, s * (DOOR_W - stile - f / 2), (oy0 + oy1) / 2, -0.02, null);
    // tirador vertical cerca del centro
    const hx = s * (DOOR_W - stile / 2);
    cyl(db, 0.011, 0.5, hx, 2.12, 0.05, 'y');
    cyl(db, 0.007, 0.05, hx, 2.12 + 0.19, 0.025, 'z');
    cyl(db, 0.007, 0.05, hx, 2.12 - 0.19, 0.025, 'z');
    // bisagras
    for (const y of [0.8, 2.2, 3.6]) {
      cyl(db, 0.013, 0.16, 0, y, 0.0, 'y');
      box(db, 0.055, 0.15, 0.005, s * 0.0275, y, 0.0025, null);
    }
    // cristal
    const glass = new THREE.PlaneGeometry(iw, oh);
    glass.translate(s * (DOOR_W / 2), (oy0 + oy1) / 2, -0.02);
    dg.push(glass);
    addMesh(g, dw, woodMat, 'doorWood');
    addMesh(g, db, brassMat, 'doorBrass');
    const gm = new THREE.Mesh(merge(dg), glassMat);
    track(gm.geometry);
    gm.name = 'doorGlass';
    gm.renderOrder = 2;
    g.add(gm);
    return g;
  };
  for (let k = 0; k < 2; k++) {
    const s = doorSigns[k];
    const d = buildDoor(s);
    d.position.set(-s * 1.8, 0, DOOR_Z);
    d.name = k === 0 ? 'doorLeft' : 'doorRight';
    group.add(d);
    doors.push(d);
  }

  // ---------- luces ----------
  const spots: THREE.SpotLight[][] = [];
  const glows: THREE.MeshBasicMaterial[] = [];
  const blobMats: THREE.MeshBasicMaterial[] = [];
  const glowTex = track(glowTexture());
  const blobTex = track(
    radialTexture([
      [0, '#fff'],
      [0.55, '#ddd'],
      [1, '#000'],
    ]),
  );
  for (let i = 0; i < 4; i++) {
    const h = compH[i];
    const list: THREE.SpotLight[] = [];
    for (const sx of [-0.8, 0.8]) {
      const sp = new THREE.SpotLight(BULB, 0, h * 1.25, 1.2, 1, 2);
      sp.position.set(sx, compCeil[i] - 0.03, 0.36);
      sp.target.position.set(sx, compCeil[i] - h, 0.2);
      sp.castShadow = false;
      group.add(sp);
      group.add(sp.target);
      list.push(sp);
    }
    spots.push(list);

    const gm = track(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: true,
      }),
    );
    glows.push(gm);
    const gp = new THREE.PlaneGeometry(3.24, h - 0.02);
    track(gp);
    const gmesh = new THREE.Mesh(gp, gm);
    gmesh.position.set(0, SHELF_Y[i] + (h - 0.02) / 2 + 0.01, BACK_Z + 0.004);
    gmesh.renderOrder = 1;
    group.add(gmesh);

    // sombras de contacto
    const bm = track(
      new THREE.MeshBasicMaterial({
        alphaMap: blobTex,
        color: 0x000000,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    blobMats.push(bm);
    const bl: THREE.BufferGeometry[] = [];
    for (const [x, w, dd] of BLOBS[i]) {
      const p = new THREE.PlaneGeometry(w, dd);
      p.rotateX(-Math.PI / 2);
      p.translate(x, SHELF_Y[i] + 0.002, 0.02);
      bl.push(p);
    }
    const bmesh = new THREE.Mesh(merge(bl), bm);
    track(bmesh.geometry);
    bmesh.renderOrder = 1;
    group.add(bmesh);
  }

  // reflejo calido en el suelo, justo delante y bajo el mueble
  const floorTex = track(
    radialTexture([
      [0, 'rgba(255,170,90,1)'],
      [0.3, 'rgba(230,130,60,0.45)'],
      [0.65, 'rgba(160,80,35,0.12)'],
      [1, 'rgba(0,0,0,0)'],
    ]),
  );
  const floorMat = track(
    new THREE.MeshBasicMaterial({
      map: floorTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const floorGeo = track(new THREE.PlaneGeometry(7.2, 3.4));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.003, 0.45);
  floor.renderOrder = 0;
  group.add(floor);

  const front = new THREE.DirectionalLight('#FFD6A0', 0.16);
  front.position.set(0.8, 3.2, 6);
  front.target.position.set(0, 2.0, 0);
  group.add(front);
  group.add(front.target);

  const haloTex = track(
    radialTexture([
      [0, 'rgba(255,210,150,0.9)'],
      [0.35, 'rgba(255,190,120,0.35)'],
      [1, 'rgba(255,170,90,0)'],
    ]),
  );
  const haloMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const hm = track(
      new THREE.MeshBasicMaterial({
        map: haloTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    haloMats.push(hm);
    const hg = track(new THREE.PlaneGeometry(3.4, 0.4));
    const hmesh = new THREE.Mesh(hg, hm);
    hmesh.position.set(0, compCeil[i] - 0.1, 0.37);
    hmesh.renderOrder = 3;
    group.add(hmesh);
  }

  const lights = [0, 0, 0, 0];
  const tmp = new THREE.Color();

  return {
    group,
    setDoors(l, r) {
      doors[0].rotation.y = -Math.min(1, Math.max(0, l)) * OPEN_ANGLE;
      doors[1].rotation.y = Math.min(1, Math.max(0, r)) * OPEN_ANGLE;
    },
    setShelfLight(i, value) {
      if (i < 0 || i > 3) return;
      const v = Math.min(1, Math.max(0, value));
      lights[i] = v;
      for (const sp of spots[i]) sp.intensity = v * SPOT_INTENSITY;
      glows[i].opacity = v * 0.3;
      haloMats[i].opacity = v * 0.45;
      blobMats[i].opacity = v * 0.9;
      tmp.copy(stripOff).lerp(stripOn, v);
      stripMats[i].color.copy(tmp);
      const avg = (lights[0] + lights[1] + lights[2] + lights[3]) / 4;
      floorMat.opacity = 0.32 * avg;
      front.intensity = 0.16 + 0.9 * avg;
    },
    dispose() {
      for (const sp of spots.flat()) sp.dispose();
      for (const d of disposables) d.dispose();
      group.removeFromParent();
      group.clear();
    },
  };
}
