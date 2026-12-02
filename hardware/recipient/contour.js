import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { OBJExporter } from "three/addons/exporters/OBJExporter.js";
import { Pane } from "tweakpane";

const MODELS = {
  circulo: { url: "./export-circle.obj", file: "recipiente-circulo.obj" },
  alcantarilla: { url: "./alcantarilla-extruida.obj", file: "recipiente-alcantarilla.obj" },
};

const params = {
  model: "circulo",
  amplitude: 12,
  frequency: 2.6,
  detail: 3,
  seed: 7,
  holeFollow: 16,
  softness: 0.62,
};

const statusEl = document.getElementById("status");

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x141416);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.01, 20);
camera.position.set(0.55, 0.42, 0.62);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0.08, 0);

scene.add(new THREE.HemisphereLight(0xf4f1ea, 0x2c2c30, 1.15));
const sun = new THREE.DirectionalLight(0xfff8ee, 1.6);
sun.position.set(0.6, 1.4, 0.4);
scene.add(sun);
const fill = new THREE.DirectionalLight(0xc5d0e0, 0.35);
fill.position.set(-0.8, 0.4, -0.6);
scene.add(fill);

const materials = {
  plate: new THREE.MeshStandardMaterial({
    color: 0xcfc9bf, roughness: 0.74, metalness: 0, side: THREE.DoubleSide,
  }),
  floor: new THREE.MeshStandardMaterial({
    color: 0x9d9890, roughness: 0.88, metalness: 0, side: THREE.DoubleSide,
  }),
  wall: new THREE.MeshStandardMaterial({
    color: 0xbab4aa, roughness: 0.66, metalness: 0, side: THREE.DoubleSide,
  }),
};

const parts = [];
let modelRoot = null;
let center = new THREE.Vector2();
let holeField = new Float32Array(360);
let holeReady = false;

const pane = new Pane({ container: document.getElementById("pane"), title: "Contorno" });
const modelBinding = pane.addBinding(params, "model", {
  label: "modelo",
  options: { Círculo: "circulo", Alcantarilla: "alcantarilla" },
});
modelBinding.on("change", (ev) => {
  if (ev.value !== loadedKey) loadModel(ev.value);
});
pane.addBinding(params, "amplitude", { min: 0, max: 40, step: 0.1, label: "amplitud mm" });
pane.addBinding(params, "frequency", { min: 0.4, max: 8, step: 0.01, label: "frecuencia" });
pane.addBinding(params, "detail", { min: 1, max: 5, step: 1, label: "detalle" });
pane.addBinding(params, "seed", { min: 1, max: 999, step: 1, label: "semilla" });
pane.addBinding(params, "holeFollow", { min: 0, max: 40, step: 0.1, label: "seguir huecos mm" });
pane.addBinding(params, "softness", { min: 0, max: 1, step: 0.01, label: "suavidad" });
pane.addButton({ title: "círculo original" }).on("click", () => {
  params.amplitude = 0;
  params.holeFollow = 0;
  pane.refresh();
  deform();
});
const exportButton = pane.addButton({ title: "exportar OBJ" });
exportButton.disabled = true;
exportButton.on("click", () => {
  if (!modelRoot) return;
  modelRoot.updateMatrixWorld(true);
  const text = new OBJExporter().parse(modelRoot);
  const blob = new Blob([text], { type: "model/obj" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = MODELS[params.model]?.file ?? "recipiente.obj";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
pane.on("change", (ev) => {
  if (ev.target === modelBinding) return;
  if (!holeReady) return;
  rebuildHoleField();
  deform();
});

function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x0 + 1, y0, seed);
  const n01 = hash2(x0, y0 + 1, seed);
  const n11 = hash2(x0 + 1, y0 + 1, seed);
  return n00 + (n10 - n00) * sx + (n01 - n00) * sy + (n00 - n10 - n01 + n11) * sx * sy;
}

function fbm(x, y) {
  const octaves = params.detail | 0;
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (valueNoise(x * freq, y * freq, params.seed | 0) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function pointInTri(px, pz, ax, az, bx, bz, cx, cz) {
  const v0x = cx - ax, v0z = cz - az;
  const v1x = bx - ax, v1z = bz - az;
  const v2x = px - ax, v2z = pz - az;
  const dot00 = v0x * v0x + v0z * v0z;
  const dot01 = v0x * v1x + v0z * v1z;
  const dot02 = v0x * v2x + v0z * v2z;
  const dot11 = v1x * v1x + v1z * v1z;
  const dot12 = v1x * v2x + v1z * v2z;
  const den = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(den) < 1e-14) return false;
  const inv = 1 / den;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return u >= -0.001 && v >= -0.001 && u + v <= 1.001;
}

let plateGrid = null;

function rasterPlates(meshList, outerR) {
  const N = 300;
  const span = Math.max(outerR, 1e-4) * 2.2;
  const origin = -span / 2;
  const cell = span / N;
  const grid = new Uint8Array(N * N);
  for (const mesh of meshList) {
    const pos = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const triCount = index ? index.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const ia = index ? index.getX(t * 3) : t * 3;
      const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      const ax = pos.getX(ia) - center.x, az = pos.getZ(ia) - center.y;
      const bx = pos.getX(ib) - center.x, bz = pos.getZ(ib) - center.y;
      const cx = pos.getX(ic) - center.x, cz = pos.getZ(ic) - center.y;
      const minx = Math.min(ax, bx, cx), maxx = Math.max(ax, bx, cx);
      const minz = Math.min(az, bz, cz), maxz = Math.max(az, bz, cz);
      const i0 = Math.max(0, Math.floor((minx - origin) / cell));
      const i1 = Math.min(N - 1, Math.floor((maxx - origin) / cell));
      const j0 = Math.max(0, Math.floor((minz - origin) / cell));
      const j1 = Math.min(N - 1, Math.floor((maxz - origin) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const x = origin + (i + 0.5) * cell;
          const z = origin + (j + 0.5) * cell;
          if (pointInTri(x, z, ax, az, bx, bz, cx, cz)) grid[j * N + i] = 1;
        }
      }
    }
  }
  plateGrid = { grid, N, origin, cell, maxR: outerR };
}

function sampleSolid(x, z) {
  const { grid, N, origin, cell } = plateGrid;
  const i = Math.floor((x - origin) / cell);
  const j = Math.floor((z - origin) / cell);
  if (i < 0 || j < 0 || i >= N || j >= N) return false;
  return grid[j * N + i] === 1;
}

function rebuildHoleField() {
  if (!plateGrid) return;
  const S = 360;
  const raw = new Float32Array(S);
  const R = plateGrid.maxR;
  const steps = 200;
  for (let a = 0; a < S; a++) {
    const theta = (a / S) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    let seenSolid = false;
    let holeR = 0;
    for (let k = steps; k >= 2; k--) {
      const r = (k / steps) * R;
      const filled = sampleSolid(c * r, s * r);
      if (filled) seenSolid = true;
      else if (seenSolid) {
        holeR = r;
        break;
      }
    }
    raw[a] = holeR / R;
  }
  const radius = 0.6 + params.softness * 16;
  const w = Math.max(1, Math.ceil(radius));
  const kernel = [];
  let norm = 0;
  for (let i = -w; i <= w; i++) {
    const g = Math.exp(-0.5 * (i / radius) ** 2);
    kernel.push(g);
    norm += g;
  }
  const blurred = new Float32Array(S);
  for (let i = 0; i < S; i++) {
    let sum = 0;
    for (let j = -w; j <= w; j++) sum += raw[(i + j + S) % S] * kernel[j + w];
    blurred[i] = sum / norm;
  }
  let mean = 0;
  for (let i = 0; i < S; i++) mean += blurred[i];
  mean /= S;
  let maxAbs = 0;
  for (let i = 0; i < S; i++) maxAbs = Math.max(maxAbs, Math.abs(blurred[i] - mean));
  holeField = new Float32Array(S);
  for (let i = 0; i < S; i++) {
    holeField[i] = maxAbs > 1e-5 ? (blurred[i] - mean) / maxAbs : 0;
  }
}

function holeAt(theta) {
  const S = holeField.length;
  let u = theta / (Math.PI * 2);
  u = u - Math.floor(u);
  const x = u * S;
  const i = Math.floor(x) % S;
  const j = (i + 1) % S;
  const t = x - Math.floor(x);
  return holeField[i] * (1 - t) + holeField[j] * t;
}

function deform() {
  if (!parts.length) return;
  const LUT = 720;
  const deltas = new Float32Array(LUT);
  const freq = params.frequency;
  const amp = params.amplitude * 0.001;
  const holes = params.holeFollow * 0.001;
  for (let i = 0; i < LUT; i++) {
    const theta = (i / LUT) * Math.PI * 2;
    const n = fbm(Math.cos(theta) * freq, Math.sin(theta) * freq);
    // Positive hole field means a hole sits closer to the rim, so the wall steps in toward it.
    deltas[i] = amp * n - holes * holeAt(theta);
  }
  const lookup = (theta) => {
    let u = theta / (Math.PI * 2);
    u = u - Math.floor(u);
    const x = u * LUT;
    const i = Math.floor(x) % LUT;
    const j = (i + 1) % LUT;
    const t = x - Math.floor(x);
    return deltas[i] * (1 - t) + deltas[j] * t;
  };

  for (const mesh of parts) {
    const { base, role, rMax } = mesh.userData.deform;
    const pos = mesh.geometry.attributes.position;
    const arr = pos.array;
    for (let i = 0; i < base.length; i += 3) {
      const dx = base[i] - center.x;
      const dz = base[i + 2] - center.y;
      const r = Math.hypot(dx, dz);
      const theta = Math.atan2(dz, dx);
      const d = lookup(theta);
      let nr = r;
      if (role === "wall") nr = r + d;
      else if (role === "floor") nr = r + d * (rMax > 0 ? r / rMax : 0);
      else nr = r + d * smoothstep(rMax * 0.8, rMax * 0.98, r);
      if (nr < 0.001) nr = 0.001;
      const scale = r > 1e-8 ? nr / r : 1;
      arr[i] = center.x + dx * scale;
      arr[i + 1] = base[i + 1];
      arr[i + 2] = center.y + dz * scale;
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
}

function namedRole(mesh) {
  const n = `${mesh.name} ${mesh.parent?.name ?? ""}`.toLowerCase();
  if (n.includes("wall") || n.includes("pared")) return "wall";
  if (n.includes("floor") || n.includes("suelo")) return "floor";
  return null;
}

function classifyMesh(mesh, outerR, modelHeight) {
  const named = namedRole(mesh);
  if (named) return named;
  const pos = mesh.geometry.attributes.position;
  let rMin = Infinity;
  let rMax = 0;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i) - center.x, pos.getZ(i) - center.y);
    if (r < rMin) rMin = r;
    if (r > rMax) rMax = r;
    const y = pos.getY(i);
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  if (rMin > outerR * 0.9) return "wall";
  if (yMax - yMin <= modelHeight * 0.2 && rMax > outerR * 0.85 && rMin < outerR * 0.35) return "floor";
  return "plate";
}

function prepare(root) {
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((obj) => {
    if (obj.isMesh) meshes.push(obj);
  });

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  center = new THREE.Vector2((minX + maxX) / 2, (minZ + maxZ) / 2);
  let outerR = 0;
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      outerR = Math.max(outerR, Math.hypot(pos.getX(i) - center.x, pos.getZ(i) - center.y));
    }
  }
  const modelHeight = Math.max(maxY - minY, 1e-6);
  const plates = [];

  for (const mesh of meshes) {
    const role = classifyMesh(mesh, outerR, modelHeight);
    mesh.material = materials[role];
    const attr = mesh.geometry.attributes.position;
    let rMax = 0;
    for (let i = 0; i < attr.count; i++) {
      rMax = Math.max(rMax, Math.hypot(attr.getX(i) - center.x, attr.getZ(i) - center.y));
    }
    // Interior pieces use the vessel radius, so only the rim follows the contour.
    mesh.userData.deform = {
      base: new Float32Array(attr.array),
      role,
      rMax: role === "plate" ? outerR : rMax,
    };
    parts.push(mesh);
    if (role === "plate") plates.push(mesh);
  }
  rasterPlates(plates, outerR);
  holeReady = true;
  rebuildHoleField();
  deform();
  exportButton.disabled = false;

  const box = new THREE.Box3().setFromObject(root);
  const mid = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z, 0.01);
  controls.target.set(mid.x, box.min.y + size.y * 0.42, mid.z);
  camera.position.set(mid.x + span * 0.95, box.max.y + span * 0.55, mid.z + span * 1.05);
  camera.near = span * 0.001;
  camera.far = span * 40;
  camera.updateProjectionMatrix();
  controls.update();
}

const loader = new OBJLoader();
let loadToken = 0;
let loadedKey = null;

function showStatus(text) {
  statusEl.hidden = false;
  statusEl.textContent = text;
}

function hideStatus() {
  statusEl.hidden = true;
}

function clearModel() {
  holeReady = false;
  exportButton.disabled = true;
  plateGrid = null;
  parts.length = 0;
  if (!modelRoot) return;
  scene.remove(modelRoot);
  modelRoot.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
  });
  modelRoot = null;
}

function loadModel(key) {
  const spec = MODELS[key];
  if (!spec) return;
  const token = ++loadToken;
  loadedKey = key;
  clearModel();
  showStatus("cargando modelo…");
  loader.load(
    spec.url,
    (root) => {
      if (token !== loadToken) {
        root.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
        });
        return;
      }
      modelRoot = root;
      scene.add(root);
      prepare(root);
      hideStatus();
    },
    undefined,
    (err) => {
      if (token !== loadToken) return;
      console.error(err);
      showStatus("no se pudo cargar el modelo");
    }
  );
}

loadModel(params.model);

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});
