import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { TROPHIES, answered } from '../data/trophies';
import { buildTrophy, createTrophyMaterials, loadTrophyModels, viewerReady, type TrophyKind, type TrophyMaterials } from './trophies';
import { createEnvironment } from './environment';
import { createCabinet } from './cabinet';
import { isPortrait } from '../layout';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

export interface StageUI {
  canvas: HTMLCanvasElement;
  stage: HTMLElement; // elemento que se fija con el pin
  scene: HTMLElement; // zona donde vive el canvas
  captions: HTMLElement[]; // 5 rótulos: cuatro paradas y el final
  buttons: HTMLButtonElement[]; // uno por trofeo, en el orden de TROPHIES
  label: HTMLElement;
  grab: HTMLElement; // capa que recibe el arrastre del visor
  reduced: boolean;
}

export interface StageCallbacks {
  onReady(): void;
  onViewer(id: string | null, instant?: boolean): void;
  onUnsupported(): void;
}

export interface Stage {
  open(id: string): void;
  close(): void;
  step(dir: 1 | -1, instant?: boolean): void;
  unlock(id: string): void;
  restoreFocus(): void;
  progress(): number;
  dispose(): void;
}

const FOV = 32;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const SURF = [3.02, 2.12, 1.22, 0.36];
const VD = 3; // distancia cámara-visor
const KINDS: TrophyKind[] = ['mundial', 'champions', 'balon', 'bota'];

type Pose = [number, number, number, number, number, number]; // x y z tx ty tz

// distancia para que quepa un rectángulo del mundo en la pantalla
const fit = (w: number, h: number, aspect: number) => Math.max(h / (2 * TAN), w / (2 * TAN * aspect));

// fx, fy: dónde queda el centro del contenido en pantalla (0 a 1, desde arriba-izquierda)
function pose(cx: number, cy: number, w: number, h: number, aspect: number, fx = 0.5, fy = 0.5): Pose {
  const d = fit(w, h, aspect);
  const visH = 2 * d * TAN;
  const x = cx - (fx - 0.5) * visH * aspect;
  const y = cy + (fy - 0.5) * visH;
  return [x, y, d, x, y, 0];
}

// lows: fracción de alto que ocupa cada rótulo (medida real) en las cinco paradas
function buildFrames(aspect: number, lows: number[]): Pose[] {
  const at = (cy: number, w: number, h: number, low: number) => pose(0, cy, w, h / (1 - low), aspect, 0.5, 0.5 - low / 2);
  return [
    pose(0, 2.21, 4.2, 4.9, aspect), // cerrada, centrada
    pose(0, 2.21, 4.4, 4.9, aspect), // abierta, frontal
    at(0.79, 3.5, 1.1, lows[0]), // botas
    at(2.15, 3.5, 2.1, lows[1]), // balones
    at(3.545, 3.5, 1.35, lows[2]), // Champions
    at(3.48, 1.7, 1.15, lows[3]), // Mundial
    at(2.21, 3.8, 4.9, lows[4]), // vista completa
  ];
}

// instante de la línea de tiempo (de 11,5) en que se ve cada grupo de trofeos
const TOTAL = 11.5;
const stopTime = (kind: TrophyKind, shelf: number) => (kind === 'mundial' ? 9.7 : kind === 'champions' ? 8.0 : shelf === 3 ? 4.6 : 6.3);

const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Viewer {
  id: string;
  idx: number;
  orig: THREE.Object3D;
  pivot: THREE.Group;
  size: THREE.Vector3;
  start: THREE.Vector3;
  t: number;
  yaw: number;
  pitch: number;
  vel: number;
  spin: number;
  startYaw: number;
  closing: boolean;
  lit: number; // 0 a oscuras, 1 encendido
  lowRes: boolean; // construido con la versión de balda
  tween?: gsap.core.Tween;
  litTween?: gsap.core.Tween;
}

export function createStage(ui: StageUI, cb: StageCallbacks): Stage {
  const reduced = ui.reduced;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true });
    if (!renderer.getContext()) throw new Error('sin contexto');
  } catch {
    cb.onUnsupported();
    return { open() {}, close() {}, step() {}, restoreFocus() {}, unlock() {}, progress: () => 0, dispose() {} };
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x000000, 1);
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const vScene = new THREE.Scene(); // visor: se pinta encima con el z-buffer limpio
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
  scene.add(camera);

  const env = createEnvironment(renderer);
  const cabinet = createCabinet(
    env,
    TROPHIES.map((tr) => ({ x: tr.x, y: SURF[tr.shelf], kind: tr.kind })),
  );
  scene.add(cabinet.group);

  // un juego de materiales por balda, más uno para el visor
  // se crean al terminar de cargar los modelos de balda
  let trophyMats: TrophyMaterials[] = [];
  let viewMats: TrophyMaterials | null = null;
  let groups: THREE.Group[] = [];
  let boxes: THREE.Box3[] = [];

  // plano negro del visor (hijo de la cámara) y velo para el fundido con reduced motion
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
  );
  plane.position.z = -1;
  plane.renderOrder = 999;
  plane.visible = false;
  camera.add(plane);
  const veil = new THREE.Mesh(plane.geometry, plane.material.clone());
  veil.renderOrder = 999;
  veil.visible = false;
  vScene.add(veil);

  // luces del visor: creadas ya, con intensidad 0 para no recompilar
  const lights = [
    { l: new THREE.DirectionalLight(0xffd6a0, 0), at: [-1.8, 2.2, 2.5], base: 2.6 }, // key cálida
    { l: new THREE.DirectionalLight(0xdfe6ff, 0), at: [2.4, 0.4, 2], base: 0.7 }, // relleno
    { l: new THREE.DirectionalLight(0xffffff, 0), at: [1.2, 1.8, -6], base: 2.2 }, // contraluz
  ];
  lights.forEach(({ l }) => vScene.add(l, l.target));

  // estado plano que anima GSAP
  const s = {
    doorL: reduced ? 1 : 0, doorR: reduced ? 1 : 0,
    k0: reduced ? 1 : 0, k1: reduced ? 1 : 0, k2: reduced ? 1 : 0, k3: reduced ? 1 : 0, k4: reduced ? 1 : 0, k5: reduced ? 1 : 0,
    camX: 0, camY: 0, camZ: 10, tx: 0, ty: 0, tz: 0,
  };
  const doorsOpen = () => Math.min(s.doorL, s.doorR) > 0.6;

  let W = 1;
  let H = 1;
  let aspect = 1;
  let frames = buildFrames(1, [0.22, 0.22, 0.22, 0.22, 0.22]);
  let dirty = true;
  let inView = true;
  let disposed = false;
  let ready = false;
  const cleanups: (() => void)[] = [];
  const on = (t: EventTarget, type: string, fn: (e: any) => void, opts?: AddEventListenerOptions) => {
    t.addEventListener(type, fn, opts);
    cleanups.push(() => t.removeEventListener(type, fn, opts));
  };

  // ---------- cámara ----------
  function applyCamera() {
    const ks = [s.k0, s.k1, s.k2, s.k3, s.k4, s.k5];
    const p = frames[0].slice() as Pose;
    for (let i = 0; i < 6; i++) {
      const f = frames[i + 1];
      for (let j = 0; j < 6; j++) p[j] += (f[j] - p[j]) * ks[i];
    }
    s.camX = p[0]; s.camY = p[1]; s.camZ = p[2]; s.tx = p[3]; s.ty = p[4]; s.tz = p[5];
    camera.position.set(s.camX, s.camY, s.camZ);
    camera.lookAt(s.tx, s.ty, s.tz);
    camera.updateMatrixWorld();
  }

  function resize() {
    W = Math.max(1, ui.scene.clientWidth);
    H = Math.max(1, ui.scene.clientHeight);
    aspect = W / H;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, W < 768 ? 1.5 : 1.75));
    renderer.setSize(W, H, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    plane.scale.set(2 * TAN * aspect * 1.1, 2 * TAN * 1.1, 1);
    veil.scale.copy(plane.scale);
    // hueco para cada rótulo: su alto real, su margen inferior y un respiro
    const lows = ui.captions.map((el) => {
      const h = el ? el.offsetHeight + (parseFloat(getComputedStyle(el).bottom) || 0) + 16 : 0.22 * H;
      return Math.min(0.55, Math.max(0.1, h / H));
    });
    frames = buildFrames(aspect, lows);
    lastKey = '';
    dirty = true;
  }

  // ---------- botones proyectados ----------
  const hv = TROPHIES.map(() => 0); // hover actual
  const hvTarget = TROPHIES.map(() => 0);
  let labelIdx = -1;
  let lastKey = '';
  const cache: string[] = TROPHIES.map(() => '');
  const corner = new THREE.Vector3();
  let v: Viewer | null = null;
  let lastBtn: HTMLButtonElement | null = null;

  const seen = TROPHIES.map(() => true); // el centro del botón cae dentro de la pantalla
  const shown = (i: number) => seen[i] && doorsOpen();
  // con ratón solo se pulsan los que se ven y con las puertas abiertas; con Tab llegan todos
  const isOn = (i: number) => shown(i) && (!v || v.closing);

  function refreshButtons() {
    ui.buttons.forEach((b, i) => (b.dataset.on = isOn(i) ? '1' : '0'));
  }

  function layoutButtons() {
    const mask = (doorsOpen() ? 1 : 0) + '' + (!v || v.closing ? 1 : 0);
    const key = [s.camX, s.camY, s.camZ].map((n) => n.toFixed(4)).join() + W + 'x' + H + mask;
    if (key === lastKey) return;
    lastKey = key;
    const MIN = 44;
    const rects = TROPHIES.map((_, i) => {
      const b = boxes[i];
      let l = Infinity, t = Infinity, r = -Infinity, bt = -Infinity;
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(camera);
        const x = (corner.x * 0.5 + 0.5) * W;
        const y = (-corner.y * 0.5 + 0.5) * H;
        l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); bt = Math.max(bt, y);
      }
      const cx = (l + r) / 2, cy = (t + bt) / 2;
      const w = Math.max(MIN, r - l), h = Math.max(MIN, bt - t);
      return { l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 };
    });
    rects.forEach((r, i) => (seen[i] = (r.l + r.r) / 2 > 0 && (r.l + r.r) / 2 < W && (r.t + r.b) / 2 > 0 && (r.t + r.b) / 2 < H));
    refreshButtons();
    // si se solapan en la misma balda, se reparte el espacio por la mitad
    for (let sh = 0; sh < 4; sh++) {
      const ids = TROPHIES.map((t, i) => (t.shelf === sh ? i : -1)).filter((i) => i >= 0).sort((a, b) => TROPHIES[a].x - TROPHIES[b].x);
      for (let k = 0; k < ids.length - 1; k++) {
        const a = rects[ids[k]], b = rects[ids[k + 1]];
        if (a.r > b.l) a.r = b.l = (a.r + b.l) / 2;
      }
    }
    ui.buttons.forEach((btn, i) => {
      const r = rects[i];
      if (!seen[i]) {
        // fuera de pantalla: se sujeta dentro para que enfocar no desplace el contenedor
        const w = r.r - r.l, h = r.b - r.t;
        r.l = Math.min(Math.max(r.l, 0), W - w);
        r.t = Math.min(Math.max(r.t, 0), H - h);
        r.r = r.l + w;
        r.b = r.t + h;
      }
      const css = `translate(${r.l.toFixed(1)}px,${r.t.toFixed(1)}px)|${(r.r - r.l).toFixed(1)}|${(r.b - r.t).toFixed(1)}`;
      if (css !== cache[i]) {
        cache[i] = css;
        btn.style.transform = `translate(${r.l.toFixed(1)}px,${r.t.toFixed(1)}px)`;
        btn.style.width = (r.r - r.l).toFixed(1) + 'px';
        btn.style.height = (r.b - r.t).toFixed(1) + 'px';
      }
    });
    placeLabel(rects);
  }

  function placeLabel(rects?: { l: number; r: number; b: number }[]) {
    if (labelIdx < 0) return;
    const r = rects ? rects[labelIdx] : null;
    if (r) ui.label.style.transform = `translate(${((r.l + r.r) / 2).toFixed(1)}px,${(r.b + 6).toFixed(1)}px) translateX(-50%)`;
  }

  function setHover(i: number, value: number) {
    hvTarget[i] = value;
    if (value) {
      labelIdx = i;
      ui.label.textContent = TROPHIES[i].title;
      lastKey = ''; // recoloca la etiqueta
    } else if (labelIdx === i) labelIdx = -1;
    ui.label.dataset.on = labelIdx >= 0 ? '1' : '0';
    dirty = true;
  }

  // lleva la página a la parada del trofeo (cancelable; con reduced motion, directo)
  function scrollToStop(i: number) {
    const st = tl?.scrollTrigger;
    if (!st) return;
    const y = st.start + (stopTime(TROPHIES[i].kind, TROPHIES[i].shelf) / TOTAL) * (st.end - st.start);
    scrollTween?.kill();
    const o = { y: window.scrollY };
    scrollTween = gsap.to(o, { y, duration: 0.9, ease: 'power2.inOut', onUpdate: () => window.scrollTo(0, o.y), onComplete: () => (scrollTween = null) });
  }

  ui.buttons.forEach((btn, i) => {
    on(btn, 'pointerenter', (e: PointerEvent) => e.pointerType === 'mouse' && setHover(i, 1));
    on(btn, 'pointerleave', () => setHover(i, 0));
    // en táctil, el dedo ilumina mientras está puesto
    on(btn, 'pointerdown', (e: PointerEvent) => e.pointerType !== 'mouse' && setHover(i, 1));
    on(btn, 'pointerup', (e: PointerEvent) => e.pointerType !== 'mouse' && setHover(i, 0));
    on(btn, 'pointercancel', () => setHover(i, 0));
    on(btn, 'focus', () => {
      if (!btn.matches(':focus-visible')) return;
      setHover(i, 1);
      if (!v && !shown(i)) scrollToStop(i);
    });
    on(btn, 'blur', () => setHover(i, 0));
    on(btn, 'click', () => open(TROPHIES[i].id));
  });

  // ---------- visor ----------
  const info = new Map<TrophyKind, { center: THREE.Vector3; size: THREE.Vector3 }>();
  function kindInfo(kind: TrophyKind, g: THREE.Object3D) {
    let k = info.get(kind);
    if (!k) {
      const b = new THREE.Box3().setFromObject(g);
      k = { center: b.getCenter(new THREE.Vector3()), size: b.getSize(new THREE.Vector3()) };
      info.set(kind, k);
    }
    return k;
  }

  const fadePlane = (o: number, d: number) => {
    plane.visible = true;
    gsap.to(plane.material, { opacity: o, duration: d, ease: 'power1.out', overwrite: true, onUpdate: () => (dirty = true) });
  };

  function finalize() {
    if (!v) return;
    v.tween?.kill();
    v.litTween?.kill();
    vScene.remove(v.pivot);
    v.orig.visible = true;
    v = null;
    ui.grab.style.pointerEvents = 'none';
    lastKey = '';
    dirty = true;
  }

  function open(id: string, mode: 'open' | 'step' | 'instant' = 'open') {
    const idx = TROPHIES.findIndex((t) => t.id === id);
    if (idx < 0 || !ready) return;
    if (v && !v.closing && v.id === id) return;
    const wasOpen = !!v && !v.closing;
    finalize();
    if (!wasOpen && reduced) ui.scene.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
    const tr = TROPHIES[idx];
    const clone = buildTrophy(tr.kind, 'viewer', viewMats!);
    const k = kindInfo(tr.kind, clone);
    clone.position.copy(k.center).multiplyScalar(-1);
    const pivot = new THREE.Group();
    pivot.add(clone);
    vScene.add(pivot);
    const orig = groups[idx];
    v = {
      id, idx, orig, pivot, size: k.size, start: orig.position.clone().add(k.center),
      t: 0, yaw: 0, pitch: 0, vel: 0, spin: 0, startYaw: orig.rotation.y, closing: false,
      lit: 1, lowRes: !viewerReady(),
    };
    orig.visible = false;
    lastBtn = ui.buttons[idx];
    hvTarget.forEach((_, j) => hvTarget[j] && setHover(j, 0));
    // sale iluminado y baja a silueta mientras aparece la pregunta
    if (!answered.has(id)) {
      if (mode === 'instant' || reduced) v.lit = 0;
      else v.litTween = gsap.to(v, { lit: 0, duration: 0.3, ease: 'power2.out', onUpdate: () => (dirty = true) });
    }
    const cur = v;
    ui.grab.style.pointerEvents = 'auto';
    lastInteract = -1e9;
    if (mode === 'instant') {
      cur.t = 1;
      if (!wasOpen) fadePlane(0.9, 0.2);
    } else if (reduced) {
      cur.t = 1;
      veil.visible = true;
      (veil.material as THREE.MeshBasicMaterial).opacity = 1;
      gsap.to(veil.material, { opacity: 0, duration: 0.25, overwrite: true, onUpdate: () => (dirty = true) });
      if (!wasOpen) fadePlane(0.9, 0.25);
    } else {
      cur.tween = gsap.to(cur, { t: 1, duration: mode === 'step' ? 0.4 : 0.7, ease: 'power3.out', onUpdate: () => (dirty = true) });
      if (!wasOpen) fadePlane(0.9, 0.7);
    }
    cb.onViewer(id, mode === 'instant');
    lastKey = '';
    dirty = true;
  }

  function close() {
    if (!v || v.closing) return;
    const cur = v;
    cur.closing = true;
    cur.yaw = wrapPi(cur.yaw);
    cur.vel = 0;
    cur.tween?.kill();
    const done = () => {
      if (v === cur) finalize();
    };
    if (reduced) {
      veil.visible = true;
      gsap.to(veil.material, { opacity: 1, duration: 0.2, overwrite: true, onUpdate: () => (dirty = true), onComplete: done });
    } else {
      cur.tween = gsap.to(cur, { t: 0, duration: 0.45, ease: 'power2.inOut', onUpdate: () => (dirty = true), onComplete: done });
    }
    fadePlane(0, reduced ? 0.2 : 0.45);
    cb.onViewer(null);
    lastKey = '';
    refreshButtons();
    dirty = true;
  }

  function step(dir: 1 | -1, instant = false) {
    if (!v || v.closing) return;
    const n = TROPHIES.length;
    open(TROPHIES[(v.idx + dir + n) % n].id, instant ? 'instant' : 'step');
  }

  // arrastre
  let dragId: number | null = null;
  let lastX = 0;
  let lastY = 0;
  let lastInteract = -1e9;
  on(ui.grab, 'pointerdown', (e: PointerEvent) => {
    if (!v || v.closing || !answered.has(v.id) || dragId !== null || !e.isPrimary) return;
    dragId = e.pointerId;
    lastX = e.clientX; lastY = e.clientY;
    ui.grab.setPointerCapture(e.pointerId);
  });
  on(ui.grab, 'pointermove', (e: PointerEvent) => {
    if (!v || e.pointerId !== dragId) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    v.yaw += dx * 0.009;
    v.pitch = THREE.MathUtils.clamp(v.pitch + dy * 0.006, -0.61, 0.61);
    v.vel = THREE.MathUtils.lerp(v.vel, dx * 0.009 * 60, 0.5);
    dirty = true;
  });
  const endDrag = (e: PointerEvent) => {
    if (e.pointerId !== dragId) return;
    dragId = null;
    lastInteract = performance.now();
  };
  on(ui.grab, 'pointerup', endDrag);
  on(ui.grab, 'pointercancel', endDrag);
  on(window, 'keydown', (e: KeyboardEvent) => {
    if (!v || v.closing) return;
    if (e.target instanceof HTMLTextAreaElement && e.target.value) return; // escribiendo una respuesta
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1, true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1, true); }
  });

  const tmp = new THREE.Vector3();
  function updateViewer(dt: number) {
    if (!v) return;
    const portrait = isPortrait(W, H);
    const visH = 2 * VD * TAN, visW = visH * aspect;
    const freeH = portrait ? visH / 2 : visH, freeW = portrait ? visW : visW / 2;
    const k = Math.min((0.62 * freeH) / v.size.y, (0.8 * freeW) / Math.max(v.size.x, v.size.z));
    tmp.set(portrait ? 0 : -visW / 4, portrait ? visH / 4 : 0, -VD).add(camera.position);
    v.pivot.position.lerpVectors(v.start, tmp, v.t);
    v.pivot.scale.setScalar(1 + (k - 1) * v.t);
    if (dragId === null) {
      const idle = performance.now() - lastInteract > 4000;
      v.spin += ((!reduced && !v.closing && v.lit >= 1 && idle ? 0.35 : 0) - v.spin) * (1 - Math.exp(-dt * 1.5));
      v.yaw += (v.vel + v.spin) * dt;
      v.vel *= Math.exp(-dt * 3);
      v.pitch *= Math.exp(-dt * 2.5);
    }
    v.pivot.rotation.set(v.pitch * v.t, v.yaw * v.t + v.startYaw * (1 - v.t), 0, 'YXZ');
    // luces y velo siguen a la cámara
    const fade = (plane.material as THREE.MeshBasicMaterial).opacity / 0.9;
    const lit = v.lit;
    lights.forEach(({ l, at, base }, i) => {
      l.position.set(at[0], at[1], at[2]).add(camera.position);
      l.target.position.set(camera.position.x, camera.position.y, camera.position.z - VD);
      // a oscuras solo queda un contraluz tenue
      l.intensity = base * fade * (i === 2 ? 0.15 + 0.85 * lit : lit);
    });
    const env = 0.05 + 0.95 * lit;
    viewMats!.all.forEach((m) => (m.envMapIntensity = env));
    veil.position.set(camera.position.x, camera.position.y, camera.position.z - 1);
  }

  // precarga la geometría del visor en reposo
  function preload() {
    const tmpGroups = KINDS.map((kind) => {
      const g = buildTrophy(kind, 'viewer', viewMats!);
      kindInfo(kind, g);
      vScene.add(g);
      return g;
    });
    const done = () => tmpGroups.forEach((g) => vScene.remove(g));
    renderer.compileAsync(vScene, camera).then(done, done);
  }
  // al llegar los modelos buenos del visor se cambia el contenido del pivot, misma caja
  function loadViewer() {
    loadTrophyModels('viewer').then(
      () => {
        if (disposed) return;
        if (v?.lowRes) {
          const cur = v;
          const tr = TROPHIES[cur.idx];
          const clone = buildTrophy(tr.kind, 'viewer', viewMats!);
          clone.position.copy(kindInfo(tr.kind, clone).center).multiplyScalar(-1);
          cur.pivot.clear();
          cur.pivot.add(clone);
          cur.lowRes = false;
          dirty = true;
        }
        preload();
      },
      () => {}, // se queda con la versión de balda
    );
  }
  const idle: (cb: () => void) => void = (window as any).requestIdleCallback
    ? (f) => (window as any).requestIdleCallback(f, { timeout: 2000 })
    : (f) => setTimeout(f, 300);

  // ---------- dibujo ----------
  function draw() {
    applyCamera();
    cabinet.setDoors(s.doorL, s.doorR);
    layoutButtons();
    renderer.clear();
    renderer.render(scene, camera);
    if (v || veil.visible) {
      renderer.clearDepth();
      renderer.render(vScene, camera);
    }
    if (!v) {
      plane.visible = (plane.material as THREE.MeshBasicMaterial).opacity > 0.001;
      veil.visible = false;
    }
  }

  const hoverRot = THREE.MathUtils.degToRad(12);
  function tick(_time: number, deltaMs: number) {
    if (disposed || !ready || document.hidden || !inView) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    let moving = false;
    for (let i = 0; i < hv.length; i++) {
      const d = hvTarget[i] - hv[i];
      if (d === 0) continue;
      // sube en ~220 ms y baja en ~350 ms
      hv[i] = reduced || Math.abs(d) < 0.002 ? hvTarget[i] : hv[i] + d * (1 - Math.exp(-dt * (d > 0 ? 14 : 8.5)));
      cabinet.setTrophyLight(i, hv[i]);
      const e = 0.04 + 0.96 * hv[i];
      trophyMats[i]?.all.forEach((m) => (m.envMapIntensity = e));
      groups[i].position.z = 0.02 + 0.05 * hv[i];
      groups[i].rotation.y = hoverRot * hv[i];
      moving = true;
    }
    if (v) updateViewer(dt);
    if (dirty || moving || v) {
      dirty = false;
      draw();
    }
  }

  // ---------- línea de tiempo ----------
  let ctx: gsap.Context | null = null;
  let tl: gsap.core.Timeline | null = null;
  let scrollTween: gsap.core.Tween | null = null;

  if (reduced) {
    gsap.set(ui.captions, { autoAlpha: 0 });
    gsap.set(ui.captions[4], { autoAlpha: 1 });
  } else {
    ctx = gsap.context(() => {
      const touch = () => (dirty = true);
      tl = gsap.timeline({
        onUpdate: touch,
        scrollTrigger: {
          trigger: ui.stage,
          pin: true,
          pinSpacing: true,
          start: 'top top',
          end: () => '+=' + Math.round(window.innerHeight * (window.innerWidth < 768 ? 4 : 5.2)),
          scrub: 1,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });
      const io = 'power2.inOut';
      tl.to(s, { doorL: 1, duration: 2.4, ease: io }, 0.1)
        .to(s, { doorR: 1, duration: 2.4, ease: io }, 0.25)
        .to(s, { k0: 1, duration: 2.8, ease: io }, 0.1)
        .to(s, { k1: 1, duration: 1.1, ease: io }, 3.2)
        .to(s, { k2: 1, duration: 1.1, ease: io }, 4.9)
        .to(s, { k3: 1, duration: 1.1, ease: io }, 6.6)
        .to(s, { k4: 1, duration: 1.1, ease: io }, 8.3)
        .to(s, { k5: 1, duration: 1.2, ease: io }, 10.0)
        .to({}, { duration: 0.3 }, TOTAL - 0.3);
      // rótulos: fundido corto en cada parada
      const caps: [number, number | null][] = [[3.9, 4.75], [5.6, 6.45], [7.3, 8.15], [9.0, 9.85], [10.9, null]];
      caps.forEach(([a, b], i) => {
        tl!.fromTo(ui.captions[i], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: 'power1.out' }, a);
        if (b !== null) tl!.to(ui.captions[i], { autoAlpha: 0, duration: 0.35, ease: 'power1.out' }, b);
      });
    });
  }

  // ---------- arranque ----------
  const ro = new ResizeObserver(() => {
    resize();
  });
  ro.observe(ui.scene);
  ui.captions.forEach((c) => c && ro.observe(c));
  document.fonts?.ready.then(() => !disposed && resize());
  const visObs = new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    if (inView) dirty = true;
  });
  visObs.observe(ui.canvas);
  on(document, 'visibilitychange', () => (dirty = true));
  on(ui.canvas, 'webglcontextlost', (e: Event) => e.preventDefault());
  on(ui.canvas, 'webglcontextrestored', () => ((dirty = true), (lastKey = '')));
  ui.grab.style.touchAction = 'none';
  ui.grab.style.pointerEvents = 'none';
  gsap.ticker.add(tick);
  resize();
  applyCamera();

  if (__DEV__) {
    (window as any).__vitrina = {
      progress: () => (tl?.scrollTrigger ? tl.scrollTrigger.progress : 1),
      open: (id: string) => open(id),
      close,
      unlocked: () => [...answered],
      light: () => [...hv],
    };
  }

  function cancelScroll() {
    scrollTween?.kill();
    scrollTween = null;
  }
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => on(window, t, cancelScroll, { passive: true }));

  const api: Stage = {
    open: (id) => open(id),
    close,
    step,
    unlock(id) {
      answered.add(id);
      if (v && v.id === id && !v.closing) {
        v.litTween?.kill();
        v.litTween = gsap.to(v, { lit: 1, duration: 0.6, ease: 'power2.out', onUpdate: () => (dirty = true) });
        lastInteract = -1e9;
      }
    },
    restoreFocus() {
      lastBtn?.focus({ preventScroll: true });
    },
    progress: () => (tl?.scrollTrigger ? tl.scrollTrigger.progress : 1),
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelScroll();
      finalize();
      gsap.ticker.remove(tick);
      gsap.killTweensOf([plane.material, veil.material]);
      ctx?.revert();
      ro.disconnect();
      visObs.disconnect();
      cleanups.forEach((f) => f());
      if (__DEV__) delete (window as any).__vitrina;
      cabinet.dispose();
      [...trophyMats, viewMats].forEach((m) => m?.all.forEach((x) => x.dispose()));
      plane.geometry.dispose();
      plane.material.dispose();
      veil.material.dispose();
      renderer.dispose();
    },
  };

  // modelos de balda -> trofeos -> escena compilada -> el canvas aparece
  (async () => {
    try {
      await loadTrophyModels('shelf');
    } catch {
      if (!disposed) {
        api.dispose();
        cb.onUnsupported();
      }
      return;
    }
    if (disposed) return;
    trophyMats = TROPHIES.map(() => createTrophyMaterials(env));
    trophyMats.forEach((m) => m.all.forEach((x) => (x.envMapIntensity = 0.04)));
    viewMats = createTrophyMaterials(env);
    groups = TROPHIES.map((tr, i) => {
      const g = buildTrophy(tr.kind, 'shelf', trophyMats[i]);
      g.position.set(tr.x, SURF[tr.shelf], 0.02);
      scene.add(g);
      return g;
    });
    scene.updateMatrixWorld(true);
    boxes = groups.map((g) => new THREE.Box3().setFromObject(g));
    try {
      await renderer.compileAsync(scene, camera);
    } catch {
      /* se compila en el primer dibujo */
    }
    if (disposed) return;
    ready = true;
    dirty = true;
    draw();
    cb.onReady();
    idle(() => !disposed && loadViewer());
  })();

  return api;
}
