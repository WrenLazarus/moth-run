// Offline light bake: per-vertex irradiance (sky + bounces + lamps). The sun's direct light stays realtime.
// Run after ANY geometry change in world.js:  node tools/bake.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { buildWorld, sky, SUN, SUN_E, BAKE_RANGE } from '../world.js';
const { B, lamps } = buildWorld(), names = Object.keys(B.g);
const RAYS = +process.env.RAYS || 160, occ = B.occ, nb = occ.length;
const bx = new Float64Array(nb * 6); occ.forEach((o, i) => bx.set(o.b, i * 6));
let hitI = -1, hitA = 0;
// small BVH: node = [min3, max3], leaves hold up to 3 boxes
const nodes = [], order = [...Array(nb).keys()];
(function build(lo, hi) {
  const id = nodes.length, n = { b: [9e9, 9e9, 9e9, -9e9, -9e9, -9e9], lo, hi, l: 0, r: 0 }; nodes.push(n);
  for (let i = lo; i < hi; i++) for (let k = 0; k < 3; k++) { n.b[k] = Math.min(n.b[k], bx[order[i] * 6 + k]); n.b[k + 3] = Math.max(n.b[k + 3], bx[order[i] * 6 + k + 3]); }
  if (hi - lo > 3) { const e = [0, 1, 2].map(k => n.b[k + 3] - n.b[k]), a = e.indexOf(Math.max(...e)), part = order.slice(lo, hi).sort((p, q) => bx[p * 6 + a] + bx[p * 6 + a + 3] - bx[q * 6 + a] - bx[q * 6 + a + 3]); part.forEach((v, i) => { order[lo + i] = v; }); const m = (lo + hi) >> 1; n.l = build(lo, m); n.r = build(m, hi); }
  return id;
})(0, nb);
const NB = new Float64Array(nodes.length * 6), NL = new Int32Array(nodes.length), NR = new Int32Array(nodes.length), N0 = new Int32Array(nodes.length), N1 = new Int32Array(nodes.length), stack = new Int32Array(64);
nodes.forEach((n, i) => { NB.set(n.b, i * 6); NL[i] = n.l; NR[i] = n.r; N0[i] = n.lo; N1[i] = n.hi; });
let sAx = 0, sHi = 0;
function slab(A, k, ox, oy, oz, ix, iy, iz) {
  let a = (A[k] - ox) * ix, b = (A[k + 3] - ox) * ix, lo = a < b ? a : b, hi = a < b ? b : a, ax = 0, l, h;
  a = (A[k + 1] - oy) * iy; b = (A[k + 4] - oy) * iy; l = a < b ? a : b; h = a < b ? b : a; if (l > lo) { lo = l; ax = 1; } if (h < hi) hi = h;
  a = (A[k + 2] - oz) * iz; b = (A[k + 5] - oz) * iz; l = a < b ? a : b; h = a < b ? b : a; if (l > lo) { lo = l; ax = 2; } if (h < hi) hi = h;
  sAx = ax; sHi = hi; return hi < lo || hi < 0 ? 1e9 : lo;
}
function trace(ox, oy, oz, dx, dy, dz, max, any) {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); let best = max, sp = 1; hitI = -1; stack[0] = 0;
  while (sp) {
    const n = stack[--sp]; if (slab(NB, n * 6, ox, oy, oz, ix, iy, iz) >= best) continue;
    if (NL[n]) { stack[sp++] = NL[n]; stack[sp++] = NR[n]; continue; }
    for (let i = N0[n]; i < N1[n]; i++) { const o = order[i], t = slab(bx, o * 6, ox, oy, oz, ix, iy, iz); if (t < 1e-5 || t >= best) continue; best = t; hitI = o; hitA = sAx; if (any) return best; }
  }
  return best;
}
function lampE(p, n, out, one) { // one: Russian-roulette a single lamp for bounce light
  const wgt = one ? lamps.length : 1;
  for (const l of one ? [lamps[Math.floor(rnd() * lamps.length)]] : lamps) { const x = l.p[0] - p[0], y = l.p[1] - p[1], z = l.p[2] - p[2], d2 = x * x + y * y + z * z; if (d2 > 64) continue; const d = Math.sqrt(d2), c = (x * n[0] + y * n[1] + z * n[2]) / d; if (c <= 0 || (!one && l.I[0] * c / d2 < .012)) continue; trace(p[0], p[1], p[2], x / d, y / d, z / d, d - .02, true); if (hitI >= 0) continue; const f = wgt * c / Math.max(d2, one ? .3 : .06); for (let k = 0; k < 3; k++) out[k] += l.I[k] * f; }
}
const rnd = (() => { let s = 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; })();
function dirFrom(n, u, v) { const r = Math.sqrt(u), t = 6.28318 * v, x = r * Math.cos(t), y = r * Math.sin(t), z = Math.sqrt(1 - u), s = n[2] < 0 ? -1 : 1, a = -1 / (s + n[2]), b = n[0] * n[1] * a; return [x * (1 + s * n[0] * n[0] * a) + y * b + z * n[0], x * s * b + y * (s + n[1] * n[1] * a) + z * n[1], -x * s * n[0] - y * n[1] + z * n[2]]; }
function radiance(o, d, depth) {
  const t = trace(o[0], o[1], o[2], d[0], d[1], d[2], 1e3, false);
  if (hitI < 0) { if (d[1] < 0) { const k = (-.15 - o[1]) / d[1], x = o[0] + d[0] * k, z = o[2] + d[2] * k; if (k > 0 && x > -6 && x < 6 && z > 5 && z < 12.5) return [.35, .85, .85]; } return sky(...d); }
  const a = occ[hitI].a, n = [0, 0, 0]; n[hitA] = d[hitA] > 0 ? -1 : 1; const e = [0, 0, 0], p = [0, 1, 2].map(k => o[k] + d[k] * t + n[k] * .002);
  const c = n[0] * SUN.x + n[1] * SUN.y + n[2] * SUN.z; if (c > 0) { trace(p[0], p[1], p[2], SUN.x, SUN.y, SUN.z, 1e3, true); if (hitI < 0) for (let k = 0; k < 3; k++) e[k] += SUN_E[k] * c; }
  lampE(p, n, e, true);
  if (depth) { const r = radiance(p, dirFrom(n, rnd(), rnd()), depth - 1); for (let k = 0; k < 3; k++) e[k] += r[k] * Math.PI; } else for (let k = 0; k < 3; k++) e[k] += .35;
  return e.map((v, k) => v * a[k] / Math.PI);
}
function bakeVertex(G, i, nudge, N) {
  const n = [G.n[i * 3], G.n[i * 3 + 1], G.n[i * 3 + 2]], p = [0, 1, 2].map(k => G.p[i * 3 + k] + n[k] * .015 + nudge[k]);
  for (let b = 0, k = 0; b < nb; b++, k += 6) if (p[0] > bx[k] && p[0] < bx[k + 3] && p[1] > bx[k + 1] && p[1] < bx[k + 4] && p[2] > bx[k + 2] && p[2] < bx[k + 5]) return null;
  const e = [0, 0, 0]; let s = [0, 0, 0];
  for (let r = 0; r < N; r++) { let v = 0, f = .5, j = r; while (j) { v += f * (j & 1); f /= 2; j >>= 1; } const c = radiance(p, dirFrom(n, (r + .5) / N, v), 2); for (let k = 0; k < 3; k++) s[k] += Math.min(c[k], 6); }
  for (let k = 0; k < 3; k++) e[k] = s[k] * Math.PI / N; lampE(p, n, e); return e;
}
const total = names.reduce((s, m) => s + B.g[m].count, 0), W = 6;
if (!isMainThread) {
  const out = new Float32Array(workerData); let g = 0;
  for (const m of names) {
    const G = B.g[m], c = G.count, sum = new Float32Array(c * 4);
    for (let t = 0; t < G.i.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) { const I = G.i[t + a], J = G.i[t + b]; for (let k = 0; k < 3; k++) sum[I * 4 + k] += G.p[J * 3 + k] - G.p[I * 3 + k]; sum[I * 4 + 3]++; }
    for (let i = 0; i < c; i++, g++) { if (g % W !== workerWid()) continue; if (m === 'glow' || (m === 'leaf' && i % 3)) continue;
      const d = [0, 1, 2].map(k => sum[i * 4 + k] / (sum[i * 4 + 3] || 1)), l = Math.hypot(...d) || 1, q = Math.min(.04, l * .4) / l; const e = bakeVertex(G, i, d.map(v => v * q), m === 'plaster' ? RAYS * 3 : RAYS); out.set(e || [-1, 0, 0], g * 3); }
  }
  parentPort.postMessage('ok');
} else {
  const sab = new SharedArrayBuffer(total * 12), out = new Float32Array(sab), t0 = Date.now();
  await Promise.all([...Array(W).keys()].map(id => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: sab, argv: [String(id)] }); w.on('message', ok); w.on('error', no); })));
  let base = 0, bad = 0;
  for (const m of names) { // fill vertices buried inside other boxes from their neighbours
    const G = B.g[m], c = G.count;
    if (m === 'leaf') for (let i = 0; i < c; i++) out.copyWithin((base + i) * 3, (base + i - i % 3) * 3, (base + i - i % 3) * 3 + 3); // one sample per leaf triangle
    for (let it = 0; it < 12; it++) { const acc = new Map(); for (let t = 0; t < G.i.length; t += 3) for (let a = 0; a < 3; a++) { const I = base + G.i[t + a]; if (out[I * 3] >= 0) continue; for (let b = 0; b < 3; b++) { const J = base + G.i[t + b]; if (out[J * 3] >= 0) { const q = acc.get(I) || [0, 0, 0, 0]; q[0] += out[J * 3]; q[1] += out[J * 3 + 1]; q[2] += out[J * 3 + 2]; q[3]++; acc.set(I, q); } } } if (!acc.size) break; for (const [I, q] of acc) out.set([q[0] / q[3], q[1] / q[3], q[2] / q[3]], I * 3); }
    if (/plaster|stucco|parquet|checker|deck|grass|cloth|hedge|coping/.test(m)) for (let it = 0; it < 3; it++) { // denoise within each face
      const acc = new Float32Array(c * 4); for (let t = 0; t < G.i.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const I = G.i[t + a], J = base + G.i[t + b]; if (out[J * 3] < 0) continue; for (let k = 0; k < 3; k++) acc[I * 4 + k] += out[J * 3 + k]; acc[I * 4 + 3]++; }
      for (let i = 0; i < c; i++) if (acc[i * 4 + 3]) for (let k = 0; k < 3; k++) out[(base + i) * 3 + k] = acc[i * 4 + k] / acc[i * 4 + 3];
    }
    let av = [0, 0, 0], k = 0; const bad0 = bad; for (let i = base; i < base + c; i++) { if (out[i * 3] < 0) { bad++; out.set([.3, .3, .3], i * 3); } for (let q = 0; q < 3; q++) av[q] += out[i * 3 + q] / c; k++; }
    console.log(m.padEnd(9), c, 'unlit', bad - bad0, av.map(v => v.toFixed(2)).join(' ')); base += c;
  }
  const u8 = new Uint8Array(total * 3); for (let i = 0; i < u8.length; i++) u8[i] = Math.round(255 * Math.sqrt(Math.min(out[i] / BAKE_RANGE, 1)));
  writeFileSync(new URL('../bake.bin', import.meta.url), u8); console.log('verts', total, 'filled-default', bad, 'occluders', nb, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
function workerWid() { return +process.argv[2]; }
