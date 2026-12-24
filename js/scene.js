/* =========================================================
   Tennis Club de Fains-Véel — la salle blanche en 3D
   Un court en terre battue dans une salle blanche, deux joueurs qui
   s'échangent la balle au fil du défilement. La caméra glisse sur une
   courbe entre les points de vue, la lumière tourne et fait bouger les ombres.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { loadPlayerModel, Player } from './players.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { buildSite } from './site.js';
import { EffectComposer } from './vendor/EffectComposer.js';
import { RenderPass } from './vendor/RenderPass.js';
import { ShaderPass } from './vendor/ShaderPass.js';
import { OutputPass } from './vendor/OutputPass.js';
import { FXAAShader } from './vendor/FXAAShader.js';

const canvas = document.getElementById('scene');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(window.innerWidth, window.innerHeight) < 700;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: /[?&]capture=1/.test(location.search) });
} catch (e) {
  document.documentElement.classList.add('no-3d');
  throw e;
}
// Netteté adaptative : on part d'une bonne résolution et on la baisse toute seule
// si l'appareil n'arrive pas à suivre, pour garder un défilement fluide (~60 images/s).
const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
let dpr = maxDpr;
renderer.setPixelRatio(dpr);
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

/* ---------- Lissage : rendu multi-échantillonné (MSAA x4) puis FXAA ----------
   La scène est dessinée dans une image à 4 échantillons par pixel (bords nets, sans escaliers),
   les couleurs sont converties pour l'écran, puis un passage FXAA adoucit ce qui reste
   (fils du grillage, lignes fines au loin, cheveux). */
const msaaSamples = renderer.capabilities.isWebGL2 === false ? 0 : Math.min(4, renderer.capabilities.maxSamples || 4);
const composerTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: msaaSamples });
const composer = new EffectComposer(renderer, composerTarget);
composer.addPass(new RenderPass(null, null));
composer.addPass(new OutputPass());
const fxaaPass = new ShaderPass(FXAAShader);
composer.addPass(fxaaPass);
function sizeComposer(w, h) {
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  fxaaPass.material.uniforms.resolution.value.set(1 / (w * dpr), 1 / (h * dpr));
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;   // ombres filtrées (douces avec radius)

const WHITE = new THREE.Color('#ffffff');
const scene = new THREE.Scene();
// le blanc du fond est « sur-exposé » pour ressortir parfaitement blanc après la conversion d'écran
const PURE_WHITE = new THREE.Color(1, 1, 1).multiplyScalar(6);
scene.background = PURE_WHITE;
scene.fog = new THREE.Fog(new THREE.Color(1, 1, 1).multiplyScalar(1.6), 22, 80);   // un blanc un peu plus clair : l'horizon se fond dans le fond blanc
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 1200);

/* ---------- Lumières : une lumière principale qui tourne, et une douce ---------- */
scene.add(new THREE.HemisphereLight('#ffffff', '#dedcd6', 0.8));
const sun = new THREE.DirectionalLight('#ffffff', 3.9);
sun.castShadow = true;
const shadowRes = small ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize);
sun.shadow.mapSize.set(shadowRes, shadowRes);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 110 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = small ? 3 : 4;
scene.add(sun, sun.target);

/* ---------- Matières ---------- */
const matte = (c = '#f4f4f2') => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0 });
const floorMat = matte('#f9f9f8');
// le sol est repoussé un peu en profondeur : la vue satellite posée juste dessus ne scintille pas au loin
Object.assign(floorMat, { polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
const slabMat = matte('#ebebe8');
const clayMat = matte('#d96b29');   // terre battue, orange du logo
const lineMat = matte('#ffffff');

/* ---------- Le sol infini ---------- */
const floor = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

/* ---------- Le vrai lieu : la vue satellite au sol et la salle couverte ---------- */
const SITE = buildSite(scene);

/* ---------- Le court (dimensions réelles, en mètres) ---------- */
const court = new THREE.Group();
scene.add(court);
const L = 23.77, W = 10.97, S = 8.23, SV = 6.40;
const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 7, 0.08, L + 10), slabMat);
slab.position.y = 0.04; slab.receiveShadow = true; slab.castShadow = true;
court.add(slab);
// la terre battue : grain fin et traces de traîne, pour que la lumière accroche la surface
function clayTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) { const v = 100 + Math.random() * 56; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5); }
  g.globalAlpha = 0.035;                                  // passages du filet de traîne
  for (let i = 0; i < 70; i++) { const y = Math.random() * 512; g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(0, y, 512, 2 + Math.random() * 5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 6);
  t.anisotropy = MAX_ANISO;
  return t;
}
const clayBump = clayTexture();
// terre battue mate : pas de carte de brillance (elle faisait scintiller les courts), relief plus doux
clayMat.bumpMap = clayBump; clayMat.bumpScale = 0.35; clayMat.roughness = 1;
const clay = new THREE.Mesh(new THREE.BoxGeometry(W + 2.4, 0.012, L + 5), clayMat);
clay.position.y = 0.08 + 0.006; clay.receiveShadow = true;
court.add(clay);
// lignes : bandes blanches posées à plat sur la terre battue
function line(x, z, w, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, d), lineMat);
  m.position.set(x, 0.092 + 0.003, z); m.receiveShadow = true;
  court.add(m);
}
const lw = 0.05;
line(-W / 2, 0, lw, L); line(W / 2, 0, lw, L);            // couloirs doubles
line(-S / 2, 0, lw, L); line(S / 2, 0, lw, L);            // lignes de simple
line(0, -L / 2, W, lw * 2); line(0, L / 2, W, lw * 2);    // lignes de fond
line(0, -SV, S, lw); line(0, SV, S, lw);                  // lignes de service
line(0, 0, lw, SV * 2);                                   // ligne médiane de service
line(0, -L / 2 + 0.1, lw, 0.2); line(0, L / 2 - 0.1, lw, 0.2); // marques centrales

/* ---------- Le filet : maille sombre, bande blanche, poteaux verts ----------
   Il s'affaisse au centre (1,07 m aux poteaux, 0,914 m au milieu) et
   sa maille projette une ombre quadrillée sur la terre battue. */
const G0 = 0.092;                                     // niveau de la surface de jeu
const netW = W + 1.83, postH = 1.07, midH = 0.914;
const topY = x => G0 + midH + (postH - midH) * Math.pow(Math.abs(x) / (netW / 2), 1.6);
function meshTexture(size, line) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size); g.strokeStyle = '#fff'; g.lineWidth = line;
  g.beginPath(); g.moveTo(0, line / 2); g.lineTo(size, line / 2); g.moveTo(line / 2, 0); g.lineTo(line / 2, size); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function netGeometry() {
  const geo = new THREE.PlaneGeometry(netW, 1, 120, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), top = pos.getY(i) > 0;
    pos.setY(i, top ? topY(x) - 0.03 : G0 + 0.02);
  }
  geo.computeVertexNormals();
  return geo;
}
// ce qu'on voit : une maille sombre fine, légèrement transparente
const netTex = meshTexture(64, 7); netTex.repeat.set(netW / 0.045, 1 / 0.045); netTex.anisotropy = MAX_ANISO;
const netMat = new THREE.MeshStandardMaterial({ color: '#1e2a24', alphaMap: netTex, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, roughness: 0.9 });
const net = new THREE.Mesh(netGeometry(), netMat);
court.add(net);
// ce qui fait l'ombre : la même maille, plus large, invisible à l'écran
const netShadowTex = meshTexture(64, 14); netShadowTex.repeat.set(netW / 0.09, 1 / 0.09);
const netShadow = new THREE.Mesh(netGeometry(), new THREE.MeshBasicMaterial({ alphaMap: netShadowTex, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }));
netShadow.castShadow = true;
court.add(netShadow);
// bande blanche et câble qui suivent l'affaissement
const bandPts = []; for (let i = 0; i <= 60; i++) { const x = -netW / 2 + netW * i / 60; bandPts.push(new THREE.Vector3(x, topY(x) - 0.025, 0)); }
const bandCurve = new THREE.CatmullRomCurve3(bandPts);
const band = new THREE.Mesh(new THREE.TubeGeometry(bandCurve, 120, 0.032, 6, false), matte('#ffffff'));
band.scale.z = 0.45; band.castShadow = true; court.add(band);
// sangle centrale
const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, midH, 0.012), matte('#ffffff'));
strap.position.set(0, G0 + midH / 2, 0); strap.castShadow = true; court.add(strap);
// poteaux vert foncé, avec leur manivelle
const postMat = new THREE.MeshStandardMaterial({ color: '#1f3b2c', roughness: 0.45, metalness: 0.35 });
[-1, 1].forEach(s => {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, postH + 0.03, 24), postMat);
  post.position.set(s * netW / 2, G0 + (postH + 0.03) / 2, 0); post.castShadow = true; court.add(post);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), postMat);
  cap.position.set(s * netW / 2, G0 + postH + 0.03, 0); court.add(cap);
  const crank = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.16), postMat);
  crank.position.set(s * netW / 2, G0 + 0.85, 0.09); crank.castShadow = true; court.add(crank);
});

/* ---------- Le deuxième court extérieur, juste à côté (comme sur place) ---------- */
const court2 = court.clone(true);
court2.position.x = 21;
scene.add(court2);
// grillage autour des deux courts : poteaux, lisse haute et un treillis très léger
{
  const fence = new THREE.Group(), x0 = -9.2, x1 = 30.2, z0 = -17.2, z1 = 17.2, FH = 2.6;
  const fMat = new THREE.MeshStandardMaterial({ color: '#1f3b2c', roughness: 0.5, metalness: 0.3 });
  const meshMat = new THREE.MeshBasicMaterial({ color: '#1f3b2c', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  const side = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 3), ang = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, FH, 8), fMat);
      p.position.set(ax + (bx - ax) * t, FH / 2, az + (bz - az) * t); p.castShadow = true; fence.add(p);
    }
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 8), fMat);
    rail.rotation.set(Math.PI / 2, 0, 0); rail.rotation.order = 'YXZ'; rail.rotation.y = ang;
    rail.position.set((ax + bx) / 2, FH, (az + bz) / 2); fence.add(rail);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(len, FH), meshMat);
    net.rotation.y = ang + Math.PI / 2; net.position.set((ax + bx) / 2, FH / 2, (az + bz) / 2); fence.add(net);
  };
  // seuls les côtés du fond et de droite : les deux autres resteraient pile devant la caméra (accueil, tableau d'affichage)
  side(x0, z0, x1, z0); side(x1, z0, x1, z1);
  // les mâts d'éclairage (les courts sont éclairés le soir)
  [[x0 - 0.4, z0 - 0.4], [x1 + 0.4, z0 - 0.4], [x1 + 0.4, 0], [x1 + 0.4, z1 + 0.4], [10.5, z0 - 0.4]].forEach(([x, z]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 9, 10), fMat); m.position.set(x, 4.5, z); m.castShadow = true; fence.add(m);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.45), matte('#f4f4f2')); lamp.position.set(x, 9.05, z);
    lamp.lookAt(x < 0 ? 0 : x > 21 ? 21 : 10.5, 0, 0); lamp.castShadow = true; fence.add(lamp);
  });
  scene.add(fence);
}

/* ---------- Jeux d'ombres : le feuillage d'un grand arbre hors champ ----------
   Une ramure invisible au-dessus d'un côté du court : seule son ombre se voit,
   des taches de lumière douces qui bougent quand la lumière tourne avec le défilement. */
function foliageTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 1024, 1024); g.fillStyle = '#fff';
  const rnd = (a, b) => a + Math.random() * (b - a);
  // grappes de feuilles, plus denses vers le bord (le tronc est hors champ)
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;   // plus dense au centre, clairsemé sur les bords
  for (let k = 0; k < 55; k++) {
    const cx = 512 + gauss() * 520, cy = 512 + gauss() * 520;
    const R = rnd(35, 100);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
      g.save(); g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.rotate(Math.random() * Math.PI);
      g.beginPath(); g.ellipse(0, 0, rnd(7, 15), rnd(3, 7), 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
  // quelques branches
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    let x = rnd(200, 824), y = 0, w = rnd(8, 14); g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 6; i++) { x += rnd(-70, 70); y += rnd(80, 160); g.lineTo(x, y); }
    g.lineWidth = w; g.stroke();
  }
  return new THREE.CanvasTexture(c);
}
const foliage = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ alphaMap: foliageTexture(), alphaTest: 0.5, colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
foliage.rotation.x = -Math.PI / 2; foliage.position.set(-1, 10, 1); foliage.castShadow = true;
scene.add(foliage);

/* ---------- La chaise d'arbitre, au bord du filet ---------- */
function umpireChair() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#1f3b2c', roughness: 0.45, metalness: 0.4 });
  const wood = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.7 });
  const tube = (a, b, r = 0.025) => {
    const d = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), metal);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true; g.add(m); return m;
  };
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const top = 1.55;
  // quatre pieds légèrement écartés
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => tube(P(sx * 0.48, 0, sz * 0.42), P(sx * 0.3, top, sz * 0.3)));
  // traverses et barreaux de l'échelle (côté extérieur, +x)
  [0.45, 0.85, 1.25].forEach(y => {
    const k = 0.48 - (0.18 * y / top);
    tube(P(k, y, -k + 0.06), P(k, y, k - 0.06), 0.02);
    tube(P(-k, y, -k + 0.06), P(-k, y, k - 0.06), 0.018);
  });
  [0.3, 0.6, 0.9, 1.2].forEach(y => { const k = 0.48 - (0.18 * y / top); tube(P(-k + 0.05, y, -k), P(k - 0.05, y, -k), 0.016); tube(P(-k + 0.05, y, k), P(k - 0.05, y, k), 0.016); });
  // plateforme, siège et dossier
  const plat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.72), wood); plat.position.y = top; plat.castShadow = plat.receiveShadow = true; g.add(plat);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.46), wood); seat.position.set(0.08, top + 0.45, 0); seat.castShadow = true; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.46), wood); back.position.set(0.32, top + 0.72, 0); back.castShadow = true; g.add(back);
  [[0.3, -0.24], [0.3, 0.24], [-0.15, -0.24], [-0.15, 0.24]].forEach(([x, z]) => tube(P(x, top, z), P(x, top + 0.45, z), 0.018));
  [-0.25, 0.25].forEach(z => tube(P(-0.18, top + 0.68, z), P(0.32, top + 0.68, z), 0.018));        // accoudoirs
  // tablette devant l'arbitre
  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.6), wood); desk.position.set(-0.34, top + 0.6, 0); desk.castShadow = true; g.add(desk);
  return g;
}
const chair = umpireChair();
chair.position.set(W / 2 + 0.92 + 1.1, 0.092, 0);   // derrière le poteau, côté droit du court
court.add(chair);

/* ---------- Le tableau d'affichage du stade ----------
   Il se dresse derrière le fond du court. Son écran affiche l'agenda puis le contact,
   ligne par ligne, comme un vrai tableau de stade. */
const BW = 8, BH = 3.6, BY = 2.35;             // écran : 8 m x 3,6 m, bas de l'écran à 2,35 m
const boardCanvas = document.createElement('canvas'); boardCanvas.width = 2304; boardCanvas.height = Math.round(2304 * BH / BW);
const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.anisotropy = MAX_ANISO;
boardTex.generateMipmaps = true; boardTex.minFilter = THREE.LinearMipmapLinearFilter;
const board = new THREE.Group();
{
  const P = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; board.add(m); return m; };
  const steel = new THREE.MeshStandardMaterial({ color: '#1c2120', roughness: 0.34, metalness: 0.75, envMapIntensity: 1.2 });
  const black = new THREE.MeshStandardMaterial({ color: '#060807', roughness: 0.8 });
  const green = new THREE.MeshStandardMaterial({ color: '#04815f', roughness: 0.45, metalness: 0.2 });
  const orange = new THREE.MeshStandardMaterial({ color: '#d2602a', roughness: 0.45, metalness: 0.2 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#d9d8d3', roughness: 0.95 });
  const cy = BY + BH / 2;
  // caisson du tableau : arêtes arrondies, métal sombre qui accroche la lumière
  P(new RoundedBoxGeometry(BW + 0.56, BH + 0.56, 0.46, 4, 0.07), steel, 0, cy, -0.05);
  P(new THREE.BoxGeometry(BW + 0.1, BH + 0.1, 0.04), black, 0, cy, 0.19, false);          // cadre noir autour de l'écran
  // liserés aux couleurs du club : vert en haut, orange en bas
  P(new RoundedBoxGeometry(BW + 0.6, 0.12, 0.5, 2, 0.04), green, 0, BY + BH + 0.3, -0.05);
  P(new RoundedBoxGeometry(BW + 0.6, 0.07, 0.5, 2, 0.03), orange, 0, BY - 0.3, -0.05);
  // l'écran à LED
  P(new THREE.PlaneGeometry(BW, BH), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }), 0, cy, 0.215, false);
  // vitre de protection : un reflet très léger
  P(new THREE.PlaneGeometry(BW, BH), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, roughness: 0.06, metalness: 1, envMapIntensity: 2.2, depthWrite: false }), 0, cy, 0.225, false);
  // plaque du club sous le tableau, avec le logo
  const logoTex = new THREE.TextureLoader().load('assets/logo/logo-tc-fains-veel-600.webp', t => { idleFrames = 0; }); logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = MAX_ANISO;
  const plateW = 3.1, plateH = plateW * 258 / 600 + 0.18;
  P(new RoundedBoxGeometry(plateW + 0.24, plateH + 0.1, 0.12, 2, 0.04), steel, 0, BY - 0.42 - plateH / 2, 0);
  P(new THREE.PlaneGeometry(plateW + 0.1, plateH - 0.04), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), 0, BY - 0.42 - plateH / 2, 0.065, false);
  P(new THREE.PlaneGeometry(plateW - 0.1, (plateW - 0.1) * 258 / 600), new THREE.MeshStandardMaterial({ map: logoTex, transparent: true, roughness: 0.6 }), 0, BY - 0.42 - plateH / 2, 0.07, false);
  // poteaux en acier, platines et socles en béton
  [-1, 1].forEach(sx => {
    P(new RoundedBoxGeometry(0.28, BY + 0.2, 0.28, 2, 0.03), steel, sx * 3.15, (BY + 0.2) / 2, -0.12);
    P(new THREE.BoxGeometry(0.62, 0.05, 0.62), steel, sx * 3.15, 0.21, -0.12);
    P(new RoundedBoxGeometry(0.78, 0.2, 0.78, 2, 0.04), concrete, sx * 3.15, 0.1, -0.12);
  });
  // contreventement à l'arrière
  const brace = (a, b) => { const d = new THREE.Vector3().subVectors(b, a); const m = P(new THREE.CylinderGeometry(0.025, 0.025, d.length(), 8), steel, 0, 0, 0); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  brace(new THREE.Vector3(-3.15, 0.4, -0.3), new THREE.Vector3(3.15, BY - 0.1, -0.3));
  brace(new THREE.Vector3(3.15, 0.4, -0.3), new THREE.Vector3(-3.15, BY - 0.1, -0.3));
  // deux projecteurs sur le dessus, penchés vers l'écran
  [-1, 1].forEach(sx => {
    P(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), steel, sx * 2.6, BY + BH + 0.6, -0.05);
    const lamp = P(new RoundedBoxGeometry(0.42, 0.2, 0.26, 2, 0.04), steel, sx * 2.6, BY + BH + 0.88, 0.1);
    lamp.rotation.x = 0.55;
    const lens = P(new THREE.PlaneGeometry(0.36, 0.14), new THREE.MeshBasicMaterial({ color: '#fff6e0', toneMapped: false }), 0, -0.101, 0, false);
    lamp.add(lens); lens.position.set(0, -0.101, 0.02); lens.rotation.x = Math.PI / 2;
  });
}
// sur le côté du court, tourné vers le centre
board.position.set(-12, 0.092, -9.5); board.rotation.y = Math.atan2(12, 9.5);
scene.add(board);

const BOARD = {
  accueil: { title: 'TC FAINS-VÉEL', rows: [['', 'Tennis et pickleball'], ['', 'Toute l\u2019année']] },
  club: { title: 'TC FAINS-VÉEL', rows: [['', 'Tennis et pickleball'], ['', 'Toute l\u2019année']] },
  jouer: { title: 'TC FAINS-VÉEL', rows: [['', 'Tennis et pickleball'], ['', 'Toute l\u2019année']] },
  agenda: { title: 'AGENDA', rows: [['Nov.', 'Tournoi indoor', 'Courts couverts'], ['Août', 'Tournoi outdoor', 'Courts extérieurs'], ['À venir', 'Portes ouvertes', 'Au club'], ['À venir', 'Journée du sport', 'Avec la mairie']] },
  contact: { title: 'CONTACT', big: '06 78 59 47 81', rows: [['', 'contact.tcfv@gmail.com'], ['', '27 rue du Stade, Fains-Véel']] }
};
let boardMode = null, boardT0 = 0, boardDone = false;
const FONT = '"Archivo", system-ui, sans-serif';
const boardLogo = new Image(); boardLogo.onload = () => { boardDone = false; boardT0 = -10; }; boardLogo.src = 'assets/logo/embleme.png';
/* Rendu « vraies LED » : on dessine le contenu en haute résolution, on le réduit à la grille
   de LED (une case = une LED), puis on l'affiche en points ronds avec un léger halo lumineux. */
const LED = 4;                                                      // pas d'une LED, en pixels de texture
const srcCv = document.createElement('canvas'); srcCv.width = boardCanvas.width; srcCv.height = boardCanvas.height;
const gridCv = document.createElement('canvas'); gridCv.width = Math.ceil(srcCv.width / LED); gridCv.height = Math.ceil(srcCv.height / LED);
const tmpCv = document.createElement('canvas'); tmpCv.width = srcCv.width; tmpCv.height = srcCv.height;
function dotPattern(ctx, color, r) {
  const c = document.createElement('canvas'); c.width = c.height = LED; const x = c.getContext('2d');
  x.fillStyle = color; x.beginPath(); x.arc(LED / 2, LED / 2, r, 0, Math.PI * 2); x.fill();
  return ctx.createPattern(c, 'repeat');
}
const OFF = dotPattern(boardCanvas.getContext('2d'), '#0d1914', LED * 0.34);
const MASK = dotPattern(tmpCv.getContext('2d'), '#fff', LED * 0.47);
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function drawBoard(mode, k) {
  const d = BOARD[mode] || BOARD.accueil, W = srcCv.width, H = srcCv.height;
  const f = window.innerWidth < window.innerHeight ? 1.25 : 1;      // sur téléphone, plus gros caractères
  // 1) le contenu, net, sur fond noir
  const c = srcCv.getContext('2d');
  c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const pad = 96, A = clamp(k * 3, 0, 1);
  c.textBaseline = 'alphabetic'; c.globalAlpha = A;
  c.fillStyle = '#ffffff'; c.font = `800 ${Math.round(104 * f)}px ${FONT}`; c.fillText(d.title, pad, 66 + 104 * f);
  c.fillStyle = '#ff7a33'; c.fillRect(pad, 92 + 104 * f, 150, 12);
  if (boardLogo.complete && boardLogo.naturalWidth) { const lh = 170 * f, lw2 = lh * boardLogo.naturalWidth / boardLogo.naturalHeight; c.drawImage(boardLogo, W - pad - lw2, 40, lw2, lh); }
  c.fillStyle = '#9fb3aa'; c.font = `700 ${Math.round(46 * f)}px ${FONT}`; c.textAlign = 'right';
  c.fillText('TC FAINS-VÉEL', W - pad - (boardLogo.naturalWidth ? 170 * f * boardLogo.naturalWidth / boardLogo.naturalHeight + 28 : 0), 66 + 104 * f); c.textAlign = 'left';
  let y = 170 + 190 * f;
  if (d.big) {
    c.globalAlpha = clamp(k * 3 - 0.4, 0, 1);
    c.fillStyle = '#ff7a33'; c.font = `800 ${Math.round(178 * f)}px ${FONT}`; c.fillText(d.big, pad, y + 26 * f); y += 190 * f;
  }
  const n = d.rows.length, rowH = (d.big ? 124 : 138) * f, dateW = 330 * f;
  d.rows.forEach((r, i) => {
    const a = clamp(k * (n + 2) - i - 0.6, 0, 1);                   // les lignes s'allument l'une après l'autre
    if (a <= 0) return;
    c.globalAlpha = a;
    if (r[0]) {                                                    // case de la date, comme une case de score
      c.strokeStyle = '#ff7a33'; c.lineWidth = 8; roundRect(c, pad, y - rowH * 0.62, dateW, rowH * 0.8, 10); c.stroke();
      c.fillStyle = '#ff7a33'; c.font = `800 ${Math.round(64 * f)}px ${FONT}`; c.textAlign = 'center';
      c.fillText(r[0].toUpperCase(), pad + dateW / 2, y - rowH * 0.04); c.textAlign = 'left';
    }
    c.fillStyle = '#ffffff'; c.font = `700 ${Math.round((d.big ? 76 : 84) * f)}px ${FONT}`;
    c.fillText(r[1], r[0] ? pad + dateW + 44 * f : pad, y);
    if (r[2]) { c.fillStyle = '#8fa39a'; c.font = `600 ${Math.round(56 * f)}px ${FONT}`; c.textAlign = 'right'; c.fillText(r[2], W - pad, y); c.textAlign = 'left'; }
    y += rowH;
  });
  c.globalAlpha = 1;
  // 2) réduction à la grille de LED
  const g = gridCv.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.clearRect(0, 0, gridCv.width, gridCv.height); g.drawImage(srcCv, 0, 0, gridCv.width, gridCv.height);
  // 3) affichage : LED éteintes, LED allumées en points ronds, puis halo
  const o = boardCanvas.getContext('2d');
  o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1;
  o.fillStyle = '#030706'; o.fillRect(0, 0, W, H);
  o.fillStyle = OFF; o.fillRect(0, 0, W, H);
  const t2 = tmpCv.getContext('2d');
  t2.globalCompositeOperation = 'source-over'; t2.imageSmoothingEnabled = false;
  t2.clearRect(0, 0, W, H); t2.drawImage(gridCv, 0, 0, gridCv.width * LED, gridCv.height * LED);
  t2.globalCompositeOperation = 'destination-in'; t2.fillStyle = MASK; t2.fillRect(0, 0, W, H);
  o.globalCompositeOperation = 'lighter';
  o.drawImage(tmpCv, 0, 0);
  o.imageSmoothingEnabled = true; o.globalAlpha = 0.16;                // halo doux autour des LED
  o.drawImage(gridCv, -LED * 1.5, -LED * 1.5, W + LED * 3, H + LED * 3);
  o.globalAlpha = 1; o.globalCompositeOperation = 'source-over';
  // reflet de la vitre en haut de l'écran
  const gr = o.createLinearGradient(0, 0, W * 0.4, H); gr.addColorStop(0, 'rgba(255,255,255,0.07)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.0)');
  o.fillStyle = gr; o.fillRect(0, 0, W, H);
  boardTex.needsUpdate = true;
}
function updateBoard(mode, t) {
  if (mode !== boardMode) { boardMode = mode; boardT0 = t; boardDone = false; }
  if (boardDone) return false;
  const k = clamp((t - boardT0) / 0.9, 0, 1);
  drawBoard(mode, k);
  if (k >= 1) boardDone = true;
  return true;
}
// la police doit être chargée avant d'écrire sur le tableau
if (document.fonts && document.fonts.load) document.fonts.load(`800 96px ${FONT}`).then(() => { boardDone = false; boardT0 = -10; });

/* ---------- La balle : feutre jaune et sa couture ---------- */
function seamTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 1024, 512);
  // grain du feutre
  for (let i = 0; i < 40000; i++) { const v = 110 + Math.random() * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 1024, Math.random() * 512, 2, 2); }
  // couture : courbe en « S » qui fait le tour de la balle
  g.strokeStyle = '#303030'; g.lineWidth = 10; g.beginPath();
  for (let x = 0; x <= 1024; x += 4) { const u = x / 1024 * Math.PI * 2; const y = 256 + Math.sin(u * 2) * 150; x ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  return new THREE.CanvasTexture(c);
}
const seam = seamTexture();
const ballMat = new THREE.MeshStandardMaterial({ color: '#d7e53a', roughness: 1, bumpMap: seam, bumpScale: 2.2 });
const ballR = 0.075;                 // balle plus petite, à l'échelle des joueurs
const ball = new THREE.Mesh(new THREE.SphereGeometry(ballR, 32, 24), ballMat);
ball.castShadow = true;
scene.add(ball);

/* ---------- Outils ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const UP = new THREE.Vector3(0, 1, 0);

/* ---------- Points de vue de la caméra, un par section ----------
   wide : écran large (ordinateur), tall : écran vertical (téléphone).
   shift : décale la scène sur le côté pour laisser la place aux textes. */
const views = {
  accueil: { pos: V(-8, 3, 21),     look: V(1, 3.3, 4),    tall: [V(1.5, 4.2, 22), V(0, 3.4, 2)],    shift: 0 },
  club:    { pos: V(-169, 175, -122), look: V(-26, 0, 74), tall: [V(62, 236, -130), V(-22, 0, 70)], shift: 0.22 },
  jouer:   { pos: V(7, 7, 22),      look: V(-1.5, 0.6, -1),  tall: [V(-1, 10, 29), V(0.5, 3.6, 0)],      shift: 0 },
  agenda:  { pos: V(-0.24, 1.8, -0.19), look: V(-13.86, 3.6, -7.15), tall: [V(4.86, 1.9, 3.85), V(-12.0, 3.1, -9.5)], shift: 0 },
  contact: { pos: V(0.13, 1.8, -1.56), look: V(-13.64, 3.6, -6.99), tall: [V(5.1, 1.9, 2.7), V(-12.0, 3.1, -9.5)], shift: 0 }
};
const order = Object.keys(views).map(id => ({ id, el: document.getElementById(id) })).filter(v => v.el);
// la caméra glisse sur une courbe qui passe par tous les points de vue (pas de virages secs)
function makeRails(tall) {
  const P = order.map(o => tall ? views[o.id].tall[0] : views[o.id].pos);
  const L = order.map(o => tall ? views[o.id].tall[1] : views[o.id].look);
  return { pos: new THREE.CatmullRomCurve3(P, false, 'centripetal', 0.5), look: new THREE.CatmullRomCurve3(L, false, 'centripetal', 0.5) };
}
const rails = { wide: makeRails(false), tall: makeRails(true) };

/* ---------- Les deux joueurs et l'échange ----------
   Chaque frappe a lieu entre deux sections (pendant qu'on fait défiler) :
   frappe i à l'avancement i - 0,5. Les frappes paires sont celles du joueur du fond,
   les impaires celles du joueur proche. La balle va de raquette en raquette :
   passage au-dessus du filet, un rebond, puis arrivée sur la raquette d'en face. */
const BASE = 12.6;                                   // distance du filet aux joueurs (derrière la ligne de fond)
const hitX = [-1.0, 1.2, 1.6, -1.8, -2.2, 2.0, 0.6, -0.8, 1.4];
const HITS = hitX.map((x, i) => ({ u: i - 0.5, who: i % 2 === 0 ? 'far' : 'near', x }));
let players = null;
const contact = HITS.map(() => new THREE.Vector3());
function playerX(who, u) {
  const hs = HITS.filter(h => h.who === who);
  if (u <= hs[0].u) return hs[0].x;
  for (let k = 0; k < hs.length - 1; k++) {
    const a = hs[k], b = hs[k + 1];
    if (u <= b.u) return a.x + (b.x - a.x) * smooth(clamp((u - a.u - 0.25) / (b.u - a.u - 0.6), 0, 1));
  }
  return hs[hs.length - 1].x;
}
function nearestHit(who, u) {
  let best = null;
  for (const h of HITS) if (h.who === who && (!best || Math.abs(u - h.u) < Math.abs(u - best.u))) best = h;
  return best;
}
Promise.all([loadPlayerModel('assets/models/bryce.glb', 1.80), loadPlayerModel('assets/models/sophie.glb', 1.70)]).then(([tplFar, tplNear]) => {
  const far = new Player(1, tplFar, { frame: '#1b1b1d', accent: '#c62828', grip: '#f4f4f0' }), near = new Player(-1, tplNear, { frame: '#f3f1ec', accent: '#d96b29', grip: '#f4f4f0' });
  // position du tamis au moment de la frappe, pour chaque joueur (repère d'un joueur qui regarde vers +Z)
  const offset = {};
  [['far', tplFar], ['near', tplNear]].forEach(([who, tpl]) => { const probe = new Player(1, tpl); probe.apply(0, 0, 0); offset[who] = probe.racketCenter(new THREE.Vector3()); });
  far.root.position.set(0, 0.092, -BASE); near.root.position.set(0, 0.092, BASE);
  scene.add(far.root, near.root);
  players = { far, near, phase: { far: 0, near: 0 }, lastX: { far: null, near: null }, move: { far: 0, near: 0 } };
  idleFrames = 0;
  HITS.forEach((h, i) => {
    const s = h.who === 'far' ? 1 : -1, o = offset[h.who];
    contact[i].set(h.x + o.x * s, o.y + 0.092, (h.who === 'far' ? -BASE : BASE) + o.z * s);
  });
}).catch(() => {});

const GROUND = 0.092;
// position de la balle pour l'avancement u
function ballAt(u, out) {
  const i = clamp(Math.floor(u + 0.5), 0, HITS.length - 2);
  const s = clamp(u - HITS[i].u, 0, 1);
  const a = contact[i], b = contact[i + 1];
  const bounceAt = 0.72, yb = GROUND + ballR;
  out.x = a.x + (b.x - a.x) * s;
  out.z = a.z + (b.z - a.z) * s;
  if (s < bounceAt) { const q = s / bounceAt; out.y = a.y + (yb - a.y) * q + 4 * 1.55 * q * (1 - q); }
  else { const q = (s - bounceAt) / (1 - bounceAt); out.y = yb + (b.y - yb) * q + 4 * 0.65 * q * (1 - q); }
  return out;
}

/* ---------- Animation ---------- */
const _prev = new THREE.Vector3(), _axis = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let ps = 0, lastT = null, curShift = 0, mouseX = 0, mouseY = 0, mx = 0, my = 0, first = true;

// positions des sections mises en cache : aucune mesure de la page pendant le défilement (plus fluide)
let secTops = [], secHeights = [];
function measureSections() {
  secTops = order.map(o => o.el.getBoundingClientRect().top + window.scrollY);
  secHeights = order.map(o => Math.max(o.el.offsetHeight, 1));
}
measureSections();
window.addEventListener('load', measureSections);
window.addEventListener('tcfv-redraw', () => { idleFrames = 0; });
if ('ResizeObserver' in window) new ResizeObserver(() => { measureSections(); idleFrames = 0; }).observe(document.body);
function sectionProgress() {
  // position de défilement exprimée en « numéro de section » (0 = accueil, 1 = club…)
  const mid = window.scrollY + window.innerHeight * 0.5;
  for (let i = 0; i < order.length; i++) {
    if (secTops[i] <= mid && secTops[i] + secHeights[i] > mid) return i + clamp((mid - secTops[i]) / secHeights[i], 0, 1) - 0.5;
  }
  return mid < secTops[0] ? -0.5 : order.length - 0.5;
}


/* ---------- Étiquettes reliées aux objets de la scène ----------
   Chaque étiquette du HTML (data-anchor) suit un point de la 3D : un court, un joueur, le filet.
   Elle n'apparaît que quand sa section est à l'écran. */
const tagEls = [...document.querySelectorAll('.tag[data-anchor]')].map(el => ({ el, anchor: el.dataset.anchor, section: el.closest('section') ? el.closest('section').id : '' }));
const ANCHORS = {
  'courts-ext': () => V(10.5, 0.1, -4),
  'salle': () => SITE.hallCenter.clone().setY(9),
  'filet': () => V(-3.6, 1.05, 0),
  'joueur-proche': () => players ? players.near.b.Head.getWorldPosition(new THREE.Vector3()).add(V(0, 0.35, 0)) : null,
  'joueur-fond': () => players ? players.far.b.Head.getWorldPosition(new THREE.Vector3()).add(V(0, 0.35, 0)) : null
};
const _p = new THREE.Vector3();
function placeTags() {
  const w = window.innerWidth, h = window.innerHeight, mob = w < 700, short = h < 520 && w > h;
  const ox = mob ? 40 : short ? 34 : 55, oy = mob ? 31 : short ? 26 : 43, top = mob ? 70 : short ? 56 : 80;
  const placed = [];
  // le titre et le texte de la section à l'écran : les étiquettes ne doivent pas les recouvrir
  const hide = t => { if (t.shown !== false) { t.el.style.opacity = 0; t.el.style.visibility = 'hidden'; t.shown = false; t.last = ''; } };
  const cur = order[clamp(Math.round(ps), 0, order.length - 1)];
  const anyTag = tagEls.some(t => t.section === (cur && cur.id) || Math.abs(ps - order.findIndex(o => o.id === t.section)) < 0.5);
  if (!anyTag) { tagEls.forEach(hide); return; }   // agenda, contact : aucune étiquette, aucune mesure de la page
  const stg = cur && cur.el.querySelector('.stage');
  if (stg) for (const c of stg.children) { const r = c.getBoundingClientRect(); if (r.width) placed.push({ x0: r.left - 8, y0: r.top - 8, x1: r.right + 8, y1: r.bottom + 8 }); }
  for (const t of tagEls) {
    const idx = order.findIndex(o => o.id === t.section);
    const vis = idx < 0 ? 0 : clamp(1 - Math.abs(ps - idx) * 2.2, 0, 1);
    const fn = ANCHORS[t.anchor], pos = vis > 0 && fn ? fn() : null;
    if (!pos) { hide(t); continue; }
    _p.copy(pos).project(camera);
    if (_p.z > 1 || _p.z < -1) { hide(t); continue; }
    const x = (_p.x * 0.5 + 0.5) * w, y = (-_p.y * 0.5 + 0.5) * h;
    if (x < 4 || x > w - 4 || y < top || y > h - 8) { hide(t); continue; }   // point hors de l'écran
    const card = t.el.querySelector('.tag__card');
    if (!t.cw) { t.cw = card ? card.offsetWidth : 220; t.ch = card ? card.offsetHeight : 60; }
    const cw = t.cw, ch = t.ch;
    // on essaie les quatre positions de la plaque, en commençant par la plus naturelle,
    // et on garde la première qui reste dans l'écran sans chevaucher une autre étiquette
    const prefLeft = x > w * 0.6, prefDown = y < h * 0.4;
    const base = [[prefLeft, prefDown], [prefLeft, !prefDown], [!prefLeft, prefDown], [!prefLeft, !prefDown]];
    const ks = [...base.map(t => [...t, 1]), ...base.map(t => [...t, 2.2]), ...base.map(t => [...t, 3.4])];   // puis, si tout est pris, une ligne plus longue
    const tries = [...ks.map(t => [...t, false]), ...ks.map(t => [...t, true])];   // en dernier recours, la plaque glisse sur le côté pour rester dans l'écran
    let best = null;
    for (const [L, D, k, slide] of tries) {
      let rx = L ? x - ox * k - cw : x + ox * k, dx = 0;
      const ry = D ? y + oy * k : y - oy * k - ch;
      if (slide) { dx = clamp(rx, 8, w - cw - 8) - rx; if (Math.abs(dx) > cw * 0.75) continue; rx += dx; }
      const r = { x0: rx - 6, y0: ry - 6, x1: rx + cw + 6, y1: ry + ch + 6 };
      const inside = r.x0 >= 0 && r.x1 <= w && r.y0 >= top - 10 && r.y1 <= h;
      const free = placed.every(q => r.x1 < q.x0 || r.x0 > q.x1 || r.y1 < q.y0 || r.y0 > q.y1);
      if (inside && free) { best = { L, D, r, k, dx }; break; }
      if (inside) {   // sinon on garde la position qui chevauche le moins
        const over = placed.reduce((a, q) => a + Math.max(0, Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0)) * Math.max(0, Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0)), 0);
        if (!best || over < best.over) best = { L, D, r, k, dx, over };
      }
    }
    if (!best) { const rx = prefLeft ? x - ox - cw : x + ox, ry = prefDown ? y + oy : y - oy - ch; best = { L: prefLeft, D: prefDown, r: { x0: rx, y0: ry, x1: rx + cw, y1: ry + ch } }; }
    placed.push(best.r);
    const key = `${Math.round(x)}|${Math.round(y)}|${vis.toFixed(2)}|${best.L}|${best.D}|${best.k || 1}|${(best.dx || 0).toFixed(0)}`;
    if (key === t.last) continue;   // rien n'a changé : on ne touche pas à la page
    t.last = key; t.shown = true;
    t.el.style.setProperty('--k', best.k || 1);
    t.el.style.setProperty('--v', vis.toFixed(2));
    t.el.style.setProperty('--dx', (best.dx || 0).toFixed(0) + 'px');
    t.el.classList.toggle('tag--left', best.L);
    t.el.classList.toggle('tag--down', best.D);
    t.el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    t.el.style.opacity = vis.toFixed(2);
    t.el.style.visibility = vis > 0.02 ? 'visible' : 'hidden';
  }
}

let idleFrames = 0, perfSum = 0, perfN = 0, lastAdjust = 0;
const capturing = /[?&]capture=1/.test(location.search);
// mesure de la fluidité : si les images mettent trop de temps, on baisse la netteté (et on la remonte si ça va)
function adaptQuality(dt, t) {
  if (capturing) return;
  perfSum += dt; perfN++;
  if (perfN < 45 || t - lastAdjust < 1.5) return;
  const avg = perfSum / perfN; perfSum = 0; perfN = 0; lastAdjust = t;
  let next = dpr;
  if (avg > 1 / 48) next = Math.max(1, dpr - 0.25);
  else if (avg < 1 / 58 && dpr < maxDpr) next = Math.min(maxDpr, dpr + 0.125);
  if (next !== dpr) { dpr = next; renderer.setPixelRatio(dpr); resize(); }
}

function frame(time) {
  const t = time / 1000;
  const dt = lastT === null ? 1 / 60 : clamp(t - lastT, 0, 0.1); lastT = t;
  // pendant la vidéo d'intro, la 3D ne calcule rien : toute la puissance va à la vidéo
  if (!capturing && document.body.classList.contains('intro-open')) return;
  const p = clamp(sectionProgress(), 0, order.length - 1);
  // avancement lissé : tout suit le défilement avec de l'inertie, sans à-coups
  ps = (first || reduced) ? p : ps + (p - ps) * (1 - Math.exp(-dt * 7));
  const tall = window.innerWidth < window.innerHeight;
  const rail = tall ? rails.tall : rails.wide;
  const i = Math.floor(ps), f = ps - i;
  const pe = i + f + (smooth(f) - f) * 0.6;          // la caméra ralentit un peu sur chaque section
  const n = order.length - 1;
  rail.pos.getPoint(clamp(pe / n, 0, 1), camPos);
  rail.look.getPoint(clamp(pe / n, 0, 1), camLook);
  // petit mouvement avec la souris, amorti
  const km = first ? 1 : 1 - Math.exp(-dt * 3);
  mx += (mouseX - mx) * km; my += (mouseY - my) * km;
  camPos.x += mx * 0.5; camPos.y += my * 0.3;
  camera.position.copy(camPos); camera.lookAt(camLook);
  // décalage de cadrage (la scène glisse à côté des panneaux de texte)
  const a = views[order[Math.min(i, n)].id], b = views[order[Math.min(i + 1, n)].id];
  const wideScreen = window.innerWidth > 900 || (window.innerHeight < 520 && window.innerWidth > window.innerHeight);   // le texte est à gauche : la scène glisse à droite
  const sh = (a.shift + (b.shift - a.shift) * smooth(f)) * (wideScreen ? 1 : 0);
  curShift = first ? sh : curShift + (sh - curShift) * (1 - Math.exp(-dt * 6));
  const w = window.innerWidth, h = window.innerHeight;
  camera.setViewOffset(w, h, -curShift * w * 0.28, 0, w, h);

  // vue d'ensemble du lieu : le brouillard s'éloigne pour laisser voir la salle couverte au loin
  const wide = smooth(clamp(1 - Math.abs(ps - 1) * 1.25, 0, 1));
  scene.fog.near = 22 + wide * 380; scene.fog.far = 80 + wide * 760;
  // plan proche repoussé quand la caméra est haute : la profondeur reste précise et les courts ne scintillent plus vus de loin
  const near = 0.3 + wide * 6;
  if (Math.abs(camera.near - near) > 0.01) { camera.near = near; camera.updateProjectionMatrix(); }
  SITE.setSatellite(smooth(clamp(1 - Math.abs(ps - 1) * 1.6, 0, 1)));

  // la lumière tourne avec le défilement : les ombres glissent sur le court
  const ang = 0.9 + ps * 0.6, el = 0.74 - 0.1 * Math.sin(ps * 0.9);   // soleil assez bas : ombres longues
  sun.position.set(Math.cos(ang) * 22 * Math.cos(el), Math.sin(el) * 26, Math.sin(ang) * 22 * Math.cos(el));
  sun.target.position.set(0, 0, 0);

  const wasFirst = first;
  first = false;

  // le tableau d'affichage sort du sol quand on arrive à l'agenda (et y retourne quand on remonte)
  const iAg = order.findIndex(o => o.id === 'agenda');
  const rise = iAg < 0 ? 1 : smooth(clamp((ps - (iAg - 0.9)) / 0.8, 0, 1));
  board.position.y = 0.092 - (1 - rise) * 7.6;
  board.visible = rise > 0.002;
  // le tableau d'affichage suit la section la plus proche
  const boardAnim = updateBoard(order[clamp(Math.round(ps), 0, n)].id, t);
  // rien ne bouge (pas de défilement ni de souris) : on ne calcule ni ne redessine rien, la page reste légère
  const still = Math.abs(p - ps) < 2e-4 && Math.abs(mouseX - mx) < 1e-3 && Math.abs(mouseY - my) < 1e-3 && Math.abs(sh - curShift) < 1e-3;
  idleFrames = still && !boardAnim ? idleFrames + 1 : 0;
  if (!wasFirst && !capturing && idleFrames > 3) return;

  // la balle d'abord (les joueurs la suivent du regard)
  if (players) {
    ball.visible = ps < 2.55;   // devant le tableau d'affichage, la balle laisse la place
    _prev.copy(ball.position);
    ballAt(ps, ball.position);
    const ddx = ball.position.x - _prev.x, ddz = ball.position.z - _prev.z, d = Math.hypot(ddx, ddz);
    if (!wasFirst && d > 1e-5 && d < 3) { _axis.set(ddz / d, 0, -ddx / d); ball.rotateOnWorldAxis(_axis, d / ballR * 0.9); }
    // les joueurs : déplacement latéral vers la prochaine frappe, petit saut d'appel quand l'autre frappe, puis le coup
    for (const who of ['far', 'near']) {
      const pl = players[who], other = who === 'far' ? 'near' : 'far';
      const x = playerX(who, ps);
      const last = players.lastX[who] === null ? x : players.lastX[who];
      const dx = x - last; players.lastX[who] = x;
      const speed = Math.abs(dx) / Math.max(dt, 1e-3);
      players.move[who] += (clamp(speed * 0.6, 0, 1) - players.move[who]) * (wasFirst ? 1 : 0.15);
      players.phase[who] += Math.abs(dx) * 5.5;
      pl.root.position.x = x;
      const od = ps - nearestHit(other, ps).u;
      const split = Math.exp(-Math.pow((od - 0.03) / 0.05, 2));
      pl.apply(ps - nearestHit(who, ps).u, players.move[who], players.phase[who], ball.position, split);
    }
  } else ball.visible = false;
  camera.updateMatrixWorld();
  placeTags();
  adaptQuality(dt, t);
  composer.passes[0].scene = scene; composer.passes[0].camera = camera;
  composer.render();
}

function resize() {
  idleFrames = 0; tagEls.forEach(t => { t.cw = 0; t.last = ''; }); boardDone = false; boardT0 = -10;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  sizeComposer(w, h);
  camera.aspect = w / h;
  // écrans en largeur (ordinateur, tablette couchée, téléphone couché) : on garde le même champ horizontal
  // qu'en 16:9, pour que le tableau d'affichage et les courts tiennent aussi en 4:3 ; en hauteur : plus large
  const aspect = w / h;
  camera.fov = aspect < 1 ? 50 : clamp(2 * Math.atan(0.578 / aspect) * 180 / Math.PI, 34, 50);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('pointermove', e => {
  mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
  mouseY = -(e.clientY / window.innerHeight - 0.5) * 2;
}, { passive: true });
resize();

// pour l'export d'aperçus : rendu à la demande
window.__tcfvScene = { render: (ms, keep) => { if (!keep) first = true; frame(ms || 0); }, ready: () => !!players,
  dbg: () => ({ scene, sun, renderer, foliage, players }),
  setView: (id, pos, look, tall) => { const v = views[id]; if (tall) { v.tall = [V(...pos), V(...look)]; } else { v.pos = V(...pos); v.look = V(...look); } rails.wide = makeRails(false); rails.tall = makeRails(true); } };
if (!/[?&]capture=1/.test(location.search)) renderer.setAnimationLoop(frame);
document.documentElement.classList.add('has-3d');
