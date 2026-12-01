"use strict";
/* ================================================================
   Twilight Grove 3D — buildings.js
   Everything the survivor raises with their own hands: the
   campfire (a ring of stones, crossed logs, twin flame cones, a
   warm point light and rising embers — standing near one heals
   the player and cooks raw meat, see main.js), the wooden wall
   (four uneven planks on two rails, with a floating health bar;
   wolves chew through walls that block their path), and the
   stone wall, the slow, expensive upgrade that shrugs off bites
   that would splinter wood in seconds.
   ================================================================ */

// ---------------- campfires ----------------
const fires = [];
function buildFire(x, z) {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), MAT.rockD);
    st.scale.setScalar(0.85 + (i % 3) * 0.16);
    st.position.set(Math.cos(a) * 0.85, 0.10, Math.sin(a) * 0.85);
    shadowed(st);
    g.add(st);
  }
  // a bed of glowing coals under the flames
  const coals = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 12),
    new THREE.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0.5 }));
  coals.rotation.x = -Math.PI / 2;
  coals.position.y = 0.07;
  g.add(coals);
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

// ---------------- walls, wooden and stone ----------------
// Both kinds live in the one walls list: the frame loop shrinks
// their health bars and turns them to face the camera, and the
// wolves in creatures.js chew whichever kind blocks their path.
const walls = [];
function buildWall(x, z, yaw) {
  const g = new THREE.Group();
  // four planks of uneven height and set, like boards nailed up
  // in a hurry — a wall, not a crate front
  const plankH = [1.30, 1.21, 1.33, 1.24];
  const plankTilt = [0.02, -0.015, 0.01, -0.02];
  for (let i = 0; i < 4; i++) {
    const p = box(0.34, plankH[i], 0.09, i % 2 ? MAT.wood : MAT.woodD, -0.52 + i * 0.35, plankH[i] / 2, (i % 2 ? 0.015 : -0.01));
    p.rotation.z = plankTilt[i];
    g.add(p);
  }
  g.add(box(1.5, 0.14, 0.11, MAT.woodD, 0, 0.95, 0.02));
  g.add(box(1.5, 0.14, 0.11, MAT.woodD, 0, 0.32, 0.02));
  g.add(box(1.3, 0.09, 0.03, new THREE.MeshBasicMaterial({ color: 0x1a1d20 }), 0, 1.48, 0));
  const barFg = box(1.3, 0.09, 0.035, new THREE.MeshBasicMaterial({ color: 0x7ddb6a }), 0, 1.48, 0);
  g.add(barFg);
  g.position.set(x, groundH(x, z), z);
  g.rotation.y = yaw;
  scene.add(g);
  const w = { x, z, hp: 60, maxHp: 60, group: g, barFg, alive: true, stone: false };
  walls.push(w);
  obstacles.push({ x, z, r: 0.85, wall: w });
  return w;
}

// The stone wall: three courses of rough blocks with a cap stone.
// Two and a half times the health of a wooden wall — the answer
// to the Alpha on the third night.
function buildStoneWall(x, z, yaw) {
  const g = new THREE.Group();
  const course = [[-0.5, 0.21, 0], [0.02, 0.21, 0], [0.52, 0.21, 0],
                  [-0.26, 0.62, 0], [0.28, 0.62, 0],
                  [-0.5, 1.03, 0], [0.02, 1.03, 0], [0.52, 1.03, 0]];
  for (let i = 0; i < course.length; i++) {
    const c = course[i];
    const b = box(0.48, 0.38, 0.30, i % 2 ? MAT.rock : MAT.rockD, c[0], c[1], c[2] + (i % 2 ? 0.02 : -0.015));
    b.rotation.y = (i % 3 - 1) * 0.045;
    g.add(b);
  }
  g.add(box(1.62, 0.12, 0.38, MAT.rockD, 0, 1.28, 0));
  g.add(box(1.3, 0.09, 0.03, new THREE.MeshBasicMaterial({ color: 0x1a1d20 }), 0, 1.52, 0));
  const barFg = box(1.3, 0.09, 0.035, new THREE.MeshBasicMaterial({ color: 0x9fd8ff }), 0, 1.52, 0);
  g.add(barFg);
  g.position.set(x, groundH(x, z), z);
  g.rotation.y = yaw;
  scene.add(g);
  const w = { x, z, hp: 150, maxHp: 150, group: g, barFg, alive: true, stone: true };
  walls.push(w);
  obstacles.push({ x, z, r: 0.9, wall: w });
  return w;
}
