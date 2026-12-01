"use strict";
/* ================================================================
   Twilight Grove 3D — main.js
   The heartbeat: the day/night sky, player movement and camera,
   fire and hunger simulation, wolf spawning, win/lose flow, the
   test autopilot, the screenshot scene presets, and the frame
   loop that ties every module together.
   ================================================================ */

// ---------------- the sky across a day ----------------
// state.t runs 0..1: sunrise, noon, sunset, midnight. The sun
// swings overhead, colours blend dawn -> day -> dusk -> night,
// fog closes in after dark and the stars come out.
const skyDay = new THREE.Color(0x9fd3e8);
const skyDusk = new THREE.Color(0xf2a35e);
const skyNight = new THREE.Color(0x0d1626);
const skyDawn = new THREE.Color(0xe8b48a);
const skyWet = new THREE.Color(0x5d6d7a);
const skyFlash = new THREE.Color(0xdceaff);
const sunDay = new THREE.Color(0xffe3b3);
const sunLow = new THREE.Color(0xff9a4d);
const skyTmp = new THREE.Color();
function updateSky() {
  const t = state.t;
  const ang = t * TAU;
  const sx = Math.cos(ang), sy = Math.sin(ang);
  sun.position.set(player.x + sx * 90, Math.max(sy, 0.04) * 80 + 6, player.z + 38);
  sun.target.position.set(player.x, 0, player.z);
  const dayF = clamp(sy * 2.4 + 0.35, 0, 1);   // 1 = full day, 0 = deep night
  sun.intensity = 1.35 * clamp(sy * 3 + 0.25, 0, 1);
  sun.color.copy(sunLow).lerp(sunDay, clamp(sy * 2.2, 0, 1));
  moon.intensity = 0.22 * (1 - dayF);
  hemi.intensity = lerp(0.16, 0.85, dayF);
  amb.intensity = lerp(0.05, 0.12, dayF);
  if (sy > 0.25) skyTmp.copy(skyDay);
  else if (sy > -0.06) skyTmp.copy(skyDusk).lerp(skyDay, clamp((sy + 0.06) / 0.31, 0, 1));
  else skyTmp.copy(skyNight).lerp(skyDusk, clamp((sy + 0.30) / 0.24, 0, 1) * 0.35);
  if (t > 0.94 || t < 0.03) skyTmp.lerp(skyDawn, 0.35);
  // weather sits on top of the sky: rain and storm drag the
  // colours toward wet grey, thicken the fog and dim the sun,
  // and a lightning strike flashes the whole valley white-blue.
  const gloom = weather.amt;
  if (gloom > 0.01) {
    skyTmp.lerp(skyWet, gloom * 0.55);
    sun.intensity *= 1 - gloom * 0.5;
    hemi.intensity *= 1 - gloom * 0.3;
  }
  if (weather.flash > 0.01) {
    skyTmp.lerp(skyFlash, weather.flash * 0.6);
    hemi.intensity += weather.flash * 1.1;
    amb.intensity += weather.flash * 0.5;
  }
  scene.background.copy(skyTmp);
  scene.fog.color.copy(skyTmp);
  scene.fog.near = lerp(lerp(30, 55, dayF), 20, gloom * 0.6);
  scene.fog.far = lerp(lerp(105, 165, dayF), 78, gloom * 0.6);
  starMat.opacity = clamp(1 - dayF - 0.25, 0, 0.9);
  return dayF;
}

// ---------------- player movement ----------------
// WASD moves relative to the camera heading; Shift runs; an empty
// stomach slows the player. Obstacles push the player out, limbs
// swing with the stride, and the right arm chops when swinging.
function movePlayer(dt) {
  let mx = 0, mz = 0;
  if (bot.active) {
    mx = bot.mx; mz = bot.mz;
  } else {
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    mx = (-sy) * f + cy * s;
    mz = (-cy) * f + (-sy) * s;
  }
  const len = Math.hypot(mx, mz);
  const runMult = (keys.ShiftLeft || keys.ShiftRight) ? 1.35 : 1;
  if (len > 0.01) {
    mx /= len; mz /= len;
    const sp = player.speed * runMult * (player.hunger <= 0 ? 0.6 : 1);
    player.x += mx * sp * dt;
    player.z += mz * sp * dt;
    player.yaw = angLerp(player.yaw, Math.atan2(mx, mz), clamp(dt * 10, 0, 1));
    player.walkPh += dt * sp * 1.9;
  }
  // stay inside the valley
  const dc = Math.hypot(player.x, player.z);
  if (dc > WORLD_R - 2) { player.x *= (WORLD_R - 2) / dc; player.z *= (WORLD_R - 2) / dc; }
  // and out of everything solid
  for (const o of obstacles) {
    if (o.wall && !o.wall.alive) continue;
    const d = dist2d(player.x, player.z, o.x, o.z);
    const min = o.r + 0.45;
    if (d < min && d > 0.001) {
      const push = min - d;
      player.x += (player.x - o.x) / d * push;
      player.z += (player.z - o.z) / d * push;
    }
  }
  // pose the figure
  const moving = len > 0.01;
  const g = player.group;
  g.position.set(player.x, groundH(player.x, player.z), player.z);
  g.rotation.y = player.yaw;
  const sw = moving ? Math.sin(player.walkPh) * 0.55 : 0;
  player.legL.rotation.x = sw;
  player.legR.rotation.x = -sw;
  player.armL.rotation.x = -sw * 0.8;
  if (player.swing > 0) {
    player.swing = Math.max(0, player.swing - dt * 3.2);
    player.armR.rotation.x = -Math.sin(player.swing * Math.PI) * 1.9;
  } else {
    player.armR.rotation.x = sw * 0.8;
  }
  player.head.rotation.y = clamp(Math.sin(performance.now() * 0.0004) * 0.14, -0.2, 0.2);
  g.position.y += moving ? Math.abs(Math.sin(player.walkPh)) * 0.05
                         : Math.sin(performance.now() * 0.002) * 0.015;
}

// ---------------- fires: flames, embers, cooking ----------------
function updateFires(dt, now) {
  for (const f of fires) {
    const fl = 0.9 + Math.sin(now * 0.011 + f.x) * 0.12 + Math.sin(now * 0.023) * 0.07;
    f.flame.scale.set(fl, 0.9 + Math.sin(now * 0.017) * 0.22, fl);
    f.flame.rotation.y += dt * 1.6;
    f.flame2.rotation.y -= dt * 2.2;
    f.light.intensity = (2.3 + Math.sin(now * 0.013 + f.z) * 0.45) * (1 - weather.amt * 0.35);
    const pos = f.pts.geometry.attributes.position;
    for (let i = 0; i < f.seeds.length; i++) {
      let y = pos.getY(i) + dt * f.seeds[i] * 1.15;
      if (y > 2.6) {
        y = 0.25;
        pos.setX(i, R(-0.3, 0.3));
        pos.setZ(i, R(-0.3, 0.3));
      }
      pos.setY(i, y);
      pos.setX(i, pos.getX(i) + Math.sin(now * 0.002 + i) * dt * 0.14);
    }
    pos.needsUpdate = true;
    // cooking: raw meat left by the fire becomes cooked meat
    if (inv.raw > 0 && dist2d(player.x, player.z, f.x, f.z) < 4.6) {
      f.cookT += dt;
      if (f.cookT > 3.5) {
        f.cookT = 0;
        inv.raw--;
        inv.cooked++;
        floater(f.x, 1.9, f.z, "Meat cooked +1", "good");
        sfx.pop();
        refreshHUD();
      }
    }
  }
}

// ---------------- hunger, starvation, fireside healing ----------------
// Rain is a tax on everything: away from a fire it chills the
// survivor, so food burns faster, and a soaked campfire gives
// back less of its healing.
function updateNeeds(dt) {
  const soaked = weather.amt > 0.05 && !nearFire(4.6);
  player.hunger = clamp(player.hunger - dt * (100 / 165) * (soaked ? 1.3 : 1), 0, 100);
  if (player.hunger <= 0) {
    player.hp -= 1.25 * dt;
    if (player.hp <= 0) return gameOver(false);
  }
  if (nearFire(4.6) && player.hunger > 15 && player.hp > 0) {
    player.hp = clamp(player.hp + 2.1 * (1 - weather.amt * 0.45) * dt, 0, 100);
  }
}

// ---------------- the night pack ----------------
function spawnNightWolves() {
  const n = 2 + state.nightsDone + Math.min(2, state.day - 1);
  for (let i = 0; i < n; i++) {
    const a = R(0, TAU), d = R(46, 62);
    makeWolf(player.x + Math.cos(a) * d, player.z + Math.sin(a) * d);
  }
  if (state.day >= 2) {
    const a = R(0, TAU), d = R(50, 64);
    makeWolf(player.x + Math.cos(a) * d, player.z + Math.sin(a) * d, true);
    toast("An Alpha Wolf leads the pack tonight...", 3.2);
  }
  sfx.wolf();
  toast("Wolves are coming...");
}
function clearWolvesMorning() {
  for (const w of wolves) if (!w.dead) scene.remove(w.group);
  wolves.length = 0;
}

// ---------------- win / lose ----------------
function gameOver(wonGame) {
  if (state.over) return;
  state.over = true;
  state.won = wonGame;
  if (document.pointerLockElement) document.exitPointerLock();
  $("endTitle").textContent = wonGame ? "You Survived the Grove!" : "You Did Not Make It";
  $("endText").innerHTML =
    (wonGame ? "Three nights behind you, and the valley is quiet again. "
             : "The grove keeps its secrets. ") +
    "Final score <b>" + state.score + "</b> · gathered " + state.gathered +
    " · wolves driven off " + state.kills + " · nights survived " + state.nightsDone + "." +
    "<br>" + recordRun(state);
  $("endOverlay").style.display = "flex";
  if (wonGame) sfx.win(); else sfx.die();
}
$("btn-start").onclick = () => {
  audio();
  state.started = true;
  $("startOverlay").style.display = "none";
  lockMouse();
};
$("btn-restart").onclick = () => location.reload();

// ---------------- autopilot (test bot, ?auto=1) ----------------
// A simple stand-in player: gathers what it needs, builds a fire
// and walls before dark, fights back, and eats when hungry. It
// exists so the game can be exercised end to end without a human.
const bot = { active: Q.get("auto") === "1", mx: 0, mz: 0, target: null, actT: 0, stuck: 0, lastX: 0, lastZ: 0 };
function botThink(dt) {
  if (!bot.active || state.over) return;
  bot.actT -= dt;
  const goTo = (x, z) => {
    const d = dist2d(player.x, player.z, x, z);
    bot.mx = d > 0.4 ? (x - player.x) / d : 0;
    bot.mz = d > 0.4 ? (z - player.z) / d : 0;
    return d;
  };
  const act = () => { if (bot.actT <= 0) { bot.actT = 0.34; tryInteract(); } };
  if (player.hunger < 42 && (inv.cooked > 0 || inv.berry > 0)) doEat();
  if (isNight() || state.t > 0.46) {
    if (!fires.length) {
      if (inv.wood >= 5 && inv.stone >= 3) { player.yaw = Math.PI * 0.25; doBuildFire(); }
    } else {
      goTo(fires[0].x + 2.2, fires[0].z + 1.2);
      const w = nearestWolf(3.4);
      if (w) act();
      if (!w && inv.wood >= 4 && walls.length < 3 && bot.actT <= 0) {
        bot.actT = 1.2;
        player.yaw += 1.1;
        doBuildWall();
      }
      return;
    }
  }
  if (!inv.axe && inv.wood >= 3 && inv.stone >= 2) doCraftAxe();
  if (!fires.length && inv.wood >= 5 && inv.stone >= 3 && state.t > 0.36) {
    player.yaw = Math.PI * 0.25;
    doBuildFire();
    return;
  }
  // gather whatever is still needed, nearest first
  let want = null;
  const needWood = inv.wood < 12, needStone = inv.stone < 7;
  for (const r of resources) {
    if (!r.alive) continue;
    if ((r.kind === "bush" || r.kind === "goldbush") && r.regrow > 0) continue;
    if (r.kind === "tree" && !needWood) continue;
    if (r.kind === "rock" && !needStone) continue;
    if (!want || dist2d(player.x, player.z, r.x, r.z) < dist2d(player.x, player.z, want.x, want.z)) want = r;
  }
  if (!want) {
    for (const r of resources) {
      if (r.alive && !((r.kind === "bush" || r.kind === "goldbush") && r.regrow > 0)) { want = r; break; }
    }
  }
  if (want) {
    const d = goTo(want.x, want.z);
    if (d < 2.9) act();
  }
}

// ---------------- scene presets (screenshots, ?scene=) ----------------
// Stocked, posed tableaux so a single render shows the whole
// game at a different hour of a different day: a working camp in
// the morning, the pack at the walls after dark, a dusk storm,
// and a hunt in the afternoon. Captured with ?shot=1, which
// keeps prompts and banners out of the frame (see ui.js).
function dressCamp() {
  if (!fires.length) buildFire(1.8, 0.6);
  if (!walls.length) {
    buildWall(-1.6, 3.4, 0.5);
    buildWall(3.8, 3.2, -0.4);
    buildStoneWall(-4.6, -0.8, 1.15);
  }
  if (!torches.length) buildTorch(-3.2, 2.6);
  if (!spikes.length) buildSpike(5.2, -2.2);
}
function setRun(day, nights, score, stock) {
  state.day = day;
  state.nightsDone = nights;
  state.score = score;
  state.gathered = 140 + day * 60;
  Object.assign(inv, stock);
  inv.axe = true;
  player.axeMesh.visible = true;
  objDay = day;                 // keep the objective line settled
  objDone = true;
  els.obj.textContent = "Objective complete: " + OBJECTIVES[day].text;
}
function applyScene() {
  const s = Q.get("scene");
  if (!s) return;
  state.started = true;
  $("startOverlay").style.display = "none";
  if (s === "cover" || s === "camp") {
    // Day 1, morning: mid-chop at a tree the camp can see, the
    // whole camp dressed behind, a rabbit in the grass and a
    // scout wolf watching from the treeline — the threat, on
    // screen, in daylight.
    state.t = 0.19;
    setRun(1, 0, 640, { wood: 12, stone: 8, berry: 5, raw: 2, cooked: 3, bandage: 1 });
    dressCamp();
    makeTree(3.4, 2.2, "pine");
    player.x = 1.6; player.z = 4.4;
    player.yaw = Math.atan2(3.4 - 1.6, 2.2 - 4.4);
    const rb = makeRabbit(6.8, 3.4); rb.calm = true;
    const w = makeWolf(6.5, 1.8);
    w.speed = 1.1; w.yaw = -0.63;
    camYaw = 2.46; camPitch = 0.36; camDist = 9.5;
  }
  if (s === "night" || s === "attack") {
    // Day 2, deep night: the Alpha and two wolves at the camp,
    // one chewing the wooden wall, the torch lit, the spike
    // trap waiting — and the survivor standing their ground.
    state.t = 0.70;
    state.nightSpawned = true;   // the preset places its own pack
    setRun(2, 1, 1240, { wood: 7, stone: 5, berry: 3, raw: 3, cooked: 2, bandage: 1 });
    dressCamp();
    player.x = 0.4; player.z = 4.6;
    player.yaw = Math.PI + 0.5;
    player.hp = 78;
    const a = makeWolf(2.2, -6.8, true);
    a.yaw = 3.0;
    const w1 = makeWolf(5.1, 2.4); w1.biteT = 0.3;
    makeWolf(-5.6, -2.6);
    camYaw = Math.PI + 0.20; camPitch = 0.42; camDist = 11.5;
  }
  if (s === "rain") {
    // Day 2, dusk, and the weather has turned: rain over the
    // camp, the fire burning low, one wolf's eyes in the wet
    // dark beyond the light.
    state.t = 0.465;
    setRun(2, 1, 1015, { wood: 10, stone: 6, berry: 4, raw: 1, cooked: 4, bandage: 0 });
    dressCamp();
    weather.locked = true;
    setWeather("rain");
    weather.amt = 0.8;
    player.x = 0.2; player.z = 3.4;
    player.yaw = Math.PI + 0.9;
    player.hp = 92;
    const w = makeWolf(-6.8, -4.2);
    w.speed = 1.0; w.yaw = 2.4;
    camYaw = Math.PI + 0.35; camPitch = 0.40; camDist = 10.5;
  }
  if (s === "hunt") {
    // Day 3, afternoon: the hunt is on — a rabbit mid-field, a
    // golden bush and a glowing supply cache in reach, and a
    // stag watching from the far side of the clearing.
    state.t = 0.33;
    setRun(3, 2, 1680, { wood: 15, stone: 10, berry: 7, raw: 3, cooked: 2, bandage: 2 });
    player.x = 8.5; player.z = 5.0;
    player.yaw = 1.16;
    const rb = makeRabbit(10.4, 6.8); rb.calm = true;
    makeGoldBush(14.5, 8.5);
    makeCache(13.0, 10.0);
    const d = makeDeer(17.0, 10.5); d.calm = true;
    camYaw = 1.15; camPitch = 0.38; camDist = 10.5;
  }
  refreshHUD();
}

// ---------------- startup ----------------
applyScene();
ensureGoldBush();
if (bot.active) {
  state.started = true;
  $("startOverlay").style.display = "none";
}
// start with the camera already framed behind the player
{
  const tx = player.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const tz = player.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  camera.position.set(tx, groundH(tx, tz) + Math.sin(camPitch) * camDist + 1.6, tz);
  camera.lookAt(player.x, groundH(player.x, player.z) + 1.7, player.z);
}

// ---------------- the frame loop ----------------
const clockT = new THREE.Clock();
const TIME_SCALE = clamp(parseFloat(Q.get("speed") || "1") || 1, 1, 12);   // test hook: ?speed=N
window.__TG = { state, player, inv };                                       // test hook: live handle
let hudT = 0, probeT = 0, prevNight = false, goldSparkT = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clockT.getDelta(), 0.05) * TIME_SCALE;
  const now = performance.now();

  if (state.started && !state.over) {
    // advance the clock; a wrapped cycle means a new day dawned
    state.t += dt / DAY_LEN;
    if (state.t >= 1) { state.t -= 1; state.day++; ensureGoldBush(); }
    // nightfall and dawn edges
    if (!prevNight && isNight() && !state.nightSpawned) { spawnNightWolves(); state.nightSpawned = true; }
    if (prevNight && !isNight()) {
      state.nightsDone++;
      addScore(150);
      clearWolvesMorning();
      toast("Night " + state.nightsDone + " survived +150");
      if (state.nightsDone >= 3 && !state.won) gameOver(true);
    }
    prevNight = isNight();

    botThink(dt);
    movePlayer(dt);
    updateWolves(dt);
    updateWildlife(dt);
    updateCaches(dt, now);
    updateTorches(now);
    updateBursts(dt);
    // the golden bush sheds a slow sparkle so it can be spotted
    goldSparkT -= dt;
    if (goldSparkT <= 0) {
      goldSparkT = 0.9;
      const gb = resources.find(r => r.kind === "goldbush" && r.alive && r.regrow <= 0);
      if (gb) burst(gb.x, 1.3, gb.z, 0xffd23e, 3);
    }
    updateFires(dt, now);
    updateNeeds(dt);
    // bush regrowth and the slow fall of chopped trees
    for (const r of resources) {
      if (r.kind === "bush" && r.regrow > 0) {
        r.regrow -= dt;
        if (r.regrow <= 0) r.dots.visible = true;
      }
      if (r.kind === "tree" && r.fall > 0) {
        r.fall += dt * 1.4;
        r.group.rotation.x = Math.min(r.fall, 1.45);
        if (r.fall > 2.2) {
          scene.remove(r.group);
          r.fall = -1;
          const oi = obstacles.findIndex(o => o.x === r.x && o.z === r.z && !o.wall && !o.fire);
          if (oi >= 0) obstacles.splice(oi, 1);
        }
      }
    }
    if (player.hp <= 0) gameOver(false);
  }

  updateSky();
  updateWeather(dt);

  // camera: ease in behind the player, never below the ground
  const tx = player.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const tz = player.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  const ty = groundH(tx, tz) + Math.sin(camPitch) * camDist + 1.6;
  camera.position.set(
    lerp(camera.position.x, tx, 0.12),
    lerp(camera.position.y, Math.max(ty, groundH(player.x, player.z) + 2.2), 0.12),
    lerp(camera.position.z, tz, 0.12));
  camera.lookAt(player.x, groundH(player.x, player.z) + 1.7, player.z);
  sun.target.updateMatrixWorld();

  // wall health bars shrink with damage and face the camera
  for (const w of walls) {
    if (w.alive) {
      w.barFg.scale.x = clamp(w.hp / w.maxHp, 0, 1);
      w.group.rotation.y = Math.atan2(camera.position.x - w.x, camera.position.z - w.z);
    }
  }
  // floating text rises and fades
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    f.y += dt * 0.8;
    projV.set(f.x, f.y, f.z).project(camera);
    f.el.style.left = ((projV.x * 0.5 + 0.5) * window.innerWidth) + "px";
    f.el.style.top = ((-projV.y * 0.5 + 0.5) * window.innerHeight) + "px";
    f.el.style.opacity = clamp(f.life, 0, 1);
    if (f.life <= 0) { f.el.remove(); floaters.splice(i, 1); }
  }
  // HUD refresh and the context prompt, a few times a second
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.15;
    refreshHUD();
    let msg = "";
    if (state.started && !state.over) {
      const w = nearestWolf(3.1);
      const rb2 = nearestRabbit(3.1);
      const ch2 = nearestCache(3.2);
      const r = nearestResource();
      if (!mouseLocked) msg = "<b>Click</b> the game to capture the mouse — <b>Esc</b> releases it";
      else if (w) msg = w.alpha ? "<b>E</b> — Fight the ALPHA WOLF!" : "<b>E</b> — Fight the wolf!";
      else if (rb2) msg = "<b>E</b> — Hunt the rabbit!";
      else if (ch2) msg = "<b>E</b> — Open the Supply Cache";
      else if (r) msg = r.kind === "tree" ? "<b>E</b> — Chop the tree"
        : r.kind === "rock" ? "<b>E</b> — Mine the rock"
        : r.kind === "goldbush" ? "<b>E</b> — Pick the GOLDEN berries!"
        : "<b>E</b> — Pick berries";
      else if (nearFire(4.6)) msg = "By the fire: healing & cooking";
    }
    els.prompt.innerHTML = msg;
    els.prompt.classList.toggle("show", !!msg && !SHOT);
    checkObjective();
    if (toastT > 0) { toastT -= 0.15; if (toastT <= 0) els.toast.classList.remove("show"); }
    if (bannerT > 0) { bannerT -= 0.15; if (bannerT <= 0) els.banner.classList.remove("show"); }
  }
  // a JSON probe of the live state, for tests and tooling
  probeT -= dt;
  if (probeT <= 0) {
    probeT = 0.25;
    els.state.textContent = JSON.stringify({
      hp: Math.round(player.hp * 10) / 10, hunger: Math.round(player.hunger * 10) / 10,
      day: state.day, t: Math.round(state.t * 1000) / 1000, phase: phaseName(), night: isNight(),
      score: state.score, kills: state.kills, gathered: state.gathered, nights: state.nightsDone,
      alive: player.hp > 0, over: state.over, won: state.won,
      wood: inv.wood, stone: inv.stone, berry: inv.berry, raw: inv.raw, cooked: inv.cooked, bandage: inv.bandage, axe: inv.axe,
      fires: fires.length, walls: walls.filter(w => w.alive).length, wolves: wolves.filter(w => !w.dead).length,
      torches: torches.length, spikes: spikes.filter(s => s.hp > 0).length, caches: caches.length,
      rabbits: rabbits.filter(r => !r.dead).length, deer: deer.filter(d => !d.dead).length,
      alphaKills: state.alphaKills, wx: weather.kind,
      pos: [Math.round(player.x * 10) / 10, Math.round(player.z * 10) / 10],
    });
  }
  renderer.render(scene, camera);
}
refreshHUD();
frame();
