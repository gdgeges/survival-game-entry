// creatures.js - rabbits by day, wolves by night.
// Owns every animal in the forest: how they look, how they move, how the
// wolves hunt the player and why they keep out of the firelight.
TG.creatures = (function () {
  'use strict';
  var u = TG.u;

  var scene = null;
  var list = [];            // every live (and recently dead) creature
  var rng = null;

  var WOLF = { hp: 30, speed: 3.4, dmg: 8 };
  var ALPHA = { hp: 95, speed: 4.35, dmg: 12 };

  function box(w, h, d, color, x, y, z, basic) {
    var mat = basic
      ? new THREE.MeshBasicMaterial({ color: color })
      : new THREE.MeshLambertMaterial({ color: color });
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = !basic;
    return m;
  }

  // ---------------------------------------------------------------- rabbits
  function buildRabbit(x, z) {
    var g = new THREE.Group();
    var fur = 0xe9e6de;
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 7),
      new THREE.MeshLambertMaterial({ color: fur }));
    body.position.y = 0.22;
    body.scale.set(1, 0.85, 1.25);
    body.castShadow = true;
    g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7),
      new THREE.MeshLambertMaterial({ color: fur }));
    head.position.set(0, 0.34, 0.24);
    g.add(head);
    for (var s = -1; s <= 1; s += 2) {
      var ear = box(0.05, 0.24, 0.03, fur, 0.06 * s, 0.52, 0.22);
      ear.rotation.x = -0.25;
      g.add(ear);
    }
    var tail = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    tail.position.set(0, 0.26, -0.26);
    g.add(tail);
    g.position.set(x, TG.world.heightAt(x, z), z);
    scene.add(g);
    return {
      kind: 'rabbit', hp: 5, maxHp: 5, x: x, z: z, group: g,
      heading: rng() * Math.PI * 2, state: 'idle', timer: rng() * 2,
      tx: x, tz: z, dead: false, deadT: 0, phase: rng() * 6
    };
  }

  // ------------------------------------------------------------------ wolves
  function buildWolfMesh(alpha) {
    var g = new THREE.Group();
    var coat = alpha ? 0x17181d : 0x23262c;
    var body = box(0.44, 0.46, 1.02, coat, 0, 0.66, 0);
    g.add(body);
    var headG = new THREE.Group();
    headG.position.set(0, 0.82, 0.55);
    headG.add(box(0.34, 0.3, 0.36, coat, 0, 0, 0));
    headG.add(box(0.16, 0.14, 0.3, coat, 0, -0.06, 0.3));       // snout
    headG.add(box(0.05, 0.05, 0.05, 0x0a0a0a, 0, -0.03, 0.46));  // nose
    for (var s = -1; s <= 1; s += 2) {
      var ear = box(0.09, 0.16, 0.05, coat, 0.11 * s, 0.2, -0.04);
      ear.rotation.z = -0.15 * s;
      headG.add(ear);
      // The eyes are basic material: they glow through the dark.
      var eye = box(0.055, 0.055, 0.02, 0xff2418, 0.09 * s, 0.04, 0.19, true);
      headG.add(eye);
    }
    g.add(headG);
    var tail = box(0.09, 0.09, 0.5, coat, 0, 0.78, -0.66);
    tail.rotation.x = 0.7;
    g.add(tail);
    var legs = [];
    var legPos = [[-0.14, 0.38], [0.14, 0.38], [-0.14, -0.38], [0.14, -0.38]];
    for (var i = 0; i < 4; i++) {
      var hip = new THREE.Group();
      hip.position.set(legPos[i][0], 0.48, legPos[i][1]);
      hip.add(box(0.1, 0.48, 0.11, coat, 0, -0.24, 0));
      g.add(hip);
      legs.push(hip);
    }
    if (alpha) g.scale.setScalar(1.5);
    g.userData.legs = legs;
    g.userData.head = headG;
    return g;
  }

  function spawnWolf(x, z, alpha) {
    var base = alpha ? ALPHA : WOLF;
    var g = buildWolfMesh(alpha);
    g.position.set(x, TG.world.heightAt(x, z), z);
    scene.add(g);
    var w = {
      kind: 'wolf', alpha: !!alpha,
      hp: base.hp, maxHp: base.hp, speed: base.speed, dmg: base.dmg,
      x: x, z: z, group: g,
      heading: Math.atan2(-x, -z), state: 'hunt',
      biteCd: 0, spikeCd: 0, prowlA: Math.atan2(z, x),
      dead: false, deadT: 0, phase: rng() * 6, counted: false
    };
    list.push(w);
    return w;
  }

  // The pack that comes out of the trees when a night begins.
  function spawnNightPack(night) {
    var count = 3 + night;                    // night 1: 4, night 2: 5, night 3: 6
    for (var i = 0; i < count; i++) {
      var pt = u.ringPoint(rng, 29, 36);
      spawnWolf(pt.x, pt.z, false);
    }
    if (night >= 2) {
      var pt2 = u.ringPoint(rng, 30, 34);
      spawnWolf(pt2.x, pt2.z, true);
    }
  }

  // -------------------------------------------------------------- light logic
  // Returns the light source whose glow currently covers (x, z), if any.
  function lightAt(x, z) {
    var sources = TG.game.lightSources;
    for (var i = 0; i < sources.length; i++) {
      var s = sources[i];
      if (u.dist2D(x, z, s.x, s.z) < s.r) return s;
    }
    return null;
  }

  function moveCreature(c, tx, tz, speed, dt) {
    var dx = tx - c.x;
    var dz = tz - c.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.05) return 0;
    var step = Math.min(d, speed * dt);
    var ox = c.x, oz = c.z;
    c.x += (dx / d) * step;
    c.z += (dz / d) * step;
    c.heading = u.angleLerp(c.heading, Math.atan2(dx, dz), 0.4);
    collide(c, 0.5);
    var moved = u.dist2D(c.x, c.z, ox, oz);
    c.phase += dt * speed * 2.6;
    return moved;
  }

  function collide(c, r) {
    var lists = [TG.world.colliders, TG.game.structureColliders()];
    for (var li = 0; li < lists.length; li++) {
      var arr = lists[li];
      for (var i = 0; i < arr.length; i++) {
        var col = arr[i];
        var d = u.dist2D(c.x, c.z, col.x, col.z);
        var min = r + col.r;
        if (d < min && d > 0.0001) {
          c.x += (c.x - col.x) / d * (min - d);
          c.z += (c.z - col.z) / d * (min - d);
        }
      }
    }
  }

  function poseCreature(c) {
    var y = TG.world.heightAt(c.x, c.z);
    if (c.kind === 'rabbit') {
      y += Math.abs(Math.sin(c.phase * 2.2)) * 0.13;
    }
    c.group.position.set(c.x, y, c.z);
    c.group.rotation.y = c.heading;
    var legs = c.group.userData.legs;
    if (legs) {
      var s = Math.sin(c.phase * 3.1);
      legs[0].rotation.x = s * 0.6;
      legs[3].rotation.x = s * 0.6;
      legs[1].rotation.x = -s * 0.6;
      legs[2].rotation.x = -s * 0.6;
    }
  }

  // ------------------------------------------------------------------- wolf
  function updateWolf(w, dt) {
    var p = TG.player.pos;
    w.biteCd -= dt;
    w.spikeCd -= dt;

    if (w.state === 'flee') {
      var away = Math.atan2(w.x, w.z);
      moveCreature(w, w.x + Math.sin(away) * 10, w.z + Math.cos(away) * 10, w.speed * 1.2, dt);
      if (u.dist2D(w.x, w.z, 0, 0) > 56) w.gone = true;
      poseCreature(w);
      return;
    }

    var playerLight = lightAt(p.x, p.z);
    var brave = w.alpha && w.hp < w.maxHp * 0.5;   // a wounded alpha stops fearing the fire
    var distP = u.dist2D(w.x, w.z, p.x, p.z);

    if (playerLight && !brave) {
      // Prowl the edge of the glow, waiting for the player to step out.
      var cx = playerLight.x, cz = playerLight.z;
      var ring = playerLight.r + 0.9;
      w.prowlA += dt * 0.35;
      var tx = cx + Math.cos(w.prowlA) * ring;
      var tz = cz + Math.sin(w.prowlA) * ring;
      if (u.dist2D(w.x, w.z, cx, cz) > ring + 0.4) {
        moveCreature(w, tx, tz, w.speed, dt);
      } else {
        moveCreature(w, tx, tz, w.speed * 0.45, dt);
        w.heading = u.angleLerp(w.heading, Math.atan2(p.x - w.x, p.z - w.z), 0.2);
      }
    } else {
      // Hunt: run the player down and bite when close.
      var moved = moveCreature(w, p.x, p.z, w.speed, dt);
      if (distP < 1.6 && w.biteCd <= 0) {
        w.biteCd = 1.15;
        TG.game.damagePlayer(w.dmg, w);
        w.group.userData.head.rotation.x = 0.5;
        setTimeout(function () { w.group.userData.head.rotation.x = 0; }, 160);
      }
      // If a wall is holding the wolf off, it tears at the wall instead.
      if (moved < w.speed * dt * 0.25 && distP < 7) {
        var structs = TG.game.structures;
        for (var i = 0; i < structs.length; i++) {
          var st = structs[i];
          if (st.kind === 'wall' && u.dist2D(w.x, w.z, st.x, st.z) < 1.6) {
            TG.game.damageStructure(st, 7 * dt);
          }
        }
      }
    }

    // Spike traps punish anything that stands on them.
    var traps = TG.game.spikeTraps;
    for (var j = 0; j < traps.length; j++) {
      var tr = traps[j];
      if (u.dist2D(w.x, w.z, tr.x, tr.z) < 0.95 && w.spikeCd <= 0) {
        w.spikeCd = 0.5;
        hurt(w, 15, tr.x, tr.z);
        tr.durability -= 15;
        TG.ui.floater(tr.x, 1.2, tr.z, 'trap!', 'good');
        if (tr.durability <= 0) TG.game.breakTrap(tr);
        if (w.dead) return;
      }
    }
    poseCreature(w);
  }

  // ----------------------------------------------------------------- rabbit
  function updateRabbit(r, dt) {
    var p = TG.player.pos;
    var distP = u.dist2D(r.x, r.z, p.x, p.z);
    r.timer -= dt;
    if (distP < 3.4) {
      // Bolt away from the player.
      var away = Math.atan2(r.x - p.x, r.z - p.z);
      moveCreature(r, r.x + Math.sin(away) * 6, r.z + Math.cos(away) * 6, 3.3, dt);
    } else if (r.timer <= 0) {
      r.timer = 1.5 + rng() * 3;
      var pt = u.ringPoint(rng, 2, 16);
      r.tx = r.x + pt.x * 0.3;
      r.tz = r.z + pt.z * 0.3;
    } else if (u.dist2D(r.x, r.z, r.tx, r.tz) > 0.4) {
      moveCreature(r, r.tx, r.tz, 1.4, dt);
    } else {
      r.phase += dt * 0.8;   // sitting still, just the hop bob settling
    }
    poseCreature(r);
  }

  // -------------------------------------------------------------- damage/death
  function hurt(c, dmg, fromX, fromZ) {
    if (c.dead) return;
    c.hp -= dmg;
    // A small knockback away from whatever hit it.
    var d = u.dist2D(c.x, c.z, fromX, fromZ) || 1;
    c.x += (c.x - fromX) / d * 0.35;
    c.z += (c.z - fromZ) / d * 0.35;
    TG.ui.floater(c.x, 1.3, c.z, '-' + dmg, 'hit');
    if (c.hp <= 0) {
      c.dead = true;
      c.deadT = 0;
      c.group.rotation.z = Math.PI / 2.2;
      if (c.kind === 'wolf') {
        TG.game.onWolfDown(c);
        TG.game.spawnMeatPickup(c.x, c.z, c.alpha ? 2 : 1);
      } else if (c.kind === 'rabbit') {
        TG.game.spawnMeatPickup(c.x, c.z, 1);
      }
    }
  }

  function update(dt) {
    for (var i = list.length - 1; i >= 0; i--) {
      var c = list[i];
      if (c.dead) {
        c.deadT += dt;
        if (c.deadT > 1.6) {
          c.group.position.y -= dt * 0.8;
        }
        if (c.deadT > 2.6 || c.gone) {
          scene.remove(c.group);
          list.splice(i, 1);
        }
        continue;
      }
      if (c.gone) {
        scene.remove(c.group);
        list.splice(i, 1);
        continue;
      }
      if (c.kind === 'wolf') updateWolf(c, dt);
      else updateRabbit(c, dt);
    }
  }

  // Sunrise: every surviving wolf turns tail for the trees.
  function dawnFlee() {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.kind === 'wolf' && !c.dead && c.state !== 'flee') {
        c.state = 'flee';
        if (!c.counted) {
          c.counted = true;
          TG.game.onWolfFled(c);
        }
      }
    }
  }

  // Keep a few rabbits around the clearing while the sun is up.
  function ensureRabbits() {
    var n = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].kind === 'rabbit' && !list[i].dead) n++;
    }
    while (n < 4) {
      var pt = u.ringPoint(rng, 12, 30);
      list.push(buildRabbit(pt.x, pt.z));
      n++;
    }
  }

  function removeRabbits() {
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].kind === 'rabbit') {
        scene.remove(list[i].group);
        list.splice(i, 1);
      }
    }
  }

  function build(theScene, seed) {
    scene = theScene;
    rng = u.makeRng(seed ^ 0x9e3779b9);
  }

  return {
    build: build,
    update: update,
    spawnWolf: spawnWolf,
    spawnNightPack: spawnNightPack,
    dawnFlee: dawnFlee,
    ensureRabbits: ensureRabbits,
    removeRabbits: removeRabbits,
    hurt: hurt,
    list: list,
    WOLF: WOLF,
    ALPHA: ALPHA
  };
})();
