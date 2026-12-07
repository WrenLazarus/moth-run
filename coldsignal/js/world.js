// COLD SIGNAL - level renderer. Turns map.js data into merged, chunked meshes (walls, floors, ceilings, doors, props,
// lamps, items) and runs the per-frame visual state: door swings, lamp light pool, power, item highlights.
import * as THREE from 'three';
import { CELL, W, H, SOLID, FLOOR, DOOR, PROP, RAMP, ZONES, floorAt, PROP_DEF, itemY as itemYOf } from './map.js';
import { los } from './sim.js';
import { buildProp, propTop } from './props.js';

const CH = 10; // chunk size in cells (frustum culling unit)
const DOOR_TOP = 2.2, BIG_TOP = 2.9, INSET = 0.3, OUT_WALL = 4.6;

// ------------------------------------------------------------------ geometry buckets
// A bucket is a growable triangle list for one material in one chunk. UVs are world-projected so texel density is even.
export class Bucket {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  // quad from 4 corners (counter-clockwise seen from the front), normal, per-corner colour factors
  quad(a, b, c, d, nrm, uv, col) {
    const o = this.count;
    for (const [k, v] of [a, b, c, d].entries()) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.u.push(uv[k][0], uv[k][1]); const cc = col[k] || col; this.c.push(cc[0], cc[1], cc[2]); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  // append a three.js geometry transformed by m; tint is an [r,g,b]; uvs projected from world position (box mapping)
  geo(g, m, tint, uvScale = 1, keepUV = false) {
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, o = this.count;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), nn = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(m); nn.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z);
      if (keepUV && uv) this.u.push(uv.getX(k), uv.getY(k));
      else { const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z); if (ay >= ax && ay >= az) this.u.push(v.x * uvScale, v.z * uvScale); else if (ax >= az) this.u.push(v.z * uvScale, v.y * uvScale); else this.u.push(v.x * uvScale, v.y * uvScale); }
      this.c.push(tint[0], tint[1], tint[2]);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(o + g.index.getX(k)); else for (let k = 0; k < pos.count; k++) this.i.push(o + k);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
export class Buckets {
  constructor() { this.map = new Map(); }
  get(mat, x, z) { const k = mat + '|' + Math.floor(x / (CH * CELL)) + ',' + Math.floor(z / (CH * CELL)); let b = this.map.get(k); if (!b) { b = new Bucket(); b.mat = mat; this.map.set(k, b); } return b; }
}

const hex = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

// ------------------------------------------------------------------ build
export function buildWorld(M, mats, Q) {
  const root = new THREE.Group(), B = new Buckets();
  const kind = (i, j) => M.kindAt(i, j), zn = (i, j) => (i < 0 || j < 0 || i >= W || j >= H) ? null : M.zone[M.idx(i, j)];
  const open = (i, j) => { const k = kind(i, j); return k === FLOOR || k === RAMP || k === PROP; };
  const isDoor = (i, j) => kind(i, j) === DOOR;
  const ceilH = z => z === 'yard' ? OUT_WALL : (ZONES[z] ? ZONES[z].ceil : 3);
  const fl = (x, z) => floorAt(M, x, z);
  const nearWall = (i, j) => { let n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!open(i + a, j + b) && !isDoor(i + a, j + b)) n++; return n; };
  const solidAt = (i, j) => !open(i, j) && !isDoor(i, j);
  const floorMat = z => 'f_' + (ZONES[z] ? ZONES[z].floor : 'tiles');
  const wallMat = z => 'w_' + (ZONES[z] ? ZONES[z].wall : 'plaster');
  const ceilMat = z => z === 'gen' || z === 'tunnel' ? 'c_concrete' : z === 'hangar' ? 'c_corrugated' : 'c_ceiling';
  const tintOf = z => { const t = hex(ZONES[z] ? ZONES[z].tint : 0xaaaaaa); return mul(t, 1 / Math.max(t[0], t[1], t[2]) * 0.92); };

  // ---- floors + ceilings for open cells (floor AO: corners next to walls are darker)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!open(i, j)) continue;
    const z = zn(i, j), x0 = i * CELL, z0 = j * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
    const cornerAO = (a, b) => { // a,b = -1/1 corner direction
      let s = 1; if (solidAt(i + a, j)) s -= 0.22; if (solidAt(i, j + b)) s -= 0.22; if (solidAt(i + a, j + b) && !solidAt(i + a, j) && !solidAt(i, j + b)) s -= 0.12; return s;
    };
    const t = z === 'yard' ? [1, 1, 1] : tintOf(z).map(v => Math.min(1, v * 0.4 + 0.62));
    const y00 = fl(x0 + .01, z0 + .01), y10 = fl(x1 - .01, z0 + .01), y11 = fl(x1 - .01, z1 - .01), y01 = fl(x0 + .01, z1 - .01);
    const fb = B.get(floorMat(z), x0, z0), s = 0.5;
    fb.quad([x0, y01, z1], [x1, y11, z1], [x1, y10, z0], [x0, y00, z0], [0, 1, 0], [[x0 * s, z1 * s], [x1 * s, z1 * s], [x1 * s, z0 * s], [x0 * s, z0 * s]],
      [mul(t, cornerAO(-1, 1)), mul(t, cornerAO(1, 1)), mul(t, cornerAO(1, -1)), mul(t, cornerAO(-1, -1))]);
    if (z !== 'yard') {
      const h = ceilH(z), cb = B.get(ceilMat(z), x0, z0), ct = mul(t, 0.8);
      cb.quad([x0, y00 + h, z0], [x1, y10 + h, z0], [x1, y11 + h, z1], [x0, y01 + h, z1], [0, -1, 0], [[x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]],
        [mul(ct, cornerAO(-1, -1)), mul(ct, cornerAO(1, -1)), mul(ct, cornerAO(1, 1)), mul(ct, cornerAO(-1, 1))]);
    }
  }

  // ---- walls. For each open cell edge: solid neighbour -> full wall; open neighbour with lower ceiling -> header strip.
  const wallQuad = (mat, ax, az, bx, bz, ya0, ya1, yb0, yb1, nx, nz, tint, aoTop = true) => {
    // a -> b along the wall, seen from the side the normal points to
    const b = B.get(mat, (ax + bx) / 2, (az + bz) / 2), s = 0.5, ua = (nx !== 0 ? az : ax) * s, ub = (nx !== 0 ? bz : bx) * s;
    const lo = mul(tint, 0.55), hi = mul(tint, aoTop ? 0.82 : 1), mid = tint;
    b.quad([ax, ya0, az], [bx, yb0, bz], [bx, yb1, bz], [ax, ya1, az], [nx, 0, nz], [[ua, ya0 * s], [ub, yb0 * s], [ub, yb1 * s], [ua, ya1 * s]], [lo, lo, hi, hi]);
    void mid;
  };
  const EDGES = [ // [di,dj, corner a (dx,dz), corner b, normal]
    [0, -1, [1, 0], [0, 0], [0, 1]], // north edge, wall faces south (+z)
    [0, 1, [0, 1], [1, 1], [0, -1]],
    [-1, 0, [0, 0], [0, 1], [1, 0]],
    [1, 0, [1, 1], [1, 0], [-1, 0]],
  ];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!open(i, j)) continue;
    const z = zn(i, j), out = z === 'yard', t = out ? [0.95, 0.95, 0.95] : tintOf(z);
    for (const [di, dj, ca, cb, n] of EDGES) {
      const ni = i + di, nj = j + dj; if (isDoor(ni, nj)) continue; // door cells draw their own faces
      const ax = (i + ca[0]) * CELL, az = (j + ca[1]) * CELL, bx = (i + cb[0]) * CELL, bz = (j + cb[1]) * CELL;
      const ins = 0.01, fa = fl(ax + n[0] * ins + (bx - ax) * 0.001, az + n[1] * ins + (bz - az) * 0.001), fb2 = fl(bx + n[0] * ins - (bx - ax) * 0.001, bz + n[1] * ins - (bz - az) * 0.001);
      const h = ceilH(z);
      if (solidAt(ni, nj)) {
        let mat = wallMat(z), tint = t;
        if (out) { // building exterior seen from the yard; map edge = snow bank
          const edge = ni < 0 || nj < 0 || ni >= W || nj >= H || (ni >= 58 || nj >= 25 || nj <= 12 && ni > 52);
          mat = edge ? 'w_snow' : 'w_corrugated'; tint = edge ? [1, 1, 1] : [0.55, 0.6, 0.62];
          wallQuad(mat, ax, az, bx, bz, fa - 0.3, fa + (edge ? 3.2 : h), fb2 - 0.3, fb2 + (edge ? 3.2 : h), n[0], n[1], tint, false);
          if (!edge) addTrim(B, ax, az, bx, bz, fa + h, n); // roof edge
          continue;
        }
        wallQuad(mat, ax, az, bx, bz, fa - 0.02, fa + h + 0.02, fb2 - 0.02, fb2 + h + 0.02, n[0], n[1], tint);
        // skirting board
        const sk = B.get('plain', (ax + bx) / 2, (az + bz) / 2), skc = z === 'gen' || z === 'tunnel' || z === 'hangar' ? [0.18, 0.18, 0.17] : [0.3, 0.32, 0.31];
        const ox = n[0] * 0.025, oz = n[1] * 0.025;
        sk.quad([ax + ox, fa, az + oz], [bx + ox, fb2, bz + oz], [bx + ox, fb2 + 0.12, bz + oz], [ax + ox, fa + 0.12, az + oz], [n[0], 0, n[1]], [[0, 0], [1, 0], [1, 1], [0, 1]], [skc, skc, skc, skc]);
      } else if (open(ni, nj)) {
        const z2 = zn(ni, nj); if (z2 === z) continue;
        const h2 = ceilH(z2), f2a = fl(ax - n[0] * ins, az - n[1] * ins), f2b = fl(bx - n[0] * ins, bz - n[1] * ins);
        if (fa + h > f2a + h2 + 0.01 && z !== 'yard') wallQuad(wallMat(z), ax, az, bx, bz, f2a + h2, fa + h, f2b + h2, fb2 + h, n[0], n[1], mul(t, 0.85), false);
      }
    }
  }

  // ---- doors: frame faces, lintel, leaf objects
  const doors = [];
  for (const d of M.doors) {
    const x0 = d.x * CELL, z0 = d.z * CELL, cx = x0 + CELL / 2, cz = z0 + CELL / 2, y = fl(cx, cz), z = zn(d.x, d.z) || 'corr';
    const top = d.big ? BIG_TOP : DOOR_TOP, alongX = d.axis === 'x'; // passage direction
    const t = tintOf(z), fm = 'w_paintmetal', frameCol = [0.32, 0.34, 0.35];
    // floor + low ceiling across the opening
    const fb = B.get(floorMat(z), cx, cz);
    fb.quad([x0, y, z0 + CELL], [x0 + CELL, y, z0 + CELL], [x0 + CELL, y, z0], [x0, y, z0], [0, 1, 0], [[0, 1], [1, 1], [1, 0], [0, 0]], [t, t, t, t]);
    const cb = B.get('plain', cx, cz), dc = [0.25, 0.26, 0.26];
    cb.quad([x0, y + top, z0], [x0 + CELL, y + top, z0], [x0 + CELL, y + top, z0 + CELL], [x0, y + top, z0 + CELL], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [dc, dc, dc, dc]);
    // inner jamb walls along the passage (inset)
    if (alongX) {
      wallQuad(fm, x0 + CELL, z0 + INSET, x0, z0 + INSET, y, y + top, y, y + top, 0, 1, frameCol, false);
      wallQuad(fm, x0, z0 + CELL - INSET, x0 + CELL, z0 + CELL - INSET, y, y + top, y, y + top, 0, -1, frameCol, false);
    } else {
      wallQuad(fm, x0 + INSET, z0, x0 + INSET, z0 + CELL, y, y + top, y, y + top, 1, 0, frameCol, false);
      wallQuad(fm, x0 + CELL - INSET, z0 + CELL, x0 + CELL - INSET, z0, y, y + top, y, y + top, -1, 0, frameCol, false);
    }
    // the two end faces: jamb strips + lintel up to each neighbour's ceiling
    const ends = alongX ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
    for (const [a, b] of ends) {
      const ni = d.x + a, nj = d.z + b, z2 = zn(ni, nj) || z, h2 = open(ni, nj) ? ceilH(z2) : top, out = z2 === 'yard';
      const mat = out ? 'w_corrugated' : wallMat(z2), tt = out ? [0.55, 0.6, 0.62] : tintOf(z2);
      const n = [a, b]; // face points out of the door cell, toward the neighbour
      if (alongX) {
        const fx = a < 0 ? x0 : x0 + CELL;
        const P = (zz) => [fx, zz];
        const seg = (za, zb, y0, y1) => { const [ax, az] = P(za), [bx, bz] = P(zb); if (a > 0) wallQuad(mat, ax, az, bx, bz, y0, y1, y0, y1, n[0], n[1], tt, false); else wallQuad(mat, bx, bz, ax, az, y0, y1, y0, y1, n[0], n[1], tt, false); };
        seg(z0 + CELL, z0 + CELL - INSET, y, y + top); seg(z0 + INSET, z0, y, y + top); seg(z0 + CELL, z0, y + top, y + h2);
      } else {
        const fz = b < 0 ? z0 : z0 + CELL;
        const seg = (xa, xb, y0, y1) => { if (b < 0) wallQuad(mat, xa, fz, xb, fz, y0, y1, y0, y1, 0, -1, tt, false); else wallQuad(mat, xb, fz, xa, fz, y0, y1, y0, y1, 0, 1, tt, false); };
        seg(x0, x0 + INSET, y, y + top); seg(x0 + CELL - INSET, x0 + CELL, y, y + top); seg(x0, x0 + CELL, y + top, y + h2);
      }
      // frame trim around the opening on this face
      const tb = B.get('paint', cx, cz), tc = [0.2, 0.22, 0.23], m4 = new THREE.Matrix4(), off = CELL / 2 + 0.03;
      const px = cx + a * off, pz = cz + b * off, rotY = alongX ? Math.PI / 2 : 0;
      for (const [sx, sy, ox, oy] of [[0.1, top, -(CELL / 2 - INSET), top / 2], [0.1, top, CELL / 2 - INSET, top / 2], [CELL - 2 * INSET + 0.2, 0.1, 0, top]]) {
        m4.makeRotationY(rotY).setPosition(px + (alongX ? 0 : ox), y + oy, pz + (alongX ? ox : 0)); tb.geo(new THREE.BoxGeometry(sx, sy, 0.06), m4, tc);
      }
    }
    doors.push(makeDoor(d, cx, cz, y, top, alongX, mats, M));
  }
  for (const o of doors) root.add(o.pivot);

  // ---- props
  for (const p of M.props) buildProp(B, p, M, Q);

  // ---- lamps: fixtures merged by state material
  const lampMat = l => l.outdoor ? 'lampOut' : l.emergency ? 'lampEm' : l.broken ? 'lampBroken' : 'lampOn';
  const lamps = M.lamps.map(l => {
    const x = (l.x + .5) * CELL, z = (l.z + .5) * CELL, zz = zn(l.x, l.z) || 'corr', f = fl(x, z);
    const y = l.outdoor ? f + 5.2 : f + ceilH(zz) - 0.06, m4 = new THREE.Matrix4(), b = B.get(lampMat(l), x, z), hb = B.get('plain', x, z), w = [1, 1, 1];
    if (l.outdoor) {
      hb.geo(new THREE.CylinderGeometry(0.08, 0.1, 5.3, 6), m4.makeTranslation(x, f + 2.65, z), [0.25, 0.25, 0.25]);
      hb.geo(new THREE.BoxGeometry(0.5, 0.25, 0.4), m4.makeTranslation(x, y + 0.12, z), [0.2, 0.2, 0.2]);
      b.geo(new THREE.BoxGeometry(0.42, 0.04, 0.32), m4.makeTranslation(x, y - 0.02, z), w);
    } else if (l.emergency) {
      hb.geo(new THREE.BoxGeometry(0.34, 0.12, 0.2), m4.makeTranslation(x, y - 0.06, z), [0.3, 0.3, 0.3]);
      b.geo(new THREE.SphereGeometry(0.09, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), m4.makeRotationX(Math.PI).setPosition(x, y - 0.12, z), w);
    } else {
      const along = zn(l.x - 1, l.z) === zz && zn(l.x + 1, l.z) === zz ? 0 : Math.PI / 2;
      hb.geo(new THREE.BoxGeometry(1.3, 0.08, 0.34), m4.makeRotationY(along).setPosition(x, y - 0.04, z), [0.55, 0.56, 0.55]);
      b.geo(new THREE.BoxGeometry(1.2, 0.02, 0.26), m4.makeRotationY(along).setPosition(x, y - 0.09, z), w);
    }
    const ly = l.outdoor ? y - 0.3 : y - 0.35;
    return { ...l, wx: x, wy: ly, wz: z, i: l.x, j: l.z, w: 0, slot: null };
  });

  // ---- vents: grilles on the floor/walls (monster shortcuts; you hear it in there)
  for (const v of M.vents) {
    const x = (v.x + .5) * CELL, z = (v.z + .5) * CELL, f = fl(x, z), m4 = new THREE.Matrix4(), b = B.get('paint', x, z);
    let wall = null; for (const [a, c] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (solidAt(v.x + a, v.z + c)) { wall = [a, c]; break; }
    const ox = wall ? wall[0] * (CELL / 2 - 0.03) : 0, oz = wall ? wall[1] * (CELL / 2 - 0.03) : 0, ry = wall ? (wall[0] ? Math.PI / 2 : 0) : 0;
    b.geo(new THREE.BoxGeometry(0.9, 0.55, 0.05), m4.makeRotationY(ry).setPosition(x + ox, f + 0.4, z + oz), [0.2, 0.21, 0.21]);
    for (let k = 0; k < 5; k++) b.geo(new THREE.BoxGeometry(0.8, 0.04, 0.07), m4.makeRotationY(ry).setPosition(x + ox * 0.985, f + 0.2 + k * 0.1, z + oz * 0.985), [0.45, 0.46, 0.45]);
  }

  // ---- helipad markings
  {
    const hx = (M.helipad.x + .5) * CELL, hz = (M.helipad.z + .5) * CELL, f = fl(hx, hz), m4 = new THREE.Matrix4(), b = B.get('plain', hx, hz), yl = [0.75, 0.6, 0.16];
    const ring = new THREE.RingGeometry(3.6, 3.9, 40); ring.rotateX(-Math.PI / 2); b.geo(ring, m4.makeTranslation(hx, f + 0.03, hz), yl);
    for (const [sx, sz, ox] of [[0.35, 2.6, -0.8], [0.35, 2.6, 0.8], [1.3, 0.35, 0]]) b.geo(new THREE.BoxGeometry(sx, 0.02, sz), m4.makeTranslation(hx + ox, f + 0.03, hz), yl);
  }

  // ---- finish buckets into meshes
  const meshes = [];
  for (const b of B.map.values()) {
    if (!b.count) continue; const mat = (mats.B && mats.B[b.mat]) || mats[b.mat]; if (!mat) { console.warn('no material', b.mat); continue; }
    const m = new THREE.Mesh(b.build(), mat); m.receiveShadow = true; m.castShadow = !/^f_|^c_|^lamp/.test(b.mat); m.matrixAutoUpdate = false; m.updateMatrix(); root.add(m); meshes.push(m);
  }

  // ---- items (individual meshes so they can disappear and glow when focused)
  const items = new Map();
  for (const it of M.items) { const o = makeItem({ ...it, y0: itemYOf(M, it) - (it.onProp ? 0.015 : 0.05) }, mats, M); root.add(o); items.set(it.id, o); }

  return { root, doors, lamps, items, meshes };
}

function addTrim(B, ax, az, bx, bz, y, n) {
  const b = B.get('w_snow', (ax + bx) / 2, (az + bz) / 2), c = [1, 1, 1], ox = n[0] * 0.25, oz = n[1] * 0.25;
  // snow lip on the roof edge
  b.quad([ax + ox, y + 0.25, az + oz], [bx + ox, y + 0.25, bz + oz], [bx, y + 0.25, bz], [ax, y + 0.25, az], [0, 1, 0], [[0, 0], [1, 0], [1, .2], [0, .2]], [c, c, c, c]);
  b.quad([ax + ox, y, az + oz], [bx + ox, y, bz + oz], [bx + ox, y + 0.25, bz + oz], [ax + ox, y + 0.25, az + oz], [n[0], 0, n[1]], [[0, 0], [1, 0], [1, .12], [0, .12]], [c, c, c, c]);
}

// ------------------------------------------------------------------ doors
function makeDoor(d, cx, cz, y, top, alongX, mats, M) {
  const pivot = new THREE.Group(), leafW = CELL - 2 * INSET, leafH = top - 0.02;
  pivot.position.set(cx, y, cz);
  const holder = new THREE.Group(); pivot.add(holder);
  const leaf = new THREE.Group(); holder.add(leaf);
  const col = d.lock === 'key' ? 0x6b2a22 : d.lock === 'power' ? 0x2c4a63 : d.big ? 0x59605f : d.lock === 'sealed' ? 0x5f6b72 : d.label.includes('dorm') ? 0x7b7466 : 0x65706e;
  const paint = mats.doorPaint(col);
  if (d.big) { // roll-up: horizontal slats
    for (let k = 0; k < 9; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH / 9 - 0.02, 0.06), paint); s.position.set(0, (k + 0.5) * leafH / 9, 0); s.castShadow = s.receiveShadow = true; leaf.add(s); }
  } else {
    // slab hinged at x = -leafW/2 (holder origin is the hinge)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.07), paint); slab.position.set(leafW / 2, leafH / 2, 0); slab.castShadow = slab.receiveShadow = true; leaf.add(slab);
    const dark = mats.plainDark;
    const kick = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.1, 0.25, 0.08), mats.steel); kick.position.set(leafW / 2, 0.15, 0); leaf.add(kick);
    if (d.lock !== 'sealed' && !d.label.includes('cold')) { const win = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.075), mats.glass); win.position.set(leafW / 2 + 0.2, 1.45, 0); leaf.add(win); }
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.05), mats.steel); h.position.set(leafW - 0.18, 1.0, s * 0.07); leaf.add(h); }
    if (d.lock === 'key') for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.04), dark); r.position.set(leafW / 2 + 0.16, 1.2, s * (CELL / 2 + 0.05)); pivot.add(r); const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), mats.ledRed); led.position.set(leafW / 2 + 0.16, 1.25, s * (CELL / 2 + 0.075)); pivot.add(led); (pivot.userData.leds = pivot.userData.leds || []).push(led); }
    if (d.lock === 'sealed') { const ice = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.12), mats.ice); ice.position.set(leafW / 2, leafH / 2, 0); leaf.add(ice); }
    if (d.label.includes('cold')) { const sign = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.08), mats.signBlue); sign.position.set(leafW / 2, 1.6, 0); leaf.add(sign); }
    holder.position.x = -leafW / 2; // hinge on one jamb
  }
  if (d.big) leaf.position.x = 0;
  // passage along x: the leaf plane lies along z
  pivot.rotation.y = alongX ? Math.PI / 2 : 0;
  pivot.traverse(o => { o.matrixAutoUpdate = true; });
  return { d, pivot, holder, leaf, big: d.big, top, swing: 1, last: d.open ? 1 : 0, broken: false, alongX, shake: 0 };
}

// ------------------------------------------------------------------ items
function makeItem(it, mats, M) {
  const g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  const r = ((it.x * 7 + it.z * 13) % 10) / 10 * Math.PI * 2;
  switch (it.type) {
    case 'flashlight': add(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 10), mats.itemDark, 0, 0.03, 0, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.045, 0.034, 0.07, 12), mats.itemDark, 0.13, 0.04, 0, 0, 0, Math.PI / 2); add(new THREE.CircleGeometry(0.04, 12), mats.lens, 0.166, 0.04, 0, 0, Math.PI / 2, 0); break;
    case 'fuse': add(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 10), mats.ceramic, 0, 0.025, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.028, 0.028, 0.025, 10), mats.brass, s * 0.065, 0.025, 0, 0, 0, Math.PI / 2); break;
    case 'keycard': add(new THREE.BoxGeometry(0.085, 0.004, 0.054), mats.keycard, 0, 0.004, 0); break;
    case 'fuel': add(new THREE.BoxGeometry(0.34, 0.45, 0.17), mats.jerry, 0, 0.225, 0); add(new THREE.BoxGeometry(0.2, 0.04, 0.05), mats.jerry, 0, 0.47, 0); add(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), mats.itemDark, 0.12, 0.47, 0, 0, 0, -0.5); break;
    case 'radiopart': add(new THREE.BoxGeometry(0.22, 0.07, 0.16), mats.steel, 0, 0.035, 0); add(new THREE.BoxGeometry(0.2, 0.01, 0.14), mats.pcb, 0, 0.075, 0); add(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 5), mats.itemDark, 0.09, 0.12, -0.05); break;
    case 'battery': add(new THREE.CylinderGeometry(0.017, 0.017, 0.065, 10), mats.battery, 0, 0.033, 0); add(new THREE.CylinderGeometry(0.006, 0.006, 0.01, 6), mats.steel, 0, 0.07, 0); add(new THREE.CylinderGeometry(0.017, 0.017, 0.065, 10), mats.battery, 0.04, 0.017, 0.01, Math.PI / 2, 0.4, 0); break;
    case 'note': { const pg = add(new THREE.PlaneGeometry(0.21, 0.29), mats.paper, 0, 0.006, 0, -Math.PI / 2, 0, 0); pg.castShadow = false; pg.receiveShadow = true; const pg2 = add(new THREE.PlaneGeometry(0.21, 0.29), mats.paper, 0.03, 0.009, 0.02, -Math.PI / 2, 0, 0.25); pg2.castShadow = false; break; }
  }
  // offset items on wall shelves etc. toward the open side so they are not inside the furniture back
  g.position.set((it.x + .5) * CELL, it.y0, (it.z + .5) * CELL); g.rotation.y = r;
  const p = it.onProp ? M.props.find(q => it.x >= q.x && it.x < q.x + q.w && it.z >= q.z && it.z < q.z + q.d) : null;
  if (p && p.type === 'radio') { const f = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[p.face]; g.position.x += f[0] * 0.35; g.position.z += f[1] * 0.35; g.position.y = floorAt(M, g.position.x, g.position.z) + 0.785; }
  return g;
}

// ------------------------------------------------------------------ light pool: a few real point lights follow the nearest visible lamps
export class LightPool {
  constructor(scene, n, G) {
    this.G = G; this.slots = [];
    for (let k = 0; k < n; k++) { const l = new THREE.PointLight(0xfff1dc, 0, 9, 2); l.castShadow = false; scene.add(l); this.slots.push({ l, lamp: null, k: 0 }); }
    this.t = 0;
  }
  update(world, cam, power, dt, flick) {
    const G = this.G, cx = cam.position.x, cz = cam.position.z, ci = Math.floor(cx / CELL), cj = Math.floor(cz / CELL);
    this.t -= dt;
    if (this.t <= 0) { // re-rank lamps a few times per second
      this.t = 0.2;
      const cand = [];
      for (const L of world.lamps) {
        const lit = L.outdoor ? power : L.emergency ? true : power;
        if (!lit) continue;
        const d = Math.hypot(L.wx - cx, L.wz - cz); if (d > 16) continue;
        if (Math.abs(L.wy - cam.position.y) > 6) continue;
        if (!los(G, cx, cz, L.wx, L.wz, false)) continue;
        cand.push([d, L]);
      }
      cand.sort((a, b) => a[0] - b[0]); this.want = new Set(cand.slice(0, this.slots.length).map(c => c[1]));
    }
    const want = this.want || new Set(), used = new Set(this.slots.map(s => s.lamp));
    for (const s of this.slots) {
      if (s.lamp && !want.has(s.lamp)) { s.k = Math.max(0, s.k - dt * 5); if (s.k === 0) s.lamp = null; }
      if (!s.lamp) { for (const L of want) if (!used.has(L)) { s.lamp = L; used.add(L); s.k = 0; s.l.position.set(L.wx, L.wy, L.wz); break; } }
      else if (want.has(s.lamp)) s.k = Math.min(1, s.k + dt * 4);
      const L = s.lamp;
      if (!L) { s.l.intensity = 0; continue; }
      let I = L.outdoor ? 26 : L.emergency ? 4.2 : 6.5, col = L.outdoor ? 0xffc685 : L.emergency ? 0xff3322 : 0xfff1dc;
      if (L.emergency && power) I = 1.2;
      if (L.broken) I *= flick.broken;
      if (!L.outdoor && !L.emergency) I *= flick.all;
      s.l.color.setHex(col); s.l.distance = L.outdoor ? 20 : L.emergency ? 9 : 9.5;
      s.l.intensity = I * s.k;
    }
  }
}
