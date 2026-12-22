// Static geometry, colliders and lights. No DOM use: tools/bake.mjs also imports this in Node.
import * as THREE from './vendor/three.module.min.js';

export const POOL = { x0: -6, x1: 6, z0: 5, z1: 12.5 };
export const WL = -0.15;                    // water level
export const DEEP = -2.4, SB = -0.18382, SA = -2.03235; // floor: max(DEEP, SA + SB*x)
export const SUN = new THREE.Vector3(-0.5, 0.55, 0.8).normalize();
export const SUN_E = [10.5, 7.7, 5.0];
export const BAKE_RANGE = 16;
export const STEPS = [[-6, -5.55, -0.38], [-5.55, -5.1, -0.66], [-5.1, -4.65, -0.93]];

export function inPool(x, z, m = 0) {
  return x > POOL.x0 + m && x < POOL.x1 - m && z > POOL.z0 + m && z < POOL.z1 - m;
}
export function poolFloor(x) {
  for (const s of STEPS) if (x < s[1]) return s[2];
  return Math.max(DEEP, SA + SB * x);
}
export function sky(x, y, z) { // radiance, must resemble the dome shader
  const h = Math.max(y, 0), s = Math.max(x * SUN.x + y * SUN.y + z * SUN.z, 0);
  const k = Math.pow(1 - h, 3), g = Math.pow(s, 6) * 0.9;
  const c = [0.2 + 0.72 * k, 0.4 + 0.38 * k, 0.72 - 0.05 * k];
  if (y < 0) return [0.14, 0.24, 0.3];
  return [c[0] + g, c[1] + g * 0.68, c[2] + g * 0.4];
}

export const ALBEDO = {
  stucco: [.82, .76, .68], plaster: [.8, .74, .66], parquet: [.42, .26, .15], checker: [.5, .5, .42],
  deck: [.62, .54, .44], coping: [.75, .7, .62], grass: [.13, .22, .06], hedge: [.08, .15, .05],
  wood: [.36, .21, .11], cloth: [.8, .8, .8], paint: [.8, .8, .8], metal: [.6, .6, .6],
  leaf: [.12, .22, .07], glow: [1, .7, .4], far: [.12, .18, .07],
};

class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  toBuffer() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}

export class Builder {
  constructor() { this.g = {}; this.col = []; this.occ = []; this.M = new THREE.Matrix4(); this._v = new THREE.Vector3(); }
  geo(m) { return this.g[m] || (this.g[m] = new Geo()); }
  at(x, y, z, ry = 0, rx = 0, rz = 0) { this.M.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z); return this; }
  reset() { this.M.identity(); return this; }
  // options: c tint, r bevel, cell tessellation, col collide, occ occlude light, rot swap uv
  box(mat, xa, ya, za, xb, yb, zb, o = {}) {
    const lo = [Math.min(xa, xb), Math.min(ya, yb), Math.min(za, zb)], hi = [Math.max(xa, xb), Math.max(ya, yb), Math.max(za, zb)];
    const G = this.geo(mat), tint = o.c || [1, 1, 1], cell = o.cell || 0.5;
    const r = Math.min(o.r || 0, 0.49 * Math.min(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
    const lines = [0, 1, 2].map(a => {
      const L = [], s = lo[a] + r, e = hi[a] - r, n = Math.max(1, Math.round((e - s) / cell));
      if (r) L.push(lo[a], lo[a] + r * 0.45);
      for (let i = 0; i <= n; i++) L.push(s + (e - s) * i / n);
      if (r) L.push(hi[a] - r * 0.45, hi[a]);
      return L;
    });
    const v = this._v, nv = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(this.M);
    for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
      const U = (a + 1) % 3, V = (a + 2) % 3, base = G.count, nu = lines[U].length, nvv = lines[V].length;
      for (const y of lines[V]) for (const x of lines[U]) {
        const q = [0, 0, 0]; q[a] = s ? hi[a] : lo[a]; q[U] = x; q[V] = y;
        const nn = [0, 0, 0]; nn[a] = s ? 1 : -1;
        if (r) {
          const c = q.map((t, k) => Math.min(Math.max(t, lo[k] + r), hi[k] - r));
          const d = q.map((t, k) => t - c[k]), l = Math.hypot(...d);
          for (let k = 0; k < 3; k++) { nn[k] = d[k] / l; q[k] = c[k] + nn[k] * r; }
        }
        let uv = a === 0 ? [q[2], q[1]] : a === 1 ? [q[0], q[2]] : [q[0], q[1]];
        if (mat === 'wood' && a !== 0 && o.rot === undefined && hi[a === 1 ? 2 : 1] - lo[a === 1 ? 2 : 1] > hi[0] - lo[0]) uv = [uv[1], uv[0]];
        if (o.rot) uv = [uv[1], uv[0]];
        v.set(...q).applyMatrix4(this.M); nv.set(...nn).applyMatrix3(nm).normalize();
        G.p.push(v.x, v.y, v.z); G.n.push(nv.x, nv.y, nv.z); G.u.push(...uv); G.c.push(...tint);
      }
      for (let j = 0; j < nvv - 1; j++) for (let i = 0; i < nu - 1; i++) {
        const A = base + j * nu + i, B = A + 1, C = A + nu, D = C + 1;
        if (s) G.i.push(A, B, D, A, D, C); else G.i.push(A, D, B, A, C, D);
      }
    }
    const bb = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)).applyMatrix4(this.M);
    const b = [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z];
    if (o.col !== false) this.col.push(b);
    if (o.occ !== false) this.occ.push({ b, a: (ALBEDO[mat] || [.5, .5, .5]).map((t, k) => t * tint[k]) });
    return this;
  }
  // any three geometry; tint is a colour or fn(vertexIndex, pos)
  add(mat, geom, m, tint = [1, 1, 1]) {
    const G = this.geo(mat), base = G.count, v = this._v;
    const full = this.M.clone(); if (m) full.multiply(m);
    const nm = new THREE.Matrix3().getNormalMatrix(full), P = geom.attributes.position, N = geom.attributes.normal, T = geom.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const c = typeof tint === 'function' ? tint(i, v) : tint;
      v.applyMatrix4(full); G.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); G.n.push(v.x, v.y, v.z);
      G.u.push(T ? T.getX(i) : 0, T ? T.getY(i) : 0); G.c.push(...c);
    }
    if (geom.index) for (let i = 0; i < geom.index.count; i++) G.i.push(base + geom.index.getX(i));
    else for (let i = 0; i < P.count; i++) G.i.push(base + i);
    return this;
  }
  cyl(mat, x, y, z, r0, r1, h, c, seg = 14) { // r0 bottom, r1 top
    return this.add(mat, new THREE.CylinderGeometry(r1, r0, h, seg, Math.max(1, Math.round(h / 0.6))), new THREE.Matrix4().makeTranslation(x, y + h / 2, z), c);
  }
  ball(mat, x, y, z, r, c, sy = 1) {
    return this.add(mat, new THREE.SphereGeometry(r, 14, 10), new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z), c);
  }
  tube(mat, pts, r, c, seg = 24) {
    return this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 7), null, c);
  }
  tri(mat, a, b, c, n, tint) {
    const G = this.geo(mat), k = G.count, v = this._v;
    for (const q of [a, b, c]) { v.set(...q).applyMatrix4(this.M); G.p.push(v.x, v.y, v.z); G.n.push(...n); G.u.push(q[0], q[1]); G.c.push(...tint); }
    G.i.push(k, k + 1, k + 2);
  }
  // wall slab with rectangular openings. axis 'x': runs along x between a0..a1, thickness t0..t1 in z
  wall(mat, axis, a0, a1, t0, t1, y0, y1, holes, o) {
    const put = (p, q, yy0, yy1) => { if (q - p > 1e-3 && yy1 - yy0 > 1e-3) axis === 'x' ? this.box(mat, p, yy0, t0, q, yy1, t1, o) : this.box(mat, t0, yy0, p, t1, yy1, q, o); };
    let c = a0;
    for (const h of [...holes].sort((m, n) => m[0] - n[0])) { put(c, h[0], y0, y1); put(h[0], h[1], y0, h[2]); put(h[0], h[1], h[3], y1); c = h[1]; }
    put(c, a1, y0, y1);
  }
}

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

function palm(B, R, x, z, h, lean) {
  const top = [x + Math.cos(lean) * h * .16, h, z + Math.sin(lean) * h * .16];
  const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, -.1, z), new THREE.Vector3(x + Math.cos(lean) * .1, h * .55, z + Math.sin(lean) * .1), new THREE.Vector3(...top));
  const g = new THREE.TubeGeometry(c, 26, 1, 9), P = g.attributes.position, q = new THREE.Vector3();
  for (let i = 0; i <= 26; i++) { // taper, with ringed bark
    c.getPointAt(i / 26, q); const r = (.19 - .08 * i / 26) * (i % 2 ? 1.08 : .95) + (i === 0 ? .08 : 0);
    for (let j = 0; j <= 9; j++) { const k = i * 10 + j; P.setXYZ(k, q.x + (P.getX(k) - q.x) * r, q.y + (P.getY(k) - q.y) * r, q.z + (P.getZ(k) - q.z) * r); }
  }
  B.add('wood', g, null, [.95, .92, .85]);
  B.col.push([x - .2, 0, z - .2, x + .2, h, z + .2]); B.occ.push({ b: [x - .12, 0, z - .12, x + .12, h, z + .12], a: [.3, .22, .15] });
  const N = 17;
  for (let f = 0; f < N; f++) {
    const az = f / N * 6.283 * 2.39 + R() * .3, up = .95 - 1.25 * (f / N) + R() * .15, L = 2.1 + R() * .5, dx = Math.cos(az), dz = Math.sin(az);
    const at = t => [top[0] + dx * L * t * (1 - .12 * t), top[1] + up * L * t * .75 - 1.35 * t * t, top[2] + dz * L * t * (1 - .12 * t)];
    const shade = .75 + R() * .5, tint = [shade * (1.05 + .3 * f / N), shade, shade * .8];
    for (let s = 1; s < 21; s++) {
      const t = s / 21, a = at(t), b = at(t + .035), w = .62 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .9 + .1)), .7);
      for (const sd of [-1, 1]) {
        const tip = [a[0] - dz * sd * w + dx * .3, a[1] - .22 * w - .05, a[2] + dx * sd * w + dz * .3];
        const n = new THREE.Vector3(dz * sd * .3, 1, -dx * sd * .3).normalize();
        B.tri('leaf', a, b, tip, [n.x, n.y, n.z], tint);
      }
    }
  }
}
function blades(B, R, x, y, z, n, len, tint) { // agave-like pot plant
  for (let i = 0; i < n; i++) {
    const az = i * 2.4 + R() * .4, el = .35 + 1.05 * i / n, w = .05 + .02 * R(), dx = Math.cos(az), dz = Math.sin(az), L = len * (.8 + .4 * R());
    let p = [x, y, z], pw = w * .7;
    for (let k = 1; k <= 4; k++) {
      const t = k / 4, h = L * t, q = [x + dx * Math.cos(el) * h, y + Math.sin(el) * h - .35 * L * t * t * Math.cos(el), z + dz * Math.cos(el) * h], qw = w * (k === 4 ? .02 : 1.1 - t * .6);
      const nn = [dx * -.4, .9, dz * -.4], s = .7 + .5 * R() * .4 + .2 * t, c = tint.map(v => v * s);
      const A = [p[0] - dz * pw, p[1], p[2] + dx * pw], Bb = [p[0] + dz * pw, p[1], p[2] - dx * pw], C = [q[0] - dz * qw, q[1], q[2] + dx * qw], D = [q[0] + dz * qw, q[1], q[2] - dx * qw];
      B.tri('leaf', A, Bb, D, nn, c); B.tri('leaf', A, D, C, nn, c);
      p = q; pw = qw;
    }
  }
}
function pot(B, R, x, z, s, tint, leafTint) {
  B.cyl('paint', x, 0, z, .17 * s, .25 * s, .42 * s, tint, 20); B.cyl('paint', x, .4 * s, z, .27 * s, .27 * s, .05 * s, tint, 20);
  B.cyl('wood', x, .42 * s, z, .23 * s, .23 * s, .035 * s, [.3, .3, .3], 14);
  B.col.push([x - .24 * s, 0, z - .24 * s, x + .24 * s, .9, z + .24 * s]); B.occ.push({ b: [x - .2 * s, 0, z - .2 * s, x + .2 * s, .44 * s, z + .2 * s], a: tint });
  blades(B, R, x, .44 * s, z, 20, .75 * s, leafTint);
}
function curtain(B, x0, x1, z, h, c) {
  const g = new THREE.PlaneGeometry(Math.abs(x1 - x0), h, 40, 6), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 34) * .035 + Math.sin(P.getX(i) * 13) * .02);
  g.computeVertexNormals();
  B.add('cloth', g, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, h / 2 + .06, z), c);
}
function lamp(B, L, x, y, z, I) { L.push({ p: [x, y, z], I: [I * 1.25, I * .93, I * .62] }); }

function bedroom(B, L, R, cx, s, accent) {
  const X = v => cx + s * v, bx = (m, x0, y0, z0, x1, y1, z1, o) => B.box(m, X(x0), y0, z0, X(x1), y1, z1, o);
  // rug, bed
  bx('cloth', -2.0, .0, -5.3, 1.9, .03, -2.9, { c: accent.map(v => v * .8 + .1), cell: .25, col: false, r: .014 });
  bx('wood', -1.15, .06, -6.72, 1.15, .32, -4.55, { r: .03 });
  bx('wood', -1.5, .1, -6.8, 1.5, 1.25, -6.72, { r: .03, c: [.9, .9, .9] });
  bx('cloth', -1.08, .3, -6.7, 1.08, .56, -4.6, { r: .09, c: [.93, .9, .85], cell: .25 });
  bx('cloth', -1.13, .4, -5.95, 1.13, .62, -4.55, { r: .09, c: accent, cell: .25 });
  bx('cloth', -1.14, .43, -6.12, 1.14, .64, -5.82, { r: .08, c: [.95, .92, .87], cell: .25 });
  for (const p of [-.55, .55]) { B.at(X(p), .66, -6.42, 0, -.5); B.box('cloth', -.42, -.1, -.24, .42, .1, .24, { r: .1, c: [.96, .93, .88], cell: .15, col: false, occ: false }); B.reset(); }
  for (const p of [-1.55, 1.55]) {
    bx('wood', p - .27, 0, -6.72, p + .27, .5, -6.3, { r: .02 }); bx('metal', p - .06, .3, -6.3, p + .06, .32, -6.28, { col: false, occ: false, c: [1, .8, .5] });
    B.cyl('paint', X(p), .5, -6.5, .09, .05, .2, [.5, .6, .55]); B.cyl('glow', X(p), .72, -6.5, .15, .1, .2, [1, .74, .45]);
    lamp(B, L, X(p), .95, -6.45, 1.3);
  }
  // picture
  bx('wood', -.75, 1.55, -6.8, .75, 2.4, -6.75, { r: .015, col: false }); bx('paint', -.69, 1.61, -6.75, .69, 2.34, -6.74, { c: [.9, .86, .76], col: false, occ: false });
  bx('paint', -.69, 1.61, -6.74, .69, 1.85, -6.735, { c: [.1, .36, .4], col: false, occ: false }); bx('paint', -.69, 1.85, -6.74, .69, 1.93, -6.735, { c: [.85, .5, .26], col: false, occ: false });
  B.add('paint', new THREE.CircleGeometry(.14, 24), new THREE.Matrix4().makeTranslation(X(.3), 2.06, -6.734), [.9, .3, .12]);
  // desk, chair, mirror at outer wall
  bx('wood', -3.28, .72, -4.1, -2.65, .77, -2.5, { r: .015 });
  for (const z of [-4.05, -2.6]) for (const x of [-3.22, -2.75]) bx('wood', x, 0, z, x + .05, .73, z + .05, { col: false });
  bx('wood', -2.75, .42, -3.55, -2.25, .47, -3.05, { r: .02 }); bx('cloth', -2.74, .46, -3.54, -2.26, .52, -3.06, { r: .03, c: accent, col: false });
  bx('wood', -2.3, .47, -3.55, -2.25, .95, -3.05, { r: .02, col: false });
  for (const z of [-3.52, -3.12]) for (const x of [-2.72, -2.32]) bx('wood', x, 0, z, x + .04, .43, z + .04, { col: false });
  B.cyl('paint', X(-3.0), .77, -3.9, .07, .05, .22, [.16, .4, .42]); blades(B, R, X(-3.0), .97, -3.9, 9, .32, [.7, 1, .7]);
  bx('paint', -3.05, .77, -3.3, -2.8, .79, -2.95, { c: [.75, .3, .2], col: false, occ: false });
  // wardrobe
  bx('wood', -3.28, 0, -6.7, -2.65, 2.15, -5.4, { r: .02, c: [.95, .95, .95] }); bx('metal', -2.64, .95, -6.09, -2.61, 1.2, -6.07, { col: false, occ: false }); bx('metal', -2.64, .95, -6.03, -2.61, 1.2, -6.01, { col: false, occ: false });
  // ceiling light
  B.cyl('paint', cx, 2.8, -3, .1, .1, .1, [.8, .7, .5]); B.ball('glow', cx, 2.72, -3, .17, [1, .76, .5], .55); lamp(B, L, cx, 2.4, -3, 3.2);
}

export function buildWorld() {
  const B = new Builder(), L = [], R = rng(7), H = 2.9;
  const fine = { cell: .32 };
  // ---- floors
  B.box('parquet', -10.8, -.2, -6.8, -4, 0, -.2, fine); B.box('parquet', 4, -.2, -6.8, 10.8, 0, -.2, fine);
  B.box('checker', -4, -.2, -6.8, 4, 0, -.2, fine);
  B.box('coping', -11, -.2, -.2, 11, 0.01, 0.02, { cell: .4 });
  // ---- outer walls (stucco outside, plaster inside)
  const front = [[-10, -7.6, .55, 2.35], [-6.7, -5.7, 0, 2.3], [-3.5, -1.5, .35, 2.35], [-1.05, 1.05, 0, 2.35], [1.5, 3.5, .35, 2.35], [5.7, 6.7, 0, 2.3], [7.6, 10, .55, 2.35]];
  B.wall('stucco', 'x', -11, 11, -.1, 0, 0, H, front, { cell: .4 }); B.wall('plaster', 'x', -10.8, 10.8, -.2, -.1, 0, H, front, fine);
  B.box('stucco', -11, 0, -7, 11, 6.2, -6.9); B.box('plaster', -10.8, 0, -6.9, 10.8, H, -6.8, fine);
  for (const s of [-1, 1]) { B.box('stucco', s * 11, 0, -6.9, s * 10.9, 6.2, -.1); B.box('plaster', s * 10.9, 0, -6.8, s * 10.8, H, -.2, fine); }
  B.box('plaster', -10.9, H, -6.9, 10.9, H + .25, -.1, { cell: .4 }); // ceiling
  const inner = [[-4.5, -3.5, 0, 2.12]];
  for (const s of [-1, 1]) B.wall('plaster', 'z', -6.8, -.2, s * 4.06, s * 3.94, 0, H, inner, fine);
  // trims: door casings, skirting
  for (const s of [-1, 1]) { const o = { col: false, occ: false, c: [.9, .85, .8] };
    B.box('wood', s * 4.09, 0, -4.57, s * 3.91, 2.12, -4.49, o); B.box('wood', s * 4.09, 0, -3.51, s * 3.91, 2.12, -3.43, o); B.box('wood', s * 4.09, 2.11, -4.57, s * 3.91, 2.19, -3.43, o); }
  const sk = { col: false, occ: false, c: [.95, .9, .82] };
  for (const [a, b] of [[-10.8, -4.06], [-3.94, 3.94], [4.06, 10.8]]) B.box('paint', a, 0, -6.8, b, .1, -6.78, sk);
  // window/door frames
  const frame = (x0, x1, y0, y1, mid) => { const o = { col: false, occ: false, c: [.75, .72, .7] }, z0 = -.13, z1 = -.05;
    B.box('wood', x0, y0, z0, x0 + .06, y1, z1, o); B.box('wood', x1 - .06, y0, z0, x1, y1, z1, o); B.box('wood', x0, y1 - .06, z0, x1, y1, z1, o); if (y0 > .1) { B.box('wood', x0, y0, z0, x1, y0 + .06, z1, o); B.box('coping', x0 - .08, y0 - .06, -.24, x1 + .08, y0, .06, { col: false }); }
    if (mid) B.box('wood', (x0 + x1) / 2 - .03, y0, z0, (x0 + x1) / 2 + .03, y1, z1, o); };
  for (const f of front) if (f[2] > 0) frame(...f, true);
  const windows = front.filter(f => f[2] > 0);
  for (const w of windows) B.col.push([w[0], w[2], -.12, w[1], w[3], -.06]);
  // ---- upper storey, balcony, roof
  const up = [-9, -5.4, -1.8, 1.8, 5.4, 9];
  B.wall('stucco', 'x', -11, 11, -.1, 0, H, 6.2, up.map(x => [x - .75, x + .75, 3.15, 5.35]));
  for (const x of up) {
    B.box('glow', x - .75, 3.15, -.2, x + .75, 5.35, -.17, { c: [.3, .19, .1], col: false });
    const o = { col: false, occ: false, c: [.75, .72, .7] };
    for (const q of [-.75, -.03, .69]) B.box('wood', x + q, 3.15, -.13, x + q + .06, 5.35, -.05, o);
    B.box('wood', x - .75, 5.29, -.13, x + .75, 5.35, -.05, o); B.box('wood', x - .75, 3.15, -.13, x + .75, 3.25, -.05, o);
    for (const s of [-1, 1]) for (let k = 0; k < 1; k++) B.box('paint', x + s * .8, 3.2, .0, x + s * 1.2, 5.35, .045, { c: [.12, .33, .33], col: false, r: .01 }); // shutters
    for (const s of [-1, 1]) for (let k = 0; k < 17; k++) B.box('paint', x + s * .84, 3.3 + k * .118, .045, x + s * 1.16, 3.36 + k * .118, .06, { c: [.16, .4, .4], col: false, occ: false, cell: 2 });
  }
  B.box('stucco', -11.1, 2.93, 0, 11.1, 3.13, 2.0, { cell: .4 }); B.box('coping', -11.15, 3.13, 0, 11.15, 3.18, 2.05, { col: false });
  for (const x of [-10.95, -7.3, -2.8, 2.8, 7.3, 10.95]) { // wide middle bay: keeps the lobby doors clear
    B.box('stucco', x - .14, .12, 1.62, x + .14, 2.93, 1.9, { r: .03, cell: .4 }); B.box('coping', x - .2, 0, 1.56, x + .2, .14, 1.96, { r: .02 }); B.box('coping', x - .19, 2.8, 1.57, x + .19, 2.94, 1.95, { r: .02, col: false }); }
  const rail = { col: false, occ: false, c: [.16, .16, .17], cell: 1 };
  B.box('metal', -11, 4.08, 1.86, 11, 4.13, 1.94, rail); B.box('metal', -11, 3.28, 1.88, 11, 3.31, 1.92, rail);
  for (let x = -10.95; x < 11; x += .145) B.box('metal', x, 3.18, 1.89, x + .018, 4.1, 1.908, { ...rail, cell: 3 });
  for (const s of [-1, 1]) { B.box('metal', s * 11, 4.08, 0, s * 10.94, 4.13, 1.9, rail); for (let z = .1; z < 1.9; z += .145) B.box('metal', s * 10.98, 3.18, z, s * 10.96, 4.1, z + .018, { ...rail, cell: 3 }); }
  B.box('stucco', -11.2, 6.2, -7.2, 11.2, 6.65, .2); B.box('coping', -11.3, 6.65, -7.3, 11.3, 6.75, .3, { r: .03 });
  // facade sconces
  for (const x of [-7.2, -5.1, -1.28, 1.28, 5.1, 7.2]) { B.box('metal', x - .05, 1.85, 0, x + .05, 2.15, .05, { c: [.3, .25, .2], col: false, occ: false }); B.ball('glow', x, 2.02, .12, .085, [1, .72, .42]); lamp(B, L, x, 2.02, .22, .9); }
  // ---- rooms
  bedroom(B, L, R, -7.4, 1, [.16, .42, .43]); bedroom(B, L, R, 7.4, -1, [.72, .3, .18]);
  for (const s of [-1, 1]) { curtain(B, s * 10.45, s * 9.75, -.33, 2.55, [.9, .84, .74]); curtain(B, s * 7.8, s * 7.15, -.33, 2.55, [.9, .84, .74]); B.box('metal', s * 10.6, 2.6, -.35, s * 7.0, 2.63, -.32, { col: false, occ: false, c: [.8, .6, .35] }); }
  // ---- lobby
  B.box('wood', -1.7, 0, -5.3, 1.7, 1.02, -4.75, { r: .02, cell: .3 }); B.box('coping', -1.8, 1.02, -5.4, 1.8, 1.08, -4.65, { r: .02 });
  for (let x = -1.6; x < 1.6; x += .16) B.box('wood', x, .1, -4.75, x + .09, .95, -4.72, { c: [1.2, 1.15, 1.1], col: false, occ: false });
  B.box('wood', -1.5, 1.25, -6.8, 1.5, 2.4, -6.66, { r: .015 }); // key rack
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const x = -1.26 + i * .36, y = 1.42 + j * .32; B.box('paint', x - .14, y - .1, -6.66, x + .14, y + .17, -6.655, { c: [.16, .1, .06], col: false, occ: false }); if ((i * 3 + j * 5) % 4) { B.box('metal', x - .012, y - .02, -6.65, x + .012, y + .1, -6.64, { c: [1, .75, .35], col: false, occ: false }); B.box('cloth', x - .025, y - .08, -6.65, x + .025, y - .02, -6.63, { c: [.7, .16, .1], col: false, occ: false }); } }
  B.cyl('metal', 1.05, 1.08, -4.95, .085, .08, .012, [.3, .2, .1], 20); B.add('metal', new THREE.SphereGeometry(.07, 20, 8, 0, 6.3, 0, 1.5), new THREE.Matrix4().makeTranslation(1.05, 1.095, -4.95), [1, .78, .4]); B.ball('metal', 1.05, 1.175, -4.95, .014, [1, .8, .4]);
  B.box('paint', -.45, 1.08, -5.15, .1, 1.105, -4.85, { c: [.9, .85, .75], col: false, occ: false }); B.box('paint', -.47, 1.08, -5.17, .12, 1.09, -4.83, { c: [.35, .1, .08], col: false, occ: false });
  B.cyl('paint', -1.35, 1.08, -5, .09, .06, .2, [.14, .38, .4]); blades(B, R, -1.35, 1.26, -5, 14, .4, [.9, 1.1, .7]);
  for (const x of [-1.1, 0, 1.1]) { B.cyl('metal', x, 2.2, -4.95, .008, .008, .7, [.2, .18, .15], 5); B.cyl('glow', x, 2.02, -4.95, .17, .06, .18, [1, .72, .4], 20); lamp(B, L, x, 1.9, -4.95, 1.7); }
  B.ball('glow', 0, 2.62, -2.3, .2, [1, .76, .5], .8); B.cyl('metal', 0, 2.75, -2.3, .03, .03, .15, [.8, .6, .3], 8); lamp(B, L, 0, 2.3, -2.3, 3.2);
  for (const s of [-1, 1]) { // sofas facing each other near the windows
    const X = v => s * v, c = [.72, .33, .2];
    B.box('wood', X(3.75), .08, -2.75, X(2.9), .2, -.95, { r: .02 }); B.box('cloth', X(3.72), .2, -2.72, X(2.88), .44, -.98, { r: .06, c, cell: .25 });
    B.box('cloth', X(3.8), .2, -2.8, X(3.52), .86, -.9, { r: .08, c, cell: .25 }); for (const z of [-2.85, -1.05]) B.box('cloth', X(3.75), .2, z, X(2.9), .6, z + .2, { r: .07, c, cell: .25 });
    B.at(X(3.36), .62, -1.35, 0, 0, s * .35); B.box('cloth', -.07, -.19, -.19, .07, .19, .19, { r: .065, c: [.9, .82, .66], cell: .12, col: false, occ: false }); B.reset();
    pot(B, R, X(3.05), -6.05, 1.05, [.8, .74, .64], [.8, 1.1, .7]);
  }
  B.box('cloth', -2.2, 0, -3.0, 2.2, .025, -.8, { c: [.42, .2, .14], r: .012, col: false, cell: .3 }); B.box('cloth', -2.05, .02, -2.85, 2.05, .03, -.95, { c: [.75, .62, .46], r: .004, col: false, cell: .3, occ: false });
  // ---- ground
  const dk = { cell: .5 };
  B.box('deck', -9.5, -.3, .02, 9.5, 0, 4.65, dk); B.box('deck', -9.5, -.3, 12.85, 9.5, 0, 15.2, dk); B.box('deck', -9.5, -.3, 4.65, -6.35, 0, 12.85, dk); B.box('deck', 6.35, -.3, 4.65, 9.5, 0, 12.85, dk);
  const cp = { r: .035, cell: .4, col: false };
  B.box('coping', -6.35, -.1, 4.65, 6.35, .035, 5.0, cp); B.box('coping', -6.35, -.1, 12.5, 6.35, .035, 12.85, cp); B.box('coping', -6.35, -.1, 4.94, -6.0, .0349, 12.56, cp); B.box('coping', 6.0, -.1, 4.94, 6.35, .0349, 12.56, cp);
  const gr = { cell: .8 };
  B.box('grass', -16, -.3, -7, -11, -.01, .02, gr); B.box('grass', 11, -.3, -7, 16, -.01, .02, gr); B.box('grass', -16, -.3, .02, -9.5, -.01, 18, gr); B.box('grass', 9.5, -.3, .02, 16, -.01, 18, gr); B.box('grass', -9.5, -.3, 15.2, 9.5, -.01, 18, gr);
  // ---- garden boundary: low wall + clipped hedge, sea view over it
  const wal = (x0, z0, x1, z1, h) => { B.box('stucco', x0, -.4, z0, x1, .45, z1); B.box('coping', x0 - .04, .45, z0 - .04, x1 + .04, .52, z1 + .04, { r: .02, col: false }); B.box('hedge', x0 + .03, .5, z0 + .03, x1 - .03, h, z1 - .03, { r: .13, cell: .22, col: false }); B.col.push([x0, 0, z0, x1, 4, z1]); };
  wal(-16.6, 17.6, 16.6, 18.2, 1.0); wal(-16.6, -7, -16, 17.6, 1.35); wal(16, -7, 16.6, 17.6, 1.35);
  for (const s of [-1, 1]) { B.box('hedge', s * 11, 0, -7.6, s * 16.6, 2.6, -6.9, { r: .15, cell: .25 }); }
  // jitter hedge vertices so they read as foliage
  { const h = B.g.hedge; for (let i = 0; i < h.p.length; i += 3) { const x = h.p[i], y = h.p[i + 1], z = h.p[i + 2], q = Math.sin(x * 9.1 + z * 7.7) * Math.sin(y * 11.3 + x * 3.1 + z * 5.3) * .035; for (let k = 0; k < 3; k++) h.p[i + k] += h.n[i + k] * q; } }
  { // hillside falling away to the sea
    const g = new THREE.RingGeometry(16, 60, 48, 6), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), r = Math.hypot(x, y); P.setXYZ(i, x * 1.12, -.6 - Math.max(0, r - 21) * .42 + Math.sin(x * .7) * Math.cos(y * .6) * .5 * Math.min(1, Math.max(0, (r - 19) / 6)), -y * 1.12 + 5); }
    g.computeVertexNormals(); B.add('far', g, null);
  }
  // ---- planting
  palm(B, R, -8.6, 14.2, 5.2, 3.6); palm(B, R, 12.0, 5.5, 5.9, .4); palm(B, R, -12.6, 7.5, 6.3, 2.6); palm(B, R, 10.8, 16.4, 4.8, 1.2); palm(B, R, -12.9, 1.8, 4.9, 3.4); palm(B, R, 13.6, .2, 5.3, 6);
  pot(B, R, -2.0, 1.3, 1.25, [.7, .32, .18], [.9, 1.15, .75]); pot(B, R, 2.0, 1.3, 1.25, [.7, .32, .18], [.9, 1.15, .75]); pot(B, R, -9.0, 4.2, 1.5, [.82, .76, .66], [.7, 1.05, .8]); pot(B, R, 9.0, 4.2, 1.5, [.82, .76, .66], [.7, 1.05, .8]); pot(B, R, 8.9, 14.6, 1.4, [.7, .32, .18], [.9, 1.15, .75]);
  // bougainvillea on two columns and the balcony edge
  for (const bx of [-7.3, 7.3]) for (let i = 0; i < 1900; i++) {
    const t = R(), top = R() < .62, x = top ? bx + (R() + R() - 1) * 2.0 : bx + (R() + R() - 1) * .32, y = top ? 3.3 + (R() + R() - 1) * .42 : .3 + t * 2.7, z = (top ? 1.98 : 1.76) + (R() - .3) * .36, s = .026 + R() * .03, a = R() * 6.3;
    const pink = R() < .62, c = pink ? [6.0 + R() * 1.5, .5 + R() * .35, 4.6 + R() * 1.4] : [.7, 1.1, .6], n = new THREE.Vector3(R() - .5, R() * .7, .9).normalize();
    const p = k => [x + Math.cos(a + k * 2.1) * s, y + Math.sin(a + k * 2.1) * s, z + (R() - .5) * s]; B.tri('leaf', p(0), p(1), p(2), [n.x, n.y, n.z], c);
  }
  // shrubs
  for (const [x, z] of [[-15, 4], [-14.8, 11], [15, 9.5], [14.9, 14.5], [-14, 16.6], [0, 16.9], [-5, 16.8], [5.2, 16.9], [12, -5], [-12.5, -5.2]]) blades(B, R, x, -.05, z, 46, 1.0 + R() * .3, [.75 + R() * .3, 1.05, .7]);
  // ---- pool furniture: loungers along both sides, umbrellas
  const lounger = (x, z, ry, towel) => {
    B.at(x, 0, z, ry); const o = { col: false };
    for (const sx of [-.3, .26]) for (const sz of [-.8, .7]) B.box('wood', sx, 0, sz, sx + .05, .27, sz + .05, o);
    B.box('wood', -.34, .24, -.95, .34, .3, .95, { r: .015 }); B.box('cloth', -.31, .3, -.3, .31, .39, .93, { r: .04, c: [.92, .88, .8], cell: .2, col: false });
    if (towel) { B.box('cloth', -.32, .385, .25, .32, .41, .72, { r: .012, c: towel, cell: .2, col: false, occ: false }); }
    B.M.multiply(new THREE.Matrix4().makeRotationX(.62).setPosition(0, .33, -.3)); B.box('cloth', -.31, -.02, -.78, .31, .07, .04, { r: .04, c: [.92, .88, .8], cell: .2, col: false, occ: false }); B.box('wood', -.33, -.07, -.8, .33, -.02, .02, { r: .015, col: false, occ: false });
    B.reset();
  };
  const T1 = [.75, .28, .16], T2 = [.12, .42, .44];
  for (const [x, t] of [[-4.6, T1], [-2.9, null], [2.9, T2], [4.6, null]]) lounger(x, 3.35, 0, t);
  lounger(-2.6, 14.1, Math.PI, T2); lounger(-.9, 14.1, Math.PI, null);
  const umbrella = (x, z, c) => {
    B.cyl('wood', x, 0, z, .025, .025, 2.6, [1, 1, 1], 8); B.cyl('coping', x, 0, z, .28, .25, .08, [.9, .9, .9], 20); B.col.push([x - .08, 0, z - .08, x + .08, 2, z + .08]);
    const g = new THREE.ConeGeometry(1.45, .5, 32, 3, true).toNonIndexed(), P = g.attributes.position; g.computeVertexNormals();
    B.add('cloth', g, new THREE.Matrix4().makeTranslation(x, 2.42, z), i => { const k = i - i % 3, ax = P.getX(k) + P.getX(k + 1) + P.getX(k + 2), az = P.getZ(k) + P.getZ(k + 1) + P.getZ(k + 2); return Math.floor((Math.atan2(az, ax) + Math.PI) / (Math.PI / 4)) % 2 ? c : [.93, .89, .8]; });
    B.ball('wood', x, 2.7, z, .04, [1, 1, 1]); B.occ.push({ b: [x - 1.1, 2.3, z - 1.1, x + 1.1, 2.38, z + 1.1], a: [.7, .55, .45] });
  };
  umbrella(-3.75, 3.0, T1); umbrella(3.75, 3.0, T1); umbrella(-1.75, 14.5, T2);
  for (const [x, z] of [[-3.75, 3.75], [3.75, 3.75], [-1.75, 13.8]]) { B.cyl('wood', x, .38, z, .24, .24, .03, [1.1, 1.1, 1.1], 22); B.cyl('wood', x, 0, z, .03, .03, .38, [.8, .8, .8], 8); B.cyl('paint', x + .06, .41, z, .03, .036, .11, [.9, .5, .18], 12); B.occ.push({ b: [x - .2, .36, z - .2, x + .2, .4, z + .2], a: [.4, .3, .2] }); B.col.push([x - .2, 0, z - .2, x + .2, .42, z + .2]); }
  // diving board (deep end) and ladder
  B.box('stucco', 6.75, 0, 8.45, 7.5, .42, 9.05, { r: .03, cell: .3 }); B.box('coping', 7.5, 0, 8.45, 7.95, .22, 9.05, { r: .02, cell: .3 });
  B.box('paint', 4.75, .42, 8.5, 7.5, .48, 9.0, { r: .02, c: [.86, .84, .8], cell: .4 }); B.box('cloth', 4.8, .479, 8.53, 7.0, .484, 8.97, { c: [.13, .4, .42], col: false, occ: false });
  for (const z of [11.0, 11.5]) B.tube('metal', [[6.42, 0, z], [6.42, .6, z], [6.25, .82, z], [6.0, .72, z], [5.9, .35, z], [5.9, -.5, z], [5.9, -1.35, z]], .021, [1, 1, 1], 36);
  for (const y of [-.4, -.7, -1.0, -1.3]) B.box('metal', 5.86, y, 11.0, 5.94, y + .025, 11.5, { col: false, occ: false });
  // string lights
  const poles = [[-9.2, 5.6], [-9.2, 12.6], [9.2, 12.6], [9.2, 5.6]].map(([x, z]) => { B.cyl('metal', x, 0, z, .035, .028, 3.4, [.2, .19, .18], 8); B.col.push([x - .07, 0, z - .07, x + .07, 3.4, z + .07]); return [x, 3.35, z]; });
  const str = (a, b, sag, n) => { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); } B.tube('metal', pts, .007, [.1, .1, .1], 40); for (let i = 1; i < n; i++) { const t = i / n; B.add('glow', new THREE.SphereGeometry(.038, 8, 6), new THREE.Matrix4().makeTranslation(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) - .05, a[2] + (b[2] - a[2]) * t), [2.2, 1.5, .8]); } };
  str([-9.2, 3.05, 1.98], poles[0], .2, 7); str(poles[0], poles[1], .4, 12); str(poles[1], poles[2], .8, 28); str(poles[2], poles[3], .4, 12); str(poles[3], [9.2, 3.05, 1.98], .2, 7);

  // ---- doors: hinge x,z ; base yaw ; leaves in the same `set` move together
  const doors = [
    { set: 'lobby', x: -1.0, z: -.09, base: 0, w: .99, h: 2.29, type: 'glass' }, { set: 'lobby', x: 1.0, z: -.09, base: Math.PI, w: .99, h: 2.29, type: 'glass' },
    { set: 'patio1', x: -6.65, z: -.09, base: 0, w: .9, h: 2.24, type: 'glass' }, { set: 'patio2', x: 6.65, z: -.09, base: Math.PI, w: .9, h: 2.24, type: 'glass' },
    { set: 'room1', x: -4, z: -4.49, base: -Math.PI / 2, w: .98, h: 2.1, type: 'wood', num: '101' }, { set: 'room2', x: 4, z: -4.49, base: -Math.PI / 2, w: .98, h: 2.1, type: 'wood', num: '102' },
  ];
  return { B, lamps: L, doors, windows, bell: [1.05, 1.13, -4.95], spawn: [-7.4, 0, -2.6] };
}

export function buildDoor(d) {
  const B = new Builder(), w = d.w, h = d.h, o = { r: .008, cell: 1 };
  if (d.type === 'wood') {
    B.box('wood', 0, .01, -.022, w, h, .022, { ...o, rot: true });
    for (const s of [-1, 1]) for (const [y0, y1] of [[.18, .95], [1.1, 1.95]]) B.box('wood', .13, y0, s * .021, w - .13, y1, s * .03, { r: .008, cell: 1, rot: true, c: [1.18, 1.15, 1.1] });
  } else {
    const t = .025, c = { ...o, c: [.75, .72, .7] };
    B.box('wood', 0, .01, -t, .09, h, t, c); B.box('wood', w - .09, .01, -t, w, h, t, c); B.box('wood', .09, h - .1, -t, w - .09, h, t, c); B.box('wood', .09, .01, -t, w - .09, .24, t, c); B.box('wood', .09, 1.0, -.018, w - .09, 1.05, .018, c);
  }
  for (const s of [-1, 1]) { const b = [1, .76, .4]; B.box('metal', w - .075, .93, s * .022, w - .025, 1.13, s * .032, { c: b, cell: 1 }); B.box('metal', w - .06, 1.02, s * .03, w - .04, 1.04, s * .075, { c: b, cell: 1 }); B.box('metal', w - .17, 1.02, s * .065, w - .035, 1.042, s * .083, { c: b, r: .008, cell: 1 }); }
  return B;
}
