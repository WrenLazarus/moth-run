// COLD SIGNAL - furniture and machinery, built from simple primitives into the merged world buckets.
// Local frame per prop: front faces +z, width along x, origin at the footprint centre on the floor.
import * as THREE from 'three';
import { CELL, floorAt, PROP_DEF } from './map.js';

const hex = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const ROT = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
const C = {
  steel: hex(0x8a8f90), dark: hex(0x2a2c2d), black: hex(0x151617), white: hex(0xd8d8d2), cream: hex(0xc9c2ad), orange: hex(0xc4621f), yellow: hex(0xc49a1d),
  red: hex(0x8e2a20), blue: hex(0x2f4f6e), green: hex(0x47614a), grey: hex(0x6a6e6e), olive: hex(0x5d5f43), wood: hex(0xa27a52), woodDark: hex(0x6b4a30), rust: hex(0x7a4a2e),
  mattress: hex(0x7f8794), blanketA: hex(0x4b5a73), blanketB: hex(0x6e3b3b), blanketC: hex(0x5a6648), pillow: hex(0xcfcabd), parka: hex(0xb3361f),
};
export function propTop(p) { const d = PROP_DEF[p.type] || { h: 1 }; return d.top !== undefined ? d.top : d.h; }

let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function buildProp(B, p, M, Q) {
  seed = 1 + p.id * 7919;
  const fw = p.w * CELL, fd = p.d * CELL, cx = p.x * CELL + fw / 2, cz = p.z * CELL + fd / 2, y = floorAt(M, cx, cz);
  const rot = ROT[p.face] || 0, side = p.face === 'e' || p.face === 'w';
  const LW = side ? fd : fw, LD = side ? fw : fd;
  const base = new THREE.Matrix4().makeRotationY(rot).setPosition(cx, y, cz), m = new THREE.Matrix4(), tmp = new THREE.Matrix4();
  const put = (mat, geo, x, y0, z, col, ry = 0, rx = 0, rz = 0) => {
    tmp.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y0, z); m.multiplyMatrices(base, tmp);
    B.get(mat, cx, cz).geo(geo, m, col, mat === 'wood' ? 1.4 : 1);
  };
  const box = (mat, w, h, d, x, y0, z, col, ry = 0) => put(mat, new THREE.BoxGeometry(w, h, d), x, y0 + h / 2, z, col, ry);
  const cyl = (mat, r, h, x, y0, z, col, seg = 12, r2 = r) => put(mat, new THREE.CylinderGeometry(r, r2, h, seg), x, y0 + h / 2, z, col);
  const hcyl = (mat, r, len, x, yc, z, col, seg = 14, axis = 'x') => put(mat, new THREE.CylinderGeometry(r, r, len, seg), x, yc, z, col, axis === 'z' ? Math.PI / 2 : 0, axis === 'z' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0);
  const legs = (mat, w, d, h, t, col, inset = 0.04) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(mat, t, h, t, sx * (w / 2 - inset - t / 2), 0, sz * (d / 2 - inset - t / 2), col); };
  const clutter = (y0, w, d, n) => { for (let k = 0; k < n; k++) { const bw = 0.15 + rnd() * 0.3, bh = 0.1 + rnd() * 0.25, bd = 0.15 + rnd() * 0.2; box(rnd() < 0.5 ? 'paint' : 'plain', bw, bh, bd, (rnd() - 0.5) * (w - bw), y0, (rnd() - 0.5) * (d - bd), [C.cream, C.grey, C.blue, C.olive, C.white][Math.floor(rnd() * 5)], (rnd() - 0.5) * 0.3); } };
  const W2 = LW - 0.16, D2 = LD - 0.16; // keep 8 cm clear of the collision box

  switch (p.type) {
    case 'generator': {
      box('paint', W2, 0.25, D2 - 0.4, 0, 0, 0, C.dark); // skid
      box('paint', W2 * 0.45, 1.5, D2 - 0.9, -W2 * 0.22, 0.25, 0, C.yellow); // engine block
      for (let k = 0; k < 6; k++) cyl('paint', 0.11, 0.25, -W2 * 0.4 + k * W2 * 0.07, 1.75, 0, C.dark, 8);
      hcyl('paint', 0.75, W2 * 0.3, W2 * 0.18, 1.05, 0, C.yellow, 20); // alternator
      box('paint', 0.3, 1.9, D2 - 0.6, W2 * 0.47, 0.25, 0, C.dark); // radiator
      for (let k = 0; k < 12; k++) box('plain', 0.32, 0.04, D2 - 0.7, W2 * 0.47, 0.4 + k * 0.14, 0, C.black);
      box('paint', 0.6, 1.0, 0.25, W2 * 0.18, 0.6, D2 / 2 - 0.3, C.grey); // control panel
      cyl('paint', 0.12, 2.4, -W2 * 0.3, 1.8, -D2 / 2 + 0.5, C.rust, 10); // exhaust up into the ceiling
      for (let k = 0; k < 3; k++) hcyl('paint', 0.06, D2 - 0.8, -W2 * 0.05 + k * 0.25, 0.6, 0, C.steel, 8, 'z');
      break;
    }
    case 'fusebox': break; // dynamic (world: fuse panel)
    case 'barrel': {
      const col = [C.blue, C.rust, C.red, C.olive][p.id % 4];
      cyl('paint', 0.34, 0.88, 0, 0, 0, col, 16); for (const h of [0.02, 0.3, 0.58, 0.86]) cyl('paint', 0.355, 0.04, 0, h, 0, col.map(v => v * 0.7), 16);
      cyl('plain', 0.05, 0.02, 0.18, 0.88, 0.1, C.dark, 8);
      break;
    }
    case 'shelf': {
      const sw = W2 > 2 ? W2 - 0.1 : Math.min(W2, 1.8), sd = 0.6, z = -0.2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('paint', 0.04, 1.9, 0.04, sx * (sw / 2 - 0.02), 0, z + sz * (sd / 2 - 0.02), C.grey);
      for (const h of [0.1, 0.55, 1.03, 1.5, 1.86]) box('paint', sw, 0.03, sd, 0, h, z, C.steel);
      clutter(0.13, sw - 0.1, sd - 0.1, 3); clutter(0.58, sw - 0.1, sd - 0.1, 2); clutter(1.53, sw - 0.1, sd - 0.1, 3);
      break;
    }
    case 'crate': {
      const s = 0.8, r = (rnd() - 0.5) * 0.3;
      box('wood', s, s, s, 0, 0, 0, C.wood, r);
      for (const h of [0.02, s - 0.1]) { box('wood', s + 0.02, 0.08, s + 0.02, 0, h, 0, C.woodDark, r); }
      break;
    }
    case 'pump': {
      box('paint', W2, 0.15, D2 - 0.6, 0, 0, 0, C.dark);
      hcyl('paint', 0.35, W2 * 0.5, -W2 * 0.15, 0.6, 0, C.green, 16); hcyl('paint', 0.28, W2 * 0.3, W2 * 0.3, 0.55, 0, C.blue, 14);
      cyl('paint', 0.1, 1.3, -W2 * 0.35, 0.15, 0, C.steel, 10); cyl('paint', 0.18, 0.12, -W2 * 0.35, 0.9, 0, C.red, 12);
      break;
    }
    case 'snowcat': {
      for (const s of [-1, 1]) { box('plain', 0.7, 0.9, D2 - 0.2, s * (W2 / 2 - 0.35), 0, 0, C.black); for (let k = 0; k < 5; k++) hcyl('paint', 0.3, 0.72, s * (W2 / 2 - 0.35), 0.4, -D2 / 2 + 0.8 + k * (D2 - 1.6) / 4, C.dark, 12); }
      box('paint', W2 - 1.5, 0.6, D2 - 0.4, 0, 0.55, 0, C.orange);
      box('paint', W2 - 1.5, 1.2, D2 * 0.45, 0, 1.15, D2 * 0.2, C.orange); // cabin
      box('glass', W2 - 1.45, 0.6, D2 * 0.45 + 0.02, 0, 1.6, D2 * 0.2, C.dark);
      box('paint', W2 - 1.5, 0.5, D2 * 0.4, 0, 1.15, -D2 * 0.25, C.orange); // engine cover
      box('lampDead', 0.25, 0.15, 0.05, -0.6, 1.0, D2 / 2 - 0.15, C.white); box('lampDead', 0.25, 0.15, 0.05, 0.6, 1.0, D2 / 2 - 0.15, C.white);
      box('paint', W2 - 1.4, 0.06, D2 * 0.45, 0, 2.36, D2 * 0.2, C.dark); // roof rack
      break;
    }
    case 'desk': {
      const dw = W2 > 2 ? W2 - 0.1 : Math.min(W2, 1.7), dd = Math.min(D2, 0.8);
      box('wood', dw, 0.04, dd, 0, 0.72, 0, C.woodDark); legs('paint', dw, dd, 0.72, 0.05, C.grey);
      box('paint', 0.45, 0.6, dd - 0.1, dw / 2 - 0.3, 0.1, 0, C.grey);
      if (rnd() < 0.7) { box('plain', 0.45, 0.32, 0.04, -dw * 0.15, 0.85, -dd / 2 + 0.15, C.black); box('plain', 0.08, 0.1, 0.08, -dw * 0.15, 0.76, -dd / 2 + 0.15, C.dark); }
      box('plain', 0.3, 0.02, 0.22, dw * 0.15, 0.76, 0.05, C.white, 0.3);
      // chair
      box('paint', 0.45, 0.06, 0.45, -dw * 0.1, 0.45, dd / 2 + 0.35, C.blue); box('paint', 0.45, 0.45, 0.05, -dw * 0.1, 0.5, dd / 2 + 0.58, C.blue); cyl('plain', 0.03, 0.45, -dw * 0.1, 0, dd / 2 + 0.35, C.dark, 6);
      break;
    }
    case 'locker': {
      const lw = 0.7, ld = 0.6, z = -LD / 2 + 0.38;
      box('paint', lw, 1.95, ld, 0, 0, z, C.green);
      box('paint', lw - 0.06, 1.85, 0.02, 0, 0.05, z + ld / 2 + 0.005, C.green.map(v => v * 1.08));
      for (let k = 0; k < 6; k++) box('plain', 0.4, 0.022, 0.02, 0, 1.45 + k * 0.06, z + ld / 2 + 0.018, C.black);
      for (let k = 0; k < 4; k++) box('plain', 0.4, 0.022, 0.02, 0, 0.2 + k * 0.06, z + ld / 2 + 0.018, C.black);
      box('paint', 0.04, 0.16, 0.04, lw / 2 - 0.1, 1.0, z + ld / 2 + 0.03, C.steel);
      break;
    }
    case 'bench': { // lab / work bench
      const bw = W2, bd = Math.min(D2, 0.9);
      box('plain', bw, 0.05, bd, 0, 0.86, 0, C.dark);
      box('paint', bw - 0.1, 0.8, bd - 0.12, 0, 0.06, -0.03, C.cream);
      for (let k = 0; k < Math.floor(bw / 0.6); k++) box('plain', 0.12, 0.02, 0.02, -bw / 2 + 0.3 + k * 0.6, 0.72, bd / 2 - 0.08, C.steel);
      for (let k = 0; k < 3; k++) { const x = (rnd() - 0.5) * (bw - 0.4), z = (rnd() - 0.5) * (bd - 0.3); cyl('glass', 0.04 + rnd() * 0.03, 0.12 + rnd() * 0.15, x, 0.91, z, C.white, 10); }
      if (rnd() < 0.6) { box('plain', 0.35, 0.3, 0.35, (rnd() - 0.5) * (bw - 0.6), 0.91, -0.1, C.white); box('plain', 0.2, 0.12, 0.02, 0, 0, 0, C.black); }
      break;
    }
    case 'fueltank': {
      for (const s of [-1, 1]) box('paint', 0.2, 0.7, D2 - 0.2, s * W2 * 0.3, 0, 0, C.dark);
      hcyl('paint', 0.8, W2 - 0.1, 0, 1.4, 0, C.white.map(v => v * 0.8), 20);
      box('paint', 0.35, 0.25, 0.35, 0, 2.15, 0, C.red); cyl('paint', 0.04, 1.2, W2 / 2 - 0.2, 0, D2 / 2 - 0.2, C.steel, 6);
      break;
    }
    case 'mast': {
      for (let k = 0; k < 3; k++) { const a = k * 2.094; cyl('paint', 0.03, 6, Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25, C.red, 5); }
      for (let h = 0.5; h < 6; h += 0.8) cyl('paint', 0.3, 0.03, 0, h, 0, C.white, 6);
      cyl('plain', 0.02, 2, 0, 6, 0, C.dark, 4); box('paint', 0.6, 0.6, 0.12, 0, 4.5, 0.3, C.white);
      break;
    }
    case 'drill': {
      const s = 0.85;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('paint', 0.08, 2.4, 0.08, sx * s / 2, 0, sz * s / 2, C.orange);
      for (const h of [0.3, 1.3, 2.3]) for (const r of [0, Math.PI / 2]) { box('paint', s, 0.06, 0.06, 0, h, s / 2 * (r ? 0 : 1), C.orange, r); box('paint', s, 0.06, 0.06, 0, h, -s / 2 * (r ? 0 : 1), C.orange, r); }
      cyl('paint', 0.08, 2.2, 0, 0.2, 0, C.steel, 10); box('paint', 0.5, 0.4, 0.5, 0, 1.9, 0, C.dark);
      cyl('ice', 0.07, 0.9, 0.0, 0.0, 0.0, C.white, 10);
      break;
    }
    case 'tank': { // specimen tank (B-7)
      box('paint', W2 * 0.8, 0.3, D2 * 0.8, 0, 0, 0, C.dark);
      cyl('glass', 0.85, 1.2, 0, 0.3, 0, C.white, 24); box('paint', W2 * 0.8, 0.1, D2 * 0.8, 0, 1.5, 0, C.dark);
      cyl('plain', 0.05, 1.6, 0.7, 0, 0.7, C.steel, 6);
      break; // liquid is dynamic
    }
    case 'freezer': {
      const fw2 = Math.min(W2, 0.9), fdp = 0.75, z = -LD / 2 + 0.45;
      box('paint', fdp, 1.8, LW - 0.2, 0, 0, 0, C.white, Math.PI / 2);
      box('paint', 0.04, 1.7, 0.03, 0.3, 0.05, LD / 2 - 0.1, C.steel, 0); // handle
      void fw2; void z;
      break;
    }
    case 'radio': {
      box('wood', W2, 0.04, Math.min(D2, 0.9), 0, 0.74, 0, C.woodDark); legs('paint', W2, Math.min(D2, 0.9), 0.74, 0.05, C.grey);
      for (let k = 0; k < 3; k++) { const x = -W2 / 2 + 0.6 + k * (W2 - 1.2) / 2; box('paint', 0.9, 0.45, 0.5, x, 0.78, -0.15, k === 1 ? C.grey : C.olive); for (let q = 0; q < 4; q++) cyl('plain', 0.03, 0.03, x - 0.3 + q * 0.18, 0.95, 0.12, C.black, 8); box('paint', 0.8, 0.35, 0.45, x, 1.23, -0.18, C.dark); }
      box('plain', 0.12, 0.03, 0.2, W2 / 2 - 0.4, 0.78, 0.25, C.black); // mic base
      break; // screens and lamps are dynamic
    }
    case 'cabinet': {
      box('paint', 0.5, 1.3, 0.6, 0, 0, -LD / 2 + 0.38, C.grey);
      for (let k = 0; k < 4; k++) { box('paint', 0.46, 0.28, 0.02, 0, 0.06 + k * 0.31, -LD / 2 + 0.69, C.grey.map(v => v * 1.1)); box('plain', 0.12, 0.025, 0.03, 0, 0.26 + k * 0.31, -LD / 2 + 0.71, C.steel); }
      break;
    }
    case 'table': {
      const tw = W2 - 0.9, td = D2 - 0.9;
      box('plain', tw, 0.04, td, 0, 0.72, 0, C.cream); legs('paint', tw, td, 0.72, 0.05, C.grey, 0.15);
      for (const [x, z, r] of [[-tw / 4, -td / 2 - 0.3, 0], [tw / 4, -td / 2 - 0.3, 0], [-tw / 4, td / 2 + 0.3, Math.PI], [tw / 4, td / 2 + 0.3, Math.PI]]) {
        const rr = r + (rnd() - 0.5) * 0.5, dx = Math.sin(rr) * 0.2, dz = Math.cos(rr) * 0.2;
        box('paint', 0.42, 0.05, 0.42, x, 0.44, z, C.blue, rr); box('paint', 0.42, 0.42, 0.05, x - dx, 0.47, z - dz, C.blue, rr); legs('plain', 0.38, 0.38, 0.44, 0.03, C.dark);
      }
      if (rnd() < 0.6) { cyl('plain', 0.04, 0.1, 0.2, 0.76, 0.1, C.white, 8); box('plain', 0.3, 0.02, 0.4, -0.3, 0.76, -0.1, C.white, 0.4); }
      break;
    }
    case 'sofa': {
      box('fabric', 0.85, 0.42, W2, 0, 0, 0, C.blanketA, Math.PI / 2);
      box('fabric', 0.2, 0.42, W2, 0, 0.38, -0.32, C.blanketA.map(v => v * 0.9), Math.PI / 2);
      for (const s of [-1, 1]) box('fabric', 0.85, 0.6, 0.2, s * (W2 / 2 - 0.1), 0, 0, C.blanketA.map(v => v * 0.85));
      break;
    }
    case 'rack': {
      box('paint', 1.4, 0.04, 0.4, 0, 1.75, -LD / 2 + 0.3, C.steel); for (const s of [-1, 1]) box('paint', 0.04, 1.8, 0.04, s * 0.68, 0, -LD / 2 + 0.3, C.steel);
      box('paint', 1.4, 0.03, 0.42, 0, 0.97, -LD / 2 + 0.32, C.steel);
      for (let k = 0; k < 3; k++) { box('fabric', 0.42, 0.62, 0.22, -0.45 + k * 0.45, 1.08, -LD / 2 + 0.3, k === 1 ? C.olive : C.parka, (rnd() - 0.5) * 0.2); }
      for (let k = 0; k < 3; k++) box('plain', 0.3, 0.12, 0.3, -0.45 + k * 0.45, 0, -LD / 2 + 0.3, C.black);
      break;
    }
    case 'bunk': case 'bed': {
      const bl = 2.0, bw = 0.9, bunk = p.type === 'bunk', col = [C.blanketA, C.blanketB, C.blanketC][p.id % 3];
      // bed runs along the footprint's long axis
      const along = LD > LW; const ry = along ? 0 : Math.PI / 2;
      const B2 = (mat, w, h, d, x, y0, z, c) => box(mat, along ? w : d, h, along ? d : w, along ? x : z, y0, along ? z : x, c);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B2('paint', 0.05, bunk ? 1.7 : 0.6, 0.05, sx * (bw / 2), 0, sz * (bl / 2 - 0.03), C.steel);
      for (const h of bunk ? [0.32, 1.2] : [0.32]) {
        B2('paint', bw, 0.05, bl, 0, h, 0, C.dark); B2('fabric', bw - 0.06, 0.14, bl - 0.08, 0, h + 0.05, 0, C.mattress);
        B2('fabric', bw - 0.04, 0.06, bl * 0.62, 0, h + 0.18, bl * 0.17, col); B2('fabric', bw - 0.3, 0.1, 0.35, 0, h + 0.19, -bl / 2 + 0.25, C.pillow);
      }
      void ry;
      break;
    }
    case 'stall': {
      box('paint', 0.04, 1.9, LD - 0.2, LW / 2 - 0.12, 0.1, 0, C.cream); box('paint', 0.04, 1.9, LD - 0.2, -LW / 2 + 0.12, 0.1, 0, C.cream);
      box('paint', LW - 0.24, 1.9, 0.04, 0, 0.1, LD / 2 - 0.12, C.cream);
      box('plain', 0.4, 0.42, 0.55, 0, 0, -0.3, C.white); box('plain', 0.42, 0.06, 0.5, 0, 0.42, -0.25, C.white);
      break;
    }
    case 'sink': {
      box('plain', 1.4, 0.06, 0.55, 0, 0.84, -LD / 2 + 0.38, C.white); box('paint', 1.4, 0.8, 0.5, 0, 0.04, -LD / 2 + 0.36, C.grey);
      box('glass', 1.2, 0.7, 0.03, 0, 1.25, -LD / 2 + 0.1, C.white); cyl('plain', 0.015, 0.25, 0, 0.9, -LD / 2 + 0.2, C.steel, 6);
      break;
    }
    case 'counter': {
      box('plain', 0.65, 0.05, W2, 0, 0.9, 0, C.steel, Math.PI / 2); box('paint', 0.6, 0.86, W2 - 0.04, 0, 0.04, -0.02, C.cream, Math.PI / 2);
      for (let k = 0; k < 4; k++) { box('plain', 0.2, 0.14, 0.2, (rnd() - 0.5) * 0.3, 0.95, -W2 / 2 + 0.4 + k * (W2 - 0.8) / 3, [C.steel, C.red, C.white][k % 3]); }
      break;
    }
    default: box('paint', W2, PROP_DEF[p.type] ? PROP_DEF[p.type].h : 1, D2, 0, 0, 0, C.grey);
  }
}
