// Generic low-poly humanoid rig (Rowan, villagers, Maud) with procedural animation.
import * as THREE from 'three';
import { MeshBuilder, PAL } from '../world/kit.js';
import { charMaterial } from '../world/materials.js';

export function buildHumanoid(spec) {
  const s = spec.scale || 1;
  const mat = spec.material || charMaterial();
  const hipY = (spec.hipY || 0.45) * s;
  const torsoH = (spec.torsoH || 0.42) * s;
  const torsoW = (spec.torsoW || 0.42) * s;
  const torsoD = (spec.torsoD || 0.3) * s;
  const headR = (spec.headR || 0.24) * s;
  const armLen = (spec.armLen || 0.42) * s;
  const legLen = hipY;
  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = hipY; root.add(body);
  const parts = { root, body, mat, hipY, torsoH, headR, armLen, s };

  // ---- torso ----
  const tb = new MeshBuilder(7);
  const coat = spec.coat ?? PAL.teal;
  // coat body flares at the bottom
  tb.cylT(0, -0.02 * s, 0, torsoW * 0.5, torsoW * 0.62, torsoH + 0.04 * s, coat, 8, { jitter: 0.03 });
  if (spec.coatLen) tb.cylT(0, -spec.coatLen * s, 0, torsoW * 0.62, torsoW * 0.72, spec.coatLen * s, coat, 8, { jitter: 0.04 });
  if (spec.apron) tb.box(0, torsoH * 0.25 - (spec.coatLen || 0) * s * 0.4, torsoW * 0.5, torsoW * 0.8, torsoH * 0.9 + (spec.coatLen || 0) * s * 0.8, 0.04 * s, spec.apron);
  if (spec.buttons) for (let i = 0; i < 3; i++) tb.box(0.06 * s, torsoH * (0.25 + i * 0.22), torsoW * 0.5 + 0.01, 0.05 * s, 0.05 * s, 0.04 * s, spec.buttons, { jitter: 0 });
  if (spec.belt) tb.cyl(0, torsoH * 0.05, 0, torsoW * 0.56, 0.06 * s, spec.belt, 8);
  if (spec.scarf) {
    tb.add(new THREE.TorusGeometry(1, 0.35, 4, 8).toNonIndexed(), 0, torsoH + 0.02 * s, 0, torsoW * 0.42, torsoW * 0.42, torsoW * 0.42, spec.scarf, { pitch: Math.PI / 2 });
    tb.box(-0.1 * s, torsoH - 0.12 * s, torsoW * 0.48, 0.09 * s, 0.26 * s, 0.05 * s, spec.scarf, { roll: 0.15 });
  }
  if (spec.collar) tb.cylT(0, torsoH - 0.03 * s, 0, torsoW * 0.36, torsoW * 0.5, 0.1 * s, spec.collar, 8);
  const torso = tb.mesh(mat, { cast: true });
  torso.matrixAutoUpdate = true;
  body.add(torso);

  // ---- head ----
  const head = new THREE.Group(); head.position.y = torsoH + 0.02 * s; body.add(head);
  const hb = new MeshBuilder(9);
  const skin = spec.skin ?? 0xf0c8a0;
  hb.ico(0, headR, 0, headR, skin, { detail: 1, sy: 0.95, jitter: 0.02 });
  // eyes + cheeks
  const ey = headR * 1.02, ez = headR * 0.86;
  for (const sx of [-1, 1]) {
    hb.box(sx * headR * 0.36, ey, ez, 0.06 * s, 0.09 * s, 0.04 * s, 0x2a1a14, { jitter: 0 });
    hb.box(sx * headR * 0.55, ey - headR * 0.32, ez * 0.92, 0.08 * s, 0.04 * s, 0.03 * s, 0xe89080, { jitter: 0 });
  }
  hb.box(0, ey - headR * 0.18, headR * 0.97, 0.05 * s, 0.06 * s, 0.05 * s, spec.nose ?? 0xe8b090, { jitter: 0 });
  if (spec.hair) {
    hb.ico(0, headR * 1.18, -headR * 0.12, headR * 0.98, spec.hair, { detail: 1, sy: 0.82, jitter: 0.04 });
    if (spec.longHair) hb.box(0, headR * 0.55, -headR * 0.75, headR * 1.6, headR * 1.3, headR * 0.4, spec.hair);
    if (spec.bun) hb.ico(0, headR * 1.5, -headR * 0.75, headR * 0.42, spec.hair, { detail: 0 });
  }
  if (spec.beard) hb.ico(0, headR * 0.45, headR * 0.6, headR * 0.62, spec.beard, { detail: 0, sy: 1.1, sz: 0.6 });
  if (spec.glasses) for (const sx of [-1, 1]) hb.add(new THREE.TorusGeometry(1, 0.2, 3, 8).toNonIndexed(), sx * headR * 0.36, ey, ez + 0.02, 0.07 * s, 0.07 * s, 0.07 * s, spec.glasses);
  const hat = spec.hat;
  const hatC = spec.hatColor ?? 0x3a4a4a;
  if (hat === 'cap') {
    hb.cylT(0, headR * 1.55, 0, headR * 1.02, headR * 1.08, headR * 0.42, hatC, 8);
    hb.cylT(0, headR * 1.92, -headR * 0.05, headR * 1.12, headR * 1.02, headR * 0.1, hatC, 8);
    hb.box(0, headR * 1.58, headR * 0.95, headR * 1.5, headR * 0.08, headR * 0.7, hatC, { pitch: -0.15 });
    if (spec.goggles) {
      hb.box(0, headR * 1.72, headR * 0.2, headR * 2.1, headR * 0.16, headR * 1.6, 0x5a3a20);
      for (const sx of [-1, 1]) { hb.cyl(sx * headR * 0.42, headR * 1.62, headR * 0.92, headR * 0.26, headR * 0.28, spec.goggles, 8, { pitch: Math.PI / 2 }); }
    }
  } else if (hat === 'tophat') {
    hb.cyl(0, headR * 1.6, 0, headR * 1.4, headR * 0.08, hatC, 10);
    hb.cylT(0, headR * 1.65, 0, headR * 0.82, headR * 0.86, headR * 1.3, hatC, 10);
    hb.cyl(0, headR * 1.85, 0, headR * 0.87, headR * 0.18, spec.hatBand ?? 0xd3a23c, 10);
  } else if (hat === 'chef') {
    hb.cyl(0, headR * 1.55, 0, headR * 0.95, headR * 0.5, 0xf8f4ea, 8);
    hb.ico(0, headR * 2.25, 0, headR * 1.05, 0xf8f4ea, { detail: 0, sy: 0.6 });
  } else if (hat === 'witch') {
    hb.cyl(0, headR * 1.55, 0, headR * 1.6, headR * 0.08, hatC, 10);
    hb.cone(0, headR * 1.6, 0, headR * 0.95, headR * 2.0, hatC, 8, { roll: 0.12 });
    for (let i = 0; i < 4; i++) hb.box(Math.cos(i * 1.6) * headR * 0.5, headR * (2.0 + i * 0.35), Math.sin(i * 1.6) * headR * 0.5 + headR * 0.4, 0.05 * s, 0.05 * s, 0.03 * s, 0xffe890, { yaw: 0.7 });
  } else if (hat === 'helmet') {
    hb.ico(0, headR * 1.35, 0, headR * 1.08, hatC, { detail: 0, sy: 0.75 });
    hb.cyl(0, headR * 1.25, 0, headR * 1.25, headR * 0.1, hatC, 10);
    hb.cone(0, headR * 1.95, 0, headR * 0.18, headR * 0.45, 0xd3a23c, 6);
  } else if (hat === 'hood') {
    hb.ico(0, headR * 1.15, -headR * 0.15, headR * 1.15, hatC, { detail: 0, sy: 1.05 });
  } else if (hat === 'bonnet') {
    hb.ico(0, headR * 1.25, -headR * 0.2, headR * 1.08, hatC, { detail: 1, sy: 0.85 });
    hb.cyl(0, headR * 1.0, headR * 0.6, headR * 1.15, headR * 0.12, hatC, 10, { pitch: Math.PI / 2 - 0.3 });
  }
  const headMesh = hb.mesh(mat, { cast: true }); headMesh.matrixAutoUpdate = true;
  head.add(headMesh);

  // ---- arms ----
  const armW = (spec.armW || 0.12) * s;
  const mkArm = (side) => {
    const g = new THREE.Group();
    g.position.set(side * (torsoW * 0.5 + armW * 0.35), torsoH - 0.06 * s, 0);
    const ab = new MeshBuilder(11 + side);
    ab.cylT(0, -armLen, 0, armW * 0.62, armW * 0.5, armLen, spec.sleeve ?? coat, 6);
    ab.cyl(0, -armLen - 0.02 * s, 0, armW * 0.66, 0.07 * s, spec.cuff ?? coat, 6);
    ab.ico(0, -armLen - 0.07 * s, 0, armW * 0.55, spec.glove ?? skin, { detail: 0 });
    const m = ab.mesh(mat, { cast: true }); m.matrixAutoUpdate = true; g.add(m);
    const hand = new THREE.Group(); hand.position.y = -armLen - 0.08 * s; g.add(hand);
    body.add(g);
    return [g, hand];
  };
  [parts.armL, parts.handL] = mkArm(-1);
  [parts.armR, parts.handR] = mkArm(1);

  // ---- legs ----
  const legW = (spec.legW || 0.13) * s;
  const mkLeg = (side) => {
    const g = new THREE.Group();
    g.position.set(side * torsoW * 0.24, hipY, 0);
    const lb = new MeshBuilder(21 + side);
    lb.cylT(0, -legLen + 0.12 * s, 0, legW * 0.6, legW * 0.5, legLen - 0.1 * s, spec.pants ?? 0x3a3448, 6);
    const bootH = 0.18 * s * (spec.bigBoots ? 1.2 : 1);
    lb.box(0, -legLen + bootH / 2, 0.04 * s, legW * (spec.bigBoots ? 1.45 : 1.1), bootH, legW * (spec.bigBoots ? 2.1 : 1.6), spec.boots ?? 0x5a3a24);
    if (spec.bigBoots) lb.box(0, -legLen + bootH, 0.0, legW * 1.5, 0.05 * s, legW * 1.6, 0x3a2614);
    const m = lb.mesh(mat, { cast: true }); m.matrixAutoUpdate = true; g.add(m);
    root.add(g);
    return g;
  };
  parts.legL = mkLeg(-1);
  parts.legR = mkLeg(1);
  parts.head = head;
  parts.headMesh = headMesh;
  parts.torso = torso;
  parts.phase = 0;
  parts.blink = 0;
  return parts;
}

// Procedural pose. st: {mode, speed (m/s), t, dt, grounded, vy, lean, crouch, talk}
export function animateHumanoid(r, st) {
  const dt = st.dt || 0.016;
  const sp = st.speed || 0;
  const t = st.t || 0;
  const body = r.body;
  let bob = 0, sq = 1, lean = 0, legAmp = 0, armAmp = 0;
  r.phase += sp * dt * (st.mode === 'sneak' ? 4.2 : 3.4) / (r.s || 1);
  const ph = r.phase;
  const crouch = st.crouch || 0;
  if (st.mode === 'air') {
    const stretch = Math.max(-0.12, Math.min(0.15, (st.vy || 0) * 0.02));
    sq = 1 + stretch;
    r.legL.rotation.x = -0.5; r.legR.rotation.x = 0.3;
    r.armL.rotation.set(0, 0, -0.9 - stretch); r.armR.rotation.set(0, 0, 0.9 + stretch);
    body.rotation.x = 0.1;
  } else if (st.mode === 'climb') {
    const c = Math.sin(ph * 1.4);
    r.armL.rotation.set(-2.6 + c * 0.4, 0, 0); r.armR.rotation.set(-2.6 - c * 0.4, 0, 0);
    r.legL.rotation.x = -0.6 - c * 0.4; r.legR.rotation.x = -0.6 + c * 0.4;
    body.rotation.x = 0;
  } else if (st.mode === 'sit') {
    r.legL.rotation.x = -1.4; r.legR.rotation.x = -1.4; r.armL.rotation.set(-0.4, 0, -0.1); r.armR.rotation.set(-0.4, 0, 0.1);
    bob = -0.25 * (r.s || 1);
  } else {
    legAmp = Math.min(1, sp / 5) * 0.85 + (sp > 0.2 ? 0.15 : 0);
    armAmp = legAmp * 0.9;
    if (st.mode === 'sneak') { legAmp *= 0.8; armAmp *= 0.3; }
    const s1 = Math.sin(ph);
    r.legL.rotation.x = s1 * legAmp; r.legR.rotation.x = -s1 * legAmp;
    r.armL.rotation.set(-s1 * armAmp, 0, -0.12); r.armR.rotation.set(s1 * armAmp, 0, 0.12);
    bob = Math.abs(Math.cos(ph)) * 0.05 * Math.min(1, sp / 3) * (r.s || 1);
    lean = Math.min(0.25, sp * 0.035);
    if (sp < 0.15) { // idle breathing
      const br = Math.sin(t * 2.1);
      sq = 1 + br * 0.015;
      r.armL.rotation.z = -0.12 - br * 0.03; r.armR.rotation.z = 0.12 + br * 0.03;
      r.legL.rotation.x *= 0.5; r.legR.rotation.x *= 0.5;
    }
    body.rotation.x = lean + crouch * 0.35;
  }
  body.position.y = r.hipY + bob - crouch * 0.12 * (r.s || 1) + (st.bodyY || 0);
  body.scale.set(1 + (1 - sq) * 0.5, sq, 1 + (1 - sq) * 0.5);
  body.rotation.z = st.roll || 0;
  // head look + talk nod
  r.head.rotation.x = (st.talk ? Math.sin(t * 9) * 0.06 : 0) - (st.lookUp || 0);
  r.head.rotation.y = st.headYaw || 0;
}

// Adds a blob shadow (for Low preset); caller positions it.
export function blobShadow(material, size = 0.9) {
  const g = new THREE.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, material); m.renderOrder = 1;
  return m;
}
