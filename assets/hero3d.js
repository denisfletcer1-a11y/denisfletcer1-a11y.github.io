// 3D-сцена первого экрана: домик-конструктор.
// Собирается на глазах, крутится мышью и пальцем, детали переключаются кнопками.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const host = document.getElementById('scene3d');
const stage = document.querySelector('.stage');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

function fail() { stage?.classList.add('no3d'); }

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) { fail(); throw e; }
if (!renderer.getContext()) { fail(); throw new Error('no webgl'); }

renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.75 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
renderer.domElement.setAttribute('aria-hidden', 'true');
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

// ---------- свет ----------
const hemi = new THREE.HemisphereLight('#dfe9ff', '#1a1530', 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3e2', 2.4);
sun.position.set(5, 9, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
sun.shadow.radius = 4;
sun.shadow.bias = -0.0005;
scene.add(sun);
const rimMint = new THREE.DirectionalLight('#7cf3c4', 1.1); rimMint.position.set(-6, 3, -4); scene.add(rimMint);
const rimViolet = new THREE.DirectionalLight('#c79bff', 0.9); rimViolet.position.set(6, 2, -6); scene.add(rimViolet);

// ---------- материалы ----------
const mat = (color, rough = 0.7, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const M = {
  base: mat('#151823', 0.6, 0.2),
  ring: new THREE.MeshBasicMaterial({ color: '#7cf3c4', transparent: true, opacity: 0.55 }),
  slab: mat('#8c919c', 0.9),
  wall: mat('#3a3f4a', 0.75),
  trim: mat('#e9e6df', 0.5),
  roof: mat('#22252d', 0.55, 0.3),
  glass: mat('#1d2a3a', 0.15, 0.4, { emissive: new THREE.Color('#ffb36b'), emissiveIntensity: 0 }),
  door: mat('#6b4a33', 0.6),
  deck: mat('#9a6b45', 0.8),
  post: mat('#e9e6df', 0.5),
  grass: mat('#27583f', 0.95),
  lamp: new THREE.MeshBasicMaterial({ color: '#ffd9a8' }),
};

const FACADES = { graphite: '#3a3f4a', wood: '#a06a41', light: '#d9d4c9' };

function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  g.position.set(x, y, z);
  g.castShadow = g.receiveShadow = true;
  return g;
}

// ---------- сборка ----------
const world = new THREE.Group();
scene.add(world);

// площадка
const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.55, 0.22, 72), M.base);
base.position.y = -0.11; base.receiveShadow = true; world.add(base);
const ring = new THREE.Mesh(new THREE.TorusGeometry(3.47, 0.018, 8, 120), M.ring);
ring.rotation.x = Math.PI / 2; ring.position.y = 0.005; world.add(ring);
const lawn = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.02, 72), M.grass);
lawn.position.y = 0.01; lawn.receiveShadow = true; world.add(lawn);

// части дома: у каждой своя очередь появления
const parts = [];
function part(obj, order, group = 'house') {
  obj.userData = { order, group, show: 1, cur: 0, home: obj.position.y };
  world.add(obj);
  parts.push(obj);
  return obj;
}

const W = 3.0, D = 2.2, H = 1.45;   // дом 3 × 2,2, высота стен
// фундамент
part(box(W + 0.2, 0.22, D + 0.2, M.slab, 0, 0.13, 0), 0);
// стены
const walls = new THREE.Group();
walls.add(box(W, H, 0.12, M.wall, 0, 0.24 + H / 2, D / 2 - 0.06));
walls.add(box(W, H, 0.12, M.wall, 0, 0.24 + H / 2, -D / 2 + 0.06));
walls.add(box(0.12, H, D - 0.24, M.wall, W / 2 - 0.06, 0.24 + H / 2, 0));
walls.add(box(0.12, H, D - 0.24, M.wall, -W / 2 + 0.06, 0.24 + H / 2, 0));
// углы-наличники
for (const sx of [-1, 1]) for (const sz of [-1, 1]) walls.add(box(0.14, H, 0.14, M.trim, sx * (W / 2 - 0.05), 0.24 + H / 2, sz * (D / 2 - 0.05)));
part(walls, 1);
// окна и дверь
const openings = new THREE.Group();
const win = (x, z, rotY, w = 0.62, h = 0.72, y = 0.24 + H * 0.56) => {
  const g = new THREE.Group();
  g.add(box(w + 0.1, h + 0.1, 0.04, M.trim, 0, 0, 0));
  const glass = box(w, h, 0.05, M.glass, 0, 0, 0.01); glass.castShadow = false; g.add(glass);
  g.add(box(0.04, h, 0.06, M.trim, 0, 0, 0.02));
  g.position.set(x, y, z); g.rotation.y = rotY;
  openings.add(g);
};
win(-0.85, D / 2 + 0.01, 0); win(0.95, D / 2 + 0.01, 0, 0.9);
win(-0.6, -D / 2 - 0.01, Math.PI); win(0.6, -D / 2 - 0.01, Math.PI);
win(W / 2 + 0.01, 0, Math.PI / 2, 0.8); win(-W / 2 - 0.01, 0.35, -Math.PI / 2);
{ const door = box(0.56, 1.05, 0.05, M.door, 0.05, 0.24 + 0.525, D / 2 + 0.02); openings.add(door);
  const knob = box(0.05, 0.05, 0.05, M.trim, 0.25, 0.24 + 0.55, D / 2 + 0.06); openings.add(knob); }
part(openings, 2);

// крыша: два варианта
function gable() {
  const g = new THREE.Group();
  const over = 0.28, rise = 0.95, half = D / 2 + over;
  const len = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const s of [-1, 1]) {
    const p = box(W + 0.5, 0.1, len, M.roof, 0, 0.24 + H + rise / 2 + 0.02, s * half / 2);
    p.rotation.x = s * ang; g.add(p);
  }
  // фронтоны
  const tri = new THREE.Shape(); tri.moveTo(-D / 2, 0); tri.lineTo(D / 2, 0); tri.lineTo(0, rise - 0.05); tri.closePath();
  const tg = new THREE.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: false });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(tg, M.wall); m.castShadow = m.receiveShadow = true;
    m.rotation.y = Math.PI / 2; m.position.set(s * (W / 2 - 0.06) - 0.05, 0.24 + H, 0); g.add(m);
  }
  const ridge = box(W + 0.55, 0.08, 0.12, M.trim, 0, 0.24 + H + rise + 0.03, 0); g.add(ridge);
  const chim = box(0.32, 0.8, 0.32, M.slab, 0.8, 0.24 + H + 0.75, -0.35); g.add(chim);
  return g;
}
function flat() {
  const g = new THREE.Group();
  g.add(box(W + 0.4, 0.16, D + 0.4, M.roof, 0, 0.24 + H + 0.08, 0));
  g.add(box(W + 0.46, 0.06, D + 0.46, M.trim, 0, 0.24 + H + 0.19, 0));
  g.add(box(0.9, 0.36, 0.7, M.wall, -0.6, 0.24 + H + 0.4, -0.3));
  return g;
}
const roofs = { gable: part(gable(), 3, 'roof-gable'), flat: part(flat(), 3, 'roof-flat') };

// терраса
const terrace = new THREE.Group();
{
  const z0 = D / 2 + 0.75;
  terrace.add(box(W + 0.4, 0.12, 1.3, M.deck, 0, 0.18, z0));
  for (const x of [-1.6, -0.55, 0.55, 1.6]) terrace.add(box(0.07, 0.5, 0.07, M.post, x, 0.48, z0 + 0.6));
  terrace.add(box(W + 0.35, 0.05, 0.06, M.post, 0, 0.72, z0 + 0.6));
  for (const sx of [-1, 1]) terrace.add(box(0.06, 0.05, 1.2, M.post, sx * 1.6, 0.72, z0));
  // ступеньки
  terrace.add(box(0.8, 0.07, 0.3, M.deck, 0.05, 0.08, z0 + 0.82));
  // фонарики
  for (const x of [-1.6, 1.6]) { const l = box(0.1, 0.1, 0.1, M.lamp, x, 0.78, z0 + 0.6); l.castShadow = false; l.userData.lamp = true; terrace.add(l); }
}
part(terrace, 4, 'terrace');

// деревья вокруг (просто для уюта)
const trees = new THREE.Group();
const leaf = mat('#3f8f63', 0.9), trunk = mat('#5b4433', 0.9);
for (const [x, z, s] of [[-2.55, -1.2, 1], [2.45, -1.55, 0.8], [-2.25, 1.75, 0.7]]) {
  const t = new THREE.Group();
  t.add(box(0.1 * s, 0.4 * s, 0.1 * s, trunk, 0, 0.2 * s, 0));
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.42 * s, 1.1 * s, 7), leaf); c.position.y = 0.85 * s; c.castShadow = true; t.add(c);
  t.position.set(x, 0, z); trees.add(t);
}
part(trees, 5);

// тёплый свет из окон вечером
const glow = new THREE.PointLight('#ffb36b', 0, 6, 1.6); glow.position.set(0, 1.2, 0); world.add(glow);
const porch = new THREE.PointLight('#ffd9a8', 0, 4, 1.8); porch.position.set(0, 0.9, D / 2 + 1.2); world.add(porch);

// ---------- состояние конструктора ----------
const state = { roof: 'gable', terrace: true, facade: 'graphite', night: false };
let nightK = 0;
function applyState() {
  for (const p of parts) {
    const g = p.userData.group;
    if (g === 'roof-gable') p.userData.show = state.roof === 'gable' ? 1 : 0;
    else if (g === 'roof-flat') p.userData.show = state.roof === 'flat' ? 1 : 0;
    else if (g === 'terrace') p.userData.show = state.terrace ? 1 : 0;
  }
  facadeTarget.set(FACADES[state.facade]);
  wake();
}
const facadeTarget = new THREE.Color(FACADES.graphite);

// ---------- кадр ----------
let w = 1, h = 1;
function resize() {
  w = host.clientWidth || 1; h = host.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // дом всегда целиком в кадре: на узком экране отодвигаем камеру
  const d = 11.2 / Math.min(1, camera.aspect * 0.92);
  camera.position.set(0, d * 0.43 + 0.6, d * 0.9);
  camera.lookAt(0, 0.75, 0);
  camera.updateProjectionMatrix();
  wake();
}
new ResizeObserver(resize).observe(host);

// ---------- вращение с инерцией ----------
let rot = -0.55, vel = reduced ? 0 : 0.0, dragging = false, lastX = 0, lastT = 0, idleT = 0;
const AUTO = reduced ? 0 : 0.0018;
const el = renderer.domElement;
el.style.touchAction = 'pan-y';
el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastT = performance.now(); vel = 0; el.setPointerCapture?.(e.pointerId); stage.classList.add('touched'); wake(); });
el.addEventListener('pointermove', e => {
  if (!dragging) return;
  const dx = e.clientX - lastX, now = performance.now();
  rot += dx * 0.0085;
  vel = (dx * 0.0085) / Math.max(1, now - lastT) * 16;
  lastX = e.clientX; lastT = now; idleT = 0; wake();
});
const up = () => { dragging = false; idleT = 0; };
el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);

// ---------- цикл ----------
const start = performance.now();
let visible = true, running = false, settle = 0;
function wake() { settle = 90; if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(tick); } }
const easeOut = t => 1 - Math.pow(1 - t, 3);

function tick(now) {
  if (!visible || document.hidden) { running = false; return; }
  const t = (now - start) / 1000;
  let busy = false;

  // появление деталей: падают сверху по очереди
  for (const p of parts) {
    const u = p.userData;
    const delay = reduced ? 0 : 0.35 + u.order * 0.38;
    const want = t > delay ? u.show : 0;
    const speed = reduced ? 1 : 0.06;
    u.cur += (want - u.cur) * speed;
    if (Math.abs(want - u.cur) < 0.002) u.cur = want; else busy = true;
    const k = easeOut(Math.min(1, Math.max(0, u.cur)));
    p.visible = u.cur > 0.01;
    p.position.y = u.home + (1 - k) * 1.6;
    p.scale.setScalar(0.85 + 0.15 * k);
  }

  // цвет фасада и вечер
  if (!M.wall.color.equals(facadeTarget)) {
    M.wall.color.lerp(facadeTarget, 0.12); busy = true;
    const c = M.wall.color, f = facadeTarget;
    if (Math.abs(c.r - f.r) + Math.abs(c.g - f.g) + Math.abs(c.b - f.b) < 0.004) c.copy(f);
  }
  const nk = state.night ? 1 : 0;
  if (Math.abs(nightK - nk) > 0.003) { nightK += (nk - nightK) * 0.08; busy = true; } else nightK = nk;
  M.glass.emissiveIntensity = nightK * 2.2;
  glow.intensity = nightK * 6;
  porch.intensity = state.terrace ? nightK * 3 : 0;
  sun.intensity = 2.4 - nightK * 1.7;
  hemi.intensity = 0.9 - nightK * 0.55;
  M.lamp.color.setRGB(0.25 + 0.75 * nightK, 0.22 + 0.63 * nightK, 0.2 + 0.46 * nightK);

  // вращение
  if (!dragging) {
    rot += vel; vel *= 0.94;
    idleT++;
    if (Math.abs(vel) < 0.0004 && idleT > 120) rot += AUTO;
  }
  world.rotation.y = rot;
  if (dragging || Math.abs(vel) > 0.0004 || AUTO) busy = true;

  renderer.render(scene, camera);
  if (busy) settle = 90; else settle--;
  if (settle > 0) requestAnimationFrame(tick); else running = false;
}

// рисуем только когда сцена на экране
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }, { threshold: 0.02 }).observe(host);
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

// ---------- кнопки ----------
const summary = document.getElementById('cfgSummary');
const ROOF = { gable: 'скатная крыша', flat: 'плоская крыша' };
const FAC = { graphite: 'графитовый фасад', wood: 'фасад под дерево', light: 'светлый фасад' };
function updateSummary() {
  if (!summary) return;
  summary.textContent = `Ваш вариант: ${ROOF[state.roof]}, ${FAC[state.facade]}${state.terrace ? ', терраса' : ''}${state.night ? ', вечерний свет' : ''}`;
}
document.querySelectorAll('[data-cfg]').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.cfg, val = btn.dataset.val;
    if (key === 'terrace' || key === 'night') state[key] = !state[key];
    else state[key] = val;
    document.querySelectorAll(`[data-cfg="${key}"]`).forEach(b => {
      const on = (key === 'terrace' || key === 'night') ? state[key] : b.dataset.val === state[key];
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    stage.classList.add('touched');
    applyState(); updateSummary();
  });
});

applyState(); updateSummary(); resize();
stage.classList.add('ready');
