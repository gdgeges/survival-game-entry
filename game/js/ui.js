"use strict";
/* ================================================================
   Twilight Grove 3D — ui.js
   The game's state and its face: inventory, score and clock,
   every HUD element and its refresh, floating combat text,
   keyboard and pointer-lock mouse input, and the verbs the
   player performs — gather, fight, build, craft and eat.
   ================================================================ */

// ---------------- game state ----------------
const DAY_LEN = 170;   // seconds for one full day + night cycle
const inv = { wood: 0, stone: 0, berry: 0, raw: 0, cooked: 0, bandage: 0, axe: false };
// ?shot=1 is the screenshot mode the scene presets in main.js are
// captured in: no help card, no prompts, no banners, and floating
// text that stays up long enough to be photographed.
const SHOT = Q.get("shot") === "1";
const state = {
  t: parseFloat(Q.get("t") || "0.10"),   // time of day, 0..1; 0 is sunrise
  day: 1, score: 0, kills: 0, gathered: 0, alphaKills: 0,
  nightsDone: 0, over: false, won: false, started: false, nightSpawned: false, cookFx: 0,
};
// test hooks: ?hp= and ?hunger= start the player hurt or hungry
if (Q.get("hp")) player.hp = clamp(parseFloat(Q.get("hp")), 1, 100);
if (Q.get("hunger")) player.hunger = clamp(parseFloat(Q.get("hunger")), 0, 100);

function addScore(n) { state.score += n; }
const isNight = () => state.t > 0.52 && state.t < 0.96;
const phaseName = () =>
  state.t < 0.06 ? "Sunrise" :
  state.t < 0.30 ? "Morning" :
  state.t < 0.44 ? "Afternoon" :
  state.t < 0.52 ? "Dusk" :
  state.t < 0.62 ? "Nightfall" :
  state.t < 0.90 ? "Deep Night" :
  state.t < 0.96 ? "Late Night" : "Dawn";

// ---------------- DOM handles ----------------
const $ = id => document.getElementById(id);
const els = {
  day: $("dayLab"), phase: $("phaseLab"), night: $("nightLab"),
  score: $("scoreVal"), kills: $("killLab"),
  hp: $("hpfill"), hpN: $("hpNum"), food: $("foodfill"), foodN: $("foodNum"),
  prompt: $("prompt"), toast: $("toast"), hurt: $("hurt"),
  floaters: $("floaters"), state: $("state"),
  obj: $("objective"), banner: $("banner"),
};
const slotEls = {
  wood: $("slot-wood"), stone: $("slot-stone"), berry: $("slot-berry"),
  raw: $("slot-raw"), cooked: $("slot-cooked"), bandage: $("slot-bandage"), axe: $("slot-axe"),
};

// transient messages: a toast under the clock, a big centre banner
let toastT = 0;
function toast(msg, dur) {
  els.toast.textContent = msg;
  if (!SHOT) els.toast.classList.add("show");
  toastT = dur || 2.2;
}
let bannerT = 0;
function showBanner(msg, dur) {
  els.banner.textContent = msg;
  if (!SHOT) els.banner.classList.add("show");
  bannerT = dur || 3;
}

// floating text that rises off a point in the 3D world
const floaters = [];
const projV = new THREE.Vector3();
function floater(x, y, z, text, cls) {
  const d = document.createElement("div");
  d.className = "floater " + (cls || "");
  d.textContent = text;
  els.floaters.appendChild(d);
  floaters.push({ x, y, z, el: d, life: SHOT ? 9 : 1.15 });
}

// repaint every HUD readout from the current state
function refreshHUD() {
  els.day.textContent = "Day " + state.day;
  els.phase.textContent = phaseName() + (isNight() ? " — wolves are out" : "") +
    (weatherLabel() ? " · " + weatherLabel() : "");
  els.night.textContent = state.won ? "You survived 3 nights!"
    : "Nights survived: " + state.nightsDone + " / 3" + (isNight() ? " — survive the night!" : "");
  els.score.textContent = state.score;
  els.kills.textContent = "Wolves driven off: " + state.kills;
  els.hp.style.width = clamp(player.hp, 0, 100) + "%";
  els.hpN.textContent = Math.ceil(player.hp);
  els.food.style.width = clamp(player.hunger, 0, 100) + "%";
  els.foodN.textContent = Math.ceil(player.hunger);
  slotEls.wood.querySelector(".ct").textContent = inv.wood;
  slotEls.stone.querySelector(".ct").textContent = inv.stone;
  slotEls.berry.querySelector(".ct").textContent = inv.berry;
  slotEls.raw.querySelector(".ct").textContent = inv.raw;
  slotEls.cooked.querySelector(".ct").textContent = inv.cooked;
  slotEls.bandage.querySelector(".ct").textContent = inv.bandage;
  slotEls.bandage.classList.toggle("dim", inv.bandage <= 0);
  slotEls.axe.classList.toggle("dim", !inv.axe);
  $("axeCt").textContent = inv.axe ? "READY" : "NONE";
  $("btn-fire").classList.toggle("cant", !(inv.wood >= 5 && inv.stone >= 3));
  $("btn-wall").classList.toggle("cant", !(inv.wood >= 4));
  $("btn-axe").classList.toggle("cant", !(!inv.axe && inv.wood >= 3 && inv.stone >= 2));
  $("btn-torch").classList.toggle("cant", !(inv.wood >= 3));
  $("btn-spike").classList.toggle("cant", !(inv.wood >= 4 && inv.stone >= 2));
  $("btn-stone").classList.toggle("cant", !(inv.stone >= 6));
  $("btn-bandage").classList.toggle("cant", !(inv.berry >= 3));
  $("btn-eat").classList.toggle("cant", !(inv.cooked > 0 || inv.berry > 0 || inv.raw > 0));
}

// ---------------- input ----------------
const keys = {};
let camYaw = Math.PI, camPitch = 0.42, camDist = 10.5;
window.addEventListener("keydown", e => {
  keys[e.code] = true;
  if (e.code === "KeyE") tryInteract();
  if (e.code === "Digit1") doBuildFire();
  if (e.code === "Digit2") doBuildWall();
  if (e.code === "Digit3") doCraftAxe();
  if (e.code === "Digit4") doBuildTorch();
  if (e.code === "Digit5") doBuildSpike();
  if (e.code === "Digit6") doBuildStoneWall();
  if (e.code === "Digit7") doCraftBandage();
  if (e.code === "KeyC") doUseBandage();
  if (e.code === "KeyF") doEat();
  if (["ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
});
window.addEventListener("keyup", e => { keys[e.code] = false; });

// Pointer-lock mouse look: click into the game (or press Start)
// and the mouse steers the camera directly; Esc hands it back.
const cvs = renderer.domElement;
let mouseLocked = false;
function lockMouse() {
  if (document.pointerLockElement === cvs) return;
  try {
    const r = cvs.requestPointerLock();
    if (r && typeof r.catch === "function") r.catch(() => {});
  } catch (e) { /* headless or denied: the game still plays */ }
}
document.addEventListener("pointerlockchange", () => {
  mouseLocked = document.pointerLockElement === cvs;
  if (!mouseLocked) for (const k in keys) keys[k] = false;   // no stuck keys after Esc
});
document.addEventListener("mousemove", e => {
  if (!mouseLocked || state.over) return;
  camYaw -= e.movementX * 0.0052;
  camPitch = clamp(camPitch + e.movementY * 0.004, 0.08, 1.25);
});
cvs.addEventListener("click", () => { audio(); if (state.started && !state.over) lockMouse(); });
cvs.addEventListener("wheel", e => { camDist = clamp(camDist + e.deltaY * 0.01, 5.5, 18); }, { passive: true });
cvs.addEventListener("dblclick", () => tryInteract());

// the on-screen build buttons do exactly what the number keys do
$("btn-fire").onclick = () => doBuildFire();
$("btn-wall").onclick = () => doBuildWall();
$("btn-axe").onclick = () => doCraftAxe();
$("btn-torch").onclick = () => doBuildTorch();
$("btn-spike").onclick = () => doBuildSpike();
$("btn-stone").onclick = () => doBuildStoneWall();
$("btn-bandage").onclick = () => doCraftBandage();
$("btn-eat").onclick = () => doEat();

// ---------------- interactions ----------------
function nearestResource() {
  let best = null, bd = 3.1;
  for (const r of resources) {
    if (!r.alive) continue;
    if ((r.kind === "bush" || r.kind === "goldbush") && r.regrow > 0) continue;
    const d = dist2d(player.x, player.z, r.x, r.z);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
function nearestWolf(maxD) {
  let best = null, bd = maxD || 3.2;
  for (const w of wolves) {
    if (w.dead) continue;
    const d = dist2d(player.x, player.z, w.x, w.z);
    if (d < bd) { bd = d; best = w; }
  }
  return best;
}
function faceToward(x, z) { player.yaw = Math.atan2(x - player.x, z - player.z); }

// The E key, in priority order: fight a wolf, hunt a rabbit, open
// a cache, or work the nearest tree, rock or bush.
function tryInteract() {
  if (!state.started || state.over) return;
  player.swing = 1;

  const w = nearestWolf(3.1);
  if (w) {
    faceToward(w.x, w.z);
    const dmg = inv.axe ? 25 : 12;
    w.hp -= dmg;
    w.flash = 1;
    w.x += Math.sin(player.yaw) * 0.5;
    w.z += Math.cos(player.yaw) * 0.5;
    floater(w.x, 1.8, w.z, "-" + dmg, "bad");
    sfx.bite();
    if (w.hp <= 0) killWolf(w);
    return;
  }
  const rb = nearestRabbit(3.1);
  if (rb) { hitRabbit(rb); return; }

  const dr = nearestDeer(3.4);
  if (dr) { hitDeer(dr); return; }

  const ch = nearestCache(3.2);
  if (ch) { faceToward(ch.x, ch.z); openCache(ch); return; }

  const r = nearestResource();
  if (!r) return;
  faceToward(r.x, r.z);

  if (r.kind === "bush" || r.kind === "goldbush") {
    state.gathered++;
    if (r.kind === "goldbush") {
      sfx.win();
      inv.berry += 3;
      player.hunger = clamp(player.hunger + 60, 0, 100);
      player.hp = clamp(player.hp + 25, 0, 100);
      addScore(150);
      floater(r.x, 2, r.z, "GOLDEN BERRIES! +150", "good");
      burst(r.x, 1.4, r.z, 0xffd23e, 26);
      burst(r.x, 1.0, r.z, 0xfff2b0, 14);
      showBanner("Golden Berries! +150");
      r.regrow = 1e9;   // a golden bush gives once
    } else {
      sfx.pop();
      inv.berry += 2;
      floater(r.x, 1.6, r.z, "+2 Berries", "good");
      r.regrow = 55;
      addScore(5);
    }
    r.dots.visible = false;
    r.hp = r.maxHp;
    refreshHUD();
    return;
  }

  // trees and rocks take repeated hits; the axe counts double
  r.hp -= inv.axe ? 2 : 1;
  state.gathered++;
  if (r.kind === "tree") {
    sfx.chop();
    inv.wood++;
    floater(r.x, 2.6, r.z, "+1 Wood");
    r.group.rotation.z = R(-0.03, 0.03);
  }
  if (r.kind === "rock") {
    sfx.rock();
    if (r.hp > 0 || rng() < 0.6) { inv.stone++; floater(r.x, 1.6, r.z, "+1 Stone"); }
    r.group.scale.multiplyScalar(0.93);
  }
  addScore(3);
  if (r.hp <= 0) {
    r.alive = false;
    if (r.kind === "tree") r.fall = 1;   // the fall plays out in the frame loop
    if (r.kind === "rock") {
      scene.remove(r.group);
      inv.stone++;
      floater(r.x, 1.6, r.z, "+1 Stone");
    }
    if (r.kind !== "tree") {
      const oi = obstacles.findIndex(o => o.x === r.x && o.z === r.z && !o.wall && !o.fire);
      if (oi >= 0) obstacles.splice(oi, 1);
    }
  }
  refreshHUD();
}

// ---------------- building and eating ----------------
function doBuildFire() {
  if (!state.started || state.over) return;
  if (fires.length && dist2d(player.x, player.z, fires[0].x, fires[0].z) < 2.4) {
    toast("The campfire is already here");
    return;
  }
  if (inv.wood < 5 || inv.stone < 3) { toast("Need 5 wood and 3 stone for a campfire"); return; }
  inv.wood -= 5;
  inv.stone -= 3;
  const fx = player.x + Math.sin(player.yaw) * 2.0;
  const fz = player.z + Math.cos(player.yaw) * 2.0;
  buildFire(clamp(fx, -84, 84), clamp(fz, -84, 84));
  addScore(40);
  toast("Campfire built +40");
  sfx.build();
  refreshHUD();
}
function doBuildWall() {
  if (!state.started || state.over) return;
  if (inv.wood < 4) { toast("Need 4 wood for a wall"); return; }
  inv.wood -= 4;
  const wx = player.x + Math.sin(player.yaw) * 1.9;
  const wz = player.z + Math.cos(player.yaw) * 1.9;
  buildWall(wx, wz, player.yaw + Math.PI / 2);
  addScore(15);
  toast("Wall built +15");
  sfx.build();
  refreshHUD();
}
function doCraftAxe() {
  if (!state.started || state.over) return;
  if (inv.axe) { toast("You already have a stone axe"); return; }
  if (inv.wood < 3 || inv.stone < 2) { toast("Need 3 wood and 2 stone for a stone axe"); return; }
  inv.wood -= 3;
  inv.stone -= 2;
  inv.axe = true;
  player.axeMesh.visible = true;
  addScore(30);
  toast("Stone Axe crafted +30");
  sfx.build();
  refreshHUD();
}
function doBuildStoneWall() {
  if (!state.started || state.over) return;
  if (inv.stone < 6) { toast("Need 6 stone for a stone wall"); return; }
  inv.stone -= 6;
  const wx = player.x + Math.sin(player.yaw) * 1.9;
  const wz = player.z + Math.cos(player.yaw) * 1.9;
  buildStoneWall(wx, wz, player.yaw + Math.PI / 2);
  addScore(25);
  toast("Stone Wall built +25");
  sfx.build();
  refreshHUD();
}
// Berries become a bandage: food spent now to buy health back
// later, in the middle of a fight, with no fire required.
function doCraftBandage() {
  if (!state.started || state.over) return;
  if (inv.berry < 3) { toast("Need 3 berries for a bandage"); return; }
  inv.berry -= 3;
  inv.bandage++;
  addScore(10);
  toast("Berry Bandage made +10");
  sfx.pop();
  refreshHUD();
}
function doUseBandage() {
  if (!state.started || state.over) return;
  if (inv.bandage <= 0) { toast("No bandage — craft one from 3 berries (7)"); return; }
  if (player.hp >= 100) { toast("Health is already full"); return; }
  inv.bandage--;
  player.hp = clamp(player.hp + 35, 0, 100);
  floater(player.x, 2.3, player.z, "+35 Health", "good");
  sfx.eat();
  refreshHUD();
}
function doEat() {
  if (!state.started || state.over) return;
  if (inv.cooked > 0) {
    inv.cooked--;
    player.hunger = clamp(player.hunger + 55, 0, 100);
    floater(player.x, 2.3, player.z, "+55 Food", "good");
  } else if (inv.berry > 0) {
    inv.berry--;
    player.hunger = clamp(player.hunger + 18, 0, 100);
    floater(player.x, 2.3, player.z, "+18 Food", "good");
  } else if (inv.raw > 0) {
    inv.raw--;
    player.hunger = clamp(player.hunger + 14, 0, 100);
    floater(player.x, 2.3, player.z, "+14 Food (raw!)");
  } else {
    toast("Nothing to eat — gather berries or cook meat");
    return;
  }
  sfx.eat();
  refreshHUD();
}
function nearFire(d) {
  return fires.some(f => dist2d(player.x, player.z, f.x, f.z) < (d || 4.6));
}

// screenshot mode keeps the frame clean: no help card
if (SHOT) $("help").style.display = "none";
