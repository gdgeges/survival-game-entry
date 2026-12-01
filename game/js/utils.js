"use strict";
/* ================================================================
   Twilight Grove 3D — utils.js
   Shared foundations for every other module: URL parameters, the
   seeded random generator, small math helpers and the tiny
   WebAudio synth that produces all of the game's sound effects.
   Loaded first; everything here is a plain global on purpose,
   because the game is a set of classic scripts, not ES modules.
   ================================================================ */

// ---- URL parameters (seed, test hooks, scene presets) ----
const Q = new URLSearchParams(location.search);

// ---- seeded RNG: mulberry32, so a given ?seed always grows
// ---- the same grove and deals the same luck ----
function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(parseInt(Q.get("seed") || "7", 10) >>> 0);

// random float in [a, b) and random integer in [a, b]
function R(a, b) { return a + rng() * (b - a); }
function RI(a, b) { return Math.floor(R(a, b + 1)); }

// ---- small math helpers used all over the game ----
const TAU = Math.PI * 2;
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist2d(x1, z1, x2, z2) { return Math.hypot(x2 - x1, z2 - z1); }
// shortest-path interpolation between two headings, in radians
function angLerp(a, b, t) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

// ---- WebAudio synth: one oscillator per blip, no audio files ----
let AC = null;
function audio() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { AC = null; }
  }
  if (AC && AC.state === "suspended") AC.resume();
  return AC;
}
function beep(freq, dur, type, vol, slide) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ac.currentTime + dur);
  gain.gain.setValueAtTime(vol || 0.07, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

// named effects, one per game event
const sfx = {
  chop()  { beep(130 + R(0, 60), 0.07, "square", 0.05, -60); },
  rock()  { beep(90 + R(0, 40), 0.08, "square", 0.06, -30); },
  pop()   { beep(520 + R(0, 120), 0.09, "sine", 0.07, 240); },
  eat()   { beep(300, 0.12, "sine", 0.06, -120); },
  hurt()  { beep(160, 0.16, "sawtooth", 0.07, -70); },
  bite()  { beep(220, 0.10, "sawtooth", 0.05, -120); },
  build() { beep(240, 0.09, "triangle", 0.07, 80);
            setTimeout(() => beep(320, 0.10, "triangle", 0.06, 60), 70); },
  wolf()  { beep(620, 0.35, "sawtooth", 0.028, -260); },
  win()   { [440, 554, 659, 880].forEach((f, i) => setTimeout(() => beep(f, 0.22, "triangle", 0.07), i * 130)); },
  die()   { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => beep(f, 0.26, "sawtooth", 0.06), i * 150)); },
};
