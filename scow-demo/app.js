import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { GLTFLoader } from "./vendor/loaders/GLTFLoader.js";

document.documentElement.dataset.configuratorReady = "true";

const canvas = document.getElementById("boatCanvas");
const loading = document.getElementById("loading");
const viewerError = document.getElementById("viewerError");
const viewer = document.getElementById("viewer");
const toastEl = document.getElementById("toast");
const money = n => new Intl.NumberFormat("ru-RU").format(n) + " ₽";
const BASE = 119000;
const OPTION_DATA = {
  console: { label: "Рулевая консоль", price: 18000 },
  engine: { label: "Подвесной мотор", price: 46000 },
  bimini: { label: "Тент-бимини", price: 12500 },
  oars: { label: "Вёсла и уключины", price: 6500 },
  trailer: { label: "Прицеп", price: 24000 }
};
const state = { options: new Set(), hull: "#163d53", scene: "studio", open: { bow: false, console: false }, engineRunning: false, labels: true };

let renderer;
let staticFallback = false;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
} catch (error) {
  staticFallback = true;
  console.warn("WebGL is unavailable; showing the rendered preview instead.", error);
  renderer = { domElement: canvas, shadowMap: {}, setSize() {}, render() {} };
  viewer.classList.add("static-fallback");
  viewer.style.setProperty("--preview-image", 'url("./assets/scow-preview.png")');
  loading.classList.add("done");
  viewerError.hidden = false;
  viewerError.textContent = "В этом браузере 3D-просмотр недоступен. Опции и смета работают; откройте стенд в браузере с поддержкой WebGL для вращения модели.";
}
const scene = new THREE.Scene();
scene.background = new THREE.Color("#14283a");
scene.fog = new THREE.Fog("#14283a", 12, 32);
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 3.1;
controls.maxDistance = 11;
controls.maxPolarAngle = Math.PI * 0.49;
controls.target.set(0, 0.72, 0);

scene.add(new THREE.HemisphereLight(0xc9e7f2, 0x18202a, 2.15));
const key = new THREE.DirectionalLight(0xffe6ca, 3.0);
key.position.set(-4, 7, 5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
scene.add(key);
const fill = new THREE.DirectionalLight(0x74bce0, 1.35);
fill.position.set(5, 3, -4);
scene.add(fill);
const rim = new THREE.PointLight(0xff7d3b, 35, 18);
rim.position.set(-2, 2.6, -4);
scene.add(rim);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80),
  new THREE.MeshStandardMaterial({ color: "#101e29", roughness: 0.72, metalness: 0.05 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.035;
floor.receiveShadow = true;
scene.add(floor);
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80, 1, 1),
  new THREE.MeshStandardMaterial({ color: "#16455a", roughness: 0.24, metalness: 0.18, transparent: true, opacity: 0.92 })
);
water.rotation.x = -Math.PI / 2;
water.position.y = 0.19;
water.visible = false;
scene.add(water);

let boat = null;
let hullMesh = null;
let propeller = null;
let hatchBow = null;
let hatchConsole = null;
const startCamera = new THREE.Vector3(4.8, 3.7, 5.4);
function resize() {
  const w = viewer.clientWidth, h = viewer.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewer);

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastEl.classList.remove("show"), 1900);
}
function setColor(color) {
  state.hull = color;
  if (hullMesh) {
    const list = Array.isArray(hullMesh.material) ? hullMesh.material : [hullMesh.material];
    list.forEach(m => m.color.set(color));
  }
  document.querySelectorAll(".swatch").forEach(el => el.classList.toggle("active", el.dataset.color === color));
  saveHash();
}
function setOption(name, enabled) {
  if (enabled) state.options.add(name); else state.options.delete(name);
  if (boat) {
    const group = boat.getObjectByName("OPT_" + name);
    if (group) group.visible = enabled;
    boat.traverse(obj => {
      if (obj.name.startsWith("OPT_" + name + "__")) obj.visible = enabled;
    });
  }
  const button = document.querySelector('[data-option="' + name + '"]');
  if (button) button.setAttribute("aria-pressed", String(enabled));
  if (!enabled && name === "engine") setEngine(false);
  if (name === "console") {
    document.getElementById("consoleDoorBtn").disabled = !enabled;
    document.getElementById("consoleState").textContent = enabled ? (state.open.console ? "Закрыть дверцу" : "Открыть дверцу") : "Добавьте консоль";
    if (!enabled) setHatch("console", false);
  }
  if (name === "engine") {
    document.getElementById("engineBtn").disabled = !enabled;
    document.getElementById("engineLabel").textContent = enabled ? (state.engineRunning ? "Мотор работает" : "Запустить мотор") : "Сначала добавьте мотор";
  }
  updateSummary();
  saveHash();
}
function setHatch(which, open) {
  state.open[which] = open;
  const obj = which === "bow" ? hatchBow : hatchConsole;
  if (obj) {
    if (which === "bow") obj.rotation.x = open ? -1.02 : 0;
    else obj.rotation.y = open ? -0.86 : 0;
  }
  const stateEl = document.getElementById(which === "bow" ? "bowState" : "consoleState");
  if (stateEl) stateEl.textContent = open ? "Закрыть крышку" : (which === "bow" ? "Открыть крышку" : "Открыть дверцу");
  saveHash();
  toast((which === "bow" ? "Носовой рундук " : "Дверца консоли ") + (open ? "открыта" : "закрыта"));
}
function toggleHatch(which) { setHatch(which, !state.open[which]); }
function setEngine(running) {
  state.engineRunning = running && state.options.has("engine");
  const btn = document.getElementById("engineBtn");
  btn.classList.toggle("running", state.engineRunning);
  document.getElementById("engineLabel").textContent = state.engineRunning ? "Мотор работает · выключить" : (state.options.has("engine") ? "Запустить мотор" : "Сначала добавьте мотор");
  if (state.engineRunning) toast("Мотор запущен · винт вращается");
}
function updateSummary() {
  const list = document.getElementById("summaryList");
  let html = '<div class="summary-row"><span>Базовая модель</span><b>' + money(BASE) + '</b></div>';
  let total = BASE;
  state.options.forEach(name => {
    total += OPTION_DATA[name].price;
    html += '<div class="summary-row"><span>' + OPTION_DATA[name].label + '</span><b>+' + money(OPTION_DATA[name].price) + '</b></div>';
  });
  list.innerHTML = html;
  document.getElementById("totalPrice").textContent = money(total);
  document.getElementById("buildCount").textContent = state.options.size;
}
function saveHash() {
  const p = new URLSearchParams();
  p.set("c", state.hull.replace("#", ""));
  if (state.options.size) p.set("o", Array.from(state.options).join(","));
  if (state.open.bow) p.set("hb", "1");
  if (state.open.console) p.set("hc", "1");
  history.replaceState(null, "", "#" + p.toString());
}
function loadHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const color = p.get("c");
  if (color && /^[0-9a-f]{6}$/i.test(color)) state.hull = "#" + color;
  const options = (p.get("o") || "").split(",").filter(x => Object.prototype.hasOwnProperty.call(OPTION_DATA, x));
  options.forEach(x => state.options.add(x));
  state.open.bow = p.get("hb") === "1";
  state.open.console = p.get("hc") === "1";
}

document.querySelectorAll(".swatch").forEach(button => button.addEventListener("click", () => setColor(button.dataset.color)));
document.querySelectorAll("[data-option]").forEach(button => button.addEventListener("click", () => setOption(button.dataset.option, !state.options.has(button.dataset.option))));
document.querySelectorAll("[data-hatch]").forEach(button => button.addEventListener("click", () => {
  const which = button.dataset.hatch;
  if (which === "console" && !state.options.has("console")) return;
  toggleHatch(which);
}));
document.getElementById("engineBtn").addEventListener("click", () => setEngine(!state.engineRunning));
document.getElementById("printBtn").addEventListener("click", () => window.print());
document.getElementById("resetBtn").addEventListener("click", () => {
  Array.from(state.options).forEach(name => setOption(name, false));
  setColor("#163d53");
  setHatch("bow", false);
  setHatch("console", false);
  toast("Сборка сброшена");
});
document.getElementById("shareBtn").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(location.href); toast("Ссылка на сборку скопирована"); }
  catch { toast("Ссылка сохранена в адресной строке"); }
});
document.getElementById("helpBtn").addEventListener("click", () => document.getElementById("helpDialog").showModal());
document.getElementById("toggleLabels").addEventListener("click", () => {
  state.labels = !state.labels;
  viewer.classList.toggle("markers-off", !state.labels);
});
document.querySelectorAll(".scene-btn").forEach(button => button.addEventListener("click", () => {
  state.scene = button.dataset.scene;
  document.querySelectorAll(".scene-btn").forEach(el => el.classList.toggle("active", el === button));
  if (staticFallback) {
    viewer.dataset.previewScene = state.scene;
  }
  if (state.scene === "water") {
    scene.background.set("#0c354a"); scene.fog.color.set("#0c354a"); water.visible = true; floor.visible = false; rim.color.set("#59b8d5");
  } else if (state.scene === "sunset") {
    scene.background.set("#392c36"); scene.fog.color.set("#392c36"); water.visible = false; floor.visible = true; rim.color.set("#ff7840");
  } else {
    scene.background.set("#14283a"); scene.fog.color.set("#14283a"); water.visible = false; floor.visible = true; rim.color.set("#ff7d3b");
  }
}));

const cameraPresets = {
  threequarter: [4.8,3.7,5.4],
  bow: [0.2,2.5,-6.8],
  side: [7.6,2.4,0.1],
  stern: [0.2,2.4,6.6],
  top: [0.1,8.0,0.1]
};
document.querySelectorAll(".preset").forEach(button => button.addEventListener("click", () => {
  const pos = cameraPresets[button.dataset.view];
  camera.position.set(pos[0],pos[1],pos[2]);
  controls.target.set(0,0.68,0);
  controls.update();
  document.querySelectorAll(".preset").forEach(el => el.classList.toggle("active", el === button));
}));
document.getElementById("homeView").addEventListener("click", () => {
  camera.position.copy(startCamera); controls.target.set(0,0.72,0); controls.update();
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerStart = null;
canvas.addEventListener("pointerdown", e => { pointerStart = [e.clientX,e.clientY]; });
canvas.addEventListener("pointerup", e => {
  if (!pointerStart || Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1]) > 5 || !boat) return;
  const rect = canvas.getBoundingClientRect();
  pointer.set(((e.clientX-rect.left)/rect.width)*2-1, -((e.clientY-rect.top)/rect.height)*2+1);
  raycaster.setFromCamera(pointer,camera);
  const hit = raycaster.intersectObject(boat,true).find(x => x.object.name.startsWith("HATCH_"));
  if (hit) toggleHatch(hit.object.name.includes("Console") ? "console" : "bow");
  pointerStart = null;
});

loadHash();
new GLTFLoader().load("./assets/scow-demo.glb", gltf => {
  boat = gltf.scene;
  scene.add(boat);
  boat.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.name.startsWith("HULL")) hullMesh = obj;
      if (obj.name === "OPT_engine__propeller") propeller = obj;
      if (obj.name.startsWith("HATCH_Bow")) hatchBow = obj;
      if (obj.name.startsWith("HATCH_Console")) hatchConsole = obj;
    }
  });
  setColor(state.hull);
  Array.from(state.options).forEach(name => setOption(name,true));
  if (state.open.bow) setHatch("bow",true);
  if (state.open.console && state.options.has("console")) setHatch("console",true);
  updateSummary();
  loading.classList.add("done");
}, undefined, error => {
  console.error(error);
  loading.classList.add("done");
  viewerError.hidden = false;
});

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now-last)/1000,0.05); last = now;
  controls.update();
  if (state.engineRunning && propeller) propeller.rotation.y += dt*8.5;
  renderer.render(scene,camera);
}
resize();
requestAnimationFrame(animate);
