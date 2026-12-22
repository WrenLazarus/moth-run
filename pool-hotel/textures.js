// Procedural, seamlessly tiling textures (colour + normal map from a height field).
import * as THREE from './vendor/three.module.min.js';

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647 - 77); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(u, v, px, py, s) { // periodic value noise
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const X = i => ((i % px) + px) % px, Y = i => ((i % py) + py) % py, a = hash(X(xi), Y(yi), s), b = hash(X(xi + 1), Y(yi), s), c = hash(X(xi), Y(yi + 1), s), d = hash(X(xi + 1), Y(yi + 1), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u, v, px, py, s, o = 4) { let r = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { r += a * noise(u, v, px, py, s + i); t += a; a *= .5; px *= 2; py *= 2; } return r / t; }
const edge = (f, w) => Math.min(1, Math.min(f, 1 - f) / w); // 0 at cell border

function make(size, meters, bump, fn, aniso) {
  const cv = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = size; return c; }), cx = cv.map(c => c.getContext('2d')), im = cx.map(c => c.createImageData(size, size));
  const H = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const k = j * size + i, r = fn((i + .5) / size, 1 - (j + .5) / size); H[k] = r[3]; for (let q = 0; q < 3; q++) im[0].data[k * 4 + q] = 255 * Math.min(1, Math.max(0, r[q])); im[0].data[k * 4 + 3] = 255; }
  const sc = bump * size / meters;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, x = (H[j * size + (i + 1) % size] - H[j * size + (i + size - 1) % size]) * sc / 2, y = (H[((j + size - 1) % size) * size + i] - H[((j + 1) % size) * size + i]) * sc / 2, l = Math.hypot(x, y, 1);
    im[1].data[k * 4] = 127.5 - 127.5 * x / l; im[1].data[k * 4 + 1] = 127.5 - 127.5 * y / l; im[1].data[k * 4 + 2] = 127.5 + 127.5 / l; im[1].data[k * 4 + 3] = 255;
  }
  return cv.map((c, n) => { cx[n].putImageData(im[n], 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / meters, 1 / meters); t.anisotropy = aniso; if (!n) t.colorSpace = THREE.SRGBColorSpace; return t; });
}

export function makeTextures(aniso) {
  const T = {};
  T.stucco = make(512, 2, .006, (u, v) => { const n = fbm(u, v, 28, 28, 1, 4), b = fbm(u, v, 3, 3, 9, 3), c = .9 + .05 * (b - .5) + .05 * (n - .5); return [c * 1.0, c * .955, c * .89, n]; }, aniso);
  T.plaster = make(256, 2, .0018, (u, v) => { const n = fbm(u, v, 20, 20, 3, 3), c = .895 + .025 * (n - .5); return [c, c * .965, c * .92, n]; }, aniso);
  const plank = (u, v, rows, cols, s) => { const y = v * rows, r = Math.floor(y), off = hash(r, 1, s), x = u * cols + off, c = ((Math.floor(x)) % cols + cols) % cols, id = hash(r, c, s + 1), g = fbm(u + id, v, 4, 90, s + 2 + Math.floor(id * 5), 3), w = fbm(u, v, 5, 14, s + 9, 2), e = Math.min(edge(y - r, .025), edge(x - Math.floor(x), .003)); return { id, g: g * .7 + w * .3, e }; };
  T.parquet = make(1024, 2, .0014, (u, v) => { const p = plank(u, v, 14, 2, 20), l = (.7 + .3 * p.id) * (.74 + .5 * p.g) * (.45 + .55 * p.e); return [.86 * l, .68 * l, .5 * l, p.e + p.g * .15]; }, aniso);
  T.wood = make(512, 1, .0008, (u, v) => { const w = fbm(u, v, 2, 5, 31, 3), g = noise(u, v + w * .0, 6, 160, 32), r = .5 + .5 * Math.sin((v * 9 + w * 3.2) * 6.283), l = .74 + .055 * r + .3 * (g - .5) + .12 * (w - .5); return [.76 * l, .565 * l, .4 * l, g * .6 + r * .15]; }, aniso);
  T.checker = make(512, 2, .0012, (u, v) => { const x = u * 4, y = v * 4, i = Math.floor(x), j = Math.floor(y), e = Math.min(edge(x - i, .012), edge(y - j, .012)), n = fbm(u + hash(i, j, 4), v, 6, 6, 40, 5), ve = Math.pow(1 - Math.abs(n * 2 - 1), 9), d = (i + j) % 2; const c = d ? [.16 + .16 * ve, .3 + .15 * ve, .28 + .15 * ve] : [.88 - .1 * ve, .84 - .11 * ve, .76 - .12 * ve]; return [...c.map(t => t * (.94 + .1 * n) * (.6 + .4 * e)), e]; }, aniso);
  T.deck = make(1024, 1.8, .003, (u, v) => { // staggered travertine
    const y = v * 4, r = Math.floor(y), x = u * 2 + (r % 2) * .5, c = Math.floor(x) % 2, e = Math.min(edge(y - r, .012), edge(x - Math.floor(x), .006)), id = hash(r, c, 51), n = fbm(u, v, 5, 14, 52, 5), pit = Math.max(0, noise(u, v, 60, 120, 53) - .8) * 5 * noise(u, v, 9, 9, 54), l = (.72 + .12 * id + .16 * (n - .5) - .18 * pit) * (.6 + .4 * e); return [l * 1.08, l * .985, l * .84, e - pit * .35 + n * .12]; }, aniso);
  T.coping = make(256, 1.2, .001, (u, v) => { const n = fbm(u, v, 6, 6, 60, 5), c = .87 + .1 * (n - .5); return [c, c * .97, c * .9, n]; }, aniso);
  T.grass = make(512, 2, .012, (u, v) => { const a = noise(u, v, 120, 70, 70), b = noise(u, v, 60, 130, 71), n = a * .5 + b * .5, p = fbm(u, v, 4, 4, 72, 3), l = .22 + .4 * n + .14 * (p - .5); return [l * (.82 + .3 * (p - .3)), l * 1.02, l * .42, n]; }, aniso);
  T.hedge = make(512, 1, .03, (u, v) => { let d = 9, id = 0; const N = 20, x = u * N, y = v * N; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = Math.floor(x) + i, cy = Math.floor(y) + j, mx = (cx + N) % N, my = (cy + N) % N, dx = cx + hash(mx, my, 80) - x, dy = cy + hash(mx, my, 81) - y, a = hash(mx, my, 82) * 6.3, ex = (dx * Math.cos(a) + dy * Math.sin(a)) * 1.7, ey = -dx * Math.sin(a) + dy * Math.cos(a), q = ex * ex + ey * ey; if (q < d) { d = q; id = hash(mx, my, 83); } } const h = Math.max(0, 1 - Math.sqrt(d)), l = (.16 + .5 * h) * (.65 + .6 * id); return [l * .72, l * .98, l * .4, h]; }, aniso);
  T.cloth = make(256, .25, .0007, (u, v) => { const a = Math.sin(u * 6.283 * 48), b = Math.sin(v * 6.283 * 48), h = Math.max(a * (b > 0 ? 1 : .3), b * (a > 0 ? .3 : 1)), n = fbm(u, v, 8, 8, 90, 3), c = .9 + .05 * h + .06 * (n - .5); return [c, c, c, h * .5 + .5]; }, aniso);
  // pool mosaic: 2 m square, 40 x 40 glass tiles
  T.tile = make(1024, 2, .001, (u, v) => { const N = 40, x = u * N, y = v * N, i = Math.floor(x), j = Math.floor(y), e = Math.min(1, edge(x - i, .09) * edge(y - j, .09) * 1.3), h = hash(i, j, 100), k = hash(i, j, 101); const c = k > .93 ? [.86, .95, .94] : [.36 + .22 * h, .74 + .13 * h, .8 + .09 * h]; const g = [.86, .9, .88]; return [0, 1, 2].map(q => g[q] + (c[q] - g[q]) * e).concat(e); }, aniso);
  T.tile[0].repeat.set(1, 1);
  return T;
}
