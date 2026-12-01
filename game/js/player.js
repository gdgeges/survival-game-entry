"use strict";
/* ================================================================
   Twilight Grove 3D — player.js
   The survivor: a little figure built from rounded primitives —
   capsule limbs on shoulder and hip pivots, a sphere head with a
   hair cap and eyes, a backpack, and the stone axe that appears
   in the right hand once crafted. (The structures the survivor
   raises — campfires and walls — live in buildings.js.)
   ================================================================ */

// ---------------- character materials ----------------
const skinMat  = new THREE.MeshStandardMaterial({ color: 0xf0bd8e, roughness: 0.7 });
const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2e7f86, roughness: 0.9 });
const pantsMat = new THREE.MeshStandardMaterial({ color: 0x3a4664, roughness: 0.9 });
const hairMat  = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 1 });
const packMat  = new THREE.MeshStandardMaterial({ color: 0xb07a3f, roughness: 1 });
const packDark = new THREE.MeshStandardMaterial({ color: 0x7d5433, roughness: 1 });
const rollMat  = new THREE.MeshStandardMaterial({ color: 0x9c4a3c, roughness: 1 });
const shoeMat  = new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 1 });

// A limb is a pivot group at the joint with the capsule hanging
// below it, so rotating the group swings the limb naturally. A
// ball at the pivot itself keeps the joint looking connected at
// every angle — no bare tube end swinging in open air.
function limb(w, h, d, mat) {
  const g = new THREE.Group();
  g.add(cyl(w * 0.52, w * 0.44, h, mat, 0, -h / 2, 0, 10));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(w * 0.58, 10, 8), mat);
  ball.position.y = -0.01;
  shadowed(ball);
  g.add(ball);
  return g;
}

// ---------------- the survivor ----------------
const player = {
  x: 0, z: 4, yaw: Math.PI,
  hp: 100, hunger: 88, speed: 6.2,
  walkPh: 0, swing: 0,
  group: new THREE.Group(),
};
{
  const g = player.group;

  // torso and backpack (flap, bedroll and a darker base band, so
  // the pack reads as gear and not as a plain tan slab)
  g.add(cyl(0.235, 0.315, 0.72, shirtMat, 0, 1.06, 0, 14));
  g.add(box(0.46, 0.52, 0.20, packMat, 0, 1.08, -0.28));
  g.add(box(0.48, 0.13, 0.22, packDark, 0, 1.33, -0.28));
  g.add(box(0.40, 0.10, 0.21, packDark, 0, 0.86, -0.28));
  const roll = cyl(0.085, 0.085, 0.46, rollMat, 0, 1.44, -0.28, 8);
  roll.rotation.z = Math.PI / 2;
  g.add(roll);

  // a shoulder yoke across the top of the torso, so both arm
  // pivots sit in one continuous shoulder line
  const yoke = cyl(0.125, 0.125, 0.80, shirtMat, 0, 1.38, 0, 10);
  yoke.rotation.z = Math.PI / 2;
  g.add(yoke);
  // a short neck bridging skull and torso
  g.add(cyl(0.09, 0.105, 0.14, skinMat, 0, 1.42, 0, 8));

  // head: a round skull, a hair cap over the top, two bead eyes
  const headG = new THREE.Group();
  headG.position.set(0, 1.44, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 22, 18), skinMat);
  skull.position.set(0, 0.22, 0);
  shadowed(skull);
  headG.add(skull);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.275, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 0.245, -0.02);
  shadowed(hair);
  headG.add(hair);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22242a });
  for (const ex of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(ex, 0.24, 0.235);
    headG.add(eye);
  }
  g.add(headG);
  player.head = headG;

  // arms on shoulder pivots, a skin hand closing each one; the
  // right hand is where the axe will sit once it is crafted
  player.armL = limb(0.19, 0.62, 0.19, shirtMat);
  player.armL.position.set(-0.39, 1.37, 0);
  g.add(player.armL);
  player.armR = limb(0.19, 0.62, 0.19, shirtMat);
  player.armR.position.set(0.39, 1.37, 0);
  g.add(player.armR);
  for (const arm of [player.armL, player.armR]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), skinMat);
    hand.position.set(0, -0.64, 0);
    shadowed(hand);
    arm.add(hand);
  }

  // legs on hip pivots, each ending in a boot
  player.legL = limb(0.21, 0.68, 0.21, pantsMat);
  player.legL.position.set(-0.16, 0.70, 0);
  g.add(player.legL);
  player.legR = limb(0.21, 0.68, 0.21, pantsMat);
  player.legR.position.set(0.16, 0.70, 0);
  g.add(player.legR);
  for (const leg of [player.legL, player.legR]) {
    leg.add(box(0.17, 0.09, 0.27, shoeMat, 0, -0.66, 0.05));
  }

  // the stone axe: gripped through the right hand, a palm's width
  // of butt above the fist and the knapped head at the far end.
  // Hidden until the player crafts it.
  const axe = new THREE.Group();
  axe.add(cyl(0.05, 0.056, 0.82, MAT.woodD, 0, -0.16, 0, 8));
  axe.add(box(0.40, 0.20, 0.09, MAT.rockD, 0.13, -0.48, 0));
  axe.add(box(0.12, 0.23, 0.10, MAT.rock, 0.32, -0.48, 0));
  axe.position.set(0, -0.64, 0.02);
  axe.rotation.z = -0.12;
  axe.rotation.x = 0.15;
  axe.visible = false;
  player.armR.add(axe);
  player.axeMesh = axe;

  g.position.set(player.x, groundH(player.x, player.z), player.z);
  scene.add(g);
}
