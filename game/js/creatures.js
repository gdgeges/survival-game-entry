"use strict";
/* ================================================================
   Twilight Grove 3D — creatures.js
   Everything alive or lively that is not the player: particle
   bursts, daytime rabbits, the rare golden berry bush, glowing
   supply caches, torches, spike traps, the daily objectives —
   and the wolves, including the Alpha that leads the pack from
   the second night on.
   ================================================================ */

// ---------------- particle bursts ----------------
// A spray of points with simple gravity, used for chops, kills,
// pickups and celebrations. Each burst lives 0.7 seconds.
const bursts = [];
function burst(x, y, z, color, n) {
  const N = n || 14;
  const pos = new Float32Array(N * 3);
  const vel = [];
  for (let i = 0; i < N; i++) {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const a = R(0, TAU), e = R(-0.4, 1.1), s = R(1.2, 3.4);
    vel.push([Math.cos(a) * Math.cos(e) * s, Math.abs(Math.sin(e)) * s + 1.4, Math.sin(a) * Math.cos(e) * s]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color, size: 0.15, transparent: true, opacity: 1, depthWrite: false,
  }));
  scene.add(pts);
  bursts.push({ pts, vel, life: 0.7 });
}
function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= dt;
    const pos = b.pts.geometry.attributes.position;
    for (let j = 0; j < b.vel.length; j++) {
      b.vel[j][1] -= 5.5 * dt;
      pos.setXYZ(j,
        pos.getX(j) + b.vel[j][0] * dt,
        Math.max(0.05, pos.getY(j) + b.vel[j][1] * dt),
        pos.getZ(j) + b.vel[j][2] * dt);
    }
    pos.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, b.life / 0.7);
    if (b.life <= 0) {
      scene.remove(b.pts);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      bursts.splice(i, 1);
    }
  }
}

// ---------------- rabbits ----------------
// Daytime hunting. Rabbits wander and hop; when the player closes
// in they flee at 5.3 units/s — slower than a sprint. One good
// hit drops raw meat. They vanish when night falls.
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
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), rabbitMat);
  head.position.set(0, 0.52, 0.36);
  shadowed(head);
  g.add(head);
  const earGeo = new THREE.ConeGeometry(0.05, 0.30, 6);
  for (const ex of [-0.07, 0.07]) {
    const ear = new THREE.Mesh(earGeo, rabbitMat);
    ear.position.set(ex, 0.78, 0.33);
    ear.rotation.x = -0.15;
    shadowed(ear);
    g.add(ear);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 8), rabbitWhite);
  tail.position.set(0, 0.42, -0.40);
  g.add(tail);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22242a });
  for (const ex of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
    eye.position.set(ex, 0.56, 0.48);
    g.add(eye);
  }
  g.position.set(x, groundH(x, z), z);
  scene.add(g);
  const rb = { x, z, hp: 10, group: g, hop: R(0, 6), wx: 0, wz: 0, wsp: 0, wanderT: 0, flash: 0, dead: false };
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
    if (d < 7.5 && d > 0.01) {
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

// ---------------- the golden berry bush ----------------
// A rare gilded cousin of the ordinary bush. Picking it is a
// feast: berries, a big hunger refill, healing and 150 points.
function makeGoldBush(x, z) {
  const g = new THREE.Group();
  const goldLeaf = new THREE.MeshStandardMaterial({ color: 0xa8871f, roughness: 0.8, emissive: 0x2a1e00 });
  const goldDot = new THREE.MeshStandardMaterial({ color: 0xffd23e, roughness: 0.25, emissive: 0xa87400 });
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 9, 7), goldLeaf);
  b1.position.y = 0.62;
  shadowed(b1);
  g.add(b1);
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.60, 8, 6), goldLeaf);
  b2.position.set(0.55, 0.45, 0.25);
  shadowed(b2);
  g.add(b2);
  const dots = berryDots(11, 0.82, goldDot, 0.11);
  g.add(dots);
  const light = new THREE.PointLight(0xffd23e, 1.1, 8, 1.8);
  light.position.y = 1;
  g.add(light);
  g.position.set(x, groundH(x, z), z);
  scene.add(g);
  resources.push({ kind: "goldbush", x, z, hp: 1, maxHp: 1, group: g, dots, alive: true, regrow: 0 });
  obstacles.push({ x, z, r: 0.8 });
}
function ensureGoldBush() {
  if (resources.some(r => r.kind === "goldbush" && r.alive)) return;
  if (rng() > 0.55) return;   // a little better than a coin flip
  const p = scatterPos(15, 70);
  if (p) makeGoldBush(p[0], p[1]);
}

// ---------------- supply caches ----------------
// A glowing, slowly spinning crate that turns up now and then.
// Walk up and open it with E for two random bundles of supplies.
const caches = [];
let cacheT = R(30, 50);
const cacheTrim = new THREE.MeshStandardMaterial({ color: 0xffc93e, roughness: 0.35, emissive: 0x7a5200 });
function makeCache(x, z) {
  const g = new THREE.Group();
  g.add(box(0.78, 0.46, 0.55, MAT.woodD, 0, 0.26, 0));
  g.add(box(0.84, 0.09, 0.61, cacheTrim, 0, 0.52, 0));
  g.add(box(0.84, 0.09, 0.61, cacheTrim, 0, 0.06, 0));
  const light = new THREE.PointLight(0xffc93e, 1.5, 10, 1.7);
  light.position.y = 0.9;
  g.add(light);
  g.position.set(x, groundH(x, z), z);
  scene.add(g);
  const c = { x, z, group: g, light };
  caches.push(c);
  return c;
}
function updateCaches(dt, now) {
  cacheT -= dt;
  if (cacheT <= 0) {
    cacheT = R(40, 70);
    if (!caches.length && state.started && !state.over) {
      const a = R(0, TAU), d = R(18, 45);
      const x = clamp(player.x + Math.cos(a) * d, -80, 80);
      const z = clamp(player.z + Math.sin(a) * d, -80, 80);
      if (Math.hypot(x, z) < WORLD_R - 5) {
        makeCache(x, z);
        toast("A Supply Cache glows somewhere in the grove!", 3.2);
        burst(x, 1.2, z, 0xffd23e, 10);
      }
    }
  }
  for (const c of caches) {
    c.group.position.y = groundH(c.x, c.z) + Math.sin(now * 0.002 + c.x) * 0.05;
    c.group.rotation.y += dt * 0.5;
    c.light.intensity = 1.4 + Math.sin(now * 0.006) * 0.5;
  }
}
function nearestCache(maxD) {
  let best = null, bd = maxD || 3.2;
  for (const c of caches) {
    const d = dist2d(player.x, player.z, c.x, c.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function openCache(c) {
  scene.remove(c.group);
  caches.splice(caches.indexOf(c), 1);
  const pool = [["wood", 3, "Wood"], ["stone", 3, "Stone"], ["berry", 3, "Berries"], ["cooked", 2, "Cooked Meat"], ["raw", 2, "Raw Meat"]];
  const picks = [];
  const used = new Set();
  while (picks.length < 2) {
    const i = RI(0, pool.length - 1);
    if (used.has(i)) continue;
    used.add(i);
    picks.push(pool[i]);
  }
  const names = [];
  for (const p of picks) {
    inv[p[0]] += p[1];
    names.push("+" + p[1] + " " + p[2]);
  }
  addScore(30);
  floater(c.x, 1.6, c.z, "Cache: " + names.join(", "), "good");
  burst(c.x, 0.9, c.z, 0xffd23e, 20);
  sfx.win();
  refreshHUD();
}

// ---------------- torches ----------------
// A placed point of light. Wolves steer away from the glow; the
// Alpha fears it less and pushes closer.
const torches = [];
function buildTorch(x, z) {
  const g = new THREE.Group();
  g.add(cyl(0.04, 0.055, 1.20, MAT.woodD, 0, 0.60, 0, 7));
  g.add(cyl(0.075, 0.075, 0.22, MAT.wood, 0, 1.22, 0, 7));
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.13, 0.42, 7),
    new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.95 }));
  flame.position.y = 1.5;
  g.add(flame);
  const light = new THREE.PointLight(0xff9a4d, 1.7, 12, 1.6);
  light.position.y = 1.5;
  g.add(light);
  g.position.set(x, groundH(x, z), z);
  scene.add(g);
  const t = { x, z, group: g, flame, light };
  torches.push(t);
  return t;
}
function doBuildTorch() {
  if (!state.started || state.over) return;
  if (inv.wood < 3) { toast("Need 3 wood for a torch"); return; }
  inv.wood -= 3;
  const tx = player.x + Math.sin(player.yaw) * 1.8;
  const tz = player.z + Math.cos(player.yaw) * 1.8;
  buildTorch(clamp(tx, -84, 84), clamp(tz, -84, 84));
  addScore(10);
  toast("Torch placed — wolves keep their distance");
  sfx.build();
  refreshHUD();
}
function updateTorches(now) {
  for (const t of torches) {
    const f = 0.9 + Math.sin(now * 0.013 + t.x * 2) * 0.14;
    t.flame.scale.set(f, 0.92 + Math.sin(now * 0.017 + t.z) * 0.2, f);
    t.light.intensity = 1.7 + Math.sin(now * 0.015 + t.x) * 0.35;
  }
}

// ---------------- spike traps ----------------
// A board of iron spikes. Any wolf standing in it takes 15 damage
// every half second; the trap itself wears out after 45 damage.
const spikes = [];
const spikeMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.6, metalness: 0.35 });
function buildSpike(x, z) {
  const g = new THREE.Group();
  g.add(box(1.35, 0.09, 1.35, MAT.woodD, 0, 0.05, 0));
  for (const p of [[0, 0], [-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.46, 6), spikeMat);
    cone.position.set(p[0], 0.30, p[1]);
    shadowed(cone);
    g.add(cone);
  }
  g.position.set(x, groundH(x, z) + 0.02, z);
  scene.add(g);
  const s = { x, z, hp: 45, group: g };
  spikes.push(s);
  return s;
}
function doBuildSpike() {
  if (!state.started || state.over) return;
  if (inv.wood < 4 || inv.stone < 2) { toast("Need 4 wood and 2 stone for a spike trap"); return; }
  inv.wood -= 4;
  inv.stone -= 2;
  const sx = player.x + Math.sin(player.yaw) * 1.9;
  const sz = player.z + Math.cos(player.yaw) * 1.9;
  buildSpike(clamp(sx, -84, 84), clamp(sz, -84, 84));
  addScore(15);
  toast("Spike trap set +15");
  sfx.build();
  refreshHUD();
}

// ---------------- daily objectives ----------------
// One small goal per day, worth 100 points when it lands.
const OBJECTIVES = [null,
  { text: "Day 1: Craft a stone axe",  done: () => inv.axe },
  { text: "Day 2: Build a spike trap", done: () => spikes.some(s => s.hp > 0) },
  { text: "Day 3: Slay an Alpha Wolf", done: () => state.alphaKills > 0 }];
let objDay = 0, objDone = false;
function checkObjective() {
  const d = state.day;
  if (d !== objDay) {
    objDay = d;
    objDone = false;
    els.obj.textContent = d <= 3 ? "Objective: " + OBJECTIVES[d].text : "Objective: Survive the grove";
    if (state.started && d > 1 && d <= 3) showBanner(OBJECTIVES[d].text);
  }
  if (objDone || d > 3) return;
  const o = OBJECTIVES[d];
  if (o && o.done()) {
    objDone = true;
    addScore(100);
    sfx.win();
    els.obj.textContent = "Objective complete: " + o.text;
    showBanner("Objective complete! +100");
  }
}

// ---------------- wolves ----------------
// Grey shapes with red eyes. By night they run the player down,
// chew through walls in their way, shy from torchlight and bleed
// on spike traps. The Alpha is half again as large, faster,
// tougher, and hits much harder.
const wolfBody = new THREE.MeshStandardMaterial({ color: 0x565d66, roughness: 1 });
const wolfDark = new THREE.MeshStandardMaterial({ color: 0x3c4149, roughness: 1 });
const wolves = [];
function makeWolf(x, z, alpha) {
  const g = new THREE.Group();
  g.add(box(1.05, 0.52, 0.42, alpha ? wolfDark : wolfBody, 0, 0.78, 0));
  if (alpha) {
    const mane = box(0.50, 0.30, 0.50, new THREE.MeshStandardMaterial({ color: 0x5a1f1f, roughness: 1 }), 0.30, 1.02, 0);
    g.add(mane);
  }
  const headG = new THREE.Group();
  headG.position.set(0.62, 0.92, 0);
  headG.add(box(0.36, 0.32, 0.34, wolfBody, 0, 0, 0));
  headG.add(box(0.26, 0.15, 0.18, wolfDark, 0.24, -0.06, 0));
  const earGeo = new THREE.ConeGeometry(0.07, 0.18, 4);
  for (const ez of [-0.10, 0.10]) {
    const ear = new THREE.Mesh(earGeo, wolfDark);
    ear.position.set(-0.08, 0.24, ez);
    shadowed(ear);
    headG.add(ear);
  }
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff4438 });
  for (const ez of [-0.10, 0.10]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.05), eyeMat);
    eye.position.set(0.17, 0.05, ez);
    headG.add(eye);
  }
  g.add(headG);
  const tail = box(0.42, 0.10, 0.10, wolfDark, -0.66, 0.95, 0);
  tail.rotation.z = 0.6;
  g.add(tail);
  const legs = [];
  for (const p of [[0.38, 0.16], [0.38, -0.16], [-0.38, 0.16], [-0.38, -0.16]]) {
    const l = limb(0.11, 0.55, 0.11, wolfDark);
    l.position.set(p[0], 0.55, p[1]);
    g.add(l);
    legs.push(l);
  }
  g.position.set(x, groundH(x, z), z);
  if (alpha) g.scale.setScalar(1.55);
  scene.add(g);
  const w = {
    x, z, yaw: 0,
    hp: alpha ? 95 : 30, maxHp: alpha ? 95 : 30,
    speed: alpha ? 4.35 : 3.4, bite: alpha ? 12 : 8,
    alpha: !!alpha, group: g, legs, head: headG,
    biteT: R(0.4, 1.2), ph: R(0, TAU), flash: 0, targetWall: null, spikeT: 0,
  };
  wolves.push(w);
  return w;
}
function killWolf(w) {
  w.dead = true;
  w.deathT = 0;
  state.kills++;
  if (w.alpha) {
    inv.raw += 2;
    addScore(120);
    state.alphaKills++;
    floater(w.x, 2.6, w.z, "ALPHA WOLF SLAIN! +120", "good");
    burst(w.x, 1.2, w.z, 0xff8a5c, 22);
    showBanner("Alpha Wolf slain! +120");
  } else {
    inv.raw += 1;
    addScore(25);
    floater(w.x, 2.2, w.z, "+1 Raw Meat", "good");
    burst(w.x, 1.0, w.z, 0xcfd6dd, 10);
  }
  sfx.pop();
}
function updateWolves(dt) {
  for (const w of wolves) {
    if (w.dead) {
      // death: tip over and sink away, then leave the list
      w.deathT += dt;
      w.group.rotation.z = Math.min(w.deathT * 3, Math.PI / 2) * 0.9;
      w.group.position.y = groundH(w.x, w.z) - w.deathT * 0.25;
      if (w.deathT > 1.4) scene.remove(w.group);
      continue;
    }
    if (w.flash > 0) w.flash = Math.max(0, w.flash - dt * 5);
    w.group.scale.setScalar((w.alpha ? 1.55 : 1) * (1 + (w.flash || 0) * 0.18));

    // target: a wall that stands in the way, otherwise the player
    let tx = player.x, tz = player.z, targetWall = null;
    for (const wl of walls) {
      if (!wl.alive) continue;
      const dw = dist2d(w.x, w.z, wl.x, wl.z);
      if (dw < dist2d(w.x, w.z, player.x, player.z) - 0.5 && dw < 7) {
        targetWall = wl; tx = wl.x; tz = wl.z; break;
      }
    }
    const d = dist2d(w.x, w.z, tx, tz);
    const stopD = targetWall ? 1.35 : 1.55;
    if (d > stopD) {
      let vx = (tx - w.x) / d, vz = (tz - w.z) / d;
      // torchlight pushes back; the Alpha pushes through more of it
      for (const tc of torches) {
        const td = dist2d(w.x, w.z, tc.x, tc.z);
        const rr = w.alpha ? 2.3 : 4.2;
        if (td < rr && td > 0.01) {
          vx += (w.x - tc.x) / td * (rr - td) * 0.9;
          vz += (w.z - tc.z) / td * (rr - td) * 0.9;
        }
      }
      const vl = Math.hypot(vx, vz) || 1;
      w.x += (vx / vl) * w.speed * dt;
      w.z += (vz / vl) * w.speed * dt;
      w.yaw = angLerp(w.yaw || 0, Math.atan2(vx, vz), clamp(dt * 6, 0, 1));
      w.ph += dt * 9;
    } else {
      // in range: wind up, then bite the wall or the player
      w.biteT -= dt;
      w.head.rotation.x = Math.sin(clamp(1 - w.biteT, 0, 1) * Math.PI) * 0.4;
      if (w.biteT <= 0) {
        w.biteT = R(0.8, 1.3);
        if (targetWall) {
          targetWall.hp -= 9;
          sfx.bite();
          if (targetWall.hp <= 0) {
            targetWall.alive = false;
            scene.remove(targetWall.group);
            const oi = obstacles.findIndex(o => o.wall === targetWall);
            if (oi >= 0) obstacles.splice(oi, 1);
            floater(targetWall.x, 2, targetWall.z, "Wall destroyed!", "bad");
            refreshHUD();
          }
        } else {
          player.hp -= w.bite;
          els.hurt.style.opacity = 1;
          setTimeout(() => { els.hurt.style.opacity = 0; }, 130);
          floater(player.x, 2.3, player.z, "-" + w.bite, "bad");
          sfx.hurt();
          if (player.hp <= 0) gameOver(false);
        }
      }
    }
    // spike traps wound any wolf blundering through them
    if (!w.dead) {
      for (const spk of spikes) {
        if (spk.hp <= 0) continue;
        if (dist2d(w.x, w.z, spk.x, spk.z) < 1.15) {
          w.spikeT += dt;
          if (w.spikeT >= 0.5) {
            w.spikeT = 0;
            w.hp -= 15;
            w.flash = 1;
            spk.hp -= 15;
            floater(spk.x, 1.1, spk.z, "Spikes! -15", "bad");
            burst(spk.x, 0.5, spk.z, 0xcfd6dd, 6);
            sfx.bite();
            if (spk.hp <= 0) {
              scene.remove(spk.group);
              floater(spk.x, 1.3, spk.z, "Trap broken", "bad");
            }
            if (w.hp <= 0) { killWolf(w); break; }
          }
        }
      }
    }
    w.group.position.set(w.x, groundH(w.x, w.z), w.z);
    w.group.rotation.y = (w.yaw || 0) - Math.PI / 2;
    const lp = Math.sin(w.ph) * 0.5;
    w.legs[0].rotation.x = lp;
    w.legs[3].rotation.x = lp;
    w.legs[1].rotation.x = -lp;
    w.legs[2].rotation.x = -lp;
  }
  for (let i = wolves.length - 1; i >= 0; i--) if (wolves[i].dead && wolves[i].deathT > 1.5) wolves.splice(i, 1);
  for (let i = spikes.length - 1; i >= 0; i--) if (spikes[i].hp <= 0) spikes.splice(i, 1);
}
