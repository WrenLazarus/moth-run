'use strict';
// Wanderkin - all art is drawn in code: shaded pixel buffers + hand-placed sprite strings.
const PAL = {
  k: '#2b1d24', K: '#4a2f3a', w: '#fff4d6', W: '#fffbe8',
  s: '#f4c7a0', S: '#d99a72', r: '#c0504a', R: '#8e3438', o: '#e07a5a',
  y: '#f2b04a', Y: '#ffd77a', g: '#7cb85a', G: '#3f7a44', l: '#a3d06b',
  b: '#5fa8c8', B: '#3e6f98', c: '#9fd6e0', p: '#f09aa0', P: '#d86a7c',
  n: '#8a5234', N: '#5e3424', t: '#c99b62', a: '#8c8a96', A: '#5e5a6a', e: '#b4b0b8',
  v: '#8a6fb0', V: '#5a4a7a', u: '#c4b0e0',
};
const RAMP = {
  stone: ['#5e5a6a', '#8c8a96', '#b4b0b8', '#dedae0'],
  moss: ['#3f7a44', '#5e9e4a', '#8cc45e', '#bfe28a'],
  leaf: ['#2f5e3c', '#468a48', '#6eac52', '#9ccc6a'],
  pine: ['#1e3d36', '#2c5a48', '#3f7a5a', '#5e9a6a'],
  cream: ['#d9b98a', '#efd8ae', '#fff1d0', '#fffbe8'],
  frog: ['#2f6f8a', '#4a9ab0', '#74c2c8', '#b2e6e0'],
  cloud: ['#9a98b0', '#c8c6d8', '#ecebf4', '#ffffff'],
  lav: ['#6a5490', '#9a80c0', '#c4b0e0', '#e8dcf6'],
  crab: ['#8e3438', '#c0504a', '#e07a5a', '#f6a888'],
  bark: ['#4a2a1e', '#6e4028', '#8a5234', '#a8703f'],
  amber: ['#c07a2a', '#f2b04a', '#ffd77a', '#fff4c0'],
  pink: ['#b85a70', '#d86a7c', '#f09aa0', '#ffd0d0'],
  blue: ['#2c4f7a', '#3e6f98', '#5fa8c8', '#9fd6e0'],
  roofR: ['#7a2c32', '#a8403f', '#c85a4a', '#e07a5a'],
  roofB: ['#2c3f6a', '#3e5a8a', '#5a7aaa', '#7a9ac4'],
  roofG: ['#2f5a3e', '#3f7a4a', '#5e9a5a', '#7cb85a'],
};
const OUT = '#2b1d24';

// ---------- pixel buffer with shaded primitives ----------
class PB {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { return (x >= 0 && y >= 0 && x < this.w && y < this.h) ? this.d[y * this.w + x] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  // shaded ellipse. o.edge: outline colour on its own rim; o.flat: single colour; o.light [lx,ly]
  ell(cx, cy, rx, ry, ramp, o = {}) {
    const lx = o.lx ?? -0.55, ly = o.ly ?? -0.75;
    const inside = (x, y) => { const nx = (x + .5 - cx) / rx, ny = (y + .5 - cy) / ry; return nx * nx + ny * ny <= 1; };
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      if (!inside(x, y)) continue;
      if (o.edge && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) { this.set(x, y, o.edge); continue; }
      if (typeof ramp === 'string') { this.set(x, y, ramp); continue; }
      const nx = (x + .5 - cx) / rx, ny = (y + .5 - cy) / ry, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      let l = nx * lx + ny * ly + nz * 0.55;
      l += ((x + y) & 1) ? 0.05 : -0.05;
      const i = l > 0.82 && ramp.length > 3 ? 3 : l > 0.42 ? 2 : l > 0.02 ? 1 : 0;
      this.set(x, y, ramp[i]);
    }
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i++) this.set(Math.round(lerp(x0, x1, i / n)), Math.round(lerp(y0, y1, i / n)), c);
  }
  outline(col = OUT) {
    const nd = this.d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) nd[y * this.w + x] = col;
    }
    this.d = nd; return this;
  }
  canvas(flip) {
    const [c, g] = mkCanvas(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const col = this.d[y * this.w + x]; if (!col) continue;
      g.fillStyle = col; g.fillRect(flip ? this.w - 1 - x : x, y, 1, 1);
    }
    return c;
  }
}
function strSprite(rows, pal, flip) {
  const h = rows.length, w = rows[0].length;
  const [c, g] = mkCanvas(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x]; if (ch === '.' || ch === ' ' || ch === undefined) continue;
    const col = pal[ch] || PAL[ch]; if (!col) continue;
    g.fillStyle = col; g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
  }
  return c;
}

// ---------- people ----------
const PEOPLE_STYLE = {
  hair: {
    down: ['................', '................', '.....kkkkkk.....', '....kHHHHHHk....', '...kHHHHHHHHk...', '...kHHHHHHHHk...', '...kHhHhhHhHk...'],
    up: ['................', '................', '.....kkkkkk.....', '....kHHHHHHk....', '...kHHHHHHHHk...', '...kHHHHHHHHk...', '...kHHHHHHHHk...'],
    side: ['................', '................', '.....kkkkkk.....', '....kHHHHHHk....', '...kHHHHHHHHk...', '...kHHHHHHHHk...', '...kHHHHHhhHk...'],
  },
  hat: {
    down: ['.......kk.......', '......kwwk......', '....kkrrrrkk....', '...krrrrrrrrk...', '...krrRrrRrrk...', '..kRRRRRRRRRRk..', '...kHhHhhHhHk...'],
    up: ['.......kk.......', '......kwwk......', '....kkrrrrkk....', '...krrrrrrrrk...', '...krrRrrRrrk...', '..kRRRRRRRRRRk..', '...kHHHHHHHHk...'],
    side: ['......kk........', '.....kwwk.......', '....kkrrrkk.....', '...krrrrrrrk....', '...krrRrrRrrk...', '..kRRRRRRRRRk...', '...kHHHHHhhHk...'],
  },
  bun: {
    down: ['......kkkk......', '.....kHHhHk.....', '....kkkkkkkk....', '....kHHHHHHk....', '...kHHHHHHHHk...', '...kHHHHHHHHk...', '...kHhHhhHhHk...'],
    up: ['......kkkk......', '.....kHHhHk.....', '....kkkkkkkk....', '....kHHHHHHk....', '...kHHHHHHHHk...', '...kHHHhhHHHk...', '...kHHHHHHHHk...'],
    side: ['.....kkkk.......', '....kHHhHk......', '....kkkkkkk.....', '....kHHHHHHk....', '...kHHHHHHHHk...', '...kHHHHHHHHk...', '...kHHHHHhhHk...'],
  },
  bald: {
    down: ['................', '................', '.....kkkkkk.....', '....ksssswsk....', '...kssssssssk...', '...kHssssssHk...', '...kHSssssSHk...'],
    up: ['................', '................', '.....kkkkkk.....', '....ksssswsk....', '...kssssssssk...', '...kHssssssHk...', '...kHHHHHHHHk...'],
    side: ['................', '................', '.....kkkkkk.....', '....kssswssk....', '...kssssssssk...', '...kHHssssssk...', '...kHHHsssssk...'],
  },
  pigtails: {
    down: ['................', '................', '.....kkkkkk.....', '....kHHHHHHk....', '..kkHHHHHHHHkk..', '.kHHkHHHHHHkHHk.', '.kHhkHhHhhHkhHk.'],
    up: ['................', '................', '.....kkkkkk.....', '....kHHHHHHk....', '..kkHHHHHHHHkk..', '.kHHkHHHHHHkHHk.', '.kHhkHHHHHHkhHk.'],
    side: ['................', '................', '.....kkkkkk.....', '....kHHHHHHk....', '..kkHHHHHHHHk...', '.kHHkHHHHHHHk...', '.kHhkHHHHHhhHk..'],
  },
  hood: {
    down: ['................', '.......kk.......', '.....kkXXkk.....', '....kXXXXXXk....', '...kXXXXXXXXk...', '...kXXxxxxXXk...', '...kXxHhhHxXk...'],
    up: ['................', '.......kk.......', '.....kkXXkk.....', '....kXXXXXXk....', '...kXXXXXXXXk...', '...kXXXXXXXXk...', '...kXXXxxXXXk...'],
    side: ['................', '......kk........', '.....kXXkk......', '....kXXXXXXk....', '...kXXXXXXXXk...', '...kXXXXxxxxk...', '...kXXXXxHhhk...'],
  },
  brim: {
    down: ['................', '.....kkkkkk.....', '....kXXXXXXk....', '....kXXXXXXk....', '..kkxxxxxxxxkk..', '.kXXXXXXXXXXXXk.', '..kkkHhhhhHkkk..'],
    up: ['................', '.....kkkkkk.....', '....kXXXXXXk....', '....kXXXXXXk....', '..kkxxxxxxxxkk..', '.kXXXXXXXXXXXXk.', '..kkkHHHHHHkkk..'],
    side: ['................', '.....kkkkkk.....', '....kXXXXXXk....', '....kXXXXXXk....', '..kkxxxxxxxxkk..', '.kXXXXXXXXXXXXXk', '..kkkHHHHhhkkkk.'],
  },
  beret: {
    down: ['................', '......kkkkk.....', '....kkXXXXXk....', '...kXXXXXXXXkk..', '...kxxxxxxxxxk..', '...kHHHHHHHHk...', '...kHhHhhHhHk...'],
    up: ['................', '......kkkkk.....', '....kkXXXXXk....', '...kXXXXXXXXkk..', '...kxxxxxxxxxk..', '...kHHHHHHHHk...', '...kHHHHHHHHk...'],
    side: ['................', '.....kkkkk......', '...kkXXXXXk.....', '..kXXXXXXXXk....', '..kxxxxxxxxxk...', '...kHHHHHHHHk...', '...kHHHHHhhHk...'],
  },
};
const FACE = {
  down: ['...kHssssssHk...', '...kskssssksk...', '....kpsssspk....'],
  up: ['...kHHHHHHHHk...', '...kHHHHHHHHk...', '....khHHHHhk....'],
  side: ['...kHHHsssssk...', '...kHHssssksk...', '....kHssspsk....'],
};
const BODY = {
  down: ['....kkCCCCkk....', '...kCCCCCCCCk...', '..kskCcCCcCksk..', '...kkccccccKk...'],
  up: ['....kkCCCCkk....', '...kCCCCCCCCk...', '..kskCCCCCCksk..', '...kkccccccKk...'],
  side: ['.....kkCCCk.....', '....kCCCCCCk....', '....kCcCCsskk...', '....kcccccck....'],
};
const LEGS = {
  down: [['....kNNkkNNk....', '.....kk..kk.....'], ['....kNNkkNNk....', '.....kk.........'], ['....kNNkkNNk....', '.........kk.....']],
  side: [['.....kNNNNk.....', '......kkkk......'], ['....kNNkkNNk....', '....kk....kk....'], ['.....kNNNNk.....', '......kkkk......']],
};
function makePerson(def) {
  const pal = Object.assign({}, PAL, { H: def.hair, h: def.hairS, C: def.cloth, c: def.clothS, X: def.acc || '#5e9a5a', x: def.accS || '#3f7a44', N: def.boots || '#5e3424' });
  const st = PEOPLE_STYLE[def.style];
  const out = {};
  for (const dir of ['down', 'up', 'side']) {
    out[dir] = [0, 1, 2].map(f => {
      const face = FACE[dir].slice(), body = BODY[dir].slice(), top = st[dir].slice();
      if (def.mod) def.mod(dir, top, face, body);
      const legs = (dir === 'side' ? LEGS.side : LEGS.down)[f];
      return strSprite([...top, ...face, ...body, ...legs], pal);
    });
  }
  out.right = out.side;
  out.left = out.side.map(c => { const [m, g] = mkCanvas(16, 16); g.scale(-1, 1); g.drawImage(c, -16, 0); return m; });
  return out;
}
const repl = (s, i, str) => s.slice(0, i) + str + s.slice(i + str.length);
const PEOPLE = {
  pip: { style: 'hat', hair: '#8a5234', hairS: '#5e3424', cloth: '#5f8fc8', clothS: '#3e6f98', boots: '#5e3424',
    mod(dir, top, face, body) { if (dir !== 'up') body[0] = dir === 'side' ? '.....kkyyyk.....' : '....kkyyyykk....'; else body[0] = '....kkyyyykk....'; } },
  granny: { style: 'bun', hair: '#dcd8dc', hairS: '#a8a4b0', cloth: '#8a6fb0', clothS: '#5a4a7a', boots: '#4a2f3a',
    mod(dir, top, face) { if (dir === 'down') face[1] = '...ksKssssKsk...'; if (dir === 'side') face[1] = '...kHHssssKsk...'; } },
  bram: { style: 'bald', hair: '#8a5234', hairS: '#5e3424', cloth: '#6a9a58', clothS: '#3f7a44', boots: '#4a2f3a',
    mod(dir, top, face, body) {
      if (dir === 'down') { face[2] = '....kHHHHHHk....'; body[0] = '....kkHHHHkk....'; body[1] = '...kCCkHHkCCk...'; }
      if (dir === 'side') { face[2] = '....kHssHHHk....'; body[0] = '.....kkCHHk.....'; }
    } },
  tilly: { style: 'pigtails', hair: '#e07a3a', hairS: '#a8502a', cloth: '#f2c04a', clothS: '#c8902a', boots: '#8e3438' },
  fen: { style: 'hood', hair: '#4a2f3a', hairS: '#2b1d24', cloth: '#5e7a4a', clothS: '#3f5a3a', acc: '#4f8a52', accS: '#2f5e3c', boots: '#4a2f3a' },
  moll: { style: 'brim', hair: '#5e3424', hairS: '#3a2018', cloth: '#3e6f98', clothS: '#2c4f7a', acc: '#f2c04a', accS: '#c8902a', boots: '#2b1d24' },
  juni: { style: 'beret', hair: '#2b1d24', hairS: '#4a2f3a', cloth: '#efd8ae', clothS: '#c9a878', acc: '#c0504a', accS: '#8e3438', boots: '#5e3424' },
};
const SPR = {};
for (const k in PEOPLE) SPR[k] = makePerson(PEOPLE[k]);

// small critters as strings
const CRIT = {
  hen: ['................', '................', '.......kk.......', '......krrk......', '.....kwwwwk.....', '....kwwkwwk.....', '....kwwwwwyyk...', '.....kwwwwkk....', '...kkwwwwwwk....', '..kwwwwwwwwk....', '..kwewwwwwwk....', '..keewwwwwk.....', '...kkeeewk......', '.....kkkk.......', '......y.y.......', '.....yy.yy......'],
  snail: ['................', '................', '................', '................', '......kkkk......', '....kkoyyok.....', '...koyyoooyk....', '...kyokkkoyk....', 'k.koyok.koyk....', 'kkkoyoookoyk....', '.kkkyyyyyyk.....', 'kssskkkkkksk....', 'ksksssssssssk...', 'kssssssssssssk..', '.kkkkkkkkkkkkk..', '................'],
};
SPR.hen = [strSprite(CRIT.hen, PAL), strSprite(CRIT.hen, PAL, true)];
SPR.snail = [strSprite(CRIT.snail, PAL, true), strSprite(CRIT.snail, PAL)];

// ---------- Wanderkin (creatures) ----------
// drawn procedurally at 32px (portrait) and 16px (overworld) with the same recipe
function eyeAt(pb, x, y, s, blink, col = OUT) {
  if (blink) { pb.rect(x - (s > .7 ? 1 : 0), y + (s > .7 ? 1 : 0), s > .7 ? 3 : 1, 1, col); return; }
  if (s > .7) { pb.rect(x, y, 2, 3, col); pb.set(x, y, '#ffffff'); }
  else { pb.set(x, y, col); pb.set(x, y + 1, col); }
}
const KIN_DRAW = {
  pebbit(pb, s, f) {
    const E = (x, y, rx, ry, r, o) => pb.ell(x * s, y * s, Math.max(rx * s, .8), Math.max(ry * s, .8), r, o);
    E(11, 29, 3.4, 2.4, RAMP.stone.slice(0, 2)); E(21, 29, 3.4, 2.4, RAMP.stone.slice(0, 2));
    E(16, 20, 12, 9.5, RAMP.stone);
    // cracks & speckles
    if (s > .7) { pb.set(23, 15, '#5e5a6a'); pb.set(24, 16, '#5e5a6a'); pb.set(24, 17, '#5e5a6a'); pb.set(9, 25, '#5e5a6a'); pb.set(10, 26, '#5e5a6a'); pb.set(19, 26, '#8c8a96'); }
    // sprout
    pb.line(16 * s, 11 * s, 16 * s, 6 * s, '#3f7a44');
    E(12.5, 6, 3.4, 1.8, RAMP.moss); E(19.5, 5, 3.4, 1.8, RAMP.moss);
    eyeAt(pb, Math.round(12 * s), Math.round(18 * s), s, f);
    eyeAt(pb, Math.round(19 * s), Math.round(18 * s), s, f);
    if (s > .7) { pb.rect(8, 22, 2, 1, '#f09aa0'); pb.rect(22, 22, 2, 1, '#f09aa0'); pb.rect(15, 23, 2, 1, OUT); }
    else { pb.set(5, 11, '#f09aa0'); pb.set(11, 11, '#f09aa0'); }
  },
  mossbun(pb, s, f) {
    const E = (x, y, rx, ry, r, o) => pb.ell(x * s, y * s, Math.max(rx * s, .8), Math.max(ry * s, .8), r, o);
    E(10.5, 9, 3.4, 8, RAMP.moss, { edge: s > .7 ? '#3f7a44' : null }); E(21.5, 9, 3.4, 8, RAMP.moss, { edge: s > .7 ? '#3f7a44' : null });
    if (s > .7) { pb.ell(10.5, 10, 1.4, 5, '#f09aa0'); pb.ell(21.5, 10, 1.4, 5, '#f09aa0'); }
    E(11, 29.5, 3.5, 2.2, ['#2f5e3c', '#3f7a44']); E(21, 29.5, 3.5, 2.2, ['#2f5e3c', '#3f7a44']);
    E(16, 21, 12, 9.5, RAMP.moss);
    E(16, 25, 6.5, 4.5, RAMP.cream.slice(1));
    if (s > .7) { [[9, 16], [12, 13], [22, 15], [24, 21], [7, 22], [19, 12]].forEach(([x, y]) => pb.set(x, y, '#bfe28a')); pb.rect(24, 3, 2, 2, '#f09aa0'); pb.set(26, 4, '#f09aa0'); pb.set(24, 5, '#f09aa0'); pb.set(25, 4, '#ffd77a'); }
    else { pb.set(12, 2, '#f09aa0'); }
    eyeAt(pb, Math.round(11.5 * s), Math.round(18 * s), s, f);
    eyeAt(pb, Math.round(19.5 * s), Math.round(18 * s), s, f);
    if (s > .7) { pb.rect(15, 21, 2, 1, '#d86a7c'); pb.rect(8, 21, 2, 1, '#f09aa0'); pb.rect(23, 21, 2, 1, '#f09aa0'); }
    else pb.set(8, 11, '#d86a7c');
  },
  ploppet(pb, s, f, t = 0) {
    const E = (x, y, rx, ry, r, o) => pb.ell(x * s, y * s, Math.max(rx * s, .8), Math.max(ry * s, .8), r, o);
    // raincloud
    E(11, 6, 4.5, 3.2, RAMP.cloud); E(20, 6.5, 4.5, 3, RAMP.cloud); E(15.5, 4, 5, 3.6, RAMP.cloud);
    const dr = (t | 0) % 2;
    if (s > .7) { [[10, 11 + dr * 2], [15, 12 - dr], [20, 11 + dr]].forEach(([x, y]) => { pb.set(x, y, '#5fa8c8'); pb.set(x, y + 1, '#9fd6e0'); }); }
    else { pb.set(5, 6 + dr, '#5fa8c8'); pb.set(10, 7 - dr, '#5fa8c8'); }
    E(7, 28, 4, 2, RAMP.frog.slice(0, 2)); E(25, 28, 4, 2, RAMP.frog.slice(0, 2));
    E(16, 23, 12, 7.5, RAMP.frog);
    E(16, 26, 7, 3.5, RAMP.cream.slice(1));
    E(10.5, 16.5, 4.2, 4.2, RAMP.frog); E(21.5, 16.5, 4.2, 4.2, RAMP.frog);
    if (s > .7) {
      pb.ell(10.5, 16.5, 2.6, 2.6, '#fffbe8'); pb.ell(21.5, 16.5, 2.6, 2.6, '#fffbe8');
      if (f) { pb.rect(9, 17, 4, 1, OUT); pb.rect(20, 17, 4, 1, OUT); }
      else { pb.rect(10, 16, 2, 2, OUT); pb.rect(21, 16, 2, 2, OUT); }
      pb.line(11, 22, 21, 22, '#2f6f8a'); pb.set(10, 21, '#2f6f8a'); pb.set(22, 21, '#2f6f8a');
      pb.rect(7, 21, 2, 1, '#f09aa0'); pb.rect(23, 21, 2, 1, '#f09aa0');
    } else {
      pb.set(5, 8, f ? '#2f6f8a' : OUT); pb.set(10, 8, f ? '#2f6f8a' : OUT);
    }
  },
  lumoth(pb, s, f, t = 0) {
    const E = (x, y, rx, ry, r, o) => pb.ell(x * s, y * s, Math.max(rx * s, .8), Math.max(ry * s, .8), r, o);
    const fl = (t | 0) % 2 ? 0.5 : 0;
    E(7.5, 15 + fl, 7.5, 9, RAMP.lav, { lx: -0.3 }); E(24.5, 15 + fl, 7.5, 9, RAMP.lav, { lx: 0.3 });
    E(8, 25, 5, 4, RAMP.lav); E(24, 25, 5, 4, RAMP.lav);
    if (s > .7) { pb.ell(6.5, 14, 2.4, 2.4, '#f2b04a'); pb.ell(25.5, 14, 2.4, 2.4, '#f2b04a'); pb.set(6, 13, '#fff4c0'); pb.set(25, 13, '#fff4c0'); }
    else { pb.set(3, 7, '#f2b04a'); pb.set(12, 7, '#f2b04a'); }
    // antennae
    pb.line(14 * s, 9 * s, 11 * s, 3 * s, '#5a4a7a'); pb.line(18 * s, 9 * s, 21 * s, 3 * s, '#5a4a7a');
    E(10.5, 2.5, 1.6, 1.6, RAMP.amber); E(21.5, 2.5, 1.6, 1.6, RAMP.amber);
    E(16, 19, 6.5, 9, RAMP.cream);
    E(16, 13, 7, 3.2, RAMP.cream);
    if (s > .7) { pb.set(12, 13, '#fffbe8'); pb.set(19, 12, '#fffbe8'); pb.set(14, 24, '#d9b98a'); pb.set(17, 26, '#d9b98a'); }
    // sleepy eyes: half-lidded unless blink
    if (s > .7) {
      if (f) { pb.rect(12, 18, 3, 1, OUT); pb.rect(18, 18, 3, 1, OUT); }
      else { pb.rect(12, 17, 3, 1, OUT); pb.rect(13, 18, 2, 1, OUT); pb.rect(18, 17, 3, 1, OUT); pb.rect(18, 18, 2, 1, OUT); }
      pb.rect(11, 20, 2, 1, '#f09aa0'); pb.rect(20, 20, 2, 1, '#f09aa0');
    } else { pb.set(6, 9, OUT); pb.set(9, 9, OUT); }
  },
  kettlecrab(pb, s, f, t = 0) {
    const E = (x, y, rx, ry, r, o) => pb.ell(x * s, y * s, Math.max(rx * s, .8), Math.max(ry * s, .8), r, o);
    // legs
    if (s > .7) { [[6, 26, 3, 30], [9, 28, 7, 31], [26, 26, 29, 30], [23, 28, 25, 31]].forEach(([a, b, c, d]) => pb.line(a, b, c, d, '#8e3438')); }
    else { pb.set(3, 15, '#8e3438'); pb.set(12, 15, '#8e3438'); }
    // claws
    E(4.5, 19, 4, 3.4, RAMP.crab); E(27.5, 19, 4, 3.4, RAMP.crab);
    if (s > .7) { pb.rect(2, 17, 3, 1, OUT); pb.rect(27, 17, 3, 1, OUT); }
    E(16, 25, 10, 5.5, RAMP.crab);
    // teapot shell
    E(16, 15, 9.5, 7.5, RAMP.cream);
    if (s > .7) {
      for (let x = 7; x <= 25; x++) { if (pb.get(x, 16)) pb.set(x, 16, '#5fa8c8'); if (pb.get(x, 17)) pb.set(x, 17, (x % 3) ? '#3e6f98' : '#5fa8c8'); }
      pb.line(25, 12, 29, 8, '#efd8ae'); pb.line(25, 13, 29, 9, '#d9b98a'); pb.set(30, 7, '#efd8ae');
    } else { for (let x = 4; x <= 12; x++) if (pb.get(x, 8)) pb.set(x, 8, '#5fa8c8'); pb.set(13, 5, '#efd8ae'); pb.set(14, 4, '#efd8ae'); }
    E(16, 8, 4.5, 2, RAMP.cream); E(16, 5.5, 1.6, 1.6, RAMP.crab);
    // eyes on stalks
    if (s > .7) {
      pb.rect(12, 21, 1, 2, '#8e3438'); pb.rect(19, 21, 1, 2, '#8e3438');
      pb.ell(12.5, 21, 2.2, 2.2, '#fffbe8'); pb.ell(19.5, 21, 2.2, 2.2, '#fffbe8');
      if (f) { pb.rect(11, 21, 3, 1, OUT); pb.rect(18, 21, 3, 1, OUT); }
      else { pb.rect(12, 20, 1, 2, OUT); pb.rect(19, 20, 1, 2, OUT); pb.rect(11, 19, 3, 1, '#8e3438'); pb.rect(18, 19, 3, 1, '#8e3438'); }
      pb.rect(15, 26, 2, 1, OUT);
    } else { pb.set(6, 11, f ? '#8e3438' : OUT); pb.set(9, 11, f ? '#8e3438' : OUT); }
  },
};
function makeKin(id, size, blink, t) {
  const s = size / 32;
  const pb = new PB(size, size);
  KIN_DRAW[id](pb, s, blink, t);
  pb.outline(OUT);
  return pb.canvas();
}
const KINART = {};
for (const id in KIN_DRAW) {
  KINART[id] = {
    small: [makeKin(id, 16, 0, 0), makeKin(id, 16, 0, 1), makeKin(id, 16, 1, 0)],
    big: [makeKin(id, 32, 0, 0), makeKin(id, 32, 0, 1), makeKin(id, 32, 1, 0)],
  };
}

// ---------- tiles ----------
const THEME = {
  village: { g: ['#5e9e4a', '#6eac52', '#4f8a44', '#8cc45e'], path: ['#e3c28a', '#d1aa72', '#efd6a4'], tree: 'leaf' },
  meadow: { g: ['#6aa84e', '#7cb85a', '#5a9646', '#9ccc6a'], path: ['#e3c28a', '#d1aa72', '#efd6a4'], tree: 'leaf' },
  forest: { g: ['#3a6a4e', '#447a54', '#2f5a44', '#5a8e5e'], path: ['#7a6a4e', '#6a5a42', '#8e7c5a'], tree: 'pine' },
  shore: { g: ['#7aae58', '#8cbc62', '#6a9e4e', '#a8d070'], path: ['#e3c28a', '#d1aa72', '#efd6a4'], tree: 'leaf' },
  hill: { g: ['#6a8e58', '#7a9e60', '#5a7e4e', '#94b06a'], path: ['#d8b484', '#c49c6c', '#e8c898'], tree: 'leaf' },
  home: { g: ['#6aa84e', '#7cb85a', '#5a9646', '#9ccc6a'], path: ['#e3c28a', '#d1aa72', '#efd6a4'], tree: 'leaf' },
};
const SOLID_TILES = new Set(['T', 'k', 'r', 'o', 'f', 'L', '~', '#', 'X']);
function drawGrass(g, X, Y, th, x, y, rich) {
  g.fillStyle = th.g[0]; g.fillRect(X, Y, 16, 16);
  for (let i = 0; i < 7; i++) {
    const hx = Math.floor(hash(x, y, i) * 15), hy = Math.floor(hash(x, y, i + 9) * 14);
    const c = hash(x, y, i + 20) < 0.5 ? th.g[1] : th.g[2];
    g.fillStyle = c; g.fillRect(X + hx, Y + hy, 1, 2); g.fillRect(X + hx + 1, Y + hy + 1, 1, 1);
  }
  if (hash(x, y, 50) < 0.25) { g.fillStyle = th.g[3]; const hx = Math.floor(hash(x, y, 51) * 12) + 2, hy = Math.floor(hash(x, y, 52) * 10) + 3; g.fillRect(X + hx, Y + hy, 1, 2); g.fillRect(X + hx - 1, Y + hy + 1, 1, 1); g.fillRect(X + hx + 1, Y + hy + 1, 1, 1); }
}
function flower(g, X, Y, col) {
  g.fillStyle = col; g.fillRect(X, Y - 1, 1, 1); g.fillRect(X - 1, Y, 1, 1); g.fillRect(X + 1, Y, 1, 1); g.fillRect(X, Y + 1, 1, 1);
  g.fillStyle = '#ffd77a'; g.fillRect(X, Y, 1, 1);
}
const FLOWER_COLS = ['#fff4d6', '#f09aa0', '#c4b0e0', '#ffd77a', '#e07a5a'];
// pre-render a map's ground (everything flat) into one canvas
function renderGround(map) {
  const th = THEME[map.theme];
  const [c, g] = mkCanvas(map.w * T, map.h * T);
  const at = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h) ? null : map.rows[y][x];
  const isPath = ch => ch === '=';
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const ch = at(x, y), X = x * T, Y = y * T;
    if (map.theme === 'home') { drawIndoor(g, ch, X, Y, x, y, at); continue; }
    if (ch === 's' || ch === '~' || (map.theme === 'shore' && ch !== '.' && ch !== ',' && ch !== '*' && ch !== 'T' && ch !== 'k' && ch !== ';')) {
      drawSand(g, X, Y, x, y);
    } else drawGrass(g, X, Y, th, x, y);
    if (ch === '=' || ch === 'B') {
      g.fillStyle = th.path[0]; g.fillRect(X, Y, 16, 16);
      for (let i = 0; i < 4; i++) { g.fillStyle = hash(x, y, i + 3) < .5 ? th.path[1] : th.path[2]; g.fillRect(X + Math.floor(hash(x, y, i) * 14), Y + Math.floor(hash(x, y, i + 7) * 14), 2, 1); }
      // soft grass edges
      const nb = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      nb.forEach(([dx, dy]) => {
        const n = at(x + dx, y + dy);
        if (n === null || isPath(n) || n === 'B' || n === 's' || n === '~') return;
        g.fillStyle = th.g[0];
        for (let i = 0; i < 16; i++) {
          const d = (hash(x * 3 + dx, y * 3 + dy, i) < 0.5 ? 1 : 2) + (i % 5 === 0 ? 1 : 0);
          if (dy === -1) g.fillRect(X + i, Y, 1, d); if (dy === 1) g.fillRect(X + i, Y + 16 - d, 1, d);
          if (dx === -1) g.fillRect(X, Y + i, d, 1); if (dx === 1) g.fillRect(X + 16 - d, Y + i, d, 1);
        }
      });
    }
    if (ch === ',' || ch === '*') {
      const n = ch === '*' ? 5 : 2;
      for (let i = 0; i < n; i++) flower(g, X + 2 + Math.floor(hash(x, y, i + 30) * 12), Y + 2 + Math.floor(hash(x, y, i + 40) * 12), FLOWER_COLS[Math.floor(hash(x, y, i + 60) * (map.theme === 'forest' ? 3 : 5))]);
    }
    if (ch === 'm') { // mushrooms
      for (let i = 0; i < 2; i++) {
        const mx = X + 3 + Math.floor(hash(x, y, i) * 9), my = Y + 5 + Math.floor(hash(x, y, i + 4) * 8);
        g.fillStyle = '#efd8ae'; g.fillRect(mx + 1, my + 2, 2, 3);
        g.fillStyle = OUT; g.fillRect(mx - 1, my, 6, 3); g.fillStyle = i ? '#c4b0e0' : '#e07a5a'; g.fillRect(mx, my, 4, 2);
        g.fillStyle = '#fff4d6'; g.fillRect(mx + 1, my, 1, 1);
      }
    }
    if (ch === 'f') drawFence(g, X, Y, at(x - 1, y) === 'f', at(x + 1, y) === 'f', at(x, y - 1) === 'f', at(x, y + 1) === 'f');
    if (ch === 'r') drawRock(g, X, Y, x, y);
    if (ch === 'k') { g.fillStyle = '#0003'; g.fillRect(X + 2, Y + 13, 12, 2); g.drawImage(BUSH, X, Y); }
    if (ch === 'o') g.drawImage(STUMP, X, Y);
    if (ch === 'B') drawBridge(g, X, Y, at(x - 1, y) === '~' || at(x + 1, y) === '~');
    if (ch === '~') { g.fillStyle = '#3e6f98'; g.fillRect(X, Y, 16, 16); }
  }
  return c;
}
function drawSand(g, X, Y, x, y) {
  g.fillStyle = '#efd8a4'; g.fillRect(X, Y, 16, 16);
  for (let i = 0; i < 5; i++) { g.fillStyle = hash(x, y, i + 5) < .5 ? '#d9bc84' : '#fff1c8'; g.fillRect(X + Math.floor(hash(x, y, i) * 15), Y + Math.floor(hash(x, y, i + 9) * 15), 1, 1); }
  if (hash(x, y, 77) < 0.06) { g.fillStyle = '#f09aa0'; g.fillRect(X + 6, Y + 8, 3, 2); g.fillStyle = '#fff4d6'; g.fillRect(X + 6, Y + 8, 1, 1); }
}
function drawFence(g, X, Y, l, r, u, d) {
  g.fillStyle = '#0003'; g.fillRect(X + 3, Y + 13, 10, 2);
  if (l || r || (!u && !d)) {
    g.fillStyle = OUT; g.fillRect(l ? X : X + 6, Y + 4, (l ? 6 : 0) + (r ? 10 : 4), 3); g.fillRect(l ? X : X + 6, Y + 9, (l ? 6 : 0) + (r ? 10 : 4), 3);
    g.fillStyle = '#c99b62'; g.fillRect(l ? X : X + 6, Y + 5, (l ? 6 : 0) + (r ? 10 : 4), 1); g.fillRect(l ? X : X + 6, Y + 10, (l ? 6 : 0) + (r ? 10 : 4), 1);
  }
  if (u || d) { g.fillStyle = OUT; g.fillRect(X + 6, u ? Y : Y + 4, 4, (u ? 4 : 0) + (d ? 12 : 8)); g.fillStyle = '#a8703f'; g.fillRect(X + 7, u ? Y : Y + 4, 2, (u ? 4 : 0) + (d ? 12 : 8)); }
  g.fillStyle = OUT; g.fillRect(X + 5, Y + 1, 6, 13);
  g.fillStyle = '#a8703f'; g.fillRect(X + 6, Y + 2, 4, 11); g.fillStyle = '#c99b62'; g.fillRect(X + 6, Y + 2, 1, 11); g.fillStyle = '#e3c28a'; g.fillRect(X + 6, Y + 2, 4, 1);
}
let ROCK = null;
function drawRock(g, X, Y, x, y) {
  if (!ROCK) { const pb = new PB(16, 16); pb.ell(8, 9, 6.5, 5, RAMP.stone); pb.set(5, 7, '#dedae0'); pb.ell(11, 11, 2, 1.4, RAMP.moss); pb.outline(); ROCK = pb.canvas(); }
  g.fillStyle = '#0003'; g.fillRect(X + 2, Y + 13, 12, 2);
  g.drawImage(ROCK, X, Y);
}
function drawBridge(g, X, Y, horiz) {
  g.fillStyle = '#3e6f98'; g.fillRect(X, Y, 16, 16);
  g.fillStyle = OUT; g.fillRect(X, Y + 1, 16, 14);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#a8703f' : '#b8804a'; if (horiz) g.fillRect(X + i * 4, Y + 2, 3, 12); else g.fillRect(X, Y + 2 + i * 3, 16, 2); }
  g.fillStyle = '#6e4028'; g.fillRect(X, Y + 2, 16, 1); g.fillRect(X, Y + 13, 16, 1);
}
function drawIndoor(g, ch, X, Y, x, y, at) {
  if (ch === '#') {
    const below = at(x, y + 1);
    if (below && below !== '#') { // wall face
      g.fillStyle = '#e8c89a'; g.fillRect(X, Y, 16, 16);
      for (let i = 0; i < 16; i += 4) { g.fillStyle = '#dcb886'; g.fillRect(X + i, Y, 1, 13); }
      g.fillStyle = '#8a5234'; g.fillRect(X, Y + 12, 16, 4); g.fillStyle = '#a8703f'; g.fillRect(X, Y + 12, 16, 1);
    } else { g.fillStyle = '#4a2f3a'; g.fillRect(X, Y, 16, 16); g.fillStyle = '#5e3a44'; g.fillRect(X + 2, Y + 2, 12, 12); }
    if (at(x, y - 1) === '#' && below && below !== '#') { /* upper wall row edge */ }
    return;
  }
  g.fillStyle = '#b8804a'; g.fillRect(X, Y, 16, 16);
  g.fillStyle = '#a06c3e'; for (let i = 0; i < 16; i += 4) g.fillRect(X, Y + i + 3, 16, 1);
  g.fillStyle = '#c8905a'; g.fillRect(X + ((y * 7) % 16), Y + 1, 5, 1);
  g.fillStyle = '#8a5a34'; g.fillRect(X + ((y * 5 + 3) % 14), Y + (y % 2 ? 0 : 4), 1, 3);
  if (ch === 'R') {
    g.fillStyle = '#a8403f'; g.fillRect(X, Y, 16, 16);
    const L = at(x - 1, y) !== 'R', Rr = at(x + 1, y) !== 'R', U = at(x, y - 1) !== 'R', D = at(x, y + 1) !== 'R';
    g.fillStyle = '#f2b04a';
    if (L) g.fillRect(X + 1, Y, 1, 16); if (Rr) g.fillRect(X + 14, Y, 1, 16); if (U) g.fillRect(X, Y + 1, 16, 1); if (D) g.fillRect(X, Y + 14, 16, 1);
    g.fillStyle = '#c85a4a'; for (let i = 0; i < 16; i += 4) g.fillRect(X + i + ((y % 2) * 2), Y + 7, 2, 2);
  }
  if (ch === 'd') { g.fillStyle = '#6a9a58'; g.fillRect(X + 2, Y + 3, 12, 10); g.fillStyle = '#4f7a44'; g.fillRect(X + 3, Y + 4, 10, 8); g.fillStyle = '#8cc45e'; g.fillRect(X + 4, Y + 7, 8, 1); }
}

// animated water (drawn per frame over visible water tiles)
function drawWater(g, X, Y, x, y, t, at) {
  g.fillStyle = '#4a86b0'; g.fillRect(X, Y, 16, 16);
  const ph = Math.floor(t / 30);
  g.fillStyle = '#5fa0c4';
  for (let i = 0; i < 2; i++) {
    const wx = (Math.floor(hash(x, y, i) * 12) + ph + i * 3) % 14, wy = 3 + i * 7 + Math.floor(hash(x, y, i + 2) * 3);
    g.fillRect(X + wx, Y + wy, 4, 1);
  }
  if ((ph + x * 3 + y) % 7 === 0) { g.fillStyle = '#c8ecf0'; g.fillRect(X + 4 + (x % 7), Y + 6, 2, 1); }
  // shores
  const land = (dx, dy) => { const n = at(x + dx, y + dy); return n !== null && n !== '~' && n !== 'B'; };
  const fo = (Math.floor(t / 40) % 2);
  g.fillStyle = '#9fd6e0';
  if (land(0, -1)) { g.fillStyle = '#2c4f7a'; g.fillRect(X, Y, 16, 2); g.fillStyle = '#9fd6e0'; g.fillRect(X, Y + 2 + fo, 16, 1); }
  if (land(0, 1)) { g.fillStyle = '#9fd6e0'; g.fillRect(X, Y + 14 - fo, 16, 1); g.fillStyle = '#e8f6f4'; g.fillRect(X, Y + 15, 16, 1); }
  if (land(-1, 0)) { g.fillStyle = '#2c4f7a'; g.fillRect(X, Y, 2, 16); g.fillStyle = '#9fd6e0'; g.fillRect(X + 2 + fo, Y, 1, 16); }
  if (land(1, 0)) { g.fillStyle = '#2c4f7a'; g.fillRect(X + 14, Y, 2, 16); g.fillStyle = '#9fd6e0'; g.fillRect(X + 13 - fo, Y, 1, 16); }
}
// tall grass overlay (animated sway); drawn over entities' lower half
function drawTallGrass(g, X, Y, x, y, t, th, front) {
  const sway = Math.round(Math.sin(t / 25 + x * 0.9 + y * 0.6) * 1);
  const cols = [th.g[2], th.g[1], th.g[3]];
  for (let i = 0; i < 5; i++) {
    const bx = X + 1 + i * 3, by = Y + (front ? 9 : 3) + ((i + x) % 2) * 2;
    g.fillStyle = OUT; g.fillRect(bx + sway, by - 1, 2, 1);
    g.fillStyle = cols[(i + y) % 3]; g.fillRect(bx, by, 2, (front ? 7 : 13) - ((i + x) % 2) * 2); g.fillRect(bx + sway, by - 1, 1, 2);
  }
}

// ---------- big objects ----------
function makeTree(kind, v) {
  const pb = new PB(22, 28);
  if (kind === 'pine') {
    pb.rect(9, 21, 4, 6, '#4a2a1e'); pb.rect(10, 21, 1, 6, '#6e4028');
    [[11, 19, 10, 5], [11, 14, 8, 5], [11, 9, 6, 5], [11, 5, 4, 4]].forEach(([cx, cy, rx, ry]) => pb.ell(cx, cy, rx, ry, RAMP.pine));
  } else {
    pb.rect(9, 20, 4, 7, '#6e4028'); pb.rect(10, 20, 1, 7, '#8a5234'); pb.set(8, 26, '#6e4028'); pb.set(13, 26, '#6e4028');
    pb.ell(11, 12, 10.5, 9.5, RAMP.leaf);
    pb.ell(6 + v, 9, 4, 3.5, RAMP.leaf); pb.ell(15 - v, 7, 4.5, 3.5, RAMP.leaf); pb.ell(11, 16, 6, 3.5, RAMP.leaf, { ly: -1.2 });
    if (v === 1) { pb.set(6, 14, '#e07a5a'); pb.set(15, 11, '#e07a5a'); pb.set(12, 17, '#e07a5a'); }
  }
  pb.outline();
  return pb.canvas();
}
const TREES = { leaf: [makeTree('leaf', 0), makeTree('leaf', 1)], pine: [makeTree('pine', 0), makeTree('pine', 1)] };
const BUSH = (() => { const pb = new PB(16, 16); pb.ell(8, 9, 7, 6, RAMP.leaf); pb.ell(5, 7, 3, 3, RAMP.leaf); pb.ell(11, 7, 3, 3, RAMP.leaf); [[5, 10], [10, 9], [8, 6]].forEach(([x, y]) => { pb.set(x, y, '#c0504a'); pb.set(x, y - 1, '#f09aa0'); }); pb.outline(); return pb.canvas(); })();
const STUMP = (() => { const pb = new PB(16, 16); pb.ell(8, 11, 6, 4, RAMP.bark); pb.rect(2, 7, 12, 4, '#6e4028'); pb.ell(8, 7, 6, 3, ['#c99b62', '#d9b47a', '#e3c28a']); pb.ell(8, 7, 3, 1.4, '#a8703f'); pb.set(8, 7, '#c99b62'); pb.outline(); return pb.canvas(); })();
function makeLamp() {
  const pb = new PB(10, 30);
  pb.rect(4, 10, 2, 18, '#4a2f3a'); pb.rect(3, 26, 4, 3, '#4a2f3a');
  pb.rect(2, 3, 6, 7, '#5e3a44'); pb.rect(3, 4, 4, 5, '#f2b04a'); pb.rect(3, 4, 2, 2, '#fff4c0');
  pb.rect(1, 2, 8, 1, '#4a2f3a'); pb.rect(3, 1, 4, 1, '#4a2f3a');
  pb.outline(); return pb.canvas();
}
const LAMP = makeLamp();
const SIGN = (() => {
  const pb = new PB(16, 16);
  pb.rect(7, 9, 2, 6, '#6e4028');
  pb.rect(2, 2, 12, 8, '#a8703f'); pb.rect(2, 2, 12, 1, '#c99b62'); pb.rect(2, 9, 12, 1, '#6e4028');
  pb.rect(4, 4, 7, 1, '#5e3424'); pb.rect(4, 6, 5, 1, '#5e3424');
  pb.outline(); return pb.canvas();
})();
const WELL = (() => {
  const pb = new PB(32, 36);
  pb.rect(5, 6, 2, 22, '#6e4028'); pb.rect(25, 6, 2, 22, '#6e4028');
  // roof
  for (let i = 0; i < 7; i++) pb.rect(3 + i, 1 + i, 26 - i * 2, 1, i % 2 ? '#a8403f' : '#c85a4a');
  pb.rect(2, 7, 28, 2, '#7a2c32');
  pb.rect(10, 12, 12, 1, '#4a2f3a'); pb.rect(15, 12, 1, 6, '#a8a4b0'); pb.rect(14, 18, 3, 3, '#8a5234');
  pb.ell(16, 26, 12, 6, RAMP.stone);
  pb.ell(16, 24, 9, 3, '#2c4f7a');
  for (let x = 6; x < 28; x += 4) pb.rect(x, 28, 1, 3, '#5e5a6a');
  pb.outline(); return pb.canvas();
})();
const MINT = (() => {
  const pb = new PB(16, 16);
  [[5, 9, -2], [8, 6, 0], [11, 9, 2], [8, 11, 0]].forEach(([x, y, d]) => { pb.ell(x, y, 2.6, 3.2, ['#2f8a5e', '#4fb07a', '#8ee0a8', '#c8f6d6']); });
  pb.line(8, 14, 8, 8, '#2f6a4a');
  pb.outline(); return pb.canvas();
})();
const LILY = (() => { const pb = new PB(16, 16); pb.ell(8, 11, 7, 3.6, ['#2f6a3a', '#3f8a4a', '#6eac52']); pb.rect(8, 8, 1, 3, null); pb.set(12, 9, '#f09aa0'); pb.set(13, 9, '#fff4d6'); return pb.canvas(); })();
function makeGate(open) {
  const pb = new PB(32, 30);
  pb.rect(0, 4, 6, 26, '#8c8a96'); pb.rect(26, 4, 6, 26, '#8c8a96'); pb.rect(0, 4, 2, 26, '#b4b0b8'); pb.rect(26, 4, 2, 26, '#b4b0b8');
  pb.rect(0, 2, 6, 3, '#5e5a6a'); pb.rect(26, 2, 6, 3, '#5e5a6a'); pb.ell(3, 1.5, 2, 1.5, RAMP.amber); pb.ell(29, 1.5, 2, 1.5, RAMP.amber);
  if (!open) {
    for (let x = 7; x < 26; x += 3) { pb.rect(x, 9, 2, 20, '#8a5234'); pb.set(x, 9, '#a8703f'); }
    pb.rect(6, 12, 20, 2, '#6e4028'); pb.rect(6, 23, 20, 2, '#6e4028');
    pb.ell(16, 18, 3, 3, RAMP.amber); pb.set(16, 18, '#5e3424');
    // five little sockets
    for (let i = 0; i < 5; i++) pb.set(10 + i * 3, 7, '#5e3424');
  } else {
    pb.rect(6, 9, 2, 20, '#8a5234'); pb.rect(24, 9, 2, 20, '#8a5234');
  }
  pb.outline(); return pb.canvas();
}
const GATE = [makeGate(false), makeGate(true)];
function makeLanternTree(lit) {
  const pb = new PB(64, 76);
  // trunk & roots
  pb.rect(26, 44, 12, 26, '#6e4028'); pb.rect(28, 44, 3, 26, '#8a5234'); pb.rect(34, 50, 2, 16, '#4a2a1e');
  pb.ell(32, 70, 14, 4, RAMP.bark); pb.ell(20, 71, 6, 3, RAMP.bark); pb.ell(44, 71, 6, 3, RAMP.bark);
  pb.ell(32, 24, 30, 21, RAMP.leaf);
  [[14, 18, 11, 9], [48, 16, 12, 9], [32, 9, 13, 8], [22, 34, 11, 7], [43, 34, 11, 7]].forEach(([x, y, rx, ry]) => pb.ell(x, y, rx, ry, RAMP.leaf));
  pb.outline();
  // lanterns hang below canopy
  const L = [[12, 38], [24, 44], [40, 44], [52, 38], [32, 40], [18, 26], [46, 26]];
  L.forEach(([x, y], i) => {
    pb.line(x, y - 6, x, y - 2, '#4a2f3a');
    pb.rect(x - 2, y - 2, 5, 6, OUT);
    if (lit) { pb.rect(x - 1, y - 1, 3, 4, '#f2b04a'); pb.set(x - 1, y - 1, '#fff4c0'); pb.set(x, y - 1, '#ffd77a'); }
    else { pb.rect(x - 1, y - 1, 3, 4, '#8c8a96'); pb.set(x - 1, y - 1, '#b4b0b8'); }
  });
  return pb.canvas();
}
const LTREE = [makeLanternTree(false), makeLanternTree(true)];

// houses: w tiles wide, 4 tiles tall (2 roof, 2 wall); chimney sticks up 10px
function makeHouse(w, roofKey, opts = {}) {
  const pw = w * 16 + 4, ph = 4 * 16 + 10;
  const pb = new PB(pw, ph);
  const R = RAMP[roofKey];
  const ox = 2, top = 10;
  // walls
  pb.rect(ox + 1, top + 30, w * 16 - 2, 34, '#efd8ae');
  for (let y = top + 34; y < top + 64; y += 6) for (let x = ox + 1; x < ox + w * 16 - 1; x += 1) if (hash(x, y) < 0.04) pb.set(x, y, '#d9b98a');
  pb.rect(ox + 1, top + 30, w * 16 - 2, 2, '#c9a878');
  // timber beams
  pb.rect(ox + 1, top + 30, 2, 34, '#8a5234'); pb.rect(ox + w * 16 - 3, top + 30, 2, 34, '#8a5234');
  pb.rect(ox + 1, top + 61, w * 16 - 2, 3, '#8c8a96'); pb.rect(ox + 1, top + 61, w * 16 - 2, 1, '#b4b0b8');
  // door
  const dx = ox + opts.door * 16 + 3;
  pb.rect(dx - 1, top + 41, 12, 23, OUT);
  pb.rect(dx, top + 42, 10, 22, opts.doorCol || '#8a5234');
  pb.rect(dx + 1, top + 43, 3, 20, '#a8703f'); pb.rect(dx + 6, top + 43, 3, 20, '#a8703f');
  pb.set(dx + 7, top + 53, '#ffd77a'); pb.set(dx + 8, top + 53, '#f2b04a');
  pb.rect(dx - 2, top + 62, 14, 2, '#b4b0b8');
  // windows
  (opts.windows || []).forEach(wx => {
    const X = ox + wx * 16 + 2;
    pb.rect(X - 1, top + 38, 14, 12, OUT);
    pb.rect(X, top + 39, 12, 10, '#ffd77a'); pb.rect(X, top + 39, 12, 3, '#fff4c0');
    pb.rect(X + 5, top + 39, 2, 10, '#8a5234'); pb.rect(X, top + 43, 12, 1, '#8a5234');
    pb.rect(X - 2, top + 50, 16, 3, '#8a5234'); pb.rect(X - 2, top + 50, 16, 1, '#a8703f');
    for (let i = 0; i < 5; i++) { pb.set(X - 1 + i * 3, top + 49, i % 2 ? '#f09aa0' : '#e07a5a'); pb.set(X + i * 3, top + 48, '#6eac52'); }
  });
  // chimney
  const cx = ox + (opts.chimney ?? (w - 1)) * 16 + 2;
  pb.rect(cx, top - 8, 8, 16, '#8c8a96'); pb.rect(cx, top - 8, 8, 2, '#5e5a6a'); pb.rect(cx, top - 6, 2, 14, '#b4b0b8');
  // roof (shingles, overhang)
  for (let y = 0; y < 31; y++) {
    const inset = Math.max(0, 6 - y);
    for (let x = -1 + inset; x < w * 16 + 1 - inset; x++) {
      const row = Math.floor(y / 5);
      const sc = ((x + (row % 2) * 4) % 8);
      let c = R[1];
      if (y % 5 === 4) c = R[0];
      else if (sc === 0) c = R[0];
      else if (y % 5 === 0) c = R[2];
      if (y < 2) c = R[3];
      pb.set(ox + x, top + y, c);
    }
  }
  pb.rect(ox - 1, top + 30, w * 16 + 2, 1, R[0]);
  if (opts.sign) { // shop sign: teacup
    const sx = dx + 13;
    pb.rect(sx, top + 34, 12, 9, '#a8703f'); pb.rect(sx, top + 34, 12, 1, '#c99b62');
    pb.rect(sx + 3, top + 37, 5, 4, '#fff4d6'); pb.set(sx + 8, top + 38, '#fff4d6'); pb.set(sx + 9, top + 39, '#fff4d6'); pb.rect(sx + 2, top + 41, 7, 1, '#fff4d6');
  }
  pb.outline();
  return pb.canvas();
}
// interior furniture
const FURN = {
  bed: (() => { const pb = new PB(16, 32); pb.rect(1, 2, 14, 28, '#8a5234'); pb.rect(2, 3, 12, 6, '#fff4d6'); pb.rect(2, 9, 12, 19, '#c85a4a'); for (let y = 11; y < 28; y += 4) pb.rect(2, y, 12, 1, '#e07a5a'); pb.rect(2, 9, 12, 1, '#fff4d6'); pb.outline(); return pb.canvas(); })(),
  hearth: (() => { const pb = new PB(32, 32); pb.rect(0, 4, 32, 28, '#8c8a96'); for (let y = 6; y < 30; y += 5) for (let x = (y % 2) * 3; x < 32; x += 7) pb.rect(x, y, 6, 4, '#a8a4b0'); pb.rect(6, 14, 20, 18, OUT); pb.rect(8, 16, 16, 16, '#4a2f3a'); pb.rect(0, 2, 32, 4, '#6e4028'); pb.rect(0, 2, 32, 1, '#a8703f'); pb.outline(); return pb.canvas(); })(),
  shelf: (() => { const pb = new PB(32, 32); pb.rect(1, 2, 30, 29, '#6e4028'); const bc = ['#c0504a', '#5fa8c8', '#f2b04a', '#8a6fb0', '#6eac52', '#e07a5a']; for (let r = 0; r < 3; r++) { pb.rect(2, 10 + r * 9, 28, 1, '#4a2a1e'); for (let x = 3; x < 29; x += 3) if (hash(x, r) > 0.15) pb.rect(x, 4 + r * 9, 2, 6 - Math.floor(hash(r, x) * 2), bc[Math.floor(hash(x, r, 2) * 6)]); } pb.outline(); return pb.canvas(); })(),
  table: (() => { const pb = new PB(32, 20); pb.rect(1, 2, 30, 10, '#a8703f'); pb.rect(1, 2, 30, 2, '#c99b62'); pb.rect(3, 12, 3, 7, '#6e4028'); pb.rect(26, 12, 3, 7, '#6e4028'); pb.rect(11, 3, 10, 4, '#fff4d6'); pb.rect(13, 1, 2, 3, '#fff4d6'); pb.set(17, 1, '#fff4d6'); pb.rect(22, 4, 4, 3, '#e07a5a'); pb.outline(); return pb.canvas(); })(),
  plant: (() => { const pb = new PB(16, 24); pb.rect(4, 15, 8, 8, '#c0504a'); pb.rect(4, 15, 8, 2, '#e07a5a'); pb.ell(8, 9, 6, 6, RAMP.leaf); pb.ell(4, 6, 3, 4, RAMP.leaf); pb.ell(12, 5, 3, 4, RAMP.leaf); pb.outline(); return pb.canvas(); })(),
  window: (() => { const pb = new PB(16, 14); pb.rect(1, 1, 14, 12, '#8a5234'); pb.rect(2, 2, 12, 10, '#9fd6e0'); pb.rect(2, 2, 12, 3, '#c8ecf0'); pb.rect(7, 2, 2, 10, '#8a5234'); pb.rect(0, 0, 16, 1, '#c85a4a'); pb.rect(0, 1, 3, 9, '#e07a5a'); pb.rect(13, 1, 3, 9, '#e07a5a'); pb.outline(); return pb.canvas(); })(),
};
function fireFrame(t) { // tiny animated flame for the hearth
  const pb = new PB(14, 12);
  const f = Math.floor(t / 8) % 3;
  pb.ell(7, 8, 5, 4, ['#c0504a', '#e07a5a', '#f2b04a', '#ffd77a']);
  pb.ell(7 + (f - 1), 5, 2.5, 4, ['#e07a5a', '#f2b04a', '#ffd77a', '#fff4c0']);
  pb.rect(2, 10, 10, 2, '#6e4028');
  return pb;
}
const FIRE = [0, 8, 16].map(t => fireFrame(t).canvas());

// rhythm arrows (14x14)
function makeArrow(dir, ramp) {
  const pb = new PB(14, 14);
  const shape = ['......##......', '.....####.....', '....######....', '...########...', '..##########..', '.############.', '....######....', '....######....', '....######....', '....######....', '....######....', '..............'];
  for (let y = 0; y < shape.length; y++) for (let x = 0; x < 14; x++) if (shape[y][x] === '#') {
    let X = x, Y = y + 1;
    if (dir === 'down') Y = 13 - Y; if (dir === 'left') { const t = X; X = Y; Y = t; } if (dir === 'right') { const t = X; X = 13 - Y; Y = t; }
    pb.set(X, Y, ramp[1]);
  }
  // shade
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { if (pb.get(x, y) && !pb.get(x - 1, y - 1)) pb.set(x, y, ramp[2]); }
  pb.outline(OUT);
  return pb.canvas();
}
const ARROWS = { left: makeArrow('left', RAMP.pink), down: makeArrow('down', RAMP.blue), up: makeArrow('up', RAMP.moss), right: makeArrow('right', RAMP.amber) };
const HEART = (() => { const s = ['.kk.kk.', 'kppkppk', 'kpwpppk', 'kpppppk', '.kpppk.', '..kpk..', '...k...']; return strSprite(s, PAL); })();
const HEART_E = (() => { const s = ['.kk.kk.', 'kKKkKKk', 'kKKKKKk', 'kKKKKKk', '.kKKKk.', '..kKk..', '...k...']; return strSprite(s, PAL); })();
