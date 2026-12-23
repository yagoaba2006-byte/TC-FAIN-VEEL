/* =========================================================
   Les deux joueurs : mannequin articulé (rig Mixamo) posé à la main.
   Chaque pose est décrite par des directions de membres, puis on oriente
   les os vers ces directions. Les poses : attente, préparation,
   frappe, accompagnement. Tout est piloté par l'avancement du défilement.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Directions dans le repère du joueur : il regarde vers +Z, sa droite est -X.
   Les bras sont exprimés dans le repère du buste (qui pivote avec yaw). */
const POSES = {
  ready: {
    crouch: 0.55, lean: 0.22, yaw: 0, hipYaw: 0,
    ra: V(-0.25, -0.8, 0.55), rf: V(0.2, -0.25, 1),
    la: V(0.25, -0.8, 0.55), lf: V(-0.3, -0.2, 1), rk: V(0.35, 0.45, 1)
  },
  back: {
    crouch: 0.62, lean: 0.2, yaw: -1.15, hipYaw: -0.55,
    ra: V(-0.9, -0.3, -0.35), rf: V(-0.35, 0.25, -0.9),
    la: V(0.35, -0.15, 0.95), lf: V(0.45, -0.05, 0.9), rk: V(-0.35, 0.75, -0.6)
  },
  contact: {
    crouch: 0.5, lean: 0.25, yaw: -0.05, hipYaw: 0,
    ra: V(-0.55, -0.6, 0.6), rf: V(-0.3, -0.2, 1),
    la: V(0.45, -0.75, 0.5), lf: V(0.55, -0.35, 0.75), rk: V(-0.85, 0.05, 0.5)
  },
  follow: {
    crouch: 0.4, lean: 0.12, yaw: 0.95, hipYaw: 0.45,
    ra: V(0.35, 0.3, 0.9), rf: V(0.9, 0.45, -0.15),
    la: V(0.35, -0.7, -0.35), lf: V(-0.1, -0.4, 0.9), rk: V(0.45, 0.8, -0.4)
  }
};
const KEYS = ['crouch', 'lean', 'yaw', 'hipYaw'];
const LIMBS = ['ra', 'rf', 'la', 'lf', 'rk'];
function mix(a, b, t, out) {
  for (const k of KEYS) out[k] = lerp(a[k], b[k], t);
  for (const k of LIMBS) (out[k] || (out[k] = new THREE.Vector3())).copy(a[k]).lerp(b[k], t).normalize();
  return out;
}

/* Phase du coup selon l'écart d (en sections) avec l'instant de frappe */
function swingPose(d, out) {
  const P = POSES;
  if (d < -0.5 || d > 0.6) return mix(P.ready, P.ready, 0, out);
  if (d < -0.13) return mix(P.ready, P.back, smooth((d + 0.5) / 0.37), out);
  if (d < 0) { const t = (d + 0.13) / 0.13; return mix(P.back, P.contact, t * t, out); }
  if (d < 0.17) return mix(P.contact, P.follow, smooth(d / 0.17), out);
  return mix(P.follow, P.ready, smooth((d - 0.17) / 0.43), out);
}

/* ---------- La raquette tenue en main ----------
   Proportions d'une vraie raquette (68,5 cm, tamis ~ 27 x 33 cm) : cadre profilé,
   gorge ouverte, cordage serré, grip avec surgrip blanc et capuchon.
   L'origine du groupe est dans la paume ; le manche descend, le tamis monte. */
function stringTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 320); x.strokeStyle = '#fff';
  x.lineWidth = 2.6;
  for (let i = 0; i < 16; i++) { const px = 8 + i * (240 / 15); x.beginPath(); x.moveTo(px, 0); x.lineTo(px, 320); x.stroke(); }   // 16 montants
  x.lineWidth = 2.2;
  for (let j = 0; j < 19; j++) { const py = 8 + j * (304 / 18); x.beginPath(); x.moveTo(0, py); x.lineTo(256, py); x.stroke(); }    // 19 travers
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  return t;
}
const STRINGS = typeof document !== 'undefined' ? stringTexture() : null;
function ovalPath(path, rx, ry, cy, ccw) {
  // ovale de raquette : un peu plus large en haut qu'en bas
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const a = (ccw ? -1 : 1) * i / N * Math.PI * 2;
    const sy = Math.sin(a), w = rx * (1 + 0.08 * sy);
    const px = Math.cos(a) * w, py = cy + sy * ry;
    if (i === 0) path.moveTo(px, py); else path.lineTo(px, py);
  }
}
function makeRacket(colors) {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: colors.frame, roughness: 0.32, metalness: 0.15 });
  const accent = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.35, metalness: 0.1 });
  const grip = new THREE.MeshStandardMaterial({ color: colors.grip, roughness: 0.85 });
  const HC = 0.42;                                    // centre du tamis, au-dessus de la paume
  const RX = 0.128, RY = 0.162, T = 0.011;            // demi-largeur, demi-hauteur, épaisseur du cadre
  // cadre : un anneau ovale extrudé, avec un léger biseau
  const outer = new THREE.Shape(); ovalPath(outer, RX + T, RY + T, 0, false);
  const hole = new THREE.Path(); ovalPath(hole, RX, RY, 0, true); outer.holes.push(hole);
  const ringGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2, curveSegments: 64 });
  ringGeo.translate(0, 0, -0.009);
  const ring = new THREE.Mesh(ringGeo, frame); ring.position.y = HC; g.add(ring);
  // bande de couleur le long du cadre (comme sur les vraies raquettes)
  const stripeShape = new THREE.Shape(); ovalPath(stripeShape, RX + T + 0.0005, RY + T + 0.0005, 0, false);
  const stripeHole = new THREE.Path(); ovalPath(stripeHole, RX + T - 0.003, RY + T - 0.003, 0, true); stripeShape.holes.push(stripeHole);
  const stripeGeo = new THREE.ExtrudeGeometry(stripeShape, { depth: 0.006, bevelEnabled: false, curveSegments: 64 }); stripeGeo.translate(0, 0, -0.003);
  const stripe = new THREE.Mesh(stripeGeo, accent); stripe.position.y = HC; g.add(stripe);
  // cordage
  const strings = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2.1, RY * 2.05), new THREE.MeshStandardMaterial({ color: '#f6f6f2', alphaMap: STRINGS, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6 }));
  const clip = new THREE.Shape(); ovalPath(clip, RX, RY, 0, false);
  strings.geometry = new THREE.ShapeGeometry(clip, 48);
  const uv = strings.geometry.attributes.uv, pos = strings.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (RX * 2.2) + 0.5, pos.getY(i) / (RY * 2) + 0.5);
  strings.position.y = HC; g.add(strings);
  // antivibrateur orange
  const damp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.012), new THREE.MeshStandardMaterial({ color: '#d96b29', roughness: 0.5 }));
  damp.position.set(0, HC - RY + 0.02, 0); g.add(damp);
  // gorge ouverte : deux bras qui rejoignent le manche, et un pont sous le tamis
  const tube = (a, b, r, mat) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, d.length(), 12), mat);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(m); return m;
  };
  const base = HC - RY - T * 0.5;
  tube(new THREE.Vector3(-0.072, base + 0.03, 0), new THREE.Vector3(-0.012, 0.11, 0), 0.0085, frame);
  tube(new THREE.Vector3(0.072, base + 0.03, 0), new THREE.Vector3(0.012, 0.11, 0), 0.0085, frame);
  tube(new THREE.Vector3(-0.066, base + 0.012, 0), new THREE.Vector3(0.066, base + 0.012, 0), 0.0065, frame);
  // cœur du manche (sous le grip) et grip octogonal avec surgrip
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.05, 8), frame); shaft.position.y = 0.09; g.add(shaft);
  const gripTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 256); x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 3;
    for (let y = -64; y < 320; y += 22) { x.beginPath(); x.moveTo(0, y); x.lineTo(64, y + 26); x.stroke(); }   // enroulement en spirale
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  grip.map = gripTex;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.0165, 0.18, 8), grip); handle.position.y = -0.025; g.add(handle);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.017, 0.014, 8), accent); cap.position.y = -0.121; g.add(cap);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  const center = new THREE.Object3D(); center.position.y = HC; g.add(center);
  g.userData.head = center;
  return g;
}

/* Personnages Mixamo (Adobe) : peau, cheveux et vêtements d'origine.
   On les met à la bonne taille (en mètres) et on règle les cheveux pour un rendu propre. */
export async function loadPlayerModel(url, height) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const tpl = gltf.scene;
  tpl.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tpl, true);
  tpl.scale.multiplyScalar(height / (box.max.y - box.min.y));
  tpl.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (/hair|lash/i.test(m.name + o.name)) { m.transparent = false; m.alphaTest = 0.45; m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.depthWrite = true; }
        if ('metalness' in m) { m.metalness = 0; m.roughness = Math.max(m.roughness ?? 0.8, 0.6); }
        m.envMapIntensity = 0.6;
      });
    }
  });
  return tpl;
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(facing, template, racketColors) {
    this.root = new THREE.Group();
    this.body = cloneSkinned(template);
    this.root.add(this.body);
    this.facing = facing;                       // +1 : regarde vers +Z (joueur du fond), -1 : vers -Z
    this.root.rotation.y = facing > 0 ? 0 : Math.PI;
    this.b = {};
    this.body.traverse(o => { if (o.isBone) this.b[o.name.replace(/^mixamorig:?/, '')] = o; });
    this.rest = new Map();
    for (const k in this.b) this.rest.set(this.b[k], { q: this.b[k].quaternion.clone(), p: this.b[k].position.clone() });
    this.pose = {};
    this.body.updateMatrixWorld(true);
    this.b.Hips.getWorldPosition(_a); this.hipH = _a.y;
    this.b.Hips.getWorldScale(_s); this.unit = 1 / _s.y; // mètres -> unités du squelette
    this.b.LeftToeBase.getWorldPosition(_b); this.toeH = _b.y;  // hauteur de l'orteil au repos
    this.racket = makeRacket(racketColors || { frame: '#1d1d1f', accent: '#d96b29', grip: '#f4f4f0' });
    this.root.add(this.racket);
  }

  /* oriente l'os pour que son enfant soit dans la direction worldDir */
  aim(bone, child, worldDir) {
    bone.updateWorldMatrix(true, false);
    child.updateWorldMatrix(false, false);
    bone.getWorldPosition(_a); child.getWorldPosition(_b);
    _d.subVectors(_b, _a).normalize();
    _q.setFromUnitVectors(_d, worldDir);
    bone.getWorldQuaternion(_q2);
    _q2.premultiply(_q);
    bone.parent.getWorldQuaternion(_q3).invert();
    bone.quaternion.copy(_q3.multiply(_q2));
    bone.updateWorldMatrix(false, true);
  }
  /* tourne l'os autour d'un axe du monde */
  turn(bone, axis, ang) {
    bone.updateWorldMatrix(true, false);
    _q.setFromAxisAngle(axis, ang);
    bone.getWorldQuaternion(_q2); _q2.premultiply(_q);
    bone.parent.getWorldQuaternion(_q3).invert();
    bone.quaternion.copy(_q3.multiply(_q2));
    bone.updateWorldMatrix(false, true);
  }

  /* pose : d = écart avec la prochaine (ou dernière) frappe ; move = vitesse latérale */
  apply(d, move, stepPhase, lookAt, split) {
    const P = swingPose(d, this.pose), b = this.b;
    for (const [bone, r] of this.rest) { bone.quaternion.copy(r.q); bone.position.copy(r.p); }
    this.root.updateMatrixWorld(true);
    this.root.getWorldQuaternion(_q); const rq = _q.clone();
    const W = v => v.clone().applyQuaternion(rq);           // repère joueur -> monde
    const yawQ = new THREE.Quaternion().setFromAxisAngle(UP, P.yaw);
    const hipQ = new THREE.Quaternion().setFromAxisAngle(UP, P.hipYaw);
    const T = v => v.clone().applyQuaternion(yawQ).applyQuaternion(rq);  // repère buste -> monde

    // bassin : il descend avec la flexion et pivote un peu
    // petit saut d'appel (split-step) quand l'adversaire frappe, rebond des pas chassés
    const hop = split ? split * 0.07 : 0;
    b.Hips.position.y = this.rest.get(b.Hips).p.y - P.crouch * 0.16 * this.unit + Math.abs(Math.sin(stepPhase)) * move * 0.04 * this.unit;
    this.turn(b.Hips, UP, P.hipYaw);
    // jambes : genoux fléchis, pas chassés quand il se déplace
    const st = Math.sin(stepPhase) * move;
    [['Left', 1], ['Right', -1]].forEach(([s, side]) => {
      const spread = 0.2 + 0.18 * side * st * side;
      const thigh = V(side * spread, -1, 0.8 * P.crouch).applyQuaternion(hipQ);
      const shin = V(side * 0.06, -1, -0.55 * P.crouch).applyQuaternion(hipQ);
      this.aim(b[s + 'UpLeg'], b[s + 'Leg'], W(thigh));
      this.aim(b[s + 'Leg'], b[s + 'Foot'], W(shin));
      this.aim(b[s + 'Foot'], b[s + 'ToeBase'], W(V(side * 0.15, -0.45, 1).applyQuaternion(hipQ)));
    });
    // buste : penché vers l'avant puis tourné pour armer le coup
    this.aim(b.Spine, b.Spine1, W(V(0, 1, P.lean)));
    this.turn(b.Spine1, W(UP), (P.yaw - P.hipYaw) * 0.5);
    this.turn(b.Spine2, W(UP), (P.yaw - P.hipYaw) * 0.5);
    this.aim(b.Neck, b.Head, W(V(0, 1, -0.05)));
    // la tête suit la balle (dans la limite de ce qu'un cou peut tourner)
    if (lookAt) {
      b.Head.getWorldPosition(_a);
      _d.subVectors(lookAt, _a); const fw = W(new THREE.Vector3(0, 0, 1));
      const ang = Math.atan2(_d.x * fw.z - _d.z * fw.x, _d.x * fw.x + _d.z * fw.z);   // angle entre l'avant du joueur et la balle
      this.turn(b.Head, W(UP), clamp(-ang - P.yaw, -1.1, 1.1) * 0.85);
    } else this.turn(b.Head, W(UP), -P.yaw * 0.75);
    // bras
    this.aim(b.RightArm, b.RightForeArm, T(P.ra));
    this.aim(b.RightForeArm, b.RightHand, T(P.rf));
    this.aim(b.LeftArm, b.LeftForeArm, T(P.la));
    this.aim(b.LeftForeArm, b.LeftHand, T(P.lf));
    // pieds au sol : on recale le bassin sur le pied le plus bas
    this.body.updateMatrixWorld(true);
    b.LeftToeBase.getWorldPosition(_a); b.RightToeBase.getWorldPosition(_b);
    const low = Math.min(_a.y, _b.y) - this.root.position.y;
    b.Hips.position.y += (this.toeH - low + hop) * this.unit;
    this.body.updateMatrixWorld(true);
    // raquette : manche dans la main, tamis dans la direction de la pose
    b.RightHand.getWorldPosition(_a); b.RightForeArm.getWorldPosition(_b);
    _d.subVectors(_a, _b).normalize();
    _a.addScaledVector(_d, 0.07);                         // la paume, un peu après le poignet
    const shaft = T(P.rk);
    const fwd = W(new THREE.Vector3(0, 0, 1));
    const zf = fwd.clone().addScaledVector(shaft, -fwd.dot(shaft));
    if (zf.lengthSq() < 1e-4) zf.set(0, 1, 0); zf.normalize();
    const xf = new THREE.Vector3().crossVectors(shaft, zf);
    const m = new THREE.Matrix4().makeBasis(xf, shaft, zf);
    const wq = new THREE.Quaternion().setFromRotationMatrix(m);
    this.root.worldToLocal(this.racket.position.copy(_a));
    this.root.getWorldQuaternion(_q).invert();
    this.racket.quaternion.copy(_q.multiply(wq));
    this.root.updateMatrixWorld(true);
  }

  /* centre du tamis en coordonnées monde */
  racketCenter(out) { return this.racket.userData.head.getWorldPosition(out); }
}

export { POSES, swingPose };
