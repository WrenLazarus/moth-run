'use strict';
// Tidewick - all art is drawn in code: shaded pixel buffers, string sprites and per-theme tile painters.
const OUT = '#2a1e2a';

// ---------- pixel buffer with shaded primitives ----------
class PB {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { return (x >= 0 && y >= 0 && x < this.w && y < this.h) ? this.d[y * this.w + x] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  ell(cx, cy, rx, ry, ramp, o = {}) {
    const lx = o.lx ?? -0.55, ly = o.ly ?? -0.75;
    const inside = (x, y) => { const nx = (x + .5 - cx) / rx, ny = (y + .5 - cy) / ry; return nx * nx + ny * ny <= 1; };
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      if (!inside(x, y)) continue;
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
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const [c, g] = mkCanvas(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x]; if (!ch || ch === '.' || ch === ' ') continue;
    const col = pal[ch]; if (!col) continue;
    g.fillStyle = col; g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
  }
  return c;
}
function flipCanvas(src) {
  const [c, g] = mkCanvas(src.width, src.height);
  g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); return c;
}
// shade helper: mix hex colour toward black (f<0) or white (f>0)
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}
function rampOf(hex) { return [shade(hex, -0.45), shade(hex, -0.22), hex, shade(hex, 0.35)]; }

// =====================================================================
// PEOPLE  (16x22 sprites; 4 directions x 3 frames)
// =====================================================================
const mir = half => half + half.split('').reverse().join('');
const FRONT = [
  '................', '................',
  mir('......kk'), mir('....kkcc'), mir('...kcccc'), mir('..kcccww'), mir('..kCCCCC'), mir('.kkkkkkk'),
  mir('.khhssss'), mir('.khssess'), mir('.khssess'), mir('.kHsssss'), mir('..kkSsss'),
  mir('..kTtttt'), mir('.ktTtttt'), mir('.ksTTttt'), mir('..kkpppp'), mir('...kpppp'),
  '...kpPPkkPPpk...', '...ksSk..kSsk...', '...kbbk..kbbk...', '....kk....kk....'];
const FRONT_STEP = ['...kpPPkkPPpk...', '...kbbk..kSsk...', '....kk...kbbk...', '..........kk....'];
const BACK = [
  '................', '................',
  mir('......kk'), mir('....kkcc'), mir('...kcccc'), mir('..kccccc'), mir('..kCCCCC'), mir('.kkkkkkk'),
  mir('.khhhhhh'), mir('.khhhhhh'), mir('.kHhhhhh'), mir('.kHHhhhh'), mir('..kkHHHH'),
  mir('..kTtggg'), mir('.ktTgggg'), mir('.ksTGggg'), mir('..kkpppp'), mir('...kpppp'),
  '...kpPPkkPPpk...', '...ksSk..kSsk...', '...kbbk..kbbk...', '....kk....kk....'];
const SIDE = [
  '................', '................',
  '......kkkkk.....', '.....kccccck....', '....kcccccwck...', '....kccccccwck..', '....kCCCCCCCCkk.', '...khkkkkkkkkkk.',
  '...khhhsssssk...', '...khhhssssesk..', '...khhHssssesk..', '....khHsssssk...', '.....kkSSSkk....',
  '.....kgTtttk....', '....kggTtttk....', '....kgGTssTk....', '....kkkpppPk....', '.....kpppPk.....',
  '.....kpPpk......', '.....ksSsk......', '.....kbbbbk.....', '......kkkk......'];
const SIDE_STEP1 = ['....kpPk.kpk....', '....kSk..ksk....', '...kbbk..kbbbk..', '....kk....kkk...'];
const SIDE_STEP2 = ['.....kpPpPk.....', '....ksk..kSk....', '...kbbbk.kbbk...', '....kkk...kk....'];

function withLegs(base, legs) { return base.slice(0, 18).concat(legs); }
function mirrorRows(rows) { return rows.map(r => r.split('').reverse().join('')); }

// hairstyle transforms on cap rows (2..7)
function hairify(rows, view, style) {
  rows = rows.slice();
  const R = (i, s) => { rows[i] = s; };
  if (style === 'cap') return rows;
  const toHair = s => s.replace(/c/g, 'h').replace(/C/g, 'H').replace(/w/g, 'h');
  for (let i = 2; i <= 6; i++) rows[i] = toHair(rows[i]);
  if (style === 'beanie' || style === 'helmet') {
    for (let i = 2; i <= 6; i++) rows[i] = rows[i].replace(/h/g, 'c').replace(/H/g, 'C');
    if (view === 'side') { R(7, '...kCCCCCCCCk...'); R(0, '.......kk.......'); R(1, '......kwwk......'); }
    else { R(7, mir('..kCCCCC')); if (style === 'beanie') { R(0, mir('.......k')); R(1, mir('......kw')); } }
    if (style === 'helmet' && view === 'down') { R(5, mir('..kcccck').slice(0, 6) + 'kwwk' + mir('..kcccck').slice(10)); }
    if (style === 'helmet' && view === 'side') R(5, '....kccccccckwk.');
    if (style === 'beanie' && view !== 'side') {}
    return rows;
  }
  // bare-head hair: fringe instead of brim
  if (view === 'down') R(7, mir('.khHhHhh'));
  else if (view === 'up') R(7, mir('.khhhhhh'));
  else R(7, '...khhhhhhhhk...');
  if (view === 'side') { R(6, '....khhhhhhhhk..'); }
  if (style === 'long') {
    if (view === 'down') { for (let i = 8; i <= 13; i++) rows[i] = 'kh' + rows[i].slice(2, 14) + 'hk'; rows[14] = 'kH' + rows[14].slice(2, 14) + 'Hk'; }
    else if (view === 'up') { for (let i = 12; i <= 15; i++) rows[i] = rows[i].slice(0, 2) + 'hHhhhhhhhhhH' + rows[i].slice(14); }
    else { for (let i = 8; i <= 14; i++) rows[i] = rows[i].slice(0, 2) + 'kh' + rows[i].slice(4); }
  }
  if (style === 'bun') {
    if (view === 'side') { R(1, '..kk............'); R(2, '.khhkkkkk.......'); R(3, '.kHhkccccck.....'.replace(/c/g, 'h')); }
    else { R(0, mir('......kk')); R(1, mir('.....khh')); }
  }
  if (style === 'spiky') {
    if (view === 'side') { R(1, '.....k.k.k......'); R(2, '.....hkhkhkk....'.replace(/^(.{5})h/, '$1k')); }
    else { R(1, mir('....k.k.')); R(2, mir('...khkhk')); }
  }
  if (style === 'bald') {
    const sk = s => s.replace(/h/g, 's').replace(/H/g, 'S');
    for (let i = 2; i <= 5; i++) rows[i] = sk(rows[i]);
    if (view === 'down') R(7, mir('.khsssss'));
    if (view === 'side') { R(6, '....kssssssssk..'); R(7, '...khhsssssssk..'); }
    if (view === 'up') { R(7, mir('.khsssss')); }
  }
  return rows;
}
function beardify(rows, view) {
  rows = rows.slice();
  if (view === 'down') { rows[11] = mir('.khhssss'); rows[12] = mir('..khhhhh'); rows[13] = mir('..kThhhh'); }
  if (view === 'side') { rows[11] = '....khhhhhhhk...'; rows[12] = '.....khhhhhk....'; }
  return rows;
}
function dressify(rows) { // skirt/dress: pants become shirt colour
  return rows.map((r, i) => i >= 16 && i <= 18 ? r.replace(/p/g, 't').replace(/P/g, 'T') : r);
}
function shrink(rows) { // child: drop a torso row and a leg row
  return rows.filter((_, i) => i !== 14 && i !== 17).concat([]).slice(0);
}
const SKINS = ['#f6cfa8', '#e8b48a', '#c98e62', '#9a6440', '#6e4630', '#f2d4c0'];
function personPal(look) {
  const sk = look.skin || SKINS[0], hair = look.hair || '#6e4028', top = look.top || '#4aa0a0', bot = look.bottom || '#3e4f8a';
  const cap = look.cap || '#d0484a';
  return {
    k: OUT, s: sk, S: shade(sk, -0.18), h: hair, H: shade(hair, -0.3), c: cap, C: shade(cap, -0.28), w: look.capW || '#fff6e8',
    e: '#2a1e2a', t: top, T: shade(top, -0.25), p: bot, P: shade(bot, -0.25), b: look.shoes || '#5a3a2a', g: look.pack || '#e0a040', G: shade(look.pack || '#e0a040', -0.25)
  };
}
// returns { down:[stand,step1,step2], up:[...], left:[...], right:[...] }
function makePerson(look) {
  const pal = personPal(look);
  const style = look.style || 'short';
  const prep = (rows, view) => {
    rows = hairify(rows, view, style);
    if (look.beard) rows = beardify(rows, view);
    if (look.dress) rows = dressify(rows);
    if (!look.pack && view === 'up') rows = rows.map(r => r.replace(/g/g, 't').replace(/G/g, 'T'));
    if (!look.pack && view === 'side') rows = rows.map(r => r.replace(/g/g, 't').replace(/G/g, 'T'));
    if (look.small) rows = ['................', '................'].concat(shrink(rows));
    return rows;
  };
  const f0 = prep(FRONT, 'down'), f1 = prep(withLegs(FRONT, FRONT_STEP), 'down');
  const b0 = prep(BACK, 'up'), b1 = prep(withLegs(BACK, FRONT_STEP), 'up');
  const s0 = prep(SIDE, 'side'), s1 = prep(withLegs(SIDE, SIDE_STEP1), 'side'), s2 = prep(withLegs(SIDE, SIDE_STEP2), 'side');
  const mk = r => strSprite(r, pal);
  const down = [mk(f0), mk(f1), mk(mirrorRows(f1))];
  const up = [mk(b0), mk(b1), mk(mirrorRows(b1))];
  const right = [mk(s0), mk(s1), mk(s2)];
  const left = right.map(flipCanvas);
  return { down, up, left, right };
}

// ---------- critters (original creatures) ----------
function makeCritter(kind) {
  const frames = [];
  for (let f = 0; f < 2; f++) {
    const pb = new PB(16, 16);
    if (kind === 'puddlehop') { // round pond frog
      const R = ['#2f6f5a', '#48a070', '#74c88a', '#b4ecb0'];
      pb.ell(8, 11 - f, 6, 4.5, R); pb.ell(5, 7 - f, 2.4, 2.4, R); pb.ell(11, 7 - f, 2.4, 2.4, R);
      pb.set(5, 7 - f, OUT); pb.set(11, 7 - f, OUT); pb.set(4, 6 - f, '#fff'); pb.set(10, 6 - f, '#fff');
      pb.rect(6, 12 - f, 4, 1, '#f09aa0'); pb.rect(3, 14, 3, 1, R[1]); pb.rect(10, 14, 3, 1, R[1]);
    } else if (kind === 'bumbloon') { // floating fuzzy bee-balloon
      const R = ['#b8802a', '#e8b440', '#ffd86a', '#fff2b0'];
      pb.ell(8, 8 - f, 5, 4.5, R); pb.rect(5, 7 - f, 7, 1, '#5a3a2a'); pb.rect(5, 10 - f, 7, 1, '#5a3a2a');
      pb.ell(5, 3 - f + (f ? 1 : 0), 2.5, 1.6, ['#c8d8f0', '#e0ecff', '#ffffff']); pb.ell(11, 3 - f, 2.5, 1.6, ['#c8d8f0', '#e0ecff', '#ffffff']);
      pb.set(10, 8 - f, OUT); pb.set(6, 8 - f, OUT);
    } else if (kind === 'snorb') { // snowy seal-pup puff
      const R = ['#8a98b8', '#c0cce4', '#e8eef8', '#ffffff'];
      pb.ell(8, 10, 6.5, 5 - f * 0.5, R); pb.ell(4, 13, 2, 1.2, R); pb.ell(12, 13, 2, 1.2, R);
      pb.set(6, 9, OUT); pb.set(10, 9, OUT); pb.rect(7, 11, 3, 1, '#4a3a4a'); pb.set(8, 10, '#f09aa0');
    } else if (kind === 'glimmole') { // mole with a crystal on its back
      const R = ['#4a3a5a', '#6e5a80', '#9a84aa', '#c4b0d0'];
      pb.ell(8, 11, 6, 4.5, R); pb.ell(12, 11, 2.4, 2, ['#c08080', '#e8a0a0', '#ffd0d0']);
      pb.set(11, 9, OUT); pb.rect(3, 14, 2, 1, '#e8a0a0'); pb.rect(9, 14, 2, 1, '#e8a0a0');
      const C = ['#3a8aa8', '#5ac8e0', '#a0f0ff', '#ffffff'];
      pb.rect(5, 4 + f, 2, 4, C[1]); pb.rect(7, 3 + f, 2, 5, C[2]); pb.set(7, 3 + f, C[3]); pb.rect(9, 5 + f, 1, 3, C[1]);
    } else if (kind === 'cat') {
      const R = ['#8a5a3a', '#c08050', '#e0a870', '#f6d0a0'];
      pb.ell(8, 11, 5.5, 3.8, R); pb.ell(8, 7, 3.6, 3, R); pb.set(5, 4, R[1]); pb.set(5, 3, R[1]); pb.set(11, 4, R[1]); pb.set(11, 3, R[1]);
      pb.set(7, 7, OUT); pb.set(10, 7, OUT); pb.rect(13, 9 - f, 1, 4, R[1]);
    }
    pb.outline();
    frames.push(pb.canvas());
  }
  return { down: frames, up: frames, left: frames.map(flipCanvas), right: frames };
}

// =====================================================================
// THEME PALETTES
// =====================================================================
const STYLE = {
  town: {
    g: ['#3f7a44', '#56984a', '#6cb252', '#94d06a', '#b8e488'],
    path: ['#a47c50', '#c09660', '#d8b27c', '#ecd09c'],
    sand: ['#d8b880', '#ecd4a0', '#fbe8bc'],
    water: ['#2a5490', '#3a74b8', '#58a0d8', '#a4d8f4', '#e8faff'],
    cliffTop: ['#4a8a46', '#62a452', '#7cbe5e'], cliff: ['#4a3a32', '#6e5440', '#8e7052', '#ae9068'],
    leaf: ['#24503a', '#356e40', '#4e9446', '#74b858', '#a0d878'], bark: ['#3e2820', '#5e3c28', '#7e5434'],
    flower: ['#fff4e0', '#f490a0', '#ffd060', '#b8a0e8', '#f08050'], fence: ['#8a8090', '#d8d0dc', '#fffaf4'],
    floor: ['#a8743e', '#c08a4c', '#d4a060'], wallIn: ['#e8d0a8', '#f4e2c0', '#c8a878'], dark: '#1a1420'
  },
  snow: {
    g: ['#98a8c8', '#c4d0e4', '#e2eaf6', '#f4f8ff', '#ffffff'],
    path: ['#8a8496', '#a8a4b4', '#c4c2d0', '#dcdce8'],
    sand: ['#b8c0d0', '#d0d8e4', '#e4eaf2'],
    water: ['#1e3a60', '#28507e', '#3a6c9c', '#8cbcdc', '#e4f6ff'],
    ice: ['#5a90c0', '#80b4dc', '#acd6f0', '#dff2ff'],
    cliffTop: ['#c8d4e8', '#e0e8f4', '#f6faff'], cliff: ['#3a4258', '#545e78', '#717c98', '#95a0b8'],
    leaf: ['#1a3a3c', '#24504a', '#33685a', '#4a8468', '#6aa07a'], bark: ['#3a2a24', '#5a3e30', '#76523a'],
    flower: ['#a8d8ff', '#ffffff', '#d0c0ff', '#80c0f0', '#c8f0ff'], fence: ['#4a3428', '#7a5838', '#a07850'],
    floor: ['#8e6440', '#a8784c', '#bc8c5a'], wallIn: ['#9a6a44', '#b4825a', '#7a5034'], dark: '#141824'
  },
  cave: {
    g: ['#1e1a2c', '#2c2640', '#3a3254', '#4a4068', '#5c5280'],
    path: ['#3a3048', '#4a3e5c', '#5a4e6e', '#6e6284'],
    sand: ['#2a2434', '#383046', '#463c56'],
    water: ['#0e2a34', '#13404c', '#1a5a66', '#4ab0b0', '#a0fff0'],
    ice: ['#3a5a8a', '#5a84b4', '#86b0dc', '#c8e4ff'],
    cliffTop: ['#2a2438', '#342c46', '#3e3654'], cliff: ['#120e1c', '#1e1a2c', '#2e2842', '#423a5c'],
    leaf: ['#1e5a6e', '#2e8aa0', '#4ac0d0', '#8ae8f0', '#e0ffff'], bark: ['#241c30', '#342a44', '#463a5a'],
    flower: ['#7af0e0', '#f0a0ff', '#a0c0ff', '#ffe080', '#80ffb0'], fence: ['#3a2a24', '#5e4430', '#7e5c3e'],
    floor: ['#5a4430', '#6e543a', '#826446'], wallIn: ['#3e3654', '#4e4468', '#2e2842'], dark: '#0a0810'
  },
};
const CRYSTAL = {
  cyan: ['#1e5a7a', '#2e9ac0', '#6ad8f0', '#d8ffff'], pink: ['#7a2e6a', '#c04aa0', '#f08ad0', '#ffe0f6'],
  violet: ['#3e2e7a', '#6a4ac0', '#a088f0', '#ece0ff'], gold: ['#7a5a1e', '#c09a2e', '#f0d46a', '#fff8d8'],
  ice: ['#5a7ab0', '#8ab0dc', '#c4e0f8', '#ffffff'],
};
const CRYSTAL_LIGHT = { cyan: '#60e0ff', pink: '#ff80e0', violet: '#a080ff', gold: '#ffd060', ice: '#c0e8ff' };

// =====================================================================
// GROUND TILES (static, pre-rendered per map)
// =====================================================================
function speck(g, X, Y, x, y, n, cols, s, w = 1, h = 1) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[Math.floor(hash(x, y, s + i * 3) * cols.length)];
    g.fillRect(X + Math.floor(hash(x, y, s + i) * (16 - w + 1)), Y + Math.floor(hash(x, y, s + i + 50) * (16 - h + 1)), w, h);
  }
}
function groundBase(g, th, st, X, Y, x, y, variant) {
  const G = st.g;
  if (th === 'town') {
    g.fillStyle = variant ? G[1] : G[2]; g.fillRect(X, Y, 16, 16);
    for (let i = 0; i < 6; i++) { // little grass tufts "v"
      const hx = X + Math.floor(hash(x, y, i) * 14), hy = Y + 1 + Math.floor(hash(x, y, i + 9) * 13);
      g.fillStyle = variant ? G[0] : G[1]; g.fillRect(hx, hy, 1, 2); g.fillRect(hx + 2, hy, 1, 2); g.fillRect(hx + 1, hy + 1, 1, 1);
    }
    speck(g, X, Y, x, y, 4, [G[3]], 70);
    if (variant && hash(x, y, 33) < 0.5) { g.fillStyle = G[3]; const cx = X + 4 + Math.floor(hash(x, y, 34) * 8), cy = Y + 4 + Math.floor(hash(x, y, 35) * 8); g.fillRect(cx, cy, 2, 1); g.fillRect(cx - 1, cy + 1, 1, 1); g.fillRect(cx + 2, cy + 1, 1, 1); }
  } else if (th === 'snow') {
    g.fillStyle = G[3]; g.fillRect(X, Y, 16, 16);
    speck(g, X, Y, x, y, 5, [G[2]], 10, 3, 1);
    speck(g, X, Y, x, y, 3, [G[4]], 20);
    if (hash(x, y, 5) < 0.35) { g.fillStyle = '#b0e0ff'; g.fillRect(X + Math.floor(hash(x, y, 6) * 15), Y + Math.floor(hash(x, y, 7) * 15), 1, 1); }
    if (variant) { // drift bumps
      for (let i = 0; i < 2; i++) {
        const bx = X + 1 + Math.floor(hash(x, y, 40 + i) * 9), by = Y + 4 + i * 6;
        g.fillStyle = G[4]; g.fillRect(bx + 1, by, 5, 1); g.fillStyle = G[2]; g.fillRect(bx, by + 2, 7, 1); g.fillStyle = G[1]; g.fillRect(bx + 1, by + 3, 5, 1);
      }
    }
  } else { // cave
    g.fillStyle = variant ? G[1] : G[2]; g.fillRect(X, Y, 16, 16);
    speck(g, X, Y, x, y, 5, [G[1], G[3]], 10, 2, 1);
    if (hash(x, y, 3) < 0.4) { // crack
      g.fillStyle = G[0]; let cx = X + 2 + Math.floor(hash(x, y, 4) * 10), cy = Y + 2 + Math.floor(hash(x, y, 5) * 10);
      for (let i = 0; i < 4; i++) { g.fillRect(cx, cy, 1, 1); cx += hash(x, y, 60 + i) < 0.5 ? 1 : 0; cy += 1; }
    }
    if (variant) for (let i = 0; i < 3; i++) { // pebbles
      const px = X + 1 + Math.floor(hash(x, y, 80 + i) * 12), py = Y + 1 + Math.floor(hash(x, y, 90 + i) * 12);
      g.fillStyle = G[0]; g.fillRect(px, py + 1, 3, 1); g.fillStyle = G[3]; g.fillRect(px, py, 2, 1);
    }
  }
}
function drawPath(g, th, st, X, Y, x, y, at) {
  const P = st.path;
  g.fillStyle = P[2]; g.fillRect(X, Y, 16, 16);
  speck(g, X, Y, x, y, 5, [P[1], P[3]], 100, 2, 1);
  if (th === 'snow') { // footprints
    if (hash(x, y, 7) < 0.6) { g.fillStyle = P[1]; const fx = X + 4 + Math.floor(hash(x, y, 8) * 6); g.fillRect(fx, Y + 3, 2, 3); g.fillRect(fx + 4, Y + 10, 2, 3); }
  }
  if (th === 'cave' && hash(x, y, 9) < 0.3) { g.fillStyle = P[0]; g.fillRect(X + 3, Y + 7, 3, 2); g.fillStyle = P[3]; g.fillRect(X + 3, Y + 7, 2, 1); }
  // soft blend into neighbouring ground
  const isP = c => c === ':' || c === '=' || c === null || c === 'x' || c === 'L' || c === '_';
  const edge = th === 'snow' ? st.g[3] : th === 'cave' ? st.g[2] : st.g[2];
  [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
    const n = at(x + dx, y + dy);
    if (isP(n) || n === '~' || n === 'S' || n === '#' || n === 'W' || n === 'w') return;
    g.fillStyle = edge;
    for (let i = 0; i < 16; i++) {
      const d = (hash(x * 3 + dx, y * 3 + dy, i) < 0.5 ? 1 : 2) + (i % 5 === 0 ? 1 : 0);
      if (dy === -1) g.fillRect(X + i, Y, 1, d); if (dy === 1) g.fillRect(X + i, Y + 16 - d, 1, d);
      if (dx === -1) g.fillRect(X, Y + i, d, 1); if (dx === 1) g.fillRect(X + 16 - d, Y + i, d, 1);
    }
  });
}
function drawSand(g, st, X, Y, x, y) {
  g.fillStyle = st.sand[1]; g.fillRect(X, Y, 16, 16);
  speck(g, X, Y, x, y, 6, [st.sand[0], st.sand[2]], 200);
}
function drawCliff(g, th, st, X, Y, x, y, at) {
  const solid = c => c === '#' || c === null || c === '_';
  const below = at(x, y + 1), above = at(x, y - 1);
  const C = st.cliff, Tp = st.cliffTop;
  if (!solid(below)) {
    // front face: rock strata with light from upper-left
    g.fillStyle = C[1]; g.fillRect(X, Y, 16, 16);
    for (let r = 0; r < 4; r++) {
      const off = (x * 5 + r * 7) % 8;
      g.fillStyle = C[2]; g.fillRect(X, Y + r * 4 + 1, 16, 2);
      g.fillStyle = C[0]; g.fillRect(X, Y + r * 4 + 3, 16, 1);
      g.fillStyle = C[0]; g.fillRect(X + off, Y + r * 4, 1, 4); g.fillRect(X + (off + 8) % 16, Y + r * 4, 1, 4);
      g.fillStyle = C[3]; g.fillRect(X + off + 1, Y + r * 4 + 1, 2, 1);
    }
    if (th === 'snow') { g.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) if (hash(x, y, i) < 0.5) g.fillRect(X + i, Y + 2 + (i % 3), 1, 1); }
    if (th === 'cave' && hash(x, y, 77) < 0.25) { const c = CRYSTAL[pick(['cyan', 'violet', 'pink'], () => hash(x, y, 78))]; g.fillStyle = c[1]; g.fillRect(X + 6, Y + 6, 2, 4); g.fillStyle = c[2]; g.fillRect(X + 7, Y + 5, 2, 4); g.fillStyle = c[3]; g.fillRect(X + 7, Y + 5, 1, 1); }
    g.fillStyle = C[0]; g.fillRect(X, Y + 15, 16, 1);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(X, Y + 16 >= 0 ? Y + 15 : Y, 0, 0);
    // top lip if open above
    if (!solid(above)) { g.fillStyle = Tp[2]; g.fillRect(X, Y, 16, 3); g.fillStyle = Tp[0]; g.fillRect(X, Y + 3, 16, 1); }
  } else {
    // plateau top
    g.fillStyle = Tp[1]; g.fillRect(X, Y, 16, 16);
    speck(g, X, Y, x, y, 5, [Tp[0], Tp[2]], 300, 2, 1);
    if (th === 'cave') { g.fillStyle = st.dark; g.fillRect(X, Y, 16, 16); speck(g, X, Y, x, y, 3, [C[1]], 310, 2, 2); }
    g.fillStyle = th === 'cave' ? C[2] : Tp[0];
    if (!solid(at(x - 1, y))) g.fillRect(X, Y, 2, 16);
    if (!solid(at(x + 1, y))) g.fillRect(X + 14, Y, 2, 16);
    if (!solid(above)) { g.fillStyle = th === 'cave' ? C[3] : Tp[2]; g.fillRect(X, Y, 16, 2); }
  }
}
function drawLedge(g, th, st, X, Y, x, y) {
  groundBase(g, th, st, X, Y, x, y, 0);
  const C = st.cliff;
  g.fillStyle = C[2]; g.fillRect(X, Y + 10, 16, 4);
  g.fillStyle = C[3]; g.fillRect(X, Y + 10, 16, 1);
  g.fillStyle = C[1]; g.fillRect(X, Y + 13, 16, 1);
  g.fillStyle = C[0]; g.fillRect(X, Y + 14, 16, 1);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(X, Y + 15, 16, 1);
  for (let i = 0; i < 16; i += 5) { g.fillStyle = C[1]; g.fillRect(X + i + (x % 3), Y + 11, 1, 2); }
}
function drawFence(g, th, st, X, Y, l, r) {
  const F = st.fence;
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(X, Y + 13, 16, 2);
  if (th === 'town') { // white picket
    g.fillStyle = OUT; g.fillRect(X, Y + 5, 16, 3); g.fillRect(X, Y + 10, 16, 3);
    g.fillStyle = F[1]; g.fillRect(X, Y + 6, 16, 1); g.fillRect(X, Y + 11, 16, 1);
    for (const px of [2, 9]) {
      g.fillStyle = OUT; g.fillRect(X + px - 1, Y + 1, 6, 14);
      g.fillStyle = F[2]; g.fillRect(X + px, Y + 2, 4, 12); g.fillStyle = F[1]; g.fillRect(X + px + 3, Y + 3, 1, 11); g.fillStyle = F[0]; g.fillRect(X + px, Y + 13, 4, 1);
      g.fillStyle = OUT; g.fillRect(X + px + 1, Y, 2, 1);
    }
  } else { // log rail fence
    g.fillStyle = OUT; g.fillRect(X, Y + 5, 16, 4); g.fillRect(X, Y + 10, 16, 3);
    g.fillStyle = F[1]; g.fillRect(X, Y + 6, 16, 2); g.fillRect(X, Y + 11, 16, 1); g.fillStyle = F[2]; g.fillRect(X, Y + 6, 16, 1);
    g.fillStyle = OUT; g.fillRect(X + 5, Y + 2, 6, 13);
    g.fillStyle = F[1]; g.fillRect(X + 6, Y + 3, 4, 11); g.fillStyle = F[2]; g.fillRect(X + 6, Y + 3, 1, 11); g.fillStyle = F[0]; g.fillRect(X + 9, Y + 3, 1, 11);
    if (th === 'snow') { g.fillStyle = '#ffffff'; g.fillRect(X, Y + 4, 16, 2); g.fillRect(X + 5, Y + 1, 6, 2); g.fillStyle = '#c4d0e4'; g.fillRect(X, Y + 6, 16, 1); }
  }
}
function drawBridge(g, st, X, Y, horiz) {
  g.fillStyle = st.water[1]; g.fillRect(X, Y, 16, 16);
  g.fillStyle = OUT; if (horiz) g.fillRect(X, Y + 1, 16, 14); else g.fillRect(X + 1, Y, 14, 16);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#a8703f' : '#bc8450';
    if (horiz) g.fillRect(X + i * 4, Y + 2, 3, 12); else g.fillRect(X + 2, Y + i * 4, 12, 3);
  }
  g.fillStyle = '#6e4028';
  if (horiz) { g.fillRect(X, Y + 2, 16, 1); g.fillRect(X, Y + 13, 16, 1); } else { g.fillRect(X + 2, Y, 1, 16); g.fillRect(X + 13, Y, 1, 16); }
}
function drawIceBase(g, st, X, Y, x, y) {
  const I = st.ice;
  g.fillStyle = I[2]; g.fillRect(X, Y, 16, 16);
  g.fillStyle = I[1];
  for (let i = 0; i < 3; i++) { const sx = Math.floor(hash(x, y, i) * 14); g.fillRect(X + sx, Y + 2 + i * 5, 3, 1); }
  g.fillStyle = I[3]; g.fillRect(X + Math.floor(hash(x, y, 9) * 12), Y + Math.floor(hash(x, y, 10) * 12), 3, 1);
  if (hash(x, y, 11) < 0.4) { g.fillStyle = I[0]; let cx = X + 3 + Math.floor(hash(x, y, 12) * 8), cy = Y + 3; for (let i = 0; i < 6; i++) { g.fillRect(cx, cy + i, 1, 1); cx += i % 2 ? 1 : 0; } }
}
function drawHole(g, st, X, Y) {
  g.fillStyle = OUT; g.fillRect(X + 1, Y + 1, 14, 14);
  g.fillStyle = '#0a0610'; g.fillRect(X + 2, Y + 3, 12, 11);
  g.fillStyle = st.cliff[1]; g.fillRect(X + 2, Y + 2, 12, 2);
  g.fillStyle = st.cliff[2]; g.fillRect(X + 3, Y + 2, 10, 1);
}
function drawFilledHole(g, st, X, Y) {
  g.fillStyle = st.cliff[1]; g.fillRect(X + 2, Y + 2, 12, 12);
  g.fillStyle = st.cliff[2]; g.fillRect(X + 3, Y + 3, 10, 4);
  g.fillStyle = st.cliff[0]; g.fillRect(X + 2, Y + 13, 12, 1);
}
// indoor tiles
function drawIndoor(g, th, st, ch, X, Y, x, y, at) {
  if (ch === 'W') {
    const below = at(x, y + 1);
    const face = below && below !== 'W' && below !== '_';
    const Wc = st.wallIn;
    if (face) {
      g.fillStyle = Wc[1]; g.fillRect(X, Y, 16, 16);
      if (th === 'snow') { for (let i = 0; i < 16; i += 4) { g.fillStyle = Wc[0]; g.fillRect(X, Y + i, 16, 3); g.fillStyle = Wc[1]; g.fillRect(X, Y + i, 16, 1); g.fillStyle = Wc[2]; g.fillRect(X, Y + i + 3, 16, 1); } }
      else if (th === 'cave') { for (let r = 0; r < 4; r++) { g.fillStyle = Wc[0]; g.fillRect(X, Y + r * 4, 16, 3); g.fillStyle = Wc[2]; g.fillRect(X + ((r * 6 + x * 3) % 16), Y + r * 4, 1, 3); g.fillRect(X, Y + r * 4 + 3, 16, 1); } }
      else { for (let i = 1; i < 16; i += 4) { g.fillStyle = Wc[0]; g.fillRect(X + i, Y, 2, 12); } g.fillStyle = Wc[2]; g.fillRect(X, Y, 16, 1); }
      g.fillStyle = st.floor[0]; g.fillRect(X, Y + 12, 16, 4); g.fillStyle = st.floor[2]; g.fillRect(X, Y + 12, 16, 1);
    } else {
      g.fillStyle = st.dark; g.fillRect(X, Y, 16, 16);
      g.fillStyle = shade(st.dark, 0.12); g.fillRect(X + 1, Y + 1, 14, 14);
    }
    return;
  }
  if (ch === '_') { g.fillStyle = '#000'; g.fillRect(X, Y, 16, 16); return; }
  // floor planks
  const F = st.floor;
  g.fillStyle = F[1]; g.fillRect(X, Y, 16, 16);
  for (let i = 0; i < 16; i += 4) { g.fillStyle = F[0]; g.fillRect(X, Y + i + 3, 16, 1); g.fillStyle = F[2]; g.fillRect(X, Y + i, 16, 1); }
  g.fillStyle = F[0]; g.fillRect(X + ((y * 7 + x * 3) % 12), Y + 1, 1, 2); g.fillRect(X + ((y * 5 + x * 11 + 6) % 14), Y + 9, 1, 2);
  if (ch === 'R') {
    const isR = c => c === 'R';
    const col = th === 'snow' ? ['#7a2c3a', '#a8404a', '#e0a050'] : th === 'cave' ? ['#2e4a6a', '#3e6a90', '#a0d0e0'] : ['#3a5a8a', '#5a7ab0', '#f2d070'];
    g.fillStyle = col[1]; g.fillRect(X, Y, 16, 16);
    g.fillStyle = col[0]; for (let i = 0; i < 16; i += 4) g.fillRect(X + i + ((y % 2) * 2), Y + 7, 2, 2);
    g.fillStyle = col[2];
    if (!isR(at(x - 1, y))) g.fillRect(X + 1, Y, 1, 16); if (!isR(at(x + 1, y))) g.fillRect(X + 14, Y, 1, 16);
    if (!isR(at(x, y - 1))) g.fillRect(X, Y + 1, 16, 1); if (!isR(at(x, y + 1))) g.fillRect(X, Y + 14, 16, 1);
  }
  if (ch === 'm') { g.fillStyle = '#7a3a2a'; g.fillRect(X + 1, Y + 4, 14, 10); g.fillStyle = '#a85a3a'; g.fillRect(X + 2, Y + 5, 12, 8); g.fillStyle = '#c8784a'; for (let i = 0; i < 12; i += 3) g.fillRect(X + 3 + i, Y + 6, 1, 6); }
}
// indoor furniture (1-tile footprint, may extend up into the wall row)
const FURN = {};
function furn(ch, th) {
  const key = ch + th; if (FURN[key]) return FURN[key];
  const pb = new PB(16, 28); // drawn at y-12
  const wood = th === 'snow' ? ['#4a2e20', '#6e4a30', '#946440', '#b8845a'] : th === 'cave' ? ['#3a2a22', '#5a4030', '#7a5a40', '#9a7a58'] : ['#5a3424', '#7e4c30', '#a86a40', '#cc8e5a'];
  if (ch === 'K') { // bookshelf
    pb.rect(1, 4, 14, 24, wood[1]); pb.rect(2, 5, 12, 22, wood[0]);
    const bc = ['#c0504a', '#4a80c0', '#e0b040', '#60a060', '#a060c0', '#e08050'];
    for (let r = 0; r < 3; r++) { for (let i = 0; i < 6; i++) { const h = 5 + ((i * 7 + r * 3) % 3); pb.rect(2 + i * 2, 6 + r * 7 + (7 - h), 2, h, bc[(i + r * 2) % 6]); pb.set(2 + i * 2, 6 + r * 7 + (7 - h), shade(bc[(i + r * 2) % 6], 0.4)); } pb.rect(1, 12 + r * 7, 14, 1, wood[2]); }
    pb.rect(1, 4, 14, 1, wood[3]);
  } else if (ch === 'B') { // bed
    pb.rect(1, 12, 14, 16, wood[1]); pb.rect(2, 13, 12, 6, '#f4f0e8'); pb.rect(3, 14, 10, 3, '#ffffff');
    pb.rect(2, 19, 12, 8, th === 'snow' ? '#c04a4a' : th === 'cave' ? '#4a8aa0' : '#5a8ad0'); pb.rect(2, 19, 12, 1, '#e8e8f0'); pb.rect(2, 26, 12, 1, wood[0]);
    for (let i = 0; i < 12; i += 4) pb.rect(2 + i, 21, 2, 2, '#ffffff40');
  } else if (ch === 'D') { // table
    pb.rect(1, 15, 14, 7, wood[2]); pb.rect(1, 15, 14, 1, wood[3]); pb.rect(1, 21, 14, 1, wood[0]); pb.rect(2, 22, 2, 5, wood[0]); pb.rect(12, 22, 2, 5, wood[0]);
    pb.rect(6, 13, 4, 3, '#f4f0e8'); pb.rect(7, 12, 2, 1, '#c0e0f0');
  } else if (ch === 'C') { // counter
    pb.rect(0, 13, 16, 15, wood[1]); pb.rect(0, 13, 16, 3, wood[3]); pb.rect(0, 16, 16, 1, wood[0]); for (let i = 2; i < 16; i += 5) pb.rect(i, 18, 1, 9, wood[0]);
  } else if (ch === 'p') { // potted plant
    pb.rect(4, 21, 8, 6, '#c0684a'); pb.rect(4, 21, 8, 1, '#e08a60'); pb.rect(5, 26, 6, 1, '#8a4a30');
    pb.ell(8, 16, 5, 5, ['#2e6a3a', '#3e8a44', '#5aaa52', '#8ad070']);
  } else if (ch === 'k') { // stove
    pb.rect(1, 12, 14, 16, '#5a5a6a'); pb.rect(2, 13, 12, 3, '#8a8a9a'); pb.rect(3, 18, 10, 7, '#2a2a34'); pb.rect(4, 19, 8, 1, '#e08040'); pb.ell(5, 14, 2, 1, '#2a2a34'); pb.ell(11, 14, 2, 1, '#2a2a34');
  } else if (ch === 'Y') { // fireplace
    pb.rect(0, 6, 16, 22, '#8a7a8a'); for (let r = 0; r < 5; r++) for (let i = 0; i < 4; i++) pb.rect(i * 4 + (r % 2) * 2, 7 + r * 4, 3, 3, r % 2 ? '#a898a8' : '#9a8a9a');
    pb.rect(3, 16, 10, 12, '#1a1010'); pb.rect(4, 23, 8, 2, '#6a3a20'); pb.ell(8, 22, 3, 3, ['#c04020', '#f08030', '#ffd060', '#fff4c0']); pb.rect(0, 5, 16, 2, wood[2]);
  } else if (ch === 'u') { // crate
    pb.rect(2, 14, 12, 13, wood[2]); pb.rect(2, 14, 12, 1, wood[3]); pb.line(3, 15, 12, 25, wood[1]); pb.line(12, 15, 3, 25, wood[1]); pb.rect(2, 26, 12, 1, wood[0]);
  } else if (ch === 't') { // TV / radio
    pb.rect(2, 13, 12, 12, '#3a3440'); pb.rect(3, 14, 10, 8, '#6ab0d0'); pb.rect(4, 15, 4, 2, '#c0f0ff'); pb.rect(3, 25, 10, 2, wood[1]);
  } else if (ch === 'j') { // jar shelf (shop)
    pb.rect(1, 4, 14, 24, wood[1]); pb.rect(2, 5, 12, 22, wood[0]);
    const jc = ['#e0b040', '#c04a4a', '#60c0a0', '#a080e0'];
    for (let r = 0; r < 3; r++) { for (let i = 0; i < 3; i++) { pb.rect(3 + i * 4, 7 + r * 7, 3, 5, jc[(i + r) % 4]); pb.set(3 + i * 4, 8 + r * 7, '#ffffff'); pb.rect(3 + i * 4, 6 + r * 7, 3, 1, '#d8c8b0'); } pb.rect(1, 12 + r * 7, 14, 1, wood[2]); }
  } else if (ch === 'n') { // window on wall (drawn on wall tile)
    pb.rect(2, 14, 12, 10, wood[1]); pb.rect(3, 15, 10, 8, '#a8d8f0'); pb.rect(3, 15, 10, 2, '#e0f4ff'); pb.rect(7, 15, 2, 8, wood[1]); pb.line(4, 21, 6, 17, '#ffffff');
  } else if (ch === 'e') { // stool
    pb.ell(8, 21, 4, 2, wood.slice(1)); pb.rect(5, 22, 1, 4, wood[0]); pb.rect(10, 22, 1, 4, wood[0]);
  } else if (ch === 'Q') { // arcade cabinet
    pb.rect(2, 4, 12, 24, '#3a2a6a'); pb.rect(3, 5, 10, 3, '#f0c040'); pb.rect(3, 9, 10, 8, '#101820'); pb.rect(4, 10, 3, 2, '#60f0a0'); pb.rect(9, 13, 2, 2, '#f06080');
    pb.rect(2, 18, 12, 3, '#5a4a8a'); pb.set(5, 19, '#f04040'); pb.set(9, 19, '#40a0f0'); pb.set(11, 19, '#f0e040');
  }
  pb.outline();
  return FURN[key] = pb.canvas();
}
const FURN_CH = new Set(['K', 'B', 'D', 'C', 'p', 'k', 'Y', 'u', 't', 'j', 'Q']);

// pre-render a map's static ground
function renderGround(map) {
  const th = map.theme, st = STYLE[th];
  const [c, g] = mkCanvas(map.w * T, map.h * T);
  const at = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h) ? null : map.rows[y][x];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const ch = at(x, y), X = x * T, Y = y * T;
    if (map.indoor) {
      if (FURN_CH.has(ch) || ch === 'e') drawIndoor(g, th, st, 'w', X, Y, x, y, at);
      else drawIndoor(g, th, st, ch, X, Y, x, y, at);
      continue;
    }
    switch (ch) {
      case ':': drawPath(g, th, st, X, Y, x, y, at); break;
      case 'S': drawSand(g, st, X, Y, x, y); break;
      case '#': drawCliff(g, th, st, X, Y, x, y, at); break;
      case 'v': drawLedge(g, th, st, X, Y, x, y); break;
      case '~': g.fillStyle = st.water[1]; g.fillRect(X, Y, 16, 16); break;
      case 'i': drawIceBase(g, st.ice ? st : STYLE.snow, X, Y, x, y); break;
      case '=': drawBridge(g, st, X, Y, at(x - 1, y) === '~' || at(x + 1, y) === '~'); break;
      case 'h': groundBase(g, th, st, X, Y, x, y, 0); drawHole(g, st, X, Y); break;
      case '_': g.fillStyle = '#000'; g.fillRect(X, Y, 16, 16); break;
      case 'F': groundBase(g, th, st, X, Y, x, y, 0); drawFence(g, th, st, X, Y); break;
      case 'P': groundBase(g, th, st, X, Y, x, y, 1); break;
      default: {
        const under = map.under && map.under[y * map.w + x];
        if (under === ':') drawPath(g, th, st, X, Y, x, y, at);
        else groundBase(g, th, st, X, Y, x, y, ch === ',' ? 1 : 0);
      }
    }
  }
  return c;
}

// =====================================================================
// ANIMATED TILES (per frame)
// =====================================================================
function drawWater(g, st, X, Y, x, y, t, at, th) {
  const Wt = st.water;
  g.fillStyle = Wt[1]; g.fillRect(X, Y, 16, 16);
  // depth dither
  g.fillStyle = Wt[0];
  for (let i = 0; i < 4; i++) g.fillRect(X + Math.floor(hash(x, y, i) * 14), Y + Math.floor(hash(x, y, i + 4) * 14), 2, 1);
  // wave shimmer: highlight dashes whose x shifts by row with a slow sine (pixel-shift parallax)
  for (let r = 0; r < 3; r++) {
    const wy = 2 + r * 5 + Math.floor(hash(x, y, r + 20) * 2);
    const sh = Math.round(Math.sin(t * 0.04 + (y * 16 + wy) * 0.35) * 2);
    const wx = (Math.floor(hash(x, y, r + 30) * 10) + sh + 16) % 16;
    g.fillStyle = Wt[2]; g.fillRect(X + wx, Y + wy, Math.min(5, 16 - wx), 1);
    if ((Math.floor(t / 20) + x + r * 2 + y) % 9 === 0) { g.fillStyle = Wt[3]; g.fillRect(X + wx + 1, Y + wy, 2, 1); }
  }
  if (th === 'cave' && (Math.floor(t / 15) + x * 7 + y * 3) % 23 === 0) { g.fillStyle = Wt[4]; g.fillRect(X + 7, Y + 7, 1, 1); }
  // animated shoreline: foam band that breathes in and out
  const land = (dx, dy) => { const n = at(x + dx, y + dy); return n !== null && n !== '~' && n !== '='; };
  const fo = Math.round((Math.sin(t * 0.05 + x * 0.8 + y * 0.5) + 1) * 0.75);
  if (land(0, -1)) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(X, Y, 16, 3); g.fillStyle = Wt[3]; g.fillRect(X, Y + 1 + fo, 16, 1); g.fillStyle = Wt[4]; for (let i = (x + fo) % 3; i < 16; i += 3) g.fillRect(X + i, Y + 1 + fo, 1, 1); }
  if (land(0, 1)) { g.fillStyle = Wt[3]; g.fillRect(X, Y + 14 - fo, 16, 1); g.fillStyle = Wt[4]; g.fillRect(X, Y + 15, 16, 1); }
  if (land(-1, 0)) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(X, Y, 2, 16); g.fillStyle = Wt[3]; g.fillRect(X + 1 + fo, Y, 1, 16); }
  if (land(1, 0)) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(X + 14, Y, 2, 16); g.fillStyle = Wt[3]; g.fillRect(X + 14 - fo, Y, 1, 16); }
}
function drawIceGlint(g, X, Y, x, y, t) {
  const ph = (t * 0.6 + x * 9 - y * 5) % 240;
  if (ph >= 0 && ph < 16) { g.fillStyle = 'rgba(255,255,255,0.55)'; const px = Math.floor(ph); g.fillRect(X + px, Y + 3, 1, 1); g.fillRect(X + Math.max(0, px - 2), Y + 5, 2, 1); g.fillRect(X + Math.max(0, px - 4), Y + 7, 1, 1); }
}
// tall grass (back part drawn under sprites, front part over sprite feet)
function drawTall(g, th, st, X, Y, x, y, t, front, bend) {
  const G = st.g;
  const sway = Math.round(Math.sin(t * 0.04 + x * 0.9 + y * 0.6) * 0.8) + (bend || 0);
  if (th === 'town') {
    const cols = [G[0], G[1], G[3]];
    for (let i = 0; i < 6; i++) {
      const bx = X + i * 3 - (i % 2), top = front ? 9 : 2 + ((i + x) % 2) * 2, bot = front ? 16 : 11;
      g.fillStyle = OUT; g.fillRect(bx + sway, top - 1, 2, 1);
      g.fillStyle = cols[(i + y) % 3]; g.fillRect(bx, top, 2, bot - top); g.fillRect(bx + sway, top - 1, 1, 2);
      g.fillStyle = G[3]; g.fillRect(bx + sway, top, 1, 1);
    }
  } else if (th === 'snow') { // dry reeds poking out of snow
    for (let i = 0; i < 5; i++) {
      const bx = X + 1 + i * 3, top = front ? 10 : 3 + ((i + x) % 3), bot = front ? 15 : 12;
      g.fillStyle = '#7a6a50'; g.fillRect(bx, top, 1, bot - top); g.fillStyle = '#a8946a'; g.fillRect(bx + sway, top - 1, 1, 2);
    }
    if (front) { g.fillStyle = G[4]; g.fillRect(X, Y + 13, 16, 3); g.fillStyle = G[2]; g.fillRect(X + 2, Y + 15, 12, 1); }
  } else { // glowing cave moss fronds
    const glow = ['#2a7a7a', '#3ab0a0', '#6af0d0'];
    for (let i = 0; i < 5; i++) {
      const bx = X + 1 + i * 3, top = front ? 10 : 3 + ((i + y) % 3), bot = front ? 16 : 12;
      g.fillStyle = glow[0]; g.fillRect(bx, top, 2, bot - top); g.fillStyle = glow[1]; g.fillRect(bx + sway, top, 1, 3);
      g.fillStyle = glow[2]; g.fillRect(bx + sway, top - 1, 1, 1);
    }
  }
}
function drawFlowers(g, th, st, X, Y, x, y, t) {
  const fr = (Math.floor(t / 36) + x + y) % 2;
  const F = st.flower;
  for (let i = 0; i < 3; i++) {
    const fx = X + 2 + Math.floor(hash(x, y, i + 30) * 11), fy = Y + 3 + Math.floor(hash(x, y, i + 40) * 10) - (fr && i === 1 ? 1 : 0);
    const col = F[Math.floor(hash(x, y, i + 60) * F.length)];
    if (th === 'cave') { // glowshroom
      g.fillStyle = '#d8d0e0'; g.fillRect(fx + 1, fy + 2, 1, 2);
      g.fillStyle = OUT; g.fillRect(fx - 1, fy, 5, 2); g.fillStyle = col; g.fillRect(fx, fy, 3, 1); g.fillRect(fx - 1 + fr, fy + 1, 4, 1);
      continue;
    }
    g.fillStyle = st.g[0]; g.fillRect(fx, fy + 2, 1, 2);
    g.fillStyle = col;
    if (fr) { g.fillRect(fx - 1, fy, 3, 1); g.fillRect(fx, fy - 1, 1, 3); } else { g.fillRect(fx - 1, fy - 1, 1, 1); g.fillRect(fx + 1, fy - 1, 1, 1); g.fillRect(fx - 1, fy + 1, 1, 1); g.fillRect(fx + 1, fy + 1, 1, 1); }
    g.fillStyle = th === 'snow' ? '#ffffff' : '#ffd040'; g.fillRect(fx, fy, 1, 1);
  }
}
function drawLightPool(g, X, Y, x, y, t) {
  const p = 0.35 + Math.sin(t * 0.05 + x + y * 1.3) * 0.12;
  g.fillStyle = `rgba(140,240,255,${p.toFixed(2)})`;
  g.fillRect(X + 2, Y + 3, 12, 10); g.fillRect(X + 3, Y + 2, 10, 12);
  g.fillStyle = `rgba(220,255,255,${(p + 0.2).toFixed(2)})`; g.fillRect(X + 5, Y + 6, 6, 4);
}

// =====================================================================
// TALL OBJECTS: trees, lamps, crystals (base + above-layer split)
// =====================================================================
function makeTree(th, v) {
  const st = STYLE[th];
  const pb = new PB(20, 32); // footprint is bottom 16 rows (centered 2px margin each side)
  if (th === 'town') {
    const L = st.leaf, B = st.bark;
    pb.rect(8, 22, 4, 9, B[1]); pb.rect(8, 22, 1, 9, B[2]); pb.rect(11, 22, 1, 9, B[0]); pb.rect(6, 30, 8, 1, B[0]);
    pb.ell(10, 15, 9, 8.5, L.slice(0, 4)); pb.ell(6, 11, 5, 5, L.slice(1)); pb.ell(13, 9, 5.5, 5.5, L.slice(1)); pb.ell(9, 6, 5, 4.5, L.slice(1));
    for (let i = 0; i < 9; i++) { const x = 3 + Math.floor(hash(v, i, 1) * 14), y = 4 + Math.floor(hash(v, i, 2) * 16); pb.set(x, y, L[4]); }
    for (let i = 0; i < 6; i++) { const x = 3 + Math.floor(hash(v, i, 3) * 14), y = 8 + Math.floor(hash(v, i, 4) * 14); if (pb.get(x, y)) pb.set(x, y, L[0]); }
    if (v % 3 === 2) { pb.set(6, 14, '#e04848'); pb.set(13, 18, '#e04848'); pb.set(10, 10, '#e04848'); }
  } else if (th === 'snow') {
    const L = st.leaf, B = st.bark;
    pb.rect(9, 26, 3, 5, B[1]); pb.rect(9, 26, 1, 5, B[2]);
    const tiers = [[27, 9], [21, 7.5], [15, 6], [9, 4.5]];
    tiers.forEach(([y, r], i) => {
      for (let yy = 0; yy < 8; yy++) { const w = Math.round(r * (yy + 2) / 9); for (let xx = -w; xx <= w; xx++) pb.set(10 + xx, y - 8 + yy, xx < -w / 3 ? L[3] : xx > w / 3 ? L[1] : L[2]); }
      // snow on each tier
      for (let xx = -Math.round(r * 0.9); xx <= Math.round(r * 0.6); xx++) { pb.set(10 + xx, y - 1 - (Math.abs(xx) > r * 0.6 ? 0 : 1), '#ffffff'); if (hash(v, xx, i) < 0.5) pb.set(10 + xx, y - 1, '#e2eaf6'); }
    });
    pb.rect(10, 1, 1, 2, '#ffffff');
  } else { // crystal pillar / stalagmite
    const ck = ['cyan', 'violet', 'pink'][v % 3], C = CRYSTAL[ck];
    const S = ['#1e1a2c', '#2e2842', '#423a5c', '#5a5078'];
    for (let y = 8; y < 31; y++) { const w = Math.round(2 + (y - 8) * 0.28); for (let x = -w; x <= w; x++) pb.set(10 + x, y, x < -w / 2 ? S[3] : x > w / 2 ? S[1] : S[2]); }
    pb.rect(4, 29, 13, 2, S[1]);
    // crystal shards
    const sh = [[6, 20, 6], [13, 18, 8], [10, 10, 10]];
    sh.forEach(([x, y, h]) => { for (let i = 0; i < h; i++) { const w = i < 2 ? 0 : 1; for (let xx = -w; xx <= w; xx++) pb.set(x + xx, y - h + i + 3, xx < 0 ? C[3] : xx > 0 ? C[1] : C[2]); } pb.set(x, y - h + 3, C[3]); });
  }
  pb.outline();
  const c = pb.canvas();
  return { img: c, ox: -2, oy: -16, h: 32 };
}
const TREES = {};
function treeFor(th, v) { const k = th + (v % 4); return TREES[k] || (TREES[k] = makeTree(th, v % 4)); }

function makeProp(kind, th, extra) {
  const st = STYLE[th];
  let pb, ox = 0, oy = 0;
  switch (kind) {
    case 'lamp': {
      pb = new PB(16, 32); oy = -16;
      const pole = th === 'cave' ? ['#2e2842', '#4a4068', '#6a5e90'] : ['#2a2a3a', '#4a4a5e', '#6e6e86'];
      pb.rect(7, 8, 2, 22, pole[1]); pb.rect(7, 8, 1, 22, pole[2]); pb.rect(5, 29, 6, 2, pole[0]); pb.rect(6, 28, 4, 1, pole[1]);
      if (th === 'cave') { const C = CRYSTAL.cyan; pb.rect(6, 2, 4, 6, C[1]); pb.rect(7, 1, 2, 7, C[2]); pb.set(7, 1, C[3]); }
      else { pb.rect(4, 2, 8, 2, pole[0]); pb.rect(5, 4, 6, 5, '#fff0b0'); pb.rect(5, 4, 1, 5, '#ffffff'); pb.rect(4, 9, 8, 1, pole[0]); pb.rect(7, 0, 2, 2, pole[0]); }
      if (th === 'snow') { pb.rect(4, 1, 8, 1, '#ffffff'); pb.rect(3, 2, 10, 1, '#e2eaf6'); }
      break;
    }
    case 'sign': {
      pb = new PB(16, 18); oy = -2;
      const wd = ['#5a3424', '#8a5a34', '#b07a48', '#d0a068'];
      pb.rect(7, 10, 2, 7, wd[1]); pb.rect(1, 2, 14, 9, wd[2]); pb.rect(1, 2, 14, 1, wd[3]); pb.rect(1, 10, 14, 1, wd[0]);
      for (let i = 0; i < 3; i++) pb.rect(3, 4 + i * 2, 6 + (i * 3) % 5, 1, wd[0]);
      if (th === 'snow') pb.rect(1, 1, 14, 2, '#ffffff');
      break;
    }
    case 'board': { // request board
      pb = new PB(16, 28); oy = -12;
      const wd = ['#4a2c1e', '#7a4a2e', '#a06a40', '#c48c58'];
      pb.rect(2, 14, 2, 13, wd[1]); pb.rect(12, 14, 2, 13, wd[1]);
      pb.rect(0, 3, 16, 14, wd[2]); pb.rect(0, 3, 16, 1, wd[3]); pb.rect(1, 4, 14, 12, '#c8a070');
      pb.rect(2, 5, 5, 5, '#fff8e0'); pb.rect(8, 6, 6, 4, '#ffe0e0'); pb.rect(4, 11, 7, 4, '#e0f0ff'); pb.set(4, 5, '#e04040'); pb.set(10, 6, '#4080e0'); pb.set(7, 11, '#40a040');
      pb.rect(0, 1, 16, 2, th === 'snow' ? '#ffffff' : wd[1]);
      break;
    }
    case 'bush': {
      pb = new PB(16, 16);
      if (th === 'cave') { const S = ['#1e1a2c', '#342c4a', '#4e4468', '#6e6290']; pb.ell(8, 11, 6, 4.5, S); pb.ell(6, 7, 2.5, 4, S); pb.ell(11, 8, 2, 3, S); }
      else { pb.ell(8, 9.5, 7, 6, st.leaf.slice(0, 4)); pb.ell(5, 7, 3.5, 3.5, st.leaf.slice(1)); pb.ell(11, 6.5, 3.5, 3.5, st.leaf.slice(1));
        if (th === 'snow') { pb.ell(8, 5, 6, 2.6, ['#c4d0e4', '#e2eaf6', '#ffffff']); pb.ell(4, 7, 2.5, 1.5, ['#e2eaf6', '#ffffff']); } }
      break;
    }
    case 'berrybush': case 'berrybush0': {
      pb = new PB(16, 16);
      pb.ell(8, 9.5, 7, 6, st.leaf.slice(0, 4)); pb.ell(5, 7, 3.5, 3.5, st.leaf.slice(1)); pb.ell(11, 6.5, 3.5, 3.5, st.leaf.slice(1));
      if (th === 'snow') pb.ell(8, 4.5, 5, 2, ['#e2eaf6', '#ffffff']);
      if (kind === 'berrybush') { const bc = th === 'snow' ? ['#4a60c0', '#8aa0ff'] : ['#c02040', '#ff6080']; [[5, 9], [10, 8], [8, 12], [12, 11], [4, 12]].forEach(([x, y]) => { pb.set(x, y, bc[0]); pb.set(x + 1, y, bc[0]); pb.set(x, y - 1, bc[1]); }); }
      break;
    }
    case 'rock': {
      pb = new PB(16, 16);
      const R = th === 'snow' ? ['#545e78', '#717c98', '#95a0b8', '#c0c8d8'] : th === 'cave' ? ['#241e34', '#3a3250', '#544a70', '#72689a'] : ['#5e5a6a', '#8c8a96', '#b4b0b8', '#dedae0'];
      pb.ell(8, 9.5, 6.5, 5, R); pb.ell(5, 8, 3, 3, R);
      if (th === 'snow') pb.ell(7, 5.5, 4.5, 1.6, ['#e2eaf6', '#ffffff']);
      if (th === 'town') { pb.set(11, 12, '#5e9e4a'); pb.set(12, 12, '#5e9e4a'); }
      break;
    }
    case 'boulder': {
      pb = new PB(16, 18); oy = -2;
      const R = th === 'town' ? ['#5a3424', '#8a5a34', '#b07a48', '#d0a068'] : th === 'snow' ? ['#8a98b8', '#c0cce4', '#e8eef8', '#ffffff'] : ['#2e2842', '#4a4068', '#6a5e90', '#9488b8'];
      if (th === 'town') { // crate
        pb.rect(1, 3, 14, 14, R[2]); pb.rect(1, 3, 14, 2, R[3]); pb.rect(1, 15, 14, 2, R[0]); pb.line(2, 5, 13, 14, R[1]); pb.line(13, 5, 2, 14, R[1]); pb.rect(1, 3, 1, 14, R[1]); pb.rect(14, 3, 1, 14, R[1]);
      } else if (th === 'snow') { // big snowball
        pb.ell(8, 10, 7.5, 7, R); pb.set(5, 6, '#ffffff'); pb.set(6, 5, '#ffffff');
      } else { pb.ell(8, 10, 7.5, 7, R); pb.ell(6, 7, 2, 1.5, R[3]); pb.rect(9, 12, 3, 1, R[0]); }
      break;
    }
    case 'crystal': {
      const ck = extra || 'cyan', C = CRYSTAL[ck];
      pb = new PB(16, 24); oy = -8;
      const shards = [[4, 20, 9, -1], [8, 21, 15, 0], [12, 20, 10, 1], [6, 21, 6, 0], [10, 21, 7, 0]];
      shards.forEach(([x, by, h, lean]) => { for (let i = 0; i < h; i++) { const w = i < 2 ? 0 : 1, sx = Math.round(x + lean * (h - i) * 0.25); for (let xx = -w; xx <= w; xx++) pb.set(sx + xx, by - h + i, xx < 0 ? C[3] : xx > 0 ? C[1] : C[2]); } pb.set(Math.round(x + lean * h * 0.25), by - h, C[3]); });
      pb.rect(3, 21, 10, 2, th === 'snow' ? '#c4d0e4' : '#2e2842');
      break;
    }
    case 'snowman': {
      pb = new PB(16, 26); oy = -10;
      const S = ['#8a98b8', '#c4d0e4', '#eef2fa', '#ffffff'];
      pb.ell(8, 19, 6.5, 5.5, S); pb.ell(8, 10, 4.8, 4.5, S);
      pb.rect(5, 3, 6, 3, '#2a2a3a'); pb.rect(4, 6, 8, 1, '#2a2a3a'); pb.rect(5, 5, 6, 1, '#c04a4a');
      pb.set(6, 9, OUT); pb.set(10, 9, OUT); pb.rect(8, 10, 3, 1, '#f08030');
      pb.rect(3, 13, 10, 2, '#c04a4a'); pb.rect(10, 15, 2, 3, '#c04a4a'); pb.set(8, 18, OUT); pb.set(8, 21, OUT);
      break;
    }
    case 'mailbox': {
      pb = new PB(16, 24); oy = -8;
      pb.rect(7, 12, 2, 11, '#6e4a30'); pb.rect(3, 4, 10, 8, '#d04848'); pb.rect(3, 4, 10, 2, '#f07070'); pb.rect(3, 11, 10, 1, '#902a2a'); pb.rect(12, 5, 1, 5, '#e0c040'); pb.rect(12, 5, 3, 1, '#e0c040');
      break;
    }
    case 'well': {
      pb = new PB(16, 28); oy = -12;
      pb.rect(1, 18, 14, 9, '#8c8a96'); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) pb.rect(1 + j * 4 + (i % 2) * 2, 18 + i * 3, 3, 2, i % 2 ? '#a8a6b2' : '#b4b0b8');
      pb.rect(3, 17, 10, 2, '#2a3a5a'); pb.rect(2, 6, 1, 12, '#6e4a30'); pb.rect(13, 6, 1, 12, '#6e4a30');
      pb.rect(0, 2, 16, 5, '#a8403f'); pb.rect(0, 2, 16, 1, '#e07a5a'); pb.rect(6, 9, 4, 3, '#8a5a34');
      break;
    }
    case 'cabinet': { pb = new PB(16, 28); oy = -12; const c = furn('Q', th); return { img: c, ox: 0, oy: -12 }; }
    case 'tablet': {
      pb = new PB(16, 26); oy = -10;
      const S = th === 'cave' ? ['#2e2842', '#4a4068', '#6a5e90', '#9488b8'] : ['#5e5a6a', '#8c8a96', '#b4b0b8', '#dedae0'];
      pb.rect(2, 4, 12, 20, S[2]); pb.rect(2, 4, 12, 2, S[3]); pb.rect(13, 4, 1, 20, S[1]); pb.rect(1, 23, 14, 2, S[0]);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) pb.rect(3 + i * 4, 7 + j * 5, 3, 4, (i + j) % 2 ? S[1] : CRYSTAL.gold[2]);
      break;
    }
    case 'chest': case 'chestopen': {
      pb = new PB(16, 16);
      pb.rect(2, 6, 12, 9, '#8a5a34'); pb.rect(2, 6, 12, 1, '#b07a48'); pb.rect(2, 9, 12, 1, '#e0b040'); pb.rect(7, 8, 2, 3, '#ffe080');
      if (kind === 'chestopen') { pb.rect(2, 2, 12, 4, '#5a3424'); pb.rect(3, 6, 10, 2, '#1a1010'); } else { pb.rect(2, 3, 12, 4, '#a06a40'); pb.rect(2, 3, 12, 1, '#c48c58'); }
      break;
    }
    case 'mirror0': case 'mirror1': { // beam mirror: 0 = "/" , 1 = "\"
      pb = new PB(16, 22); oy = -6;
      pb.rect(4, 17, 8, 4, '#4a4068'); pb.rect(4, 17, 8, 1, '#6a5e90');
      const C = CRYSTAL.ice;
      for (let i = 0; i < 12; i++) { const x = kind === 'mirror0' ? 2 + i : 13 - i, y = 3 + i; pb.set(x, y, C[2]); pb.set(x + 1, y, C[3]); pb.set(x - 1, y, C[1]); }
      pb.rect(7, 13, 2, 5, '#6a5e90');
      break;
    }
    case 'emitter': {
      pb = new PB(16, 22); oy = -6;
      const S = ['#2e2842', '#4a4068', '#6a5e90', '#9488b8'], C = CRYSTAL.gold;
      pb.rect(2, 8, 12, 12, S[2]); pb.rect(2, 8, 12, 2, S[3]); pb.rect(2, 19, 12, 1, S[0]);
      pb.ell(8, 6, 4, 4, C); pb.set(7, 4, '#ffffff');
      break;
    }
    case 'receiver0': case 'receiver1': {
      pb = new PB(16, 22); oy = -6;
      const S = ['#2e2842', '#4a4068', '#6a5e90', '#9488b8'], C = kind === 'receiver1' ? CRYSTAL.cyan : ['#2a2a3a', '#3a3a4e', '#4e4e66', '#6a6a86'];
      pb.rect(3, 13, 10, 7, S[2]); pb.rect(3, 13, 10, 1, S[3]);
      for (let i = 0; i < 10; i++) { const w = i < 3 ? i : 3; for (let xx = -w; xx <= w; xx++) pb.set(8 + xx, 3 + i, xx < 0 ? C[3] : xx > 0 ? C[1] : C[2]); }
      break;
    }
    case 'seal': case 'sealopen': { // sealed crystal door (2 wide visual on 1 tile)
      pb = new PB(16, 32); oy = -16;
      if (kind === 'seal') { const C = CRYSTAL.violet; for (let y = 2; y < 31; y++) for (let x = 1; x < 15; x++) pb.set(x, y, (x + y) % 7 === 0 ? C[3] : x < 5 ? C[2] : x > 11 ? C[0] : C[1]); }
      else { pb.rect(1, 26, 14, 4, '#2e2842'); [[3, 27], [8, 28], [12, 27]].forEach(([x, y]) => pb.rect(x, y, 2, 2, CRYSTAL.violet[1])); }
      break;
    }
    case 'icehole': {
      pb = new PB(16, 16);
      pb.ell(8, 8.5, 6, 4.5, '#e8f4ff'); pb.ell(8, 8.5, 4.6, 3.2, '#1e3a60'); pb.rect(6, 7, 3, 1, '#3a6c9c');
      break;
    }
    case 'campfire': {
      pb = new PB(16, 16);
      pb.rect(3, 12, 10, 2, '#5a3a2a'); pb.line(3, 13, 12, 10, '#7a5038'); pb.line(3, 10, 12, 13, '#6a4430');
      [[2, 13], [13, 13], [4, 14], [11, 14]].forEach(([x, y]) => pb.set(x, y, '#8c8a96'));
      break;
    }
    case 'stall': { // market stall (2 wide)
      pb = new PB(32, 32); oy = -16;
      pb.rect(2, 8, 2, 23, '#6e4a30'); pb.rect(28, 8, 2, 23, '#6e4a30');
      for (let i = 0; i < 8; i++) pb.rect(i * 4, 2, 4, 8, i % 2 ? '#fff4e0' : '#d04848');
      for (let i = 0; i < 8; i++) pb.ell(i * 4 + 2, 10, 2, 1.4, i % 2 ? '#fff4e0' : '#d04848');
      pb.rect(1, 20, 30, 10, '#a06a40'); pb.rect(1, 20, 30, 2, '#c48c58');
      [[5, 18, '#e04848'], [9, 18, '#f0a030'], [13, 18, '#e04848'], [19, 18, '#60b040'], [23, 18, '#f0d040'], [26, 18, '#e04848']].forEach(([x, y, c]) => pb.ell(x, y, 1.8, 1.8, c));
      break;
    }
    case 'sled': {
      pb = new PB(16, 16);
      pb.rect(2, 7, 12, 4, '#c04a4a'); pb.rect(2, 7, 12, 1, '#e07070'); pb.rect(1, 12, 14, 1, '#8a8a9a'); pb.rect(14, 10, 1, 2, '#8a8a9a'); pb.rect(4, 11, 1, 1, '#8a8a9a'); pb.rect(11, 11, 1, 1, '#8a8a9a');
      break;
    }
    case 'drum': { // echo stone for rhythm game
      pb = new PB(16, 22); oy = -6;
      const S = ['#2e2842', '#4a4068', '#6a5e90', '#9488b8'];
      pb.ell(8, 14, 7, 6, S); for (let i = 0; i < 4; i++) pb.set(4 + i * 3, 13, CRYSTAL.pink[2 + (i % 2)]); pb.ell(8, 10, 4, 2, CRYSTAL.pink);
      break;
    }
    case 'ore': case 'ore0': {
      pb = new PB(16, 16);
      const S = ['#241e34', '#3a3250', '#544a70', '#72689a'];
      pb.ell(8, 10, 6.5, 5, S); if (kind === 'ore') { [[5, 8], [10, 9], [8, 12]].forEach(([x, y]) => { pb.set(x, y, CRYSTAL.gold[2]); pb.set(x + 1, y, CRYSTAL.gold[1]); pb.set(x, y - 1, CRYSTAL.gold[3]); }); }
      break;
    }
    case 'shell': case 'shell0': { // gather spot: sparkly shell in sand / icicle / mushroom
      pb = new PB(16, 16);
      if (kind === 'shell') { pb.ell(8, 10, 4, 3, ['#d07080', '#f0a0b0', '#ffd0d8', '#ffffff']); for (let i = -2; i <= 2; i++) pb.set(8 + i, 9 + Math.abs(i) * 0.5, '#c06070'); }
      break;
    }
    case 'icicle': case 'icicle0': {
      pb = new PB(16, 16);
      pb.ell(8, 12, 6, 3, ['#8a98b8', '#c4d0e4', '#ffffff']);
      if (kind === 'icicle') { const C = CRYSTAL.ice; [[5, 6], [8, 8], [11, 7]].forEach(([x, h]) => { for (let i = 0; i < h; i++) { pb.set(x, 12 - i, C[i < 2 ? 3 : 2]); if (i < h - 2) pb.set(x + 1, 12 - i, C[1]); } }); }
      break;
    }
    case 'shroom': case 'shroom0': {
      pb = new PB(16, 16);
      pb.ell(8, 13, 6, 2, '#2e2842');
      if (kind === 'shroom') { [[5, 9, '#f0a0ff'], [10, 8, '#7af0e0'], [8, 11, '#ffe080']].forEach(([x, y, c]) => { pb.rect(x, y + 1, 1, 3, '#e0d8e8'); pb.ell(x + 0.5, y, 2.4, 1.6, [shade(c, -0.4), c, shade(c, 0.5)]); }); }
      break;
    }
    case 'sparkle': return null;
    default: pb = new PB(16, 16); pb.rect(4, 4, 8, 8, '#f0f'); break;
  }
  pb.outline();
  return { img: pb.canvas(), ox, oy };
}
const PROPS = {};
function propArt(kind, th, extra) { const k = kind + th + (extra || ''); if (!(k in PROPS)) PROPS[k] = makeProp(kind, th, extra); return PROPS[k]; }

// =====================================================================
// BUILDINGS
// =====================================================================
// spec: {w,h,door,windows:[], style:'house'|'cabin'|'shop'|'hall'|'shack'|'cavemouth'|'tent', roof:'#hex', sign}
function makeBuilding(spec, th, night) {
  const w = spec.w, h = spec.h, over = 12;
  const pw = w * 16, ph = h * 16 + over;
  const pb = new PB(pw, ph);
  const wallTop = ph - 30; // walls are the bottom 30px
  const lights = [];
  if (spec.style === 'cavemouth') {
    const C = STYLE[th].cliff;
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const r = (y * 7 + x * 3) % 9; pb.set(x, y, y > ph - 6 ? C[0] : r < 2 ? C[0] : r < 6 ? C[1] : C[2]); }
    if (th === 'snow') for (let x = 0; x < pw; x++) { pb.set(x, 0, '#ffffff'); pb.set(x, 1, '#ffffff'); if (hash(x, 1) < 0.6) pb.set(x, 2, '#e2eaf6'); }
    const dx = spec.door * 16;
    for (let y = ph - 26; y < ph; y++) for (let x = dx - 3; x < dx + 19; x++) {
      const nx = (x - (dx + 8)) / 11, ny = (y - ph) / 26;
      if (nx * nx + ny * ny < 1) pb.set(x, y, y < ph - 22 ? '#0e0a14' : '#06040a');
    }
    pb.outline();
    const c = pb.canvas();
    return { img: c, ox: 0, oy: -over, lights };
  }
  const R = rampOf(spec.roof || '#c0504a');
  const wallStyle = spec.style === 'cabin' || spec.style === 'lodge' ? 'log' : spec.style === 'shack' ? 'plank' : spec.style === 'tent' ? 'tent' : 'plaster';
  // walls
  if (wallStyle === 'plaster') {
    const P = spec.wall ? rampOf(spec.wall) : ['#b89a78', '#d8c0a0', '#f2e2c4', '#fff6e4'];
    pb.rect(1, wallTop, pw - 2, 30, P[2]);
    for (let y = wallTop + 2; y < ph - 3; y++) for (let x = 1; x < pw - 1; x++) if (hash(x, y, 7) < 0.05) pb.set(x, y, P[1]);
    pb.rect(1, wallTop, pw - 2, 2, P[0]);
    pb.rect(1, wallTop, 2, 30, P[1]); pb.rect(pw - 3, wallTop, 2, 30, P[1]);
    pb.rect(1, ph - 4, pw - 2, 4, '#8c8a96'); pb.rect(1, ph - 4, pw - 2, 1, '#b4b0b8'); for (let x = 3; x < pw - 2; x += 6) pb.set(x, ph - 2, '#6e6a7a');
  } else if (wallStyle === 'log') {
    const L = th === 'snow' ? ['#4a2e20', '#6e4a30', '#946440', '#b8845a'] : ['#5a3424', '#7e4c30', '#a86a40', '#cc8e5a'];
    for (let y = wallTop; y < ph; y++) { const r = (y - wallTop) % 5; pb.rect(1, y, pw - 2, 1, r === 0 ? L[3] : r === 4 ? L[0] : r === 1 ? L[2] : L[1]); }
    for (let y = wallTop; y < ph - 1; y += 5) { pb.rect(0, y, 3, 4, L[2]); pb.set(1, y + 1, L[3]); pb.rect(pw - 3, y, 3, 4, L[2]); pb.set(pw - 2, y + 1, L[3]); }
  } else if (wallStyle === 'plank') {
    const L = ['#3a2a22', '#5a4030', '#7a5a40', '#9a7a58'];
    for (let x = 1; x < pw - 1; x++) pb.rect(x, wallTop, 1, 30, x % 5 === 0 ? L[0] : x % 5 === 1 ? L[3] : L[2]);
  } else { // tent
    for (let y = 0; y < ph - 1; y++) { const ww = Math.round((y + 4) / (ph + 4) * (pw / 2)); for (let x = -ww; x < ww; x++) pb.set(pw / 2 + x, y, x < -ww + 2 ? R[3] : x < 0 ? R[2] : x > ww - 3 ? R[0] : R[1]); }
    for (let y = 3; y < ph - 1; y += 4) for (let x = 0; x < pw; x++) if (pb.get(x, y) && (x + y) % 2) pb.set(x, y, R[1]);
    const dx = spec.door * 16;
    for (let y = ph - 18; y < ph; y++) { const ww = Math.round((y - (ph - 18)) / 18 * 6) + 1; for (let x = -ww; x < ww; x++) pb.set(dx + 8 + x, y, '#1a1018'); }
    pb.outline();
    return { img: pb.canvas(), ox: 0, oy: -over, lights: night ? [{ x: spec.door * 16 + 8, y: ph - 8, r: 18, c: '#ffb060' }] : [] };
  }
  // door
  const dx = spec.door * 16 + 3;
  const doorCol = spec.doorCol || (wallStyle === 'log' ? '#5a3424' : '#8a5a34');
  pb.rect(dx - 1, ph - 24, 12, 24, OUT);
  pb.rect(dx, ph - 23, 10, 23, doorCol); pb.rect(dx + 1, ph - 22, 3, 20, shade(doorCol, 0.2)); pb.rect(dx + 6, ph - 22, 3, 20, shade(doorCol, 0.2));
  pb.set(dx + 7, ph - 12, '#ffd77a'); pb.set(dx + 8, ph - 12, '#c09030');
  pb.rect(dx - 2, ph - 2, 14, 2, '#a8a6b2');
  if (spec.style === 'shop' || spec.style === 'hall') { pb.rect(dx - 3, ph - 27, 16, 3, R[1]); pb.rect(dx - 3, ph - 27, 16, 1, R[3]); }
  // windows
  (spec.windows || []).forEach(wx => {
    const X = wx * 16 + 2, Y = ph - 24;
    pb.rect(X - 1, Y - 1, 14, 12, OUT);
    if (night) { pb.rect(X, Y, 12, 10, '#ffd77a'); pb.rect(X, Y, 12, 3, '#fff2b0'); lights.push({ x: X + 6, y: Y + 5, r: 22, c: '#ffc860' }); }
    else { pb.rect(X, Y, 12, 10, '#8cc0e0'); pb.rect(X, Y, 12, 3, '#c8e8f8'); pb.line(X + 2, Y + 8, X + 6, Y + 1, '#ffffff'); pb.line(X + 3, Y + 8, X + 7, Y + 1, '#e8f6ff'); }
    pb.rect(X + 5, Y, 2, 10, wallStyle === 'log' ? '#4a2e20' : '#8a5a34'); pb.rect(X, Y + 4, 12, 1, wallStyle === 'log' ? '#4a2e20' : '#8a5a34');
    pb.rect(X - 2, Y + 11, 16, 2, '#8a5a34'); pb.rect(X - 2, Y + 11, 16, 1, '#b07a48');
    if (th === 'town') for (let i = 0; i < 5; i++) { pb.set(X - 1 + i * 3, Y + 10, i % 2 ? '#f490a0' : '#ffd060'); pb.set(X + i * 3, Y + 10, '#56984a'); }
  });
  // sign plate
  if (spec.sign) {
    const sx = spec.door * 16 + 15, sy = wallTop + 3;
    pb.rect(sx, sy, 14, 9, '#fff4e0'); pb.rect(sx, sy, 14, 1, '#ffffff'); pb.rect(sx, sy + 8, 14, 1, '#c8b090');
    pb.rect(sx + 2, sy + 2, 10, 5, spec.signCol || '#d04848'); pb.rect(sx + 4, sy + 3, 6, 3, '#fff4e0');
  }
  // chimney
  if (spec.chimney != null) {
    const cx = spec.chimney * 16 + 4;
    pb.rect(cx, 0, 8, 16, '#8c8a96'); pb.rect(cx, 0, 8, 2, '#5e5a6a'); pb.rect(cx, 2, 2, 14, '#b4b0b8');
    if (th === 'snow') pb.rect(cx - 1, 0, 10, 2, '#ffffff');
  }
  // roof
  const roofTop = 6, roofBot = wallTop + 1;
  for (let y = roofTop; y < roofBot; y++) {
    const inset = Math.max(0, 5 - (y - roofTop));
    for (let x = -1 + inset; x < pw + 1 - inset; x++) {
      const row = Math.floor((y - roofTop) / 4), sc = (x + (row % 2) * 4) % 8;
      let c = R[1];
      if ((y - roofTop) % 4 === 3) c = R[0]; else if (sc === 0) c = R[0]; else if ((y - roofTop) % 4 === 0) c = R[2];
      if (y - roofTop < 2) c = R[3];
      if (x < 3 + inset) c = shade(c, 0.12);
      if (x > pw - 4 - inset) c = shade(c, -0.15);
      if (spec.style === 'shack' && (x % 3 === 0)) c = R[0];
      pb.set(x, y, c);
    }
  }
  pb.rect(0, roofBot - 1, pw, 1, R[0]);
  if (th === 'snow') { // snow cap and icicles
    for (let y = roofTop - 2; y < roofTop + Math.floor((roofBot - roofTop) * 0.55); y++) for (let x = 0; x < pw; x++) {
      if (!pb.get(x, y) && y >= roofTop) continue;
      const edge = roofTop + Math.floor((roofBot - roofTop) * 0.5) + Math.round(Math.sin(x * 0.7) * 1.5 + hash(x, 3) * 2);
      if (y < edge && y >= roofTop - 1 + (x < 4 || x > pw - 5 ? 1 : 0)) pb.set(x, y, y > edge - 2 ? '#c4d0e4' : (x + y) % 11 === 0 ? '#e2eaf6' : '#ffffff');
    }
    for (let x = 3; x < pw - 3; x += 3 + Math.floor(hash(x, 9) * 3)) { const l = 2 + Math.floor(hash(x, 5) * 4); for (let i = 0; i < l; i++) pb.set(x, roofBot + i, i < l - 1 ? '#c4e0f8' : '#ffffff'); }
  }
  if (spec.style === 'hall') { // little bell tower / emblem
    const cx = Math.floor(pw / 2);
    pb.ell(cx, roofTop + 6, 4, 4, ['#c09a2e', '#f0d46a', '#fff8d8', '#ffffff']); pb.set(cx, roofTop + 6, OUT);
  }
  pb.outline();
  return { img: pb.canvas(), ox: 0, oy: -over, lights };
}

// =====================================================================
// ITEM ICONS (12x12)
// =====================================================================
const ICONS = {};
function icon(kind, col) {
  const key = kind + (col || ''); if (ICONS[key]) return ICONS[key];
  const pb = new PB(12, 12);
  const C = col ? rampOf(col) : null;
  switch (kind) {
    case 'berry': pb.ell(4, 7, 2.6, 2.6, C || rampOf('#d03050')); pb.ell(8, 7.5, 2.6, 2.6, C || rampOf('#d03050')); pb.ell(6, 4.5, 2.4, 2.4, C || rampOf('#d03050')); pb.rect(6, 1, 1, 2, '#3e8a44'); pb.rect(7, 1, 2, 1, '#5aaa52'); break;
    case 'apple': pb.ell(6, 7, 4.5, 4.2, C || rampOf('#d84040')); pb.rect(6, 1, 1, 3, '#6e4028'); pb.rect(7, 2, 3, 1, '#5aaa52'); break;
    case 'fish': { const F = C || rampOf('#5a9ad0'); pb.ell(5, 6, 4.5, 2.8, F); pb.rect(9, 4, 1, 5, F[1]); pb.rect(10, 3, 1, 7, F[1]); pb.rect(11, 3, 1, 2, F[1]); pb.rect(11, 8, 1, 2, F[1]); pb.set(3, 5, OUT); pb.rect(4, 8, 4, 1, F[3]); break; }
    case 'shell': pb.ell(6, 7, 4.5, 3.6, C || ['#d07080', '#f0a0b0', '#ffd0d8', '#ffffff']); for (let i = -3; i <= 3; i += 2) pb.line(6, 10, 6 + i, 5, '#c06070'); break;
    case 'gem': { const G = C || CRYSTAL.cyan; for (let y = 0; y < 9; y++) { const w = y < 3 ? y + 2 : 8 - y; for (let x = -w; x <= w; x++) pb.set(6 + x, 2 + y, y < 3 ? G[3] : x < 0 ? G[2] : G[1]); } break; }
    case 'letter': pb.rect(1, 3, 10, 7, '#fff8e8'); pb.line(1, 3, 6, 7, '#c8b090'); pb.line(10, 3, 6, 7, '#c8b090'); pb.rect(5, 6, 2, 2, '#d04848'); break;
    case 'key': pb.ell(3.5, 5, 2.6, 2.6, rampOf('#e0b040')); pb.set(3, 5, OUT); pb.rect(5, 4, 6, 2, '#e0b040'); pb.rect(9, 6, 1, 2, '#e0b040'); pb.rect(7, 6, 1, 2, '#e0b040'); break;
    case 'rod': pb.line(1, 10, 10, 1, '#8a5a34'); pb.line(2, 10, 10, 2, '#b07a48'); pb.line(10, 1, 10, 8, '#e0e0f0'); pb.ell(10, 9, 1.2, 1.2, '#d04848'); pb.rect(2, 8, 2, 2, '#5a5a6a'); break;
    case 'boot': pb.rect(3, 2, 4, 6, C ? C[2] : '#d04848'); pb.rect(3, 7, 7, 3, C ? C[2] : '#d04848'); pb.rect(3, 10, 8, 1, '#fff4e0'); pb.rect(3, 2, 4, 1, C ? C[3] : '#f07070'); pb.rect(8, 4, 3, 1, '#ffe080'); pb.rect(9, 5, 2, 1, '#ffe080'); break;
    case 'star': { const S = C || CRYSTAL.gold; [[6, 1], [5, 2], [6, 2], [7, 2], [5, 3], [6, 3], [7, 3]].forEach(([x, y]) => pb.set(x, y, S[3])); pb.rect(1, 4, 10, 2, S[2]); pb.rect(3, 6, 6, 2, S[2]); pb.rect(2, 8, 3, 2, S[1]); pb.rect(7, 8, 3, 2, S[1]); pb.rect(5, 4, 2, 4, S[3]); break; }
    case 'cup': pb.rect(2, 4, 7, 6, C ? C[2] : '#fff4e0'); pb.rect(2, 4, 7, 1, '#ffffff'); pb.rect(9, 5, 2, 1, '#fff4e0'); pb.rect(10, 6, 1, 2, '#fff4e0'); pb.rect(3, 4, 5, 1, '#8a5a34'); pb.set(4, 2, '#e0e8f0'); pb.set(6, 1, '#e0e8f0'); break;
    case 'shroom': pb.rect(5, 6, 2, 5, '#e8e0d0'); pb.ell(6, 5, 4.5, 3, C || rampOf('#f0a0ff')); pb.set(4, 4, '#ffffff'); pb.set(7, 3, '#ffffff'); break;
    case 'scroll': pb.rect(2, 2, 8, 8, '#f4e8c8'); pb.rect(1, 1, 10, 2, '#c8a870'); pb.rect(1, 9, 10, 2, '#c8a870'); for (let i = 0; i < 3; i++) pb.rect(3, 4 + i * 2, 6, 1, '#8a7a5a'); break;
    case 'can': pb.rect(2, 4, 6, 6, '#5a9ad0'); pb.rect(2, 4, 6, 1, '#8ac0f0'); pb.line(8, 5, 11, 2, '#5a9ad0'); pb.rect(3, 2, 4, 2, '#3a6a90'); break;
    case 'charm': pb.line(2, 1, 6, 5, '#c8b090'); pb.line(10, 1, 6, 5, '#c8b090'); { const G = C || CRYSTAL.cyan; pb.ell(6, 8, 3, 3, G); } break;
    case 'ore': pb.ell(6, 7, 4.5, 3.6, ['#3a3250', '#544a70', '#72689a']); [[4, 6], [7, 5], [6, 8]].forEach(([x, y]) => pb.set(x, y, CRYSTAL.gold[2])); break;
    case 'icicle': { const I = CRYSTAL.ice; for (let i = 0; i < 9; i++) { pb.set(4, 1 + i, I[i < 6 ? 2 : 3]); if (i < 7) pb.set(5, 1 + i, I[1]); if (i < 5) pb.set(7, 1 + i, I[2]); } break; }
    case 'scarf': pb.rect(1, 3, 10, 3, C ? C[2] : '#d04848'); pb.rect(7, 5, 3, 6, C ? C[1] : '#a83030'); for (let i = 1; i < 10; i += 3) pb.rect(i, 4, 1, 1, '#fff4e0'); break;
    case 'locket': pb.line(3, 1, 6, 4, '#e0b040'); pb.line(9, 1, 6, 4, '#e0b040'); pb.ell(6, 7.5, 3.4, 3.4, rampOf('#e0b040')); pb.set(6, 7, '#d04848'); break;
    case 'pick': pb.line(2, 10, 8, 4, '#8a5a34'); pb.line(4, 1, 11, 6, '#8c8a96'); pb.line(4, 2, 10, 6, '#b4b0b8'); break;
    case 'wax': pb.rect(2, 3, 8, 7, '#f0e0a0'); pb.rect(2, 3, 8, 2, '#fff8d0'); pb.rect(4, 6, 4, 2, '#d04848'); break;
    case 'parcel': pb.rect(1, 3, 10, 7, '#c8945a'); pb.rect(1, 3, 10, 1, '#e0b07a'); pb.rect(5, 3, 2, 7, '#f4e8c8'); pb.rect(1, 6, 10, 1, '#f4e8c8'); break;
    case 'map': pb.rect(1, 2, 10, 8, '#f4e8c8'); pb.rect(4, 2, 1, 8, '#c8a870'); pb.rect(7, 2, 1, 8, '#c8a870'); pb.rect(2, 4, 2, 2, '#5aaa52'); pb.rect(8, 6, 2, 2, '#5a9ad0'); pb.set(5, 5, '#d04848'); break;
    case 'snowball': pb.ell(6, 6.5, 4, 4, ['#a8b4d0', '#d8e0f0', '#ffffff']); break;
    case 'flower': for (const [x, y] of [[6, 3], [4, 5], [8, 5], [5, 7], [7, 7]]) pb.ell(x, y, 1.5, 1.5, C || rampOf('#f490a0')); pb.set(6, 5, '#ffd040'); pb.rect(6, 8, 1, 3, '#3e8a44'); break;
    case 'coin': pb.ell(6, 6, 4.5, 4.5, CRYSTAL.gold); pb.rect(5, 4, 2, 4, CRYSTAL.gold[0]); break;
    default: pb.rect(3, 3, 6, 6, '#f0f');
  }
  pb.outline();
  return ICONS[key] = pb.canvas();
}

// shadow under characters
function drawShadow(g, x, y, w = 10) {
  g.fillStyle = 'rgba(20,10,30,0.28)';
  g.fillRect(x - w / 2 + 1, y - 1, w - 2, 3);
  g.fillRect(x - w / 2, y, w, 1);
}
