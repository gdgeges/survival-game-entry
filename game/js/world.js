"use strict";
/* ================================================================
   Twilight Grove 3D — world.js
   The stage itself: WebGL renderer, scene, camera, lights, the
   star field, the heightfield terrain with its painted vertex
   colours, and all of the harvestable nature — pine and leaf
   trees, boulders and berry bushes — scattered over the valley.
   ================================================================ */

// ---------------- renderer / scene / camera ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.domElement.className = "webgl";
document.getElementById("app").appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd3e8);
scene.fog = new THREE.Fog(0x9fd3e8, 55, 165);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 600);
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------- lights ----------------
// Hemisphere fill, a shadow-casting sun that follows the player,
// a faint moon for the night, and a whisper of ambient light.
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x51713f, 0.85);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe3b3, 1.35);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -46;
sun.shadow.camera.right = 46;
sun.shadow.camera.top = 46;
sun.shadow.camera.bottom = -46;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 260;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(sun.target);

const moon = new THREE.DirectionalLight(0x8fb4ff, 0.0);
moon.position.set(-40, 60, -30);
scene.add(moon);

const amb = new THREE.AmbientLight(0xffffff, 0.12);
scene.add(amb);

// ---------------- stars: a dome of points, faded in at night ----------------
const starMat = new THREE.PointsMaterial({
  color: 0xdfeaff, size: 1.6, sizeAttenuation: false,
  transparent: true, opacity: 0, fog: false,
});
{
  const pts = [];
  for (let i = 0; i < 700; i++) {
    const a = R(0, TAU), e = Math.acos(R(0.05, 1)), r = 380;
    pts.push(r * Math.sin(e) * Math.cos(a), r * Math.cos(e) * 0.6 + 8, r * Math.sin(e) * Math.sin(a));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.Points(geo, starMat));
}

// ---------------- terrain ----------------
const WORLD_R = 92;   // playable radius; the ground mesh runs a bit wider

// Height of the ground at any point. Two gentle sine swells, flattened
// out near the middle so the camp clearing is level building land.
function groundH(x, z) {
  const d = Math.hypot(x, z);
  let h = Math.sin(x * 0.045) * Math.cos(z * 0.038) * 1.5
        + Math.sin(x * 0.013 + 2.1) * Math.cos(z * 0.017 + 0.7) * 2.2;
  const flat = clamp((d - 9) / 16, 0, 1);
  return h * flat * flat;
}

{
  const geo = new THREE.PlaneGeometry(WORLD_R * 2 + 30, WORLD_R * 2 + 30, 96, 96);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const cGrass = new THREE.Color(0x69a24b);
  const cDry = new THREE.Color(0x8fae54);
  const cDirt = new THREE.Color(0x8a6f4d);
  const cRock = new THREE.Color(0x9aa08e);
  const cTmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = groundH(x, z);
    pos.setY(i, h);
    // mottled grass, worn to dirt around the camp, grey on high ground
    const n = 0.5 + 0.5 * Math.sin(x * 0.35 + z * 0.21) * Math.sin(x * 0.11 - z * 0.3);
    cTmp.copy(cGrass).lerp(cDry, n * 0.55);
    const d = Math.hypot(x, z);
    if (d < 8.5) cTmp.lerp(cDirt, 0.55 * (1 - d / 8.5));
    if (h > 2.4) cTmp.lerp(cRock, clamp((h - 2.4) / 2, 0, 0.5));
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // a wide, paler wear ring under the camp dirt, so the clearing
  // fades into the grass instead of ending at a hard circle edge
  const ring = new THREE.Mesh(
    new THREE.CircleGeometry(11.5, 32),
    new THREE.MeshStandardMaterial({ color: 0x7d6c46, roughness: 1 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  ring.receiveShadow = true;
  scene.add(ring);

  // a soft dirt disc right at the camp centre
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(7.6, 28),
    new THREE.MeshStandardMaterial({ color: 0x77603f, roughness: 1 }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.02;
  disc.receiveShadow = true;
  scene.add(disc);
}

// ---------------- shared materials and mesh helpers ----------------
const MAT = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1 }),
  pine:  new THREE.MeshStandardMaterial({ color: 0x2e6b34, roughness: 1 }),
  pineD: new THREE.MeshStandardMaterial({ color: 0x23512a, roughness: 1 }),
  leaf:  new THREE.MeshStandardMaterial({ color: 0x4d8a3d, roughness: 1 }),
  leaf2: new THREE.MeshStandardMaterial({ color: 0x67a047, roughness: 1 }),
  rock:  new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.95, flatShading: true }),
  rockD: new THREE.MeshStandardMaterial({ color: 0x6f747b, roughness: 0.95, flatShading: true }),
  berry: new THREE.MeshStandardMaterial({ color: 0xe0344f, roughness: 0.35, emissive: 0x6e0a1c }),
  bush:  new THREE.MeshStandardMaterial({ color: 0x3c7031, roughness: 1 }),
  wood:  new THREE.MeshStandardMaterial({ color: 0x9c6b3f, roughness: 1 }),
  woodD: new THREE.MeshStandardMaterial({ color: 0x7d5433, roughness: 1 }),
};
function shadowed(m) { m.castShadow = true; m.receiveShadow = true; return m; }
function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x || 0, y || 0, z || 0);
  return shadowed(m);
}
function cyl(rt, rb, h, mat, x, y, z, seg) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat);
  m.position.set(x || 0, y || 0, z || 0);
  return shadowed(m);
}

// ---------------- harvestable nature ----------------
// resources: things the player can work with the E key.
// obstacles: circles that keep the player (and only the player) out.
const resources = [];
const obstacles = [];

function scatterPos(minD, maxD) {
  for (let t = 0; t < 40; t++) {
    const a = R(0, TAU), d = R(minD, maxD);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (obstacles.every(o => dist2d(x, z, o.x, o.z) > 3.4)) return [x, z];
  }
  return null;
}

function makeTree(x, z, kind) {
  const g = new THREE.Group();
  const s = R(0.85, 1.3);
  g.add(cyl(0.17 * s, 0.27 * s, 1.9 * s, MAT.trunk, 0, 0.95 * s, 0));
  if (kind ? kind === "pine" : rng() < 0.55) {
    // pine: four stacked cones, the lowest a shade darker, and a
    // bare trunk length below them so it reads as a conifer
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((1.55 - i * 0.33) * s, 1.6 * s, 8), i === 0 ? MAT.pineD : MAT.pine);
      cone.position.y = (1.75 + i * 0.72) * s;
      shadowed(cone);
      g.add(cone);
    }
  } else {
    // broadleaf: three overlapping spheres of leaves, so the
    // canopy has a silhouette instead of one round blob
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.35 * s, 10, 8), rng() < 0.5 ? MAT.leaf : MAT.leaf2);
    c1.position.y = 2.6 * s;
    shadowed(c1);
    g.add(c1);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.95 * s, 9, 7), MAT.leaf2);
    c2.position.set(0.7 * s, 2.0 * s, 0.3 * s);
    shadowed(c2);
    g.add(c2);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.72 * s, 9, 7), MAT.leaf);
    c3.position.set(-0.68 * s, 2.3 * s, -0.25 * s);
    shadowed(c3);
    g.add(c3);
  }
  g.position.set(x, groundH(x, z) - 0.1, z);
  g.rotation.y = R(0, TAU);
  scene.add(g);
  resources.push({ kind: "tree", x, z, hp: 3, maxHp: 3, group: g, alive: true, fall: 0 });
  obstacles.push({ x, z, r: 0.55 * s });
}

function makeRock(x, z) {
  const g = new THREE.Group();
  const s = R(0.8, 1.5);
  const big = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 * s, 0), MAT.rock);
  big.scale.y = 0.78;
  big.position.y = 0.42 * s;
  shadowed(big);
  g.add(big);
  const small = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 * s, 0), MAT.rockD);
  small.position.set(0.7 * s, 0.25 * s, 0.3 * s);
  shadowed(small);
  g.add(small);
  const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 * s, 0), MAT.rockD);
  pebble.position.set(-0.62 * s, 0.16 * s, -0.3 * s);
  shadowed(pebble);
  g.add(pebble);
  g.position.set(x, groundH(x, z), z);
  g.rotation.y = R(0, TAU);
  scene.add(g);
  resources.push({ kind: "rock", x, z, hp: 4, maxHp: 4, group: g, alive: true });
  obstacles.push({ x, z, r: 0.95 * s });
}

function berryDots(count, radius, mat, dotSize) {
  // a little cluster of berries riding on a bush's canopy — each
  // one planted on the canopy sphere itself, so none float free
  const dots = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(dotSize, 6, 5), mat);
    const a = R(0, TAU), e = R(-0.4, 0.9);
    d.position.set(Math.cos(a) * Math.cos(e) * radius, 0.62 + Math.sin(e) * radius * 0.92, Math.sin(a) * Math.cos(e) * radius);
    dots.add(d);
  }
  return dots;
}

function makeBush(x, z) {
  const g = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 9, 7), MAT.bush);
  b1.position.y = 0.62;
  shadowed(b1);
  g.add(b1);
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), MAT.bush);
  b2.position.set(0.55, 0.45, 0.25);
  shadowed(b2);
  g.add(b2);
  const dots = berryDots(13, 0.82, MAT.berry, 0.115);
  g.add(dots);
  g.position.set(x, groundH(x, z), z);
  scene.add(g);
  resources.push({ kind: "bush", x, z, hp: 1, maxHp: 1, group: g, dots, alive: true, regrow: 0 });
  obstacles.push({ x, z, r: 0.8 });
}

// scatter the valley, then plant a few starters near camp so the
// first minute of the game always has work within sight
for (let i = 0; i < 64; i++) { const p = scatterPos(11, 86); if (p) makeTree(p[0], p[1]); }
for (let i = 0; i < 30; i++) { const p = scatterPos(10, 84); if (p) makeRock(p[0], p[1]); }
for (let i = 0; i < 24; i++) { const p = scatterPos(9, 80);  if (p) makeBush(p[0], p[1]); }
makeTree(-7.5, -6);
makeTree(8, -4.5);
makeRock(-6.5, 6.5);
makeBush(6, 6.5);
makeBush(-9, 2);

// grass tufts: one instanced mesh, hundreds of little cones
{
  const tuft = new THREE.ConeGeometry(0.16, 0.55, 5);
  const inst = new THREE.InstancedMesh(tuft, new THREE.MeshStandardMaterial({ color: 0x5d8f3e, roughness: 1 }), 420);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 420; i++) {
    const a = R(0, TAU), d = 4 + Math.pow(rng(), 0.7) * 84;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    m4.makeRotationY(R(0, TAU));
    m4.setPosition(x, groundH(x, z) + 0.22, z);
    inst.setMatrixAt(i, m4);
  }
  inst.instanceMatrix.needsUpdate = true;
  scene.add(inst);
}
