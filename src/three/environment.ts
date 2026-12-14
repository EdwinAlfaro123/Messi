import * as THREE from 'three';

/**
 * Sala oscura con tiras y softboxes cálidos, horneada con PMREM.
 * Los paneles llevan colores HDR (>1) para dar reflejos nítidos en oro y plata.
 */
export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const room = new THREE.BoxGeometry(24, 20, 24);
  const roomMat = new THREE.MeshBasicMaterial({ color: 0x0a0705, side: THREE.BackSide });
  geometries.push(room);
  materials.push(roomMat);
  scene.add(new THREE.Mesh(room, roomMat));

  const panel = (
    w: number,
    h: number,
    hex: number,
    gain: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(gain),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    geometries.push(geo);
    materials.push(mat);
    scene.add(mesh);
  };

  // tira larga cálida arriba, algo adelantada
  panel(18, 1.8, 0xffd6a0, 14, [0, 9, 2.5]);
  // softboxes verticales laterales estrechos
  panel(1.4, 13, 0xffd6a0, 7, [-8.5, 0.5, 2]);
  panel(1.2, 13, 0xffffff, 5, [8.5, 0.5, 2]);
  // panel frontal grande y suave
  panel(13, 7, 0xffe7c8, 1.2, [0, 1.5, 10]);
  // paneles neutros grandes y suaves: delante-izquierda, delante-derecha y techo amplio
  panel(7, 9, 0xe9f0ff, 1.8, [-6.5, 1, 8.5]);
  panel(7, 9, 0xe9f0ff, 1.8, [6.5, 1, 8.5]);
  panel(18, 12, 0xffffff, 1.2, [0, 9.6, 0]);
  // franja baja tenue, poco saturada
  panel(16, 0.8, 0xffcf9a, 0.6, [0, -6.5, 5]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.03);

  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
  pmrem.dispose();

  return target.texture;
}
