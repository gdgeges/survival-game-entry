"use strict";
/* ================================================================
   Twilight Grove 3D — player.js
   The survivor: a little figure built from rounded primitives —
   capsule limbs on shoulder and hip pivots, a sphere head with a
   hair cap and eyes, a backpack, and the stone axe that appears
   in the right hand once crafted. Also the two structures the
   player raises by hand: campfires and wooden walls.
   ================================================================ */

// ---------------- character materials ----------------
const skinMat  = new THREE.MeshStandardMaterial({ color: 0xf0bd8e, roughness: 0.7 });
const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2e7f86, roughness: 0.9 });
const pantsMat = new THREE.MeshStandardMaterial({ color: 0x3a4664, roughness: 0.9 });
const hairMat  = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 1 });
const packMat  = new THREE.MeshStandardMaterial({ color: 0xb07a3f, roughness: 1 });

// A limb is a pivot group at the joint with the capsule hanging
// below it, so rotating the group swings the limb naturally.
function limb(w, h, d, mat) {
  const g = new THREE.Group();
  g.add(cyl(w * 0.52, w * 0.44, h, mat, 0, -h / 2, 0, 10));
  return g;
}

// ---------------- the survivor ----------------
const player = {
  x: 0, z: 4, yaw: Math.PI,
  hp: 100, hunger: 88, speed: 6.2,
  walkPh: 0, swing: 0,
  group: new THREE.Group(),
};
{
  const g = player.group;

  // torso and backpack
  g.add(cyl(0.235, 0.315, 0.72, shirtMat, 0, 1.06, 0, 14));
  g.add(box(0.46, 0.52, 0.20, packMat, 0, 1.08, -0.28));

  // head: a round skull, a hair cap over the top, two bead eyes
  const headG = new THREE.Group();
  headG.position.set(0, 1.44, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 22, 18), skinMat);
  skull.position.set(0, 0.22, 0);
  shadowed(skull);
  headG.add(skull);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.275, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 0.245, -0.02);
  shadowed(hair);
  headG.add(hair);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22242a });
  for (const ex of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(ex, 0.24, 0.235);
    headG.add(eye);
  }
  g.add(headG);
  player.head = headG;

  // arms on shoulder pivots; the right one carries a hand sphere
  player.armL = limb(0.17, 0.62, 0.17, shirtMat);
  player.armL.position.set(-0.41, 1.38, 0);
  g.add(player.armL);
  player.armR = limb(0.17, 0.62, 0.17, shirtMat);
  player.armR.position.set(0.41, 1.38, 0);
  g.add(player.armR);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
  handR.position.set(0, -0.66, 0);
  shadowed(handR);
  player.armR.add(handR);

  // legs on hip pivots
  player.legL = limb(0.21, 0.68, 0.21, pantsMat);
  player.legL.position.set(-0.16, 0.70, 0);
  g.add(player.legL);
  player.legR = limb(0.21, 0.68, 0.21, pantsMat);
  player.legR.position.set(0.16, 0.70, 0);
  g.add(player.legR);

  // the stone axe: a stout handle and a big knapped head, gripped
  // in the right hand. Hidden until the player crafts it.
  const axe = new THREE.Group();
  axe.add(cyl(0.045, 0.05, 0.80, MAT.woodD, 0, -0.34, 0, 8));
  axe.add(box(0.44, 0.21, 0.10, MAT.rockD, 0.14, -0.62, 0));
  axe.add(box(0.12, 0.24, 0.11, MAT.rock, 0.34, -0.62, 0));
  axe.position.set(0, -0.66, 0.06);
  axe.rotation.z = -0.35;
  axe.visible = false;
  player.armR.add(axe);
  player.axeMesh = axe;

  g.position.set(player.x, groundH(player.x, player.z), player.z);
  scene.add(g);
}

// ---------------- campfires ----------------
// A ring of stones, crossed logs, two nested flame cones, a warm
// point light and a column of rising ember particles. Standing
// near one heals the player and cooks raw meat (see main.js).
const fires = [];
function buildFire(x, z) {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), MAT.rockD);
    st.position.set(Math.cos(a) * 0.85, 0.10, Math.sin(a) * 0.85);
    shadowed(st);
    g.add(st);
  }
  for (let i = 0; i < 3; i++) {
    const log = cyl(0.07, 0.07, 0.95, MAT.woodD, 0, 0.16, 0, 6);
    log.rotation.z = Math.PI / 2.3;
    log.rotation.y = (i / 3) * Math.PI;
    g.add(log);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 1.05, 8),
    new THREE.MeshBasicMaterial({ color: 0xff7a26, transparent: true, opacity: 0.92 }));
  flame.position.y = 0.62;
  g.add(flame);
  const flame2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.19, 0.70, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.95 }));
  flame2.position.y = 0.55;
  g.add(flame2);
  const light = new THREE.PointLight(0xff8a3d, 2.4, 17, 1.6);
  light.position.y = 1.1;
  g.add(light);

  // embers: points that drift upward and recycle at the base
  const N = 46;
  const pp = new Float32Array(N * 3);
  const seeds = [];
  for (let i = 0; i < N; i++) {
    pp[i * 3] = R(-0.3, 0.3);
    pp[i * 3 + 1] = R(0.2, 2.4);
    pp[i * 3 + 2] = R(-0.3, 0.3);
    seeds.push(R(0.5, 1.4));
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pp, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0xffb35c, size: 0.09, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  g.add(pts);

  g.position.set(x, groundH(x, z) + 0.03, z);
  scene.add(g);
  const f = { x, z, group: g, flame, flame2, light, pts, seeds, cookT: 0 };
  fires.push(f);
  obstacles.push({ x, z, r: 1.05, fire: f });
  return f;
}

// ---------------- wooden walls ----------------
// Four uneven planks on two rails, with a little health bar that
// floats above the wall and faces the camera. Wolves chew through
// walls that stand between them and the player.
const walls = [];
function buildWall(x, z, yaw) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    g.add(box(0.34, 1.25, 0.09, i % 2 ? MAT.wood : MAT.woodD, -0.52 + i * 0.35, 0.62, 0));
  }
  g.add(box(1.5, 0.14, 0.11, MAT.woodD, 0, 0.95, 0.02));
  g.add(box(1.5, 0.14, 0.11, MAT.woodD, 0, 0.32, 0.02));
  g.add(box(1.3, 0.09, 0.03, new THREE.MeshBasicMaterial({ color: 0x1a1d20 }), 0, 1.48, 0));
  const barFg = box(1.3, 0.09, 0.035, new THREE.MeshBasicMaterial({ color: 0x7ddb6a }), 0, 1.48, 0);
  g.add(barFg);
  g.position.set(x, groundH(x, z), z);
  g.rotation.y = yaw;
  scene.add(g);
  const w = { x, z, hp: 60, maxHp: 60, group: g, barFg, alive: true };
  walls.push(w);
  obstacles.push({ x, z, r: 0.85, wall: w });
  return w;
}
