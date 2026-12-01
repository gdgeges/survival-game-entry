// main.js - Twilight Grove itself: game state, the day/night cycle,
// gathering, crafting and building, fires and traps, win and lose.
// Also wires the ?scene= / ?auto= / ?seed= test hooks.
TG.game = (function () {
  'use strict';
  var u = TG.u;

  var DAY_LEN = 170;                 // one full day+night, in seconds
  var NIGHTS_TO_WIN = 3;

  var params = new URLSearchParams(window.location.search);
  var SEED = parseInt(params.get('seed') || '11', 10) || 11;

  // ------------------------------------------------------------ build defs
  var BUILD_DEFS = [
    { key: '1', kind: 'fire',   name: 'Campfire',     cost: { wood: 5, stone: 3 }, costText: '5 wood \u00B7 3 stone' },
    { key: '2', kind: 'wall',   name: 'Wooden Wall',  cost: { wood: 4, stone: 0 }, costText: '4 wood' },
    { key: '3', kind: 'axe',    name: 'Stone Axe',    cost: { wood: 3, stone: 2 }, costText: '3 wood \u00B7 2 stone' },
    { key: '4', kind: 'torch',  name: 'Torch',        cost: { wood: 3, stone: 2 }, costText: '3 wood \u00B7 2 stone' },
    { key: '5', kind: 'spikes', name: 'Spike Trap',   cost: { wood: 3, stone: 0 }, costText: '3 wood' },
    { key: '6', kind: 'cache',  name: 'Supply Cache', cost: { wood: 4, stone: 2 }, costText: '4 wood \u00B7 2 stone' }
  ];

  // ------------------------------------------------------------ state
  var state = {
    day: 1,
    cycleT: 20,                      // start a little into the morning
    phaseName: 'Morning',
    isNight: false,
    nights: 0,
    health: 100,
    hunger: 92,
    score: 0,
    drivenOff: 0,
    inv: { wood: 0, stone: 0, berry: 0, raw: 0, cooked: 0, golden: 0 },
    cacheInv: { berry: 0, raw: 0, cooked: 0, golden: 0 },
    hasAxe: false,
    started: false,
    over: false,
    won: false,
    objectiveText: '',
    buildDefs: BUILD_DEFS
  };

  var goals = [
    { label: 'Day 1: Craft a stone axe', done: false,
      test: function () { return state.hasAxe; } },
    { label: 'Day 2: Cook 2 meat at a campfire', done: false,
      test: function () { return cookedTotal >= 2; } },
    { label: 'Day 3: Drive off 3 wolves', done: false,
      test: function () { return state.drivenOff - drivenAtDayStart >= 3; } }
  ];
  var cookedTotal = 0;
  var drivenAtDayStart = 0;

  // ------------------------------------------------------------ three setup
  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ('outputColorSpace' in renderer && THREE.SRGBColorSpace !== undefined) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } else if ('outputEncoding' in renderer && THREE.sRGBEncoding !== undefined) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }
  document.body.appendChild(renderer.domElement);

  // Newer three.js versions use physical light units; older ones do not.
  var PHYSICAL_LIGHTS = parseInt(THREE.REVISION, 10) >= 155;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa5dcff);
  scene.fog = new THREE.Fog(0xa5dcff, 70, 195);

  TG.world.build(scene, SEED);
  TG.player.build(scene);
  TG.creatures.build(scene, SEED);
  TG.ui.build(BUILD_DEFS);

  var camera = TG.player.camera;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  window.addEventListener('resize', function () {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  // ------------------------------------------------------------ structures
  var structures = [];               // everything the player has built
  var lightSources = [];             // {x, z, r} glow circles wolves avoid
  var spikeTraps = [];               // the subset of structures that bite back
  var pickups = [];                  // dropped meat waiting to be collected

  function box(w, h, d, color, x, y, z) {
    var m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: color })
    );
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  }

  // A little green health bar that floats over a structure and faces us.
  function makeBar(y) {
    var g = new THREE.Group();
    var bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x14240f, transparent: true, opacity: 0.75, depthWrite: false })
    );
    var fg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.07),
      new THREE.MeshBasicMaterial({ color: 0x7ddb4a, depthWrite: false })
    );
    fg.position.z = 0.001;
    g.add(bg);
    g.add(fg);
    g.position.y = y;
    g.visible = false;
    return { group: g, fg: fg };
  }

  function makeSparks(x, y, z) {
    var n = 22;
    var positions = new Float32Array(n * 3);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    var mat = new THREE.PointsMaterial({
      color: 0xffc46b, size: 0.085, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    var points = new THREE.Points(geo, mat);
    points.position.set(x, y, z);
    scene.add(points);
    var seeds = [];
    for (var i = 0; i < n; i++) seeds.push(Math.random());
    return { points: points, seeds: seeds, positions: positions, n: n };
  }

  function updateSparks(s, t) {
    for (var i = 0; i < s.n; i++) {
      var seed = s.seeds[i];
      var age = (t * (0.25 + seed * 0.3) + seed * 7) % 1;
      s.positions[i * 3] = Math.sin(seed * 40 + t * 2 + age * 5) * 0.16 * age;
      s.positions[i * 3 + 1] = age * 1.7;
      s.positions[i * 3 + 2] = Math.cos(seed * 31 + t * 1.7) * 0.16 * age;
    }
    s.points.geometry.attributes.position.needsUpdate = true;
  }

  function addStructure(kind, x, z, rotY, free) {
    var g = new THREE.Group();
    var gy = TG.world.heightAt(x, z);
    g.position.set(x, gy, z);
    g.rotation.y = rotY || 0;
    var st = {
      kind: kind, x: x, z: z, mesh: g, hp: 999, maxHp: 999,
      light: null, sparks: null, bar: null, durability: 0, phase: Math.random() * 9
    };

    if (kind === 'fire') {
      for (var i = 0; i < 7; i++) {
        var a = (i / 7) * Math.PI * 2;
        var stone = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.14, 0),
          new THREE.MeshLambertMaterial({ color: 0x8d9299 })
        );
        stone.position.set(Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55);
        stone.castShadow = true;
        g.add(stone);
      }
      for (var j = 0; j < 3; j++) {
        var log = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6),
          new THREE.MeshLambertMaterial({ color: 0x6e4525 })
        );
        log.rotation.z = Math.PI / 2.4;
        log.rotation.y = j * 2.1;
        log.position.y = 0.14;
        g.add(log);
      }
      var flame = new THREE.Group();
      var outer = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 1.15, 7),
        new THREE.MeshBasicMaterial({ color: 0xff7b24 })
      );
      outer.position.y = 0.62;
      var inner = new THREE.Mesh(
        new THREE.ConeGeometry(0.19, 0.72, 7),
        new THREE.MeshBasicMaterial({ color: 0xffd23e })
      );
      inner.position.y = 0.5;
      flame.add(outer);
      flame.add(inner);
      g.add(flame);
      st.flame = flame;
      st.light = new THREE.PointLight(0xff8c3a, PHYSICAL_LIGHTS ? 30 : 1.9, 13, PHYSICAL_LIGHTS ? 2 : 1);
      st.light.position.set(x, gy + 1.1, z);
      scene.add(st.light);
      st.sparks = makeSparks(x, gy + 0.55, z);
      lightSources.push({ x: x, z: z, r: 4.2, ref: st });
    }

    if (kind === 'wall') {
      st.hp = 60;
      st.maxHp = 60;
      for (var r = 0; r < 4; r++) {
        var logW = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 1.7, 7),
          new THREE.MeshLambertMaterial({ color: r % 2 ? 0x8a5a2b : 0x9c6a35 })
        );
        logW.rotation.z = Math.PI / 2;
        logW.position.y = 0.16 + r * 0.21;
        logW.castShadow = true;
        g.add(logW);
      }
      for (var px = -0.7; px <= 0.7; px += 1.4) {
        var post = box(0.14, 1.05, 0.14, 0x6e4525, px, 0.5, 0.1);
        g.add(post);
      }
      st.bar = makeBar(1.35);
      g.add(st.bar.group);
    }

    if (kind === 'torch') {
      var pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.07, 1.25, 6),
        new THREE.MeshLambertMaterial({ color: 0x6e4525 })
      );
      pole.position.y = 0.62;
      pole.castShadow = true;
      g.add(pole);
      var tf = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.42, 7),
        new THREE.MeshBasicMaterial({ color: 0xffa63e })
      );
      tf.position.y = 1.42;
      g.add(tf);
      st.flame = tf;
      st.light = new THREE.PointLight(0xff9a44, PHYSICAL_LIGHTS ? 12 : 1.2, 8, PHYSICAL_LIGHTS ? 2 : 1);
      st.light.position.set(x, gy + 1.5, z);
      scene.add(st.light);
      lightSources.push({ x: x, z: z, r: 2.3, ref: st });
    }

    if (kind === 'spikes') {
      st.durability = 45;
      var base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.68, 0.1, 9),
        new THREE.MeshLambertMaterial({ color: 0x6e5638 })
      );
      base.position.y = 0.05;
      g.add(base);
      for (var s = 0; s < 6; s++) {
        var sa = (s / 6) * Math.PI * 2;
        var spike = new THREE.Mesh(
          new THREE.ConeGeometry(0.09, 0.55, 5),
          new THREE.MeshLambertMaterial({ color: 0xb9bdc2 })
        );
        spike.position.set(Math.cos(sa) * 0.32, 0.3, Math.sin(sa) * 0.32);
        spike.rotation.set(Math.sin(sa) * 0.35, 0, -Math.cos(sa) * 0.35);
        spike.castShadow = true;
        g.add(spike);
      }
      spikeTraps.push(st);
    }

    if (kind === 'cache') {
      g.add(box(0.95, 0.62, 0.7, 0xa9743a, 0, 0.31, 0));
      g.add(box(1.0, 0.14, 0.75, 0x8a5a2b, 0, 0.68, 0));
      g.add(box(0.99, 0.1, 0.2, 0x6e4525, 0, 0.31, 0));
      g.add(box(0.2, 0.64, 0.72, 0x6e4525, 0, 0.31, 0));
    }

    scene.add(g);
    structures.push(st);
    if (!free) {
      state.score += 25;
      TG.ui.floater(x, 1.6, z, 'built!', 'good');
    }
    return st;
  }

  function removeStructure(st) {
    scene.remove(st.mesh);
    if (st.light) scene.remove(st.light);
    if (st.sparks) scene.remove(st.sparks.points);
    structures.splice(structures.indexOf(st), 1);
    for (var i = lightSources.length - 1; i >= 0; i--) {
      if (lightSources[i].ref === st) lightSources.splice(i, 1);
    }
    var ti = spikeTraps.indexOf(st);
    if (ti >= 0) spikeTraps.splice(ti, 1);
  }

  function structureColliders() {
    var out = [];
    for (var i = 0; i < structures.length; i++) {
      var st = structures[i];
      if (st.kind === 'wall') out.push({ x: st.x, z: st.z, r: 0.85, ref: st });
      if (st.kind === 'cache') out.push({ x: st.x, z: st.z, r: 0.6, ref: st });
      if (st.kind === 'fire') out.push({ x: st.x, z: st.z, r: 0.55, ref: st });
    }
    return out;
  }

  function damageStructure(st, amount) {
    if (st.maxHp > 900) return;
    st.hp -= amount;
    if (st.bar) {
      st.bar.group.visible = true;
      st.bar.fg.scale.x = Math.max(0, st.hp / st.maxHp);
    }
    if (st.hp <= 0) {
      TG.ui.floater(st.x, 1.4, st.z, 'destroyed!', 'bad');
      removeStructure(st);
    }
  }

  function breakTrap(trap) {
    TG.ui.floater(trap.x, 1.0, trap.z, 'trap spent', '');
    removeStructure(trap);
  }

  // ------------------------------------------------------------ pickups
  function spawnMeatPickup(x, z, n) {
    var g = new THREE.Group();
    var meat = box(0.3, 0.18, 0.22, 0xc0392b, 0, 0.16, 0);
    var bone = box(0.2, 0.07, 0.07, 0xf5f0e6, 0.16, 0.2, 0);
    g.add(meat);
    g.add(bone);
    g.position.set(x, TG.world.heightAt(x, z), z);
    scene.add(g);
    pickups.push({ mesh: g, x: x, z: z, n: n, t: Math.random() * 6 });
  }

  function updatePickups(dt) {
    var p = TG.player.pos;
    for (var i = pickups.length - 1; i >= 0; i--) {
      var pk = pickups[i];
      pk.t += dt;
      pk.mesh.rotation.y += dt * 2;
      pk.mesh.position.y = TG.world.heightAt(pk.x, pk.z) + Math.sin(pk.t * 3) * 0.05;
      if (u.dist2D(p.x, p.z, pk.x, pk.z) < 1.05) {
        state.inv.raw += pk.n;
        state.score += 4;
        TG.ui.floater(pk.x, 1.1, pk.z, '+' + pk.n + ' raw meat', 'good');
        scene.remove(pk.mesh);
        pickups.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------ combat with the player
  var lastHurtAt = -99;
  var elapsed = 0;

  function damagePlayer(dmg, src) {
    if (!state.started || state.over) return;
    state.health -= dmg;
    lastHurtAt = elapsed;
    TG.ui.damageFlash();
    TG.ui.floater(TG.player.pos.x, 1.9, TG.player.pos.z, '-' + dmg, 'bad');
    if (state.health <= 0) {
      state.health = 0;
      gameOver(false);
    }
  }

  function onWolfDown(wolf) {
    state.drivenOff++;
    state.score += wolf.alpha ? 120 : 50;
    TG.ui.floater(wolf.x, 1.6, wolf.z, wolf.alpha ? 'ALPHA DOWN!' : '+50', 'good');
  }

  function onWolfFled() {
    state.drivenOff++;
  }

  // ------------------------------------------------------------ input
  var keys = { f: false, b: false, l: false, r: false, run: false };
  var interactHeld = false;

  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': keys.f = true; break;
      case 'KeyS': case 'ArrowDown': keys.b = true; break;
      case 'KeyA': case 'ArrowLeft': keys.l = true; break;
      case 'KeyD': case 'ArrowRight': keys.r = true; break;
      case 'ShiftLeft': case 'ShiftRight': keys.run = true; break;
      case 'KeyE': interactHeld = true; interactTimer = 0; break;
      case 'KeyF': eatBest(); break;
      case 'Digit1': tryBuild(BUILD_DEFS[0]); break;
      case 'Digit2': tryBuild(BUILD_DEFS[1]); break;
      case 'Digit3': tryBuild(BUILD_DEFS[2]); break;
      case 'Digit4': tryBuild(BUILD_DEFS[3]); break;
      case 'Digit5': tryBuild(BUILD_DEFS[4]); break;
      case 'Digit6': tryBuild(BUILD_DEFS[5]); break;
    }
  });
  window.addEventListener('keyup', function (e) {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': keys.f = false; break;
      case 'KeyS': case 'ArrowDown': keys.b = false; break;
      case 'KeyA': case 'ArrowLeft': keys.l = false; break;
      case 'KeyD': case 'ArrowRight': keys.r = false; break;
      case 'ShiftLeft': case 'ShiftRight': keys.run = false; break;
      case 'KeyE': interactHeld = false; break;
    }
  });

  renderer.domElement.addEventListener('click', function () {
    if (!state.started) {
      startGame();
      return;
    }
    if (!state.over && document.pointerLockElement !== renderer.domElement) {
      renderer.domElement.requestPointerLock();
    }
  });
  document.addEventListener('pointerlockchange', function () {
    TG.ui.setHintVisible(document.pointerLockElement !== renderer.domElement && state.started && !state.over);
  });
  document.addEventListener('mousemove', function (e) {
    if (document.pointerLockElement === renderer.domElement) {
      TG.player.addLook(e.movementX, e.movementY);
    }
  });
  window.addEventListener('wheel', function (e) {
    if (state.started) TG.player.addZoom(e.deltaY);
  }, { passive: true });
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ------------------------------------------------------------ actions
  function eatBest() {
    if (!state.started || state.over) return;
    var inv = state.inv;
    if (inv.cooked > 0) {
      inv.cooked--;
      gainFood(34, 6, 'cooked meat');
    } else if (inv.golden > 0) {
      inv.golden--;
      gainFood(45, 12, 'golden berry!');
    } else if (inv.berry > 0) {
      inv.berry--;
      gainFood(9, 0, 'berries');
    } else if (inv.raw > 0) {
      inv.raw--;
      gainFood(11, 0, 'raw meat');
      if (Math.random() < 0.25) {
        state.health = Math.max(1, state.health - 3);
        TG.ui.toast('Ugh. Should have cooked that.');
      }
    } else {
      TG.ui.toast('Nothing to eat \u2014 gather berries or hunt.');
    }
  }

  function gainFood(amount, heal, label) {
    state.hunger = Math.min(100, state.hunger + amount);
    if (heal) state.health = Math.min(100, state.health + heal);
    TG.ui.floater(TG.player.pos.x, 1.8, TG.player.pos.z, '+' + amount + ' food', 'good');
    TG.ui.toast('Ate: ' + label);
  }

  function tryBuild(def) {
    if (!state.started || state.over) return;
    var inv = state.inv;
    if (def.kind === 'axe') {
      if (state.hasAxe) {
        TG.ui.toast('The stone axe is already on your belt.');
        return;
      }
      if (!payCost(def)) return;
      state.hasAxe = true;
      def.done = true;
      TG.player.setAxeVisible(true);
      TG.ui.banner('Stone axe crafted!');
      return;
    }
    if (!payCost(def)) return;
    var p = TG.player.pos;
    var h = TG.player.heading;
    var x = p.x + Math.sin(h) * 2.3;
    var z = p.z + Math.cos(h) * 2.3;
    addStructure(def.kind, x, z, h, false);
  }

  function payCost(def) {
    var inv = state.inv;
    if (inv.wood < def.cost.wood || inv.stone < def.cost.stone) {
      TG.ui.toast('Not enough: needs ' + def.costText);
      return false;
    }
    inv.wood -= def.cost.wood;
    inv.stone -= def.cost.stone;
    return true;
  }

  // ------------------------------------------------------------ interaction
  var interactTimer = 0;

  function nearestOf(list, maxD, filter) {
    var p = TG.player.pos;
    var best = null;
    var bestD = maxD;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (filter && !filter(it)) continue;
      var d = u.dist2D(p.x, p.z, it.x, it.z);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  function doInteract() {
    var p = TG.player.pos;
    // A creature in reach is a fight, not a harvest.
    var prey = nearestOf(TG.creatures.list, 2.35, function (c) { return !c.dead; });
    if (prey) {
      TG.player.swing();
      var dmg = state.hasAxe ? 15 : 6;
      TG.creatures.hurt(prey, dmg, p.x, p.z);
      if (prey.kind === 'rabbit') state.score += 2;
      return;
    }
    var node = nearestOf(TG.world.interactables, 2.9, function (it) { return it.alive; });
    if (node) {
      TG.player.swing();
      harvest(node);
      return;
    }
    var st = nearestOf(structures, 2.9, null);
    if (st) {
      if (st.kind === 'fire') cookAt(st);
      else if (st.kind === 'cache') useCache(st);
    }
  }

  function harvest(node) {
    var inv = state.inv;
    if (node.kind === 'tree') {
      node.hp--;
      inv.wood++;
      state.score += 2;
      TG.ui.floater(node.x, 1.8, node.z, '+1 wood', '');
      if (node.hp <= 0) {
        inv.wood += 2;
        state.score += 4;
        TG.world.fellTree(node);
        TG.ui.floater(node.x, 2.2, node.z, 'timber! +2', 'good');
      }
    } else if (node.kind === 'rock') {
      node.hp--;
      inv.stone++;
      state.score += 2;
      TG.ui.floater(node.x, 1.4, node.z, '+1 stone', '');
      if (node.hp <= 0) {
        inv.stone += 2;
        state.score += 4;
        node.alive = false;
        scene.remove(node.mesh);
        var cols = TG.world.colliders;
        for (var i = 0; i < cols.length; i++) {
          if (Math.abs(cols[i].x - node.x) < 0.01 && Math.abs(cols[i].z - node.z) < 0.01) {
            cols.splice(i, 1);
            break;
          }
        }
        TG.ui.floater(node.x, 1.8, node.z, 'cracked! +2', 'good');
      }
    } else if (node.kind === 'bush') {
      if (node.charges <= 0) {
        TG.ui.toast('That bush is picked clean. It will grow back.');
        return;
      }
      node.charges--;
      TG.world.refreshBushDots(node);
      if (Math.random() < 0.09) {
        inv.golden++;
        TG.ui.floater(node.x, 1.5, node.z, 'GOLDEN BERRY!', 'gold');
      } else {
        inv.berry++;
        TG.ui.floater(node.x, 1.5, node.z, '+1 berry', '');
      }
      state.score += 2;
    }
  }

  function cookAt(fire) {
    if (state.inv.raw <= 0) {
      TG.ui.toast('The fire crackles. Bring raw meat to cook it.');
      return;
    }
    state.inv.raw--;
    state.inv.cooked++;
    cookedTotal++;
    state.score += 6;
    TG.ui.floater(fire.x, 1.6, fire.z, '+1 cooked', 'good');
  }

  function useCache(cache) {
    var inv = state.inv;
    var c = state.cacheInv;
    var carried = inv.berry + inv.raw + inv.cooked + inv.golden;
    var stored = c.berry + c.raw + c.cooked + c.golden;
    if (carried > 0) {
      c.berry += inv.berry; c.raw += inv.raw; c.cooked += inv.cooked; c.golden += inv.golden;
      inv.berry = 0; inv.raw = 0; inv.cooked = 0; inv.golden = 0;
      TG.ui.toast('Food stored in the cache, safe from the night.');
    } else if (stored > 0) {
      inv.berry += c.berry; inv.raw += c.raw; inv.cooked += c.cooked; inv.golden += c.golden;
      c.berry = 0; c.raw = 0; c.cooked = 0; c.golden = 0;
      TG.ui.toast('Took the food back out of the cache.');
    } else {
      TG.ui.toast('The supply cache is empty.');
    }
  }

  // ------------------------------------------------------------ sky and cycle
  var SKY = {
    day: new THREE.Color(0xa5dcff),
    dusk: new THREE.Color(0xff9a5c),
    night: new THREE.Color(0x0a0f24),
    bg: new THREE.Color(),
    hemiSkyDay: new THREE.Color(0xbfdcff),
    hemiSkyNight: new THREE.Color(0x33456e),
    hemiSky: new THREE.Color(),
    hemiGroundDay: new THREE.Color(0x4a7c43),
    hemiGroundNight: new THREE.Color(0x1d2b1a),
    hemiGround: new THREE.Color(),
    sunLow: new THREE.Color(0xff9448),
    sunHigh: new THREE.Color(0xfff2d8),
    sunColor: new THREE.Color(),
    sunPos: new THREE.Vector3(),
    moonPos: new THREE.Vector3()
  };

  var nightSpawned = false;
  var duskWarned = false;
  var wasNight = false;

  function phaseFor(p, isNight) {
    if (isNight) return p < 0.68 ? 'Nightfall \u2014 wolves are out' : 'Deep Night \u2014 wolves are out';
    if (p < 0.14) return 'Morning';
    if (p < 0.34) return 'Midday';
    if (p < 0.47) return 'Afternoon';
    if (p < 0.56) return 'Dusk';
    if (p > 0.93) return 'Dawn';
    return 'Evening';
  }

  function updateCycle(dt) {
    state.cycleT += dt;
    var total = state.cycleT;
    var p = (total % DAY_LEN) / DAY_LEN;
    var dayNum = 1 + Math.floor(total / DAY_LEN);
    if (dayNum !== state.day) {
      state.day = dayNum;
      drivenAtDayStart = state.drivenOff;
      duskWarned = false;
    }

    var sunA = p * Math.PI * 2;
    var elev = Math.sin(sunA);
    var dayness = u.smoothstep(-0.12, 0.2, elev);
    var nightness = 1 - dayness;
    var duskness = u.clamp(1 - Math.abs(elev), 0, 1) * (elev > -0.3 ? 1 : 0);

    SKY.bg.copy(SKY.night).lerp(SKY.day, dayness).lerp(SKY.dusk, duskness * 0.45);
    SKY.hemiSky.copy(SKY.hemiSkyNight).lerp(SKY.hemiSkyDay, dayness);
    SKY.hemiGround.copy(SKY.hemiGroundNight).lerp(SKY.hemiGroundDay, dayness);
    SKY.sunColor.copy(SKY.sunLow).lerp(SKY.sunHigh, u.clamp(elev * 1.6, 0, 1));
    SKY.sunPos.set(Math.cos(sunA) * 80, Math.max(elev, -0.2) * 80, 34);
    SKY.moonPos.set(-Math.cos(sunA) * 80, Math.max(-elev, 0.05) * 80, -30);

    TG.world.setSky({
      bg: SKY.bg,
      hemi: u.lerp(0.22, 1.05, dayness),
      hemiSky: SKY.hemiSky,
      hemiGround: SKY.hemiGround,
      sun: 1.3 * u.clamp(elev * 1.7, 0, 1) + 0.05,
      sunColor: SKY.sunColor,
      sunPos: SKY.sunPos,
      moon: 0.16 * nightness,
      moonPos: SKY.moonPos,
      stars: nightness * 0.95,
      starSpin: p * 0.05
    });

    state.isNight = elev < -0.06;
    state.phaseName = phaseFor(p, state.isNight);

    // Dusk warning, once per day.
    if (p > 0.5 && p < 0.56 && !duskWarned) {
      duskWarned = true;
      TG.ui.toast('Night is coming \u2014 light a fire and eat.', 4200);
    }

    // Night begins: the pack comes out of the trees.
    if (state.isNight && !wasNight && state.started && !state.over) {
      if (!nightSpawned) {
        nightSpawned = true;
        TG.creatures.spawnNightPack(state.day);
        TG.creatures.removeRabbits();
      }
      TG.ui.toast('Wolves are coming...', 3600);
    }
    // Night ends: survivors count the night, wolves run.
    if (!state.isNight && wasNight && state.started && !state.over) {
      nightSpawned = false;
      TG.creatures.dawnFlee();
      state.nights++;
      state.score += 150;
      TG.ui.banner('Night ' + state.nights + ' survived! +150');
      if (state.nights >= NIGHTS_TO_WIN) {
        state.score += 500;
        gameOver(true);
      }
    }
    wasNight = state.isNight;
  }

  // ------------------------------------------------------------ objectives
  function updateObjectives() {
    var goal = goals[state.day - 1] || goals[goals.length - 1];
    if (!goal) return;
    if (!goal.done && goal.test()) {
      goal.done = true;
      state.score += 100;
      TG.ui.banner('Objective complete! +100');
    }
    state.objectiveText = goal.done
      ? 'Objective complete: ' + goal.label
      : 'Objective: ' + goal.label;
  }

  // ------------------------------------------------------------ structures upkeep
  function updateStructures(t) {
    for (var i = 0; i < structures.length; i++) {
      var st = structures[i];
      if (st.flame) {
        var f = 1 + Math.sin(t * 12 + st.phase) * 0.1 + Math.sin(t * 23 + st.phase * 2) * 0.05;
        st.flame.scale.set(f, 1 + (f - 1) * 1.6, f);
      }
      if (st.light && st.kind === 'fire') {
        st.light.intensity = (PHYSICAL_LIGHTS ? 30 : 1.9) * (1 + Math.sin(t * 9 + st.phase) * 0.08);
      }
      if (st.sparks) updateSparks(st.sparks, t + st.phase);
      if (st.bar && st.bar.group.visible) {
        st.bar.group.quaternion.copy(camera.quaternion);
      }
    }
  }

  // ------------------------------------------------------------ vitals
  function updateVitals(dt) {
    state.hunger = Math.max(0, state.hunger - dt * 0.42);
    if (state.hunger <= 0) {
      state.health -= dt * 1.3;
      if (state.health <= 0) {
        state.health = 0;
        gameOver(false);
        return;
      }
    } else if (state.hunger > 55 && elapsed - lastHurtAt > 5 && state.health < 100) {
      state.health = Math.min(100, state.health + dt * 0.7);
    }
  }

  // ------------------------------------------------------------ flow
  function startGame() {
    if (state.started) return;
    state.started = true;
    TG.ui.hideOverlay();
    TG.ui.setHintVisible(true);
  }

  function gameOver(wonGame) {
    if (state.over) return;
    state.over = true;
    state.won = wonGame;
    if (document.pointerLockElement) document.exitPointerLock();
    TG.ui.setHintVisible(false);
    setTimeout(function () {
      if (wonGame) {
        TG.ui.showOverlay('YOU SURVIVED!',
          'Three nights in Twilight Grove, and the forest lets you walk out.<br>' +
          'Final score: <b>' + state.score + '</b> \u00B7 Wolves driven off: ' + state.drivenOff,
          'Play again', function () { window.location.reload(); });
      } else {
        TG.ui.showOverlay('THE GROVE CLAIMS YOU',
          'You made it to day ' + state.day + ', night ' + (state.nights + 1) + ' was one too many.<br>' +
          'Final score: <b>' + state.score + '</b> \u00B7 Nights survived: ' + state.nights + ' / 3',
          'Try again', function () { window.location.reload(); });
      }
    }, wonGame ? 1200 : 400);
  }

  // ------------------------------------------------------------ presets (test hooks)
  function applyCampPreset() {
    state.inv.wood = 9;
    state.inv.stone = 6;
    state.inv.berry = 4;
    state.inv.raw = 1;
    state.inv.cooked = 2;
    state.hunger = 88;
    state.health = 100;
    state.score = 485;
    state.hasAxe = true;
    BUILD_DEFS[2].done = true;
    goals[0].done = true;
    TG.player.setAxeVisible(true);
    addStructure('fire', 2.0, -0.6, 0, true);
    addStructure('wall', 2.7, 2.3, 0.9, true);
    addStructure('cache', -2.3, -0.9, -0.4, true);
    TG.player.setPosition(0, 1.6, Math.PI);
    TG.player.setView(Math.PI, 0.60, 10.2);
    TG.ui.banner('Objective complete! +100', 100000);
  }

  function applyNightPreset() {
    applyCampPreset();
    state.cycleT = 0.78 * DAY_LEN;         // deep night of day 1
    state.health = 87;
    nightSpawned = true;
    wasNight = true;
    var fire = { x: 2.0, z: -0.6 };
    var angles = [0.6, 2.2, 3.6, 5.3];
    for (var i = 0; i < angles.length; i++) {
      var wx = fire.x + Math.cos(angles[i]) * 5.6;
      var wz = fire.z + Math.sin(angles[i]) * 5.6;
      var w = TG.creatures.spawnWolf(wx, wz, false);
      w.prowlA = angles[i];
    }
    TG.ui.toast('Wolves are coming...', 100000);
    TG.ui.banner('Objective complete! +100', 100000);
  }

  function applyAttackPreset() {
    applyCampPreset();
    state.cycleT = 0.8 * DAY_LEN;
    state.health = 73;                     // one bite lands before the shot: 73 - 8 = 65
    state.hunger = 66;
    nightSpawned = true;
    wasNight = true;
    // The player has strayed just outside the firelight and a wolf is on him.
    TG.player.setPosition(-1.6, 2.9, Math.PI);
    TG.player.setView(Math.PI, 0.52, 6.4);
    var w = TG.creatures.spawnWolf(-0.7, 1.9, false);
    w.biteCd = 0.2;
    var w2 = TG.creatures.spawnWolf(5.4, 2.6, false);
    w2.prowlA = 1.1;
    var w3 = TG.creatures.spawnWolf(-4.6, -3.4, false);
    w3.prowlA = 3.9;
    TG.ui.toast('Wolves are coming...', 100000);
    TG.ui.banner('Objective complete! +100', 100000);
    setTimeout(function () {
      TG.ui.floater(TG.player.pos.x, 1.9, TG.player.pos.z, '-8', 'bad');
    }, 600);
  }

  var sceneParam = params.get('scene');
  if (sceneParam === 'camp') applyCampPreset();
  else if (sceneParam === 'night') applyNightPreset();
  else if (sceneParam === 'attack') applyAttackPreset();

  if (params.get('auto') === '1' || sceneParam) {
    startGame();
  } else {
    TG.ui.showOverlay('TWILIGHT GROVE',
      'The forest is kind by day and hungry by dark.<br>' +
      'Gather, build a fire, and survive <b>3 nights</b>.<br><br>' +
      'WASD move \u00B7 E gather &amp; fight \u00B7 1-6 build \u00B7 F eat',
      'Start surviving', startGame);
  }

  // ------------------------------------------------------------ main loop
  var clock = new THREE.Clock();
  var rabbitTimer = 0;
  var frames = 0;

  function loop() {
    requestAnimationFrame(loop);
    var dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;

    if (state.started && !state.over) {
      TG.player.update(dt, keys, structureColliders());
      if (interactHeld) {
        interactTimer -= dt;
        if (interactTimer <= 0) {
          doInteract();
          interactTimer = 0.38;
        }
      }
      TG.creatures.update(dt);
      updateCycle(dt);
      updateVitals(dt);
      updateObjectives();
      rabbitTimer -= dt;
      if (rabbitTimer <= 0) {
        rabbitTimer = 3;
        if (!state.isNight) TG.creatures.ensureRabbits();
      }
    } else {
      // Still render a living backdrop behind the start overlay.
      updateCycle(dt * 0.25);
      TG.player.update(dt, { f: false, b: false, l: false, r: false, run: false }, structureColliders());
    }

    TG.world.update(dt);
    updateStructures(elapsed);
    updatePickups(dt);
    TG.ui.refresh(state);
    TG.ui.updateFloaters(dt, camera);
    renderer.render(scene, camera);
    frames++;
  }
  // Start on the next animation frame, not synchronously: the other
  // modules reach this one through TG.game, which only exists once this
  // IIFE has returned, and preset-spawned wolves act from the first frame.
  requestAnimationFrame(loop);

  // Debug/testing handle.
  window.TwilightGrove = {
    state: state,
    structures: structures,
    get frames() { return frames; }
  };

  // ------------------------------------------------------------ public face for other modules
  return {
    state: state,
    lightSources: lightSources,
    structures: structures,
    spikeTraps: spikeTraps,
    structureColliders: structureColliders,
    damagePlayer: damagePlayer,
    damageStructure: damageStructure,
    breakTrap: breakTrap,
    onWolfDown: onWolfDown,
    onWolfFled: onWolfFled,
    spawnMeatPickup: spawnMeatPickup,
    addStructure: addStructure
  };
})();
