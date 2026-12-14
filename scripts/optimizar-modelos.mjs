// Optimiza los GLB originales de los trofeos: weld + simplify por material + WebP + meshopt.
// Uso: node scripts/optimizar-modelos.mjs <carpeta-con-modelos> [salida]
// La carpeta contiene golden-ball, golden-boot, league-champions y world-cup (cada una con source/*.glb).
// Las dependencias (@gltf-transform/*, meshoptimizer, sharp) se instalan en una carpeta temporal del
// sistema, nunca en el proyecto ni en package.json.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const src = resolve(process.argv[2] ?? 'modelos');
const out = resolve(process.argv[3] ?? 'public/models');
mkdirSync(out, { recursive: true });

const toolDir = join(tmpdir(), 'trofeos-gltf-tools');
if (!existsSync(join(toolDir, 'node_modules', 'sharp'))) {
  mkdirSync(toolDir, { recursive: true });
  writeFileSync(join(toolDir, 'package.json'), '{"name":"tools","private":true}');
  execFileSync(
    'npm',
    ['i', '@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer', 'sharp'],
    { cwd: toolDir, stdio: 'inherit', shell: process.platform === 'win32' },
  );
}
const req = createRequire(join(toolDir, 'x.js'));
const { NodeIO, PropertyType } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const fn = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = req('meshoptimizer');
const sharp = req('sharp');

// Por material: ratio de triángulos que se conserva y si hay que soldar ignorando las normales
// (geometría con caras planas sin vértices compartidos). null = sin tocar.
const MODELS = {
  balon: {
    dir: 'golden-ball',
    shelf: { gold: { ratio: 0.42, error: 0.02 }, SILVER: { ratio: 0.2, error: 0.05, flat: true } },
    viewer: {},
    tex: { shelf: 512, viewer: 1024 },
  },
  bota: {
    dir: 'golden-boot',
    shelf: { 'gold.text': { ratio: 0.6, error: 0.01 } },
    viewer: {},
    tex: { shelf: 512, viewer: 1024 },
  },
  champions: {
    dir: 'league-champions',
    shelf: {
      'SILVER.003': { ratio: 0.12, error: 0.02 },
      'SILVER deffius.001': { ratio: 0.12, error: 0.02 },
      'SILVER.001': { ratio: 0.45, error: 0.02, flat: true },
    },
    viewer: {
      'SILVER.003': { ratio: 0.5, error: 0.01 },
      'SILVER deffius.001': { ratio: 0.5, error: 0.01 },
      'SILVER.001': { ratio: 0.65, error: 0.01, flat: true },
    },
    tex: { shelf: 512, viewer: 1024 },
  },
  mundial: { dir: 'world-cup', shelf: {}, viewer: {}, tex: { shelf: 512, viewer: 1024 } },
};

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
await MeshoptDecoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

function setSmoothNormals(doc, prim) {
  const pos = prim.getAttribute('POSITION').getArray();
  const idx = prim.getIndices().getArray();
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [a, b, c]) { n[v] += f[0]; n[v + 1] += f[1]; n[v + 2] += f[2]; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(n).setBuffer(doc.getRoot().listBuffers()[0]));
}

for (const [kind, m] of Object.entries(MODELS)) {
  const dir = join(src, m.dir, 'source');
  const file = join(dir, readdirSync(dir).find((f) => f.endsWith('.glb')));
  for (const detail of ['shelf', 'viewer']) {
    const doc = await io.read(file);
    const cfg = m[detail];
    await doc.transform(fn.flatten(), fn.dedup());
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const c = cfg[prim.getMaterial()?.getName() ?? ''];
        if (c?.flat) {
          // caras planas sin vértices compartidos: se sueldan sólo por posición
          prim.setAttribute('NORMAL', null);
          prim.setAttribute('TEXCOORD_0', null);
        }
        fn.weldPrimitive(prim, { tolerance: 1e-5 });
        if (c) fn.simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: c.ratio, error: c.error, lockBorder: false });
        if (c?.flat) setSmoothNormals(doc, prim);
      }
    }
    await doc.transform(
      fn.prune(),
      fn.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [m.tex[detail], m.tex[detail]], slots: /normal|occlusion/, quality: 95 }),
      fn.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [m.tex[detail], m.tex[detail]], slots: /^(?!normal|occlusion)/, quality: 82 }),
      fn.reorder({ encoder: MeshoptEncoder }),
      fn.meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 }),
    );
    const dest = join(out, `${kind}-${detail}.glb`);
    await io.write(dest, doc);
    const tris = doc.getRoot().listMeshes().reduce((n, me) => n + me.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
    console.log(kind, detail, Math.round(statSync(dest).size / 1024), 'KB', Math.round(tris), 'tri');
  }
}
