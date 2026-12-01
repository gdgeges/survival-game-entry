// player.js - the survivor: a blocky backpacker built from primitives,
// plus the third-person camera that follows him.
TG.player = (function () {
  'use strict';
  var u = TG.u;

  var group = null;         // whole character
  var legL = null, legR = null;
  var armL = null, armR = null;
  var axe = null;
  var camera = null;

  var pos = { x: 0, z: 2.2 };
  var heading = Math.PI;    // facing -z, away from the starting camera
  var camYaw = Math.PI;
  var camPitch = 0.60;      // radians above the horizon
  var camDist = 10.2;
  var walkPhase = 0;
  var moving = false;
  var swingT = -1;          // >= 0 while an axe/fist swing is playing
  var bobY = 0;

  var WALK_SPEED = 4.2;
  var RUN_SPEED = 6.9;

  function box(w, h, d, color, x, y, z) {
    var m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: color })
    );
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  }

  function buildCharacter() {
    group = new THREE.Group();

    // Legs pivot at the hip so they can swing while walking.
    function makeLeg(side) {
      var hip = new THREE.Group();
      hip.position.set(0.11 * side, 0.54, 0);
      var leg = box(0.17, 0.5, 0.2, 0x2b3a55, 0, -0.25, 0);
      var shoe = box(0.18, 0.09, 0.27, 0x4a3421, 0, -0.5, 0.03);
      hip.add(leg);
      hip.add(shoe);
      group.add(hip);
      return hip;
    }
    legL = makeLeg(-1);
    legR = makeLeg(1);

    // Torso: teal jacket with a darker belt line.
    var torso = box(0.54, 0.58, 0.3, 0x2e7f86, 0, 0.83, 0);
    group.add(torso);
    group.add(box(0.55, 0.09, 0.31, 0x1f5a5e, 0, 0.58, 0));

    // The orange backpack he never takes off.
    var pack = box(0.42, 0.48, 0.2, 0xe07b39, 0, 0.86, -0.26);
    group.add(pack);
    group.add(box(0.34, 0.16, 0.22, 0xb95f27, 0, 1.06, -0.26));
    group.add(box(0.1, 0.3, 0.05, 0x8a4a1f, -0.24, 0.86, -0.26));
    group.add(box(0.1, 0.3, 0.05, 0x8a4a1f, 0.24, 0.86, -0.26));

    // Arms pivot at the shoulder.
    function makeArm(side) {
      var sh = new THREE.Group();
      sh.position.set(0.34 * side, 1.08, 0);
      var arm = box(0.14, 0.46, 0.16, 0x2a6e73, 0, -0.2, 0);
      var hand = box(0.13, 0.1, 0.14, 0xf2c79b, 0, -0.46, 0);
      sh.add(arm);
      sh.add(hand);
      group.add(sh);
      return sh;
    }
    armL = makeArm(-1);
    armR = makeArm(1);

    // The stone axe hangs in the right hand once crafted.
    axe = new THREE.Group();
    var handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.035, 0.52, 6),
      new THREE.MeshLambertMaterial({ color: 0x8a5a2b })
    );
    handle.rotation.z = 0.5;
    var headStone = box(0.2, 0.13, 0.06, 0x9aa0a6, 0.14, 0.2, 0);
    axe.add(handle);
    axe.add(headStone);
    axe.position.set(0, -0.5, 0.05);
    axe.visible = false;
    armR.add(axe);

    // Head with a cap of brown hair.
    var headG = new THREE.Group();
    headG.position.y = 1.3;
    headG.add(box(0.36, 0.34, 0.34, 0xf2c79b, 0, 0, 0));
    headG.add(box(0.39, 0.13, 0.37, 0x5a3a22, 0, 0.16, 0));
    headG.add(box(0.39, 0.24, 0.1, 0x5a3a22, 0, 0.02, -0.14));
    group.add(headG);
  }

  function build(scene) {
    buildCharacter();
    scene.add(group);
    camera = new THREE.PerspectiveCamera(57, 1, 0.1, 700);
    placeCamera(0);
  }

  function addLook(dx, dy) {
    camYaw -= dx * 0.0032;
    camPitch = u.clamp(camPitch + dy * 0.0028, 0.12, 1.25);
  }

  function addZoom(delta) {
    camDist = u.clamp(camDist + (delta > 0 ? 1 : -1) * 0.9, 5, 16);
  }

  function swing() {
    if (swingT < 0) swingT = 0;
  }

  function setAxeVisible(v) {
    if (axe) axe.visible = v;
  }

  // Push a circle (the player) out of every blocking circle it overlaps.
  function collide(colliders, extra) {
    var r = 0.42;
    var lists = [colliders, extra || []];
    for (var li = 0; li < lists.length; li++) {
      var list = lists[li];
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        var d = u.dist2D(pos.x, pos.z, c.x, c.z);
        var min = r + c.r;
        if (d < min && d > 0.0001) {
          var push = (min - d);
          pos.x += (pos.x - c.x) / d * push;
          pos.z += (pos.z - c.z) / d * push;
        }
      }
    }
    var rad = u.dist2D(pos.x, pos.z, 0, 0);
    var maxR = TG.world.WORLD_RADIUS - 1;
    if (rad > maxR) {
      pos.x *= maxR / rad;
      pos.z *= maxR / rad;
    }
  }

  // input: {f, b, l, r, run} booleans from the keyboard.
  function update(dt, input, extraColliders) {
    var ix = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    var iz = (input.f ? 1 : 0) - (input.b ? 1 : 0);
    moving = ix !== 0 || iz !== 0;
    if (moving) {
      // Move relative to where the camera is looking.
      var sin = Math.sin(camYaw);
      var cos = Math.cos(camYaw);
      var mx = (sin * iz + cos * ix);
      var mz = (cos * iz - sin * ix);
      var len = Math.sqrt(mx * mx + mz * mz) || 1;
      var speed = input.run ? RUN_SPEED : WALK_SPEED;
      pos.x += (mx / len) * speed * dt;
      pos.z += (mz / len) * speed * dt;
      var targetHeading = Math.atan2(mx / len, mz / len);
      heading = u.angleLerp(heading, targetHeading, Math.min(1, dt * 12));
      walkPhase += dt * speed * 2.1;
    }
    collide(TG.world.colliders, extraColliders);

    var groundY = TG.world.heightAt(pos.x, pos.z);
    bobY = moving ? Math.abs(Math.sin(walkPhase)) * 0.05 : 0;
    group.position.set(pos.x, groundY + bobY, pos.z);
    group.rotation.y = heading;

    // Limb animation: legs and the free arm swing, the axe arm chops.
    var swingAmp = moving ? 0.55 : 0;
    legL.rotation.x = Math.sin(walkPhase) * swingAmp;
    legR.rotation.x = -Math.sin(walkPhase) * swingAmp;
    armL.rotation.x = -Math.sin(walkPhase) * swingAmp * 0.7;
    if (swingT >= 0) {
      swingT += dt / 0.3;
      if (swingT >= 1) {
        swingT = -1;
        armR.rotation.x = 0;
      } else {
        var k = Math.sin(swingT * Math.PI);
        armR.rotation.x = -0.4 - k * 1.9;
      }
    } else {
      armR.rotation.x = Math.sin(walkPhase) * swingAmp * 0.7;
    }
    placeCamera(dt);
  }

  function placeCamera() {
    var targetY = TG.world.heightAt(pos.x, pos.z) + 1.15;
    var cx = pos.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    var cz = pos.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
    var cy = targetY + Math.sin(camPitch) * camDist;
    var minY = TG.world.heightAt(cx, cz) + 0.5;
    if (cy < minY) cy = minY;
    camera.position.set(cx, cy, cz);
    camera.lookAt(pos.x, targetY, pos.z);
  }

  function setView(yaw, pitch, dist) {
    camYaw = yaw;
    camPitch = pitch;
    camDist = dist;
  }

  function setPosition(x, z, newHeading) {
    pos.x = x;
    pos.z = z;
    if (newHeading !== undefined) heading = newHeading;
  }

  return {
    build: build,
    update: update,
    addLook: addLook,
    addZoom: addZoom,
    swing: swing,
    setAxeVisible: setAxeVisible,
    setView: setView,
    setPosition: setPosition,
    pos: pos,
    get heading() { return heading; },
    get camera() { return camera; },
    get group() { return group; },
    get moving() { return moving; }
  };
})();
