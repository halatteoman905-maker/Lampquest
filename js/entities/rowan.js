// Rowan's model (rig + lamp-pole + Warden's Lantern) and Wick, the flame spirit.
import * as THREE from 'three';
import { buildHumanoid } from './rig.js';
import { MeshBuilder, PAL, G } from '../world/kit.js';
import { M, textures } from '../world/materials.js';

export const COATS = {
  teal: { coat: 0x1f8a8a, sleeve: 0x1b7a7a, label: 'Lamplighter Teal' },
  russet: { coat: 0xa0522d, sleeve: 0x8a4526, label: 'Russet' },
  moss: { coat: 0x5a7a3a, sleeve: 0x4e6a32, label: 'Moss' },
  plum: { coat: 0x6a3a6a, sleeve: 0x5a305a, label: 'Plum' },
  nightsky: { coat: 0x1a2350, sleeve: 0x151c42, label: 'Night-Sky', stars: true },
};

export function buildRowan(coatId = 'teal') {
  const c = COATS[coatId] || COATS.teal;
  const r = buildHumanoid({
    scale: 1, hipY: 0.42, torsoH: 0.4, torsoW: 0.46, headR: 0.25, armLen: 0.38, coat: c.coat, sleeve: c.sleeve, cuff: 0xd3a23c,
    coatLen: 0.2, buttons: 0xe8c050, scarf: 0xe0a830, hat: 'cap', hatColor: 0x2f4a48, goggles: 0xd3a23c, hair: 0x6a3a20,
    skin: 0xf2c9a0, pants: 0x3a3448, boots: 0x6a4224, bigBoots: true, glove: 0x8a5a30,
  });
  if (c.stars) addStars(r);
  // ---- lamp-pole (held in right hand) ----
  const pb = new MeshBuilder(31);
  pb.cyl(0, -0.25, 0, 0.035, 1.55, PAL.woodDark, 6);
  pb.cyl(0, 1.28, 0, 0.05, 0.08, PAL.brass, 6);
  // hook at the top
  pb.add(new THREE.TorusGeometry(0.12, 0.03, 4, 8, Math.PI * 1.3).toNonIndexed(), 0.1, 1.42, 0, 1, 1, 1, PAL.brass, { yaw: Math.PI / 2, roll: 0.3 });
  pb.box(0.0, 1.32, 0, 0.06, 0.12, 0.06, PAL.brassDark);
  const pole = pb.mesh(r.mat, { cast: true }); pole.matrixAutoUpdate = true;
  const poleHolder = new THREE.Group();
  poleHolder.add(pole);
  pole.rotation.x = Math.PI / 2; // points forward from the hand
  pole.position.set(0, 0, -0.2);
  r.handR.add(poleHolder);
  r.pole = poleHolder; r.poleMesh = pole;
  // ---- lantern ----
  const lb = new MeshBuilder(33);
  lb.cyl(0, -0.15, 0, 0.11, 0.04, PAL.brassDark, 6);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; lb.box(Math.cos(a) * 0.09, -0.02, Math.sin(a) * 0.09, 0.025, 0.24, 0.025, PAL.brass); }
  lb.cylT(0, 0.1, 0, 0.04, 0.12, 0.08, PAL.brass, 6);
  lb.add(new THREE.TorusGeometry(0.05, 0.012, 3, 8).toNonIndexed(), 0, 0.22, 0, 1, 1, 1, PAL.brass, { pitch: 0 });
  const lantern = new THREE.Group();
  const lm = lb.mesh(r.mat, { cast: true }); lm.matrixAutoUpdate = true;
  lantern.add(lm);
  // glass glow
  const gb = new MeshBuilder(34);
  gb.cyl(0, -0.11, 0, 0.075, 0.2, 0xffd890, 6);
  const glass = gb.mesh(M.glow); glass.matrixAutoUpdate = true;
  lantern.add(glass);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.soft, color: 0xffb050, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6, toneMapped: false }));
  halo.scale.set(0.8, 0.8, 0.8);
  lantern.add(halo);
  r.lantern = lantern; r.lanternGlass = glass; r.lanternHalo = halo;
  r.hipHook = new THREE.Group(); r.hipHook.position.set(-0.27, 0.02, 0.05); r.body.add(r.hipHook);
  r.hipHook.add(lantern);
  lantern.position.set(0, -0.12, 0);
  return r;
}

function addStars(r) {
  const sb = new MeshBuilder(77);
  for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 0.02 + (i % 5) * 0.09; sb.box(Math.cos(a) * 0.26, y, Math.sin(a) * 0.26, 0.03, 0.03, 0.03, 0xfff0b0, { jitter: 0 }); }
  const m = sb.mesh(M.glow); m.matrixAutoUpdate = true; r.body.add(m);
}

// Wick: teardrop flame with a soot-smudge hood and two dot eyes.
export function buildWick() {
  const g = new THREE.Group();
  const fb = new MeshBuilder(41);
  fb.add(G.teardrop(), 0, -0.07, 0, 0.07, 0.065, 0.07, 0xffc050, { jitter: 0.08 });
  fb.add(G.teardrop(), 0, -0.04, 0.005, 0.045, 0.05, 0.045, 0xfff0b0, { jitter: 0.05 });
  const flame = fb.mesh(M.glow); flame.matrixAutoUpdate = true; g.add(flame);
  const hb = new MeshBuilder(42);
  hb.ico(0, 0.07, -0.015, 0.06, 0x2a2228, { sy: 0.9, sz: 0.95, detail: 0 });
  hb.cone(0, 0.09, -0.03, 0.035, 0.07, 0x2a2228, 5, { pitch: -0.6 });
  for (const sx of [-1, 1]) hb.box(sx * 0.022, 0.02, 0.06, 0.016, 0.026, 0.01, 0x1a1010, { jitter: 0 });
  const hood = new THREE.Mesh(hb.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  g.add(hood);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.soft, color: 0xffa040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, toneMapped: false }));
  halo.scale.set(0.5, 0.5, 0.5); g.add(halo);
  g.userData = { flame, halo };
  return g;
}
