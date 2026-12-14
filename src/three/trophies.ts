import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type TrophyKind = 'mundial' | 'champions' | 'balon' | 'bota';
type Detail = 'shelf' | 'viewer';

export interface TrophyMaterials {
  all: THREE.MeshStandardMaterial[];
  byName: Record<string, THREE.MeshStandardMaterial>;
}

const KINDS: TrophyKind[] = ['mundial', 'champions', 'balon', 'bota'];

/**
 * Caja final de cada trofeo (el origen queda en el centro de la base, y=0).
 * yaw: giro previo sobre Y para dejarlo de frente a +Z (en radianes).
 */
const FIT: Record<TrophyKind, { h: number; w: number; yaw: number }> = {
  mundial: { h: 0.92, w: 10, yaw: 0 },
  champions: { h: 0.84, w: 0.6, yaw: 0 },
  balon: { h: 0.66, w: 0.56, yaw: 0 },
  bota: { h: 0.6, w: 0.5, yaw: (-18 * Math.PI) / 180 },
};

interface Part { geo: THREE.BufferGeometry; mat: string }

const parts: Record<Detail, Map<TrophyKind, Part[]>> = { shelf: new Map(), viewer: new Map() };
const sources: Record<Detail, Map<string, THREE.MeshStandardMaterial>> = { shelf: new Map(), viewer: new Map() };
const loads = new Map<Detail, Promise<void>>();

/* ------------------------------------------------------------------ carga */

function floatAttr(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) {
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) {
    out[i * size] = a.getX(i);
    out[i * size + 1] = a.getY(i);
    if (size > 2) out[i * size + 2] = a.getZ(i);
  }
  return new THREE.BufferAttribute(out, size);
}

/** Geometría del mesh con su transformación de mundo ya aplicada, en Float32 (position, normal, uv). */
function bake(mesh: THREE.Mesh) {
  const g = mesh.geometry;
  const out = new THREE.BufferGeometry();
  const pos = g.getAttribute('position');
  out.setAttribute('position', floatAttr(pos, 3));
  const nor = g.getAttribute('normal');
  if (nor) out.setAttribute('normal', floatAttr(nor, 3));
  const uv = g.getAttribute('uv');
  out.setAttribute('uv', uv ? floatAttr(uv, 2) : new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  const idx: number[] = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  if (mesh.matrixWorld.determinant() < 0) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
  }
  out.setIndex(idx);
  out.applyMatrix4(mesh.matrixWorld);
  if (!nor) out.computeVertexNormals();
  return out;
}

function prepare(kind: TrophyKind, detail: Detail, scene: THREE.Object3D) {
  scene.updateMatrixWorld(true);
  const byMat = new Map<string, THREE.BufferGeometry[]>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!sources[detail].has(mat.name)) sources[detail].set(mat.name, mat);
    if (!byMat.has(mat.name)) byMat.set(mat.name, []);
    byMat.get(mat.name)!.push(bake(m));
  });

  // un mesh por material
  const merged: Part[] = [];
  for (const [name, list] of byMat) {
    const geo = list.length === 1 ? list[0] : mergeGeometries(list, false)!;
    if (list.length > 1) list.forEach((g) => g.dispose());
    merged.push({ geo, mat: name });
  }

  // vertical, de frente, base en y=0, centrado en x,z y escalado a su caja
  const cfg = FIT[kind];
  const rot = new THREE.Matrix4().makeRotationY(cfg.yaw);
  const box = new THREE.Box3();
  for (const p of merged) {
    p.geo.applyMatrix4(rot);
    p.geo.computeBoundingBox();
    box.union(p.geo.boundingBox!);
  }
  const size = box.getSize(new THREE.Vector3());
  const k = Math.min(cfg.h / size.y, cfg.w / size.x);
  const c = box.getCenter(new THREE.Vector3());
  const m = new THREE.Matrix4()
    .makeScale(k, k, k)
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
  for (const p of merged) {
    p.geo.applyMatrix4(m);
    p.geo.computeBoundingBox();
    p.geo.computeBoundingSphere();
  }
  parts[detail].set(kind, merged);
}

async function loadOne(kind: TrophyKind, detail: Detail) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(`/models/${kind}-${detail}.glb`);
  prepare(kind, detail, gltf.scene);
}

/** Carga (una sola vez) los cuatro modelos de un nivel de detalle. Rechaza si alguno falla. */
export function loadTrophyModels(detail: Detail): Promise<void> {
  let p = loads.get(detail);
  if (!p) {
    p = Promise.all(KINDS.map((k) => loadOne(k, detail))).then(() => undefined);
    p.catch(() => loads.delete(detail));
    loads.set(detail, p);
  }
  return p;
}

export function viewerReady(): boolean {
  return KINDS.every((k) => parts.viewer.has(k));
}

/* ------------------------------------------------------------------ materiales */

const MAP_KEYS = ['map', 'normalMap', 'metalnessMap', 'roughnessMap', 'aoMap', 'emissiveMap'] as const;

function tune(m: THREE.MeshStandardMaterial) {
  const n = m.name;
  if (n === 'Material.003') {
    // peana de piedra negra con algo de reflejo
    m.color.set(0x12100f);
    m.metalness = 0;
    m.roughness = 0.35;
  } else if (!m.map && !m.roughnessMap) {
    const c = m.color;
    const grey = Math.abs(c.r - c.g) < 0.02 && Math.abs(c.g - c.b) < 0.02;
    if (grey) {
      // plata clara, sin espejo negro ni zonas quemadas
      m.color.setRGB(0.9, 0.91, 0.93);
      m.roughness = Math.max(m.roughness, 0.24);
    } else {
      // oros del autor: sin espejo negro
      m.roughness = Math.max(m.roughness, 0.14);
    }
  }
  for (const k of MAP_KEYS) {
    const t = m[k];
    if (t) t.anisotropy = 4;
  }
}

export function createTrophyMaterials(env: THREE.Texture): TrophyMaterials {
  if (!sources.shelf.size) throw new Error('createTrophyMaterials: llama antes a loadTrophyModels("shelf")');
  const all: THREE.MeshStandardMaterial[] = [];
  const byName: Record<string, THREE.MeshStandardMaterial> = {};
  for (const [name, src] of sources.shelf) {
    const m = src.clone();
    tune(m);
    m.envMap = env;
    m.name = name;
    byName[name] = m;
    all.push(m);
  }
  return { all, byName };
}

/** Pasa a las texturas grandes del visor cuando están cargadas (los nombres coinciden con shelf). */
function upgradeTextures(mats: TrophyMaterials) {
  for (const [name, m] of Object.entries(mats.byName)) {
    if (m.userData.hi) continue;
    const hi = sources.viewer.get(name);
    if (!hi) continue;
    for (const k of MAP_KEYS) {
      const t = hi[k];
      if (t) {
        t.anisotropy = 4;
        (m as unknown as Record<string, unknown>)[k] = t;
      }
    }
    m.userData.hi = true;
    m.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ montaje */

export function buildTrophy(kind: TrophyKind, detail: Detail, mats: TrophyMaterials): THREE.Group {
  const useViewer = detail === 'viewer' && parts.viewer.has(kind);
  const list = (useViewer ? parts.viewer : parts.shelf).get(kind);
  if (!list) throw new Error(`buildTrophy: modelo "${kind}" sin cargar`);
  if (useViewer) upgradeTextures(mats);
  const group = new THREE.Group();
  group.name = `trophy-${kind}`;
  for (const p of list) {
    const mat = mats.byName[p.mat];
    if (!mat) continue;
    const mesh = new THREE.Mesh(p.geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
