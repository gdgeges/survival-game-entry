// ui.js - every piece of screen furniture: status panels, vitals bars,
// inventory slots, the build menu, banners, damage floaters and overlays.
// The styling lives in index.html; this file builds the DOM and keeps it
// in sync with the game state.
TG.ui = (function () {
  'use strict';
  var u = TG.u;

  var R = {};               // element references
  var floaters = [];
  var lastText = {};        // change-gating so we do not touch the DOM needlessly
  var bannerTimer = null;
  var toastTimer = null;
  var flashT = 0;

  var SLOTS = [
    { id: 'wood', icon: '\uD83E\uDEB5', name: 'WOOD' },
    { id: 'stone', icon: '\uD83E\uDEAA', name: 'STONE' },
    { id: 'berry', icon: '\uD83E\uDE90', name: 'BERRY' },
    { id: 'raw', icon: '\uD83E\uDD69', name: 'RAW MEAT' },
    { id: 'cooked', icon: '\uD83C\uDF56', name: 'COOKED' },
    { id: 'axe', icon: '\uD83E\uDE93', name: 'STONE AXE' }
  ];

  function setText(key, node, value) {
    if (lastText[key] !== value) {
      lastText[key] = value;
      node.textContent = value;
    }
  }

  function build(buildDefs) {
    var hud = u.el('div');
    hud.id = 'hud';
    document.body.appendChild(hud);

    // ---- top-left: day, phase, objective
    var status = u.el('div', 'panel status');
    status.innerHTML =
      '<div class="ptitle">TWILIGHT GROVE 3D</div>' +
      '<div class="day" id="ui-day">Day 1</div>' +
      '<div class="phase" id="ui-phase">Morning</div>' +
      '<div class="nights" id="ui-nights">Nights survived: 0 / 3</div>' +
      '<div class="objective" id="ui-objective"></div>';
    hud.appendChild(status);
    R.day = status.querySelector('#ui-day');
    R.phase = status.querySelector('#ui-phase');
    R.nights = status.querySelector('#ui-nights');
    R.objective = status.querySelector('#ui-objective');

    // ---- top-right: score
    var score = u.el('div', 'panel score');
    score.innerHTML =
      '<div class="ptitle">SCORE</div>' +
      '<div class="score-num" id="ui-score">0</div>' +
      '<div class="driven" id="ui-driven">Wolves driven off: 0</div>';
    hud.appendChild(score);
    R.score = score.querySelector('#ui-score');
    R.driven = score.querySelector('#ui-driven');

    // ---- top-right under score: the controls card
    var help = u.el('div', 'panel help');
    help.innerHTML =
      '<div><span class="key">W</span><span class="key">A</span><span class="key">S</span><span class="key">D</span> move ' +
      '<span class="key">Mouse</span> look</div>' +
      '<div><span class="key">Click</span> lock mouse <span class="key">Esc</span> release</div>' +
      '<div><span class="key">Wheel</span> zoom <span class="key">E</span> gather / fight / open</div>' +
      '<div><span class="key">1-6</span> build &amp; craft <span class="key">F</span> eat</div>' +
      '<div><span class="key">Shift</span> run</div>';
    hud.appendChild(help);

    // ---- centre notices
    R.toast = u.el('div', 'toast', '');
    R.toast.style.display = 'none';
    hud.appendChild(R.toast);
    R.banner = u.el('div', 'banner', '');
    R.banner.style.display = 'none';
    hud.appendChild(R.banner);

    // ---- bottom-left: health and food bars
    var vitals = u.el('div', 'panel vitals');
    vitals.innerHTML =
      '<div class="vrow"><span class="vlabel">HEALTH</span>' +
      '<div class="bar"><div class="fill health" id="ui-hfill"></div></div>' +
      '<span class="vnum" id="ui-hnum">100</span></div>' +
      '<div class="vrow"><span class="vlabel">FOOD</span>' +
      '<div class="bar"><div class="fill food" id="ui-ffill"></div></div>' +
      '<span class="vnum" id="ui-fnum">100</span></div>';
    hud.appendChild(vitals);
    R.hfill = vitals.querySelector('#ui-hfill');
    R.hnum = vitals.querySelector('#ui-hnum');
    R.ffill = vitals.querySelector('#ui-ffill');
    R.fnum = vitals.querySelector('#ui-fnum');

    // ---- bottom-centre: pointer hint + inventory slots
    var bottom = u.el('div', 'bottom-center');
    R.hint = u.el('div', 'hint',
      'Click the game to capture the mouse \u2014 Esc releases it');
    bottom.appendChild(R.hint);
    var inv = u.el('div', 'inv');
    R.slots = {};
    SLOTS.forEach(function (def) {
      var slot = u.el('div', 'slot');
      slot.innerHTML =
        '<div class="sicon">' + def.icon + '</div>' +
        '<div class="sname">' + def.name + '</div>' +
        '<div class="snum">0</div>' +
        '<div class="sstate"></div>';
      inv.appendChild(slot);
      R.slots[def.id] = {
        root: slot,
        num: slot.querySelector('.snum'),
        state: slot.querySelector('.sstate')
      };
    });
    bottom.appendChild(inv);
    hud.appendChild(bottom);

    // ---- right: build & craft menu
    var build = u.el('div', 'panel build');
    var html = '<div class="ptitle">BUILD &amp; CRAFT</div>';
    buildDefs.forEach(function (def) {
      html += '<div class="brow" data-key="' + def.key + '">' +
        '<span class="bkey">' + def.key + '</span>' +
        '<span class="bname">' + def.name + '</span>' +
        '<span class="bcost">' + def.costText + '</span></div>';
    });
    html += '<div class="brow" data-key="F">' +
      '<span class="bkey">F</span>' +
      '<span class="bname">Eat Best Food</span>' +
      '<span class="bcost">berry / cooked</span></div>';
    build.innerHTML = html;
    hud.appendChild(build);
    R.buildRows = {};
    build.querySelectorAll('.brow').forEach(function (row) {
      R.buildRows[row.getAttribute('data-key')] = row;
    });

    // ---- floaters layer, damage vignette, overlay
    R.floatLayer = u.el('div', 'floaters');
    document.body.appendChild(R.floatLayer);
    R.vignette = u.el('div', 'vignette');
    document.body.appendChild(R.vignette);

    R.overlay = u.el('div', 'overlay');
    R.overlay.innerHTML =
      '<div class="ov-card">' +
      '<div class="ov-title" id="ov-title">TWILIGHT GROVE</div>' +
      '<div class="ov-text" id="ov-text"></div>' +
      '<button class="ov-btn" id="ov-btn">Start surviving</button>' +
      '</div>';
    R.overlay.style.display = 'none';
    document.body.appendChild(R.overlay);
    R.ovTitle = R.overlay.querySelector('#ov-title');
    R.ovText = R.overlay.querySelector('#ov-text');
    R.ovBtn = R.overlay.querySelector('#ov-btn');
  }

  // ------------------------------------------------------------ notices
  function banner(text, ms) {
    R.banner.textContent = text;
    R.banner.style.display = 'block';
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      R.banner.style.display = 'none';
    }, ms || 2600);
  }

  function toast(text, ms) {
    R.toast.textContent = text;
    R.toast.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      R.toast.style.display = 'none';
    }, ms || 3000);
  }

  function damageFlash() {
    flashT = 1;
  }

  // ------------------------------------------------------------ floaters
  function floater(x, y, z, text, cls) {
    var node = u.el('div', 'floater ' + (cls || ''), text);
    R.floatLayer.appendChild(node);
    floaters.push({ node: node, x: x, y: y, z: z, t: 0, life: 1.35 });
  }

  var projV = null;
  function updateFloaters(dt, camera) {
    if (!projV && window.THREE) projV = new THREE.Vector3();
    flashT = Math.max(0, flashT - dt * 1.6);
    R.vignette.style.opacity = flashT > 0 ? String(flashT * 0.55) : '0';
    for (var i = floaters.length - 1; i >= 0; i--) {
      var f = floaters[i];
      f.t += dt;
      if (f.t >= f.life) {
        f.node.remove();
        floaters.splice(i, 1);
        continue;
      }
      projV.set(f.x, f.y + f.t * 0.85, f.z).project(camera);
      if (projV.z > 1) {
        f.node.style.display = 'none';
        continue;
      }
      f.node.style.display = 'block';
      f.node.style.left = ((projV.x * 0.5 + 0.5) * window.innerWidth) + 'px';
      f.node.style.top = ((-projV.y * 0.5 + 0.5) * window.innerHeight) + 'px';
      f.node.style.opacity = String(1 - f.t / f.life);
    }
  }

  // ------------------------------------------------------------ overlays
  function showOverlay(title, text, btnText, onClick) {
    R.ovTitle.textContent = title;
    R.ovText.innerHTML = text;
    R.ovBtn.textContent = btnText;
    R.overlay.style.display = 'flex';
    R.ovBtn.onclick = onClick;
  }

  function hideOverlay() {
    R.overlay.style.display = 'none';
  }

  function setHintVisible(v) {
    R.hint.style.display = v ? 'block' : 'none';
  }

  // ------------------------------------------------------------ per-frame sync
  function refresh(state) {
    setText('day', R.day, 'Day ' + state.day);
    setText('phase', R.phase, state.phaseName);
    setText('nights', R.nights,
      'Nights survived: ' + state.nights + ' / 3' +
      (state.isNight ? ' \u2014 survive the night!' : ''));
    R.nights.classList.toggle('danger', state.isNight);
    setText('objective', R.objective, state.objectiveText);
    setText('score', R.score, u.count(state.score));
    setText('driven', R.driven, 'Wolves driven off: ' + state.drivenOff);

    var hp = Math.max(0, Math.round(state.health));
    var fp = Math.max(0, Math.round(state.hunger));
    R.hfill.style.width = hp + '%';
    R.ffill.style.width = fp + '%';
    setText('hnum', R.hnum, String(hp));
    setText('fnum', R.fnum, String(fp));

    var inv = state.inv;
    setText('wood', R.slots.wood.num, u.count(inv.wood));
    setText('stone', R.slots.stone.num, u.count(inv.stone));
    setText('berry', R.slots.berry.num, u.count(inv.berry));
    setText('raw', R.slots.raw.num, u.count(inv.raw));
    setText('cooked', R.slots.cooked.num, u.count(inv.cooked));
    setText('gold', R.slots.berry.state,
      inv.golden > 0 ? ('\u2605 ' + inv.golden + ' golden') : '');
    R.slots.berry.state.classList.toggle('gold', inv.golden > 0);
    setText('axe', R.slots.axe.state, state.hasAxe ? 'READY' : 'not crafted');
    setText('axenum', R.slots.axe.num, state.hasAxe ? '1' : '0');
    R.slots.axe.root.classList.toggle('ready', state.hasAxe);

    // Build menu affordability.
    state.buildDefs.forEach(function (def) {
      var row = R.buildRows[def.key];
      if (!row) return;
      var afford = def.cost.wood <= inv.wood && def.cost.stone <= inv.stone;
      row.classList.toggle('cant', !afford && !def.done);
      row.classList.toggle('done', !!def.done);
    });
  }

  return {
    build: build,
    refresh: refresh,
    banner: banner,
    toast: toast,
    floater: floater,
    updateFloaters: updateFloaters,
    damageFlash: damageFlash,
    showOverlay: showOverlay,
    hideOverlay: hideOverlay,
    setHintVisible: setHintVisible
  };
})();
