/* =========================================================
   Le vrai lieu du club, en maquette blanche
   Reconstitué à partir de la vue satellite (échelle : 50 m = 267 px).
   Repère : le court principal est au centre, son grand axe suit Z.
   En 3D : les deux courts extérieurs (dans scene.js) et la salle couverte, à sa vraie place.
   Autour : la vue satellite elle-même, posée au sol dans la vue d'ensemble.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';

// --- passage de la photo satellite (pixels) au repère de la scène (mètres) ---
const M_PER_PX = 50 / 267;
const C0 = [449.3, 837.3];                   // centre du bloc des deux courts sur la photo (mesuré sur la terre battue)
const D = [0.661, 0.751];                    // grand axe des courts sur la photo (vers le bas à droite) = +Z de la scène
const X = [0.751, -0.661];                   // largeur des courts sur la photo (vers le haut à droite) = +X de la scène
const COURT_SHIFT = 10.5;                    // le court où jouent les joueurs est celui du bas : le bloc est 10,5 m à sa droite
export function mapToLocal(px, py) {
  const mx = (px - C0[0]) * M_PER_PX, my = (py - C0[1]) * M_PER_PX;
  return { x: mx * X[0] + my * X[1] + COURT_SHIFT, z: mx * D[0] + my * D[1] };
}
// rotation (autour de Y) qui aligne le +Z local d'un objet sur une direction de la photo
function mapAngle(dx, dy) {
  return Math.atan2(dx * X[0] + dy * X[1], dx * D[0] + dy * D[1]);
}

const mat = (c, r = 0.92) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
const WALL = mat('#fbfbfa');
const LINE = mat('#ffffff');

/* ---------- La salle couverte : murs bas, toit voûté transparent, 2 courts bleus dedans ---------- */
function hall() {
  const g = new THREE.Group();
  const HW = 41, HL = 44, WH = 3.2, VH = 7.5;           // largeur, longueur, hauteur des murs, flèche de la voûte
  // sol et courts en résine bleue
  const floor = new THREE.Mesh(new THREE.BoxGeometry(HW, 0.06, HL), mat('#dfe3e6')); floor.position.y = 0.03; floor.receiveShadow = true; g.add(floor);
  const blue = mat('#2f6fae', 0.7), green = mat('#3d7d5c', 0.8);
  [-1, 1].forEach(s => {
    const surround = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.02, 38), green); surround.position.set(s * 9.6, 0.07, 0); surround.receiveShadow = true; g.add(surround);
    const c = new THREE.Mesh(new THREE.BoxGeometry(10.97, 0.02, 23.77), blue); c.position.set(s * 9.6, 0.085, 0); c.receiveShadow = true; g.add(c);
    // lignes principales
    const L = (x, z, w, d) => { const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.01, d), LINE); l.position.set(s * 9.6 + x, 0.1, z); g.add(l); };
    L(-5.485, 0, 0.06, 23.77); L(5.485, 0, 0.06, 23.77); L(-4.115, 0, 0.06, 23.77); L(4.115, 0, 0.06, 23.77);
    L(0, -11.885, 10.97, 0.1); L(0, 11.885, 10.97, 0.1); L(0, -6.4, 8.23, 0.06); L(0, 6.4, 8.23, 0.06); L(0, 0, 0.06, 12.8);
    const net = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.95, 0.03), new THREE.MeshStandardMaterial({ color: '#1e2a24', transparent: true, opacity: 0.55 }));
    net.position.set(s * 9.6, 0.55, 0); g.add(net);
  });
  // murs bas tout autour (blancs), avec une large ouverture vitrée en façade
  const wall = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, WH, d), WALL); m.position.set(x, WH / 2, z); m.castShadow = m.receiveShadow = true; g.add(m); };
  wall(HW, 0.3, 0, HL / 2); wall(0.3, HL, -HW / 2, 0); wall(0.3, HL, HW / 2, 0);
  wall(HW * 0.3, 0.3, -HW * 0.35, -HL / 2); wall(HW * 0.3, 0.3, HW * 0.35, -HL / 2);
  // l'entrée vitrée (côté courts extérieurs) : c'est là que se trouve le club-house
  const glassMat = new THREE.MeshStandardMaterial({ color: '#a9c3cb', roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.55 });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(HW * 0.4, WH - 0.2, 0.08), glassMat); glass.position.set(0, (WH - 0.2) / 2, -HL / 2); g.add(glass);
  const frameMat = mat('#1f3b2c', 0.5);
  for (let i = 0; i <= 8; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, WH - 0.2, 0.14), frameMat); m.position.set(-HW * 0.2 + i * HW * 0.05, (WH - 0.2) / 2, -HL / 2); g.add(m); }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(HW * 0.44, 0.16, 2.6), WALL); canopy.position.set(0, WH - 0.05, -HL / 2 - 1.3); canopy.castShadow = true; g.add(canopy);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(HW * 0.44, 0.18, 0.06), mat('#d96b29', 0.6)); bar.position.set(0, WH - 0.05, -HL / 2 - 2.6); g.add(bar);
  // voûte : des arcs blancs (la charpente) et une toile translucide
  const arch = new THREE.Shape();
  const N = 28;
  for (let i = 0; i <= N; i++) { const t = i / N, x = -HW / 2 + t * HW, y = VH * (1 - Math.pow(2 * t - 1, 2)); i ? arch.lineTo(x, y) : arch.moveTo(x, y); }
  for (let i = N; i >= 0; i--) { const t = i / N, x = -HW / 2 + t * HW, y = VH * (1 - Math.pow(2 * t - 1, 2)) - 0.35; arch.lineTo(x * 0.985, Math.max(y, 0)); }
  const ribGeo = new THREE.ExtrudeGeometry(arch, { depth: 0.25, bevelEnabled: false });
  const ribs = 8;
  for (let i = 0; i < ribs; i++) {
    const r = new THREE.Mesh(ribGeo, WALL); r.position.set(0, WH, -HL / 2 + (i / (ribs - 1)) * HL - 0.12); r.castShadow = true; g.add(r);
  }
  // toile : une surface courbe semi-transparente qui laisse voir les courts
  const roofGeo = new THREE.PlaneGeometry(HW, HL, 40, 1);
  const p = roofGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = (x + HW / 2) / HW;
    p.setXYZ(i, x, WH + VH * (1 - Math.pow(2 * t - 1, 2)), p.getY(i));
  }
  roofGeo.computeVertexNormals();
  const skin = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, roughness: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  g.add(skin);
  // les pignons, vitrés
  [-1, 1].forEach(s => {
    const gable = new THREE.Mesh(new THREE.ShapeGeometry(arch), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    gable.position.set(0, WH, s * HL / 2); g.add(gable);
  });
  // une ombre portée par la toile (plus légère qu'un toit plein) : un plan invisible qui ne fait que de l'ombre, en bandes
  return g;
}

/* ---------- La vue satellite posée au sol (elle n'apparaît que dans la vue d'ensemble) ---------- */
function satellite() {
  // l'image est un recadrage de la capture : x 0 → 1179, y 600 → 1880 (pixels de la photo)
  const P = [mapToLocal(0, 600), mapToLocal(1179, 600), mapToLocal(0, 1880), mapToLocal(1179, 1880)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(p => [p.x, 0, p.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  // sens des triangles choisi pour que la face visible regarde vers le haut
  const n = (P[1].x - P[0].x) * (P[2].z - P[0].z) - (P[1].z - P[0].z) * (P[2].x - P[0].x);
  g.setIndex(n < 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]);
  const tex = new THREE.TextureLoader().load('assets/img/vue-satellite.webp', () => window.dispatchEvent(new Event('tcfv-redraw')));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0, transparent: true, opacity: 0, depthWrite: false }));
  m.position.y = 0.012; m.receiveShadow = true; m.renderOrder = -1; m.visible = false;
  // la carte se déplie en cercle autour des courts extérieurs (plutôt qu'un simple fondu)
  const reveal = { value: 0 }, center = { value: new THREE.Vector2(10.5, 0) };
  m.material.onBeforeCompile = sh => {
    sh.uniforms.uReveal = reveal; sh.uniforms.uCenter = center;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSat = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSat;\nuniform float uReveal;\nuniform vec2 uCenter;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= 1.0 - smoothstep(uReveal - 45.0, uReveal, length(vSat - uCenter));');
  };
  m.userData.reveal = reveal;
  return m;
}

export function buildSite(scene) {
  const site = new THREE.Group();
  const sat = satellite();
  site.add(sat);
  // la salle couverte (2 courts en résine ; l'entrée et le club-house sont dedans)
  const hallG = hall();
  const c = mapToLocal(717, 1671);
  hallG.position.set(c.x, 0, c.z); hallG.rotation.y = mapAngle(0, 1);
  site.add(hallG);
  scene.add(site);
  // point d'attache du club-house (il est à l'entrée de la salle) : sur le pignon sud, pour que son étiquette ne croise pas celle des courts couverts
  const entry = mapToLocal(717, 1671 + 20 / M_PER_PX);
  return {
    hallCenter: new THREE.Vector3(c.x, 0, c.z),
    hallEntry: new THREE.Vector3(entry.x, 0, entry.z),
    // la vue satellite apparaît en fondu (0 → 1) dans la vue d'ensemble
    setSatellite(k) { sat.material.opacity = Math.min(1, k * 2.5); sat.userData.reveal.value = 15 + k * k * 300; sat.visible = k > 0.01; }
  };
}
