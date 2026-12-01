// world.js - terrain, forest, sky and lights for Twilight Grove.
// Builds the whole static scene and owns the list of things the player can
// gather from (trees, rocks, berry bushes).
TG.world = (function () {
  'use strict';
  var u = TG.u;

  var WORLD_RADIUS = 62;      // where the player and creatures may roam
  var CLEARING_RADIUS = 8.2;   // the dirt patch in the middle of the forest

  var scene = null;
  var rng = null;
  var interactables = [];     // trees, rocks and bushes that can be harvested
  var colliders = [];         // {x, z, r} circles that block movement
  var stars = null;
  var starMat = null;
  var sun = null;
  var moon = null;
  var hemi = null;
  var falling = [];           // trees currently toppling over

  // Shared materials so the whole forest costs a handful of programs.
  var MAT = {};

  function makeMaterials() {
    MAT.trunk = new THREE.MeshLambertMaterial({ color: 0x7a4a26 });
    MAT.pineA = new THREE.MeshLambertMaterial({ color: 0x359e42 });
    MAT.pineB = new THREE.MeshLambertMaterial({ color: 0x42b04c });
    MAT.leafA = new THREE.MeshLambertMaterial({ color: 0x4cb050 });
    MAT.leafB = new THREE.MeshLambertMaterial({ color: 0x43a047 });
    MAT.rock = new THREE.MeshLambertMaterial({ color: 0x8d9299 });
    MAT.rockDark = new THREE.MeshLambertMaterial({ color: 0x757a81 });
    MAT.berry = new THREE.MeshLambertMaterial({ color: 0xff5b7f, emissive: 0x66182a });
    MAT.dirt = new THREE.MeshLambertMaterial({ color: 0x8b5e34 });
    MAT.tuft = new THREE.MeshLambertMaterial({ color: 0x2f8f2e });
  }

  // Rolling ground: flat inside the clearing, gentle hills further out.
  function heightAt(x, z) {
    var r = Math.sqrt(x * x + z * z);
    var mask = u.smoothstep(20, 62, r);
    var bumps = Math.sin(x * 0.08) * Math.cos(z * 0.065) * 2.1 +
                Math.sin(x * 0.021 + 1.7) * Math.cos(z * 0.017 + 0.6) * 4.4;
    return bumps * mask;
  }

  function buildTerrain() {
    var size = 190;
    var seg = 110;
    var geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var cA = new THREE.Color(0x6cbf3f);
    var cB = new THREE.Color(0x57a834);
    var cC = new THREE.Color(0x7fca52);
    var tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var z = pos.getZ(i);
      pos.setY(i, heightAt(x, z));
      var n = Math.sin(x * 0.35 + z * 0.21) * Math.cos(z * 0.29 - x * 0.13);
      tmp.copy(n > 0.25 ? cC : cA).lerp(cB, u.clamp(0.5 - n * 0.5, 0, 1));
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);

    // The worn dirt patch where camp sits.
    var dirt = new THREE.Mesh(
      new THREE.CircleGeometry(CLEARING_RADIUS, 40),
      MAT.dirt
    );
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.y = 0.03;
    dirt.receiveShadow = true;
    scene.add(dirt);

    // A slightly darker ring of trampled grass around the dirt.
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(CLEARING_RADIUS, CLEARING_RADIUS + 2.4, 40),
      new THREE.MeshLambertMaterial({ color: 0x5da338 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    ring.receiveShadow = true;
    scene.add(ring);
  }

  function buildTufts() {
    var geo = new THREE.ConeGeometry(0.09, 0.38, 5);
    var inst = new THREE.InstancedMesh(geo, MAT.tuft, 260);
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var s = new THREE.Vector3();
    var p = new THREE.Vector3();
    for (var i = 0; i < 260; i++) {
      var pt = u.ringPoint(rng, 10.5, 60);
      p.set(pt.x, heightAt(pt.x, pt.z) + 0.16, pt.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
      var sc = 0.7 + rng() * 0.9;
      s.set(sc, sc, sc);
      m.compose(p, q, s);
      inst.setMatrixAt(i, m);
    }
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
  }

  function pineTree(x, z, scale) {
    var g = new THREE.Group();
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 1.1, 6), MAT.trunk);
    trunk.position.y = 0.55;
    trunk.castShadow = true;
    g.add(trunk);
    var tiers = [1.35, 1.05, 0.72];
    var mat = rng() > 0.5 ? MAT.pineA : MAT.pineB;
    for (var i = 0; i < 3; i++) {
      var cone = new THREE.Mesh(new THREE.ConeGeometry(tiers[i], 1.5, 8), mat);
      cone.position.y = 1.25 + i * 0.78;
      cone.castShadow = true;
      g.add(cone);
    }
    place(g, x, z, scale);
    return g;
  }

  function roundTree(x, z, scale) {
    var g = new THREE.Group();
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.5, 6), MAT.trunk);
    trunk.position.y = 0.75;
    trunk.castShadow = true;
    g.add(trunk);
    var mat = rng() > 0.5 ? MAT.leafA : MAT.leafB;
    var blob = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), mat);
    blob.position.y = 2.35;
    blob.castShadow = true;
    g.add(blob);
    var blob2 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 9, 7), mat);
    blob2.position.set(0.75, 1.95, 0.3);
    blob2.castShadow = true;
    g.add(blob2);
    place(g, x, z, scale);
    return g;
  }

  function place(g, x, z, scale) {
    g.position.set(x, heightAt(x, z), z);
    g.rotation.y = rng() * Math.PI * 2;
    g.scale.setScalar(scale);
    scene.add(g);
  }

  function rockMesh(x, z, scale) {
    var geo = new THREE.IcosahedronGeometry(1, 0);
    var mesh = new THREE.Mesh(geo, rng() > 0.5 ? MAT.rock : MAT.rockDark);
    mesh.position.set(x, heightAt(x, z) + 0.3 * scale, z);
    mesh.scale.set(scale, scale * 0.72, scale * (0.8 + rng() * 0.3));
    mesh.rotation.set(rng() * 0.6, rng() * Math.PI, rng() * 0.6);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  function berryBush(x, z, scale) {
    var g = new THREE.Group();
    var body = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 10, 8),
      rng() > 0.5 ? MAT.leafA : MAT.leafB
    );
    body.position.y = 0.62;
    body.scale.y = 0.82;
    body.castShadow = true;
    g.add(body);
    var dots = [];
    for (var i = 0; i < 6; i++) {
      var d = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), MAT.berry);
      var a = rng() * Math.PI * 2;
      var e = 0.5 + rng() * 0.7;
      d.position.set(Math.cos(a) * 0.78, e, Math.sin(a) * 0.78);
      g.add(d);
      dots.push(d);
    }
    place(g, x, z, scale);
    return { group: g, dots: dots };
  }

  function scatterNature() {
    var i, pt;
    // Pine and round trees form the forest wall and the mid-ground.
    for (i = 0; i < 52; i++) {
      pt = u.ringPoint(rng, 12, 58);
      var scale = 0.85 + rng() * 0.6;
      var mesh = rng() > 0.38 ? pineTree(pt.x, pt.z, scale) : roundTree(pt.x, pt.z, scale);
      interactables.push({
        kind: 'tree', x: pt.x, z: pt.z, r: 0.55 * scale,
        hp: 4, maxHp: 4, mesh: mesh, alive: true, falling: 0
      });
      colliders.push({ x: pt.x, z: pt.z, r: 0.5 * scale });
    }
    for (i = 0; i < 15; i++) {
      pt = u.ringPoint(rng, 11, 52);
      var rs = 0.65 + rng() * 1.0;
      var rm = rockMesh(pt.x, pt.z, rs);
      interactables.push({
        kind: 'rock', x: pt.x, z: pt.z, r: 1.0 * rs,
        hp: 5, maxHp: 5, mesh: rm, alive: true, falling: 0
      });
      colliders.push({ x: pt.x, z: pt.z, r: 0.95 * rs });
    }
    for (i = 0; i < 14; i++) {
      pt = u.ringPoint(rng, 10.5, 46);
      var bs = 0.9 + rng() * 0.35;
      var bush = berryBush(pt.x, pt.z, bs);
      interactables.push({
        kind: 'bush', x: pt.x, z: pt.z, r: 0.95 * bs,
        hp: 999, maxHp: 999, mesh: bush.group, dots: bush.dots,
        charges: 3, maxCharges: 3, regrow: 0, alive: true, falling: 0
      });
    }
  }

  function buildSky() {
    // Stars live on a big dome and fade in as the sky darkens.
    var n = 650;
    var positions = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var a = rng() * Math.PI * 2;
      var e = Math.asin(rng() * 0.98);
      var R = 320;
      positions[i * 3] = Math.cos(a) * Math.cos(e) * R;
      positions[i * 3 + 1] = Math.sin(e) * R + 4;
      positions[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starMat = new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 1.7, sizeAttenuation: false,
      transparent: true, opacity: 0, fog: false, depthWrite: false
    });
    stars = new THREE.Points(geo, starMat);
    scene.add(stars);

    hemi = new THREE.HemisphereLight(0xbfdcff, 0x4a7c43, 0.95);
    scene.add(hemi);

    sun = new THREE.DirectionalLight(0xfff2d8, 1.15);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -34;
    sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 34;
    sun.shadow.camera.bottom = -34;
    sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);

    moon = new THREE.DirectionalLight(0x8fb4ff, 0.0);
    scene.add(moon);
    scene.add(moon.target);
  }

  // Called every frame by main with the current sky state.
  function setSky(state) {
    scene.background.copy(state.bg);
    if (scene.fog) {
      scene.fog.color.copy(state.bg);
    }
    hemi.intensity = state.hemi;
    hemi.color.copy(state.hemiSky);
    hemi.groundColor.copy(state.hemiGround);
    sun.intensity = state.sun;
    sun.color.copy(state.sunColor);
    sun.position.copy(state.sunPos);
    sun.target.position.set(0, 0, 0);
    moon.intensity = state.moon;
    moon.position.copy(state.moonPos);
    moon.target.position.set(0, 0, 0);
    starMat.opacity = state.stars;
    if (stars) stars.rotation.y = state.starSpin;
  }

  function refreshBushDots(bush) {
    for (var i = 0; i < bush.dots.length; i++) {
      bush.dots[i].visible = i < bush.charges * 2;
    }
  }

  function update(dt) {
    // Berry bushes slowly grow their fruit back.
    for (var i = 0; i < interactables.length; i++) {
      var it = interactables[i];
      if (it.kind === 'bush' && it.charges < it.maxCharges) {
        it.regrow += dt;
        if (it.regrow > 22) {
          it.regrow = 0;
          it.charges++;
          refreshBushDots(it);
        }
      }
    }
    // Felled trees topple, sink and leave the world.
    for (var j = falling.length - 1; j >= 0; j--) {
      var f = falling[j];
      f.t += dt;
      var k = Math.min(1, f.t / 0.9);
      f.mesh.rotation.x = f.dir * k * k * 1.35;
      if (f.t > 1.6) {
        f.mesh.position.y -= dt * 1.2;
      }
      if (f.t > 2.6) {
        scene.remove(f.mesh);
        falling.splice(j, 1);
      }
    }
  }

  // Start a tree falling in a random direction (called when its hp runs out).
  function fellTree(it) {
    it.alive = false;
    falling.push({ mesh: it.mesh, t: 0, dir: rng() > 0.5 ? 1 : -1 });
    for (var i = 0; i < colliders.length; i++) {
      if (Math.abs(colliders[i].x - it.x) < 0.01 && Math.abs(colliders[i].z - it.z) < 0.01) {
        colliders.splice(i, 1);
        break;
      }
    }
  }

  function build(theScene, seed) {
    scene = theScene;
    rng = u.makeRng(seed);
    makeMaterials();
    buildTerrain();
    buildTufts();
    scatterNature();
    buildSky();
    for (var i = 0; i < interactables.length; i++) {
      if (interactables[i].kind === 'bush') refreshBushDots(interactables[i]);
    }
  }

  return {
    build: build,
    update: update,
    setSky: setSky,
    fellTree: fellTree,
    refreshBushDots: refreshBushDots,
    heightAt: heightAt,
    interactables: interactables,
    colliders: colliders,
    WORLD_RADIUS: WORLD_RADIUS,
    CLEARING_RADIUS: CLEARING_RADIUS
  };
})();
