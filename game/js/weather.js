"use strict";
/* ================================================================
   Twilight Grove 3D — weather.js
   The grove's moods. Weather rolls in on its own schedule —
   clear spells, soaking rain, and the odd storm with lightning
   — and it is never just decoration: rain drags the light down,
   shrinks a campfire's glow and its healing, and a survivor
   caught out in it burns food faster staying warm. The sky, the
   fog and the hunger code all read the one weather state here.
   ================================================================ */

const weather = {
  kind: "clear",        // "clear" | "rain" | "storm"
  amt: 0,               // how hard it is coming down, eased 0..1
  target: 0,            // where amt is heading for the current kind
  timer: 30,            // seconds until the next roll of the dice
  locked: false,        // scene presets pin the weather with this
  flash: 0,             // lightning brightness, decays after a strike
  flashT: 9,            // seconds until the next strike (storms only)
};

function setWeather(kind) {
  weather.kind = kind;
  weather.target = kind === "rain" ? 0.75 : kind === "storm" ? 1 : 0;
  if (kind !== "clear" && typeof toast === "function" && state.started && !state.over) {
    toast(kind === "rain" ? "Rain rolls over the grove..." : "A storm breaks over the grove!", 3);
  }
}
function rollWeather() {
  // weighted dice, re-rolled every change: most days stay kind,
  // but no day is promised. Storms favour the small hours.
  const r = rng();
  const nightBias = isNight() ? 0.06 : 0;
  if (r < 0.16 + nightBias) setWeather("storm");
  else if (r < 0.46 + nightBias) setWeather("rain");
  else setWeather("clear");
}
function weatherLabel() {
  return weather.kind === "rain" ? "Rain" : weather.kind === "storm" ? "Storm" : "";
}

// ---------------- the rain itself ----------------
// Nine hundred drops in a tall box that rides along under the
// camera, each falling fast and recycling at the top. One Points
// cloud, no per-drop objects.
const RAIN_N = 900;
const rainPos = new Float32Array(RAIN_N * 3);
const rainVel = new Float32Array(RAIN_N);
for (let i = 0; i < RAIN_N; i++) {
  rainPos[i * 3] = R(-26, 26);
  rainPos[i * 3 + 1] = R(0, 26);
  rainPos[i * 3 + 2] = R(-26, 26);
  rainVel[i] = R(19, 27);
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.PointsMaterial({
  color: 0xaec6de, size: 0.21, transparent: true, opacity: 0, depthWrite: false,
});
const rainPts = new THREE.Points(rainGeo, rainMat);
rainPts.frustumCulled = false;
scene.add(rainPts);

function updateWeather(dt) {
  if (!weather.locked && state.started && !state.over) {
    weather.timer -= dt;
    if (weather.timer <= 0) {
      weather.timer = R(30, 55);
      rollWeather();
    }
  }
  weather.amt = clamp(weather.amt + (weather.target - weather.amt) * Math.min(1, dt * 0.45), 0, 1);

  // lightning: a strike every few seconds in a storm, a white
  // flash that the sky code adds on top of its own colours, and
  // a low rolling crack from the synth a beat later.
  if (weather.kind === "storm" && weather.amt > 0.6 && state.started) {
    weather.flashT -= dt;
    if (weather.flashT <= 0) {
      weather.flashT = R(5, 13);
      weather.flash = 1;
      setTimeout(() => beep(70, 0.5, "sawtooth", 0.05, -35), 180);
    }
  }
  weather.flash = Math.max(0, weather.flash - dt * 2.6);

  // the rain cloud follows the camera and the drops fall
  rainMat.opacity = weather.amt * 0.8;
  rainPts.visible = weather.amt > 0.02;
  if (rainPts.visible) {
    rainPts.position.set(camera.position.x, 0, camera.position.z);
    const fall = 1 + weather.amt;
    for (let i = 0; i < RAIN_N; i++) {
      let y = rainPos[i * 3 + 1] - rainVel[i] * fall * dt;
      if (y < 0) y = 26;
      rainPos[i * 3 + 1] = y;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
}
