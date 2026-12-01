"use strict";
/* ================================================================
   Twilight Grove 3D — wildlife.js
   The gentle half of the grove's food chain, and the reason to
   hunt by day: rabbits that wander, hop and flee, and the deer —
   bigger, warier, faster, and worth two cuts of meat to whoever
   runs one down. Both vanish when night falls and the wolves
   come out; both are worked with the E key (see ui.js).
   ================================================================ */

// ---------------- rabbits ----------------
// Rabbits wander and hop; when the player closes in they flee at
// 5.3 units/s — slower than a sprint. One good hit drops raw meat.
const rabbits = [];
const rabbitMat = new THREE.MeshStandardMaterial({ color: 0xb3a58c, roughness: 1 });
const rabbitWhite = new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 1 });
function makeRabbit(x, z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), rabbitMat);
  body.scale.set(1, 0.82, 1.35);
  body.position.y = 0.34;
  shadowed(body);
  g.add(body);
  // a round haunch at the back, so it reads as a sitting rabbit
  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), rabbitMat);
  haunch.position.set(0, 0.36, -0.18);
  shadowed(haunch);
  g.add(haunch);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), rabbitMat);
  head.position.set(0, 0.54, 0.38);
  shadowed(head);
  g.add(head);
  // long upright ears — the first thing that says "rabbit"
  const earGeo = new THREE.ConeGeometry(0.055, 0.46, 6);
  for (const ex of [-0.08, 0.08]) {
    const ear = new THREE.Mesh(earGeo, rabbitMat);
    ear.position.set(ex, 0.90, 0.35);
    ear.rotation.x = -0.10;
    shadowed(ear);
    g.add(ear);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), rabbitWhite);
  tail.position.set(0, 0.44, -0.44);
  g.add(tail);
  // flat little feet under the chest
  for (const fx of [-0.13, 0.13]) g.add(box(0.09, 0.06, 0.24, rabbitMat, fx, 0.03, 0.26));
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22242a });
  for (const ex of [-0.085, 0.085]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
    eye.position.set(ex, 0.58, 0.50);
    g.add(eye);
  }
  g.position.set(x, groundH(x, z), z);
  scene.add(g);
  const rb = { x, z, hp: 10, group: g, hop: R(0, 6), wx: 0, wz: 0, wsp: 0, wanderT: 0, flash: 0, dead: false, calm: false };
  rabbits.push(rb);
  return rb;
}
let rabbitT = 1;
function updateRabbits(dt) {
  if (isNight()) {
    for (const rb of rabbits) scene.remove(rb.group);
    rabbits.length = 0;
    return;
  }
  rabbitT -= dt;
  if (rabbitT <= 0 && rabbits.filter(r => !r.dead).length < 4) {
    rabbitT = 2.5;
    const a = R(0, TAU), d = R(17, 36);
    const x = clamp(player.x + Math.cos(a) * d, -82, 82);
    const z = clamp(player.z + Math.sin(a) * d, -82, 82);
    if (Math.hypot(x, z) < WORLD_R - 4) makeRabbit(x, z);
  }
  for (const rb of rabbits) {
    if (rb.dead) continue;
    const d = dist2d(player.x, player.z, rb.x, rb.z);
    let mx = 0, mz = 0, sp = 0;
    if (!rb.calm && d < 7.5 && d > 0.01) {
      mx = (rb.x - player.x) / d; mz = (rb.z - player.z) / d; sp = 5.3;
    } else {
      rb.wanderT -= dt;
      if (rb.wanderT <= 0) {
        rb.wanderT = R(1.2, 3.2);
        const a = R(0, TAU);
        rb.wx = Math.cos(a); rb.wz = Math.sin(a);
        rb.wsp = rng() < 0.45 ? 1.5 : 0;
      }
      mx = rb.wx; mz = rb.wz; sp = rb.wsp;
    }
    rb.x += mx * sp * dt;
    rb.z += mz * sp * dt;
    const dc = Math.hypot(rb.x, rb.z);
    if (dc > WORLD_R - 3) { rb.x *= (WORLD_R - 3) / dc; rb.z *= (WORLD_R - 3) / dc; }
    rb.hop += dt * (sp > 0.5 ? 11 : 4);
    rb.group.position.set(rb.x, groundH(rb.x, rb.z) + Math.abs(Math.sin(rb.hop)) * (sp > 0.5 ? 0.16 : 0.05), rb.z);
    if (sp > 0.05) rb.group.rotation.y = angLerp(rb.group.rotation.y, Math.atan2(mx, mz), clamp(dt * 8, 0, 1));
    if (rb.flash > 0) {
      rb.flash = Math.max(0, rb.flash - dt * 5);
      rb.group.scale.setScalar(1 + rb.flash * 0.18);
    }
  }
  for (let i = rabbits.length - 1; i >= 0; i--) if (rabbits[i].dead) rabbits.splice(i, 1);
}
function nearestRabbit(maxD) {
  let best = null, bd = maxD || 3.1;
  for (const rb of rabbits) {
    if (rb.dead) continue;
    const d = dist2d(player.x, player.z, rb.x, rb.z);
    if (d < bd) { bd = d; best = rb; }
  }
  return best;
}
function hitRabbit(rb) {
  faceToward(rb.x, rb.z);
  rb.hp -= inv.axe ? 25 : 12;
  rb.flash = 1;
  rb.x += Math.sin(player.yaw) * 0.7;
  rb.z += Math.cos(player.yaw) * 0.7;
  sfx.bite();
  if (rb.hp <= 0) {
    rb.dead = true;
    scene.remove(rb.group);
    inv.raw += 1;
    addScore(15);
    floater(rb.x, 1.2, rb.z, "+1 Raw Meat", "good");
    burst(rb.x, 0.6, rb.z, 0xe8e0cc, 12);
    sfx.pop();
    refreshHUD();
  }
}

// ---------------- deer ----------------
// The grove's prize game animal. A deer bolts the moment the
// player comes within eleven units and runs at 6.6 units/s —
// faster than the player's walk, slower than a full sprint on a
// full stomach, so a hunt is a real chase with a real cost. It
// takes two hits by hand or one swing of the axe, and drops two
// raw meat: the difference between eating and starving on the
// second night.
const deer = [];
const deerMat = new THREE.MeshStandardMaterial({ color: 0x9c7a4d, roughness: 1 });
const deerBelly = new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 1 });
const antlerMat = new THREE.MeshStandardMaterial({ color: 0x6e5638, roughness: 1 });
function makeDeer(x, z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 11), deerMat);
  body.scale.set(0.82, 0.88, 1.45);
  body.position.y = 1.02;
  shadowed(body);
  g.add(body);
  // a pale underside and the white rump patch a deer flashes
  // when it bolts — the two marks that read at a distance
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), deerBelly);
  belly.scale.set(0.68, 0.55, 1.30);
  belly.position.y = 0.86;
  g.add(belly);
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), deerBelly);
  rump.scale.set(0.78, 0.92, 0.42);
  rump.position.set(0, 1.12, -0.66);
  g.add(rump);
  const neck = cyl(0.12, 0.17, 0.72, deerMat, 0, 1.46, 0.60, 8);
  neck.rotation.x = 0.55;
  g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), deerMat);
  head.scale.set(0.8, 0.85, 1.25);
  head.position.set(0, 1.78, 0.82);
  shadowed(head);
  g.add(head);
  const snout = box(0.16, 0.13, 0.22, deerBelly, 0, 1.70, 1.02);
  g.add(snout);
  g.add(box(0.10, 0.09, 0.06, antlerMat, 0, 1.72, 1.13));
  // ears, flat and wide at the sides of the skull
  for (const sx of [-0.17, 0.17]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.20, 6), deerMat);
    ear.position.set(sx, 1.88, 0.76);
    ear.rotation.z = sx > 0 ? -1.15 : 1.15;
    shadowed(ear);
    g.add(ear);
  }
  // antlers: every deer carries a rack — a full one on a stag,
  // a young buck's half-size spikes otherwise (one rng roll,
  // exactly as before, only the drawing changed)
  {
    const stag = rng() < 0.6;
    const ag = new THREE.Group();
    ag.position.set(0, 1.88, 0.78);
    ag.scale.setScalar(stag ? 1 : 0.55);
    for (const sx of [-0.11, 0.11]) {
      const stem = cyl(0.022, 0.03, 0.42, antlerMat, sx, 0.14, -0.02, 5);
      stem.rotation.x = -0.35;
      stem.rotation.z = sx > 0 ? -0.3 : 0.3;
      ag.add(stem);
      const tine = cyl(0.016, 0.022, 0.26, antlerMat, sx * 1.7, 0.28, -0.06, 5);
      tine.rotation.z = sx > 0 ? -0.9 : 0.9;
      ag.add(tine);
      const back = cyl(0.014, 0.02, 0.20, antlerMat, sx * 1.3, 0.30, -0.16, 5);
      back.rotation.x = -0.7;
      ag.add(back);
    }
    g.add(ag);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), deerBelly);
  tail.position.set(0, 1.24, -0.74);
  g.add(tail);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22242a });
  for (const ex of [-0.10, 0.10]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
    eye.position.set(ex, 1.82, 0.94);
    g.add(eye);
  }
  const legs = [];
  for (const p of [[0.20, 0.42], [-0.20, 0.42], [0.20, -0.46], [-0.20, -0.46]]) {
    const l = limb(0.11, 0.86, 0.11, deerMat);
    l.position.set(p[0], 0.86, p[1]);
    l.add(box(0.13, 0.06, 0.16, antlerMat, 0, -0.84, 0.02));
    g.add(l);
    legs.push(l);
  }
  g.position.set(x, groundH(x, z), z);
  scene.add(g);
  const d = { x, z, hp: 25, group: g, legs, ph: R(0, TAU), wx: 0, wz: 0, wsp: 0, wanderT: 0, flash: 0, dead: false, calm: false };
  deer.push(d);
  return d;
}
let deerT = 5;
function updateDeer(dt) {
  if (isNight()) {
    for (const d of deer) scene.remove(d.group);
    deer.length = 0;
    return;
  }
  deerT -= dt;
  if (deerT <= 0 && deer.filter(d => !d.dead).length < 2) {
    deerT = 7;
    const a = R(0, TAU), dist = R(24, 44);
    const x = clamp(player.x + Math.cos(a) * dist, -82, 82);
    const z = clamp(player.z + Math.sin(a) * dist, -82, 82);
    if (Math.hypot(x, z) < WORLD_R - 5) makeDeer(x, z);
  }
  for (const d of deer) {
    if (d.dead) continue;
    const pd = dist2d(player.x, player.z, d.x, d.z);
    let mx = 0, mz = 0, sp = 0;
    if (!d.calm && pd < 11 && pd > 0.01) {
      mx = (d.x - player.x) / pd; mz = (d.z - player.z) / pd; sp = 6.6;
    } else {
      d.wanderT -= dt;
      if (d.wanderT <= 0) {
        d.wanderT = R(2, 4.5);
        const a = R(0, TAU);
        d.wx = Math.cos(a); d.wz = Math.sin(a);
        d.wsp = rng() < 0.4 ? 1.7 : 0;   // graze, then stroll
      }
      mx = d.wx; mz = d.wz; sp = d.wsp;
    }
    d.x += mx * sp * dt;
    d.z += mz * sp * dt;
    const dc = Math.hypot(d.x, d.z);
    if (dc > WORLD_R - 3) { d.x *= (WORLD_R - 3) / dc; d.z *= (WORLD_R - 3) / dc; }
    d.group.position.set(d.x, groundH(d.x, d.z), d.z);
    if (sp > 0.05) {
      d.group.rotation.y = angLerp(d.group.rotation.y, Math.atan2(mx, mz), clamp(dt * 6, 0, 1));
      d.ph += dt * (sp > 3 ? 13 : 6);
      const lp = Math.sin(d.ph) * 0.45;
      d.legs[0].rotation.x = lp;
      d.legs[3].rotation.x = lp;
      d.legs[1].rotation.x = -lp;
      d.legs[2].rotation.x = -lp;
    }
    if (d.flash > 0) {
      d.flash = Math.max(0, d.flash - dt * 5);
      d.group.scale.setScalar(1 + d.flash * 0.15);
    }
  }
  for (let i = deer.length - 1; i >= 0; i--) if (deer[i].dead) deer.splice(i, 1);
}
function nearestDeer(maxD) {
  let best = null, bd = maxD || 3.4;
  for (const d of deer) {
    if (d.dead) continue;
    const dist = dist2d(player.x, player.z, d.x, d.z);
    if (dist < bd) { bd = dist; best = d; }
  }
  return best;
}
function hitDeer(d) {
  faceToward(d.x, d.z);
  d.hp -= inv.axe ? 25 : 12;
  d.flash = 1;
  d.x += Math.sin(player.yaw) * 0.9;
  d.z += Math.cos(player.yaw) * 0.9;
  sfx.bite();
  if (d.hp <= 0) {
    d.dead = true;
    scene.remove(d.group);
    inv.raw += 2;
    addScore(30);
    floater(d.x, 1.6, d.z, "+2 Raw Meat", "good");
    burst(d.x, 0.9, d.z, 0xe8d8b0, 16);
    sfx.pop();
    refreshHUD();
  }
}

// one call for the frame loop: every gentle creature at once
function updateWildlife(dt) {
  updateRabbits(dt);
  updateDeer(dt);
}
