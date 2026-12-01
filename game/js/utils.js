// utils.js - small shared helpers for Twilight Grove.
// Everything lives on the TG namespace so the classic scripts can share
// state without a module system.
window.TG = window.TG || {};

TG.u = (function () {
  'use strict';

  // Deterministic random number generator (mulberry32). The world layout is
  // built from a seed so a given seed always grows the same forest.
  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Smooth 0..1 ramp between two edges, used for fades and terrain masks.
  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Interpolate between two THREE.Color objects without allocating.
  function lerpColor(out, a, b, t) {
    out.r = lerp(a.r, b.r, t);
    out.g = lerp(a.g, b.g, t);
    out.b = lerp(a.b, b.b, t);
    return out;
  }

  // Distance on the ground plane (y ignored).
  function dist2D(ax, az, bx, bz) {
    var dx = ax - bx;
    var dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // Shortest-path interpolation between two headings.
  function angleLerp(a, b, t) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // Random point in an annulus around the origin, driven by the given rng.
  function ringPoint(rng, rMin, rMax) {
    var ang = rng() * Math.PI * 2;
    var r = rMin + rng() * (rMax - rMin);
    return { x: Math.cos(ang) * r, z: Math.sin(ang) * r };
  }

  // Tiny DOM helper: create an element with a class and optional text.
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // Format a count for HUD slots (never negative, always an integer).
  function count(n) {
    return String(Math.max(0, Math.floor(n)));
  }

  return {
    makeRng: makeRng,
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    lerpColor: lerpColor,
    dist2D: dist2D,
    angleLerp: angleLerp,
    wrapAngle: wrapAngle,
    ringPoint: ringPoint,
    el: el,
    count: count
  };
})();
