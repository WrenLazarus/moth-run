'use strict';
// Tidewick - world engine: map runtime, actors, movement, y-sorted rendering, day/night lighting, weather.

let S = null; // save state (see newState in scripts.js)
const G = { map: null, player: null, t: 0, busy: 0, cam: { x: 0, y: 0 }, fade: 0, fadeCol: '#000', banner: null, emotes: [], parts: [], weather: [], lastBump: 0, steps: 0 };

// ---------- time of day ----------
const Clock = {
  hour() { return ((S ? S.time : 600) % 1440) / 60; },
  str() { const m = Math.floor(S.time) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); },
  isNight() { const h = this.hour(); return h >= 19.5 || h < 5.5; },
  phase() { const h = this.hour(); return h < 5 ? 'Night' : h < 7 ? 'Dawn' : h < 17 ? 'Day' : h < 19.5 ? 'Dusk' : 'Night'; },
  // 0 = full day, 1 = full night
  dark() {
    const h = this.hour();
    if (h >= 7 && h < 17) return 0;
    if (h >= 17 && h < 19.5) return (h - 17) / 2.5;
    if (h >= 5 && h < 7) return 1 - (h - 5) / 2;
    return 1;
  },
  tick(mins) {
    const before = Math.floor(S.time / 1440);
    S.time += mins;
    if (Math.floor(S.time / 1440) !== before) { S.day++; if (window.onNewDay) onNewDay(); }
  }
};

// ---------- extra art not in art.js ----------
const XART = {};
function xart(kind, th) {
  const k = kind + th; if (XART[k]) return XART[k];
  let pb, ox = 0, oy = 0;
  if (kind === 'rubble') {
    pb = new PB(16, 18); oy = -2;
    const R = ['#3a4258', '#545e78', '#717c98', '#95a0b8'];
    pb.ell(5, 12, 4.5, 4, R); pb.ell(11, 12, 4.5, 4.5, R); pb.ell(8, 7, 4, 3.5, R); pb.ell(4, 6, 2, 2, R);
    pb.ell(8, 4, 3, 1.4, ['#e2eaf6', '#ffffff']); pb.set(12, 9, '#ffffff');
  } else if (kind === 'anvil') {
    pb = new PB(16, 28); oy = -12;
    pb.rect(5, 22, 6, 5, '#5a3a2a'); pb.rect(4, 26, 8, 1, '#3a2a20');
    pb.rect(2, 15, 13, 4, '#5a5a6a'); pb.rect(2, 15, 13, 1, '#9a9aaa'); pb.rect(0, 15, 3, 2, '#5a5a6a'); pb.rect(5, 19, 6, 3, '#4a4a58');
  } else if (kind === 'bell' || kind === 'bellok') {
    pb = new PB(32, 40); ox = -8; oy = -24;
    pb.rect(3, 2, 26, 3, '#6e4a30'); pb.rect(3, 2, 26, 1, '#9a6a44'); pb.rect(4, 5, 2, 33, '#6e4a30'); pb.rect(26, 5, 2, 33, '#6e4a30'); pb.rect(2, 37, 28, 2, '#4a3020');
    const B = ['#7a5a1e', '#c09a2e', '#f0d46a', '#fff8d8'];
    for (let y = 8; y < 30; y++) { const w = Math.round(4 + (y - 8) * 0.42 + (y > 25 ? (y - 25) * 1.1 : 0)); for (let x = -w; x <= w; x++) pb.set(16 + x, y, x < -w * 0.45 ? B[3] : x < 0 ? B[2] : x < w * 0.6 ? B[1] : B[0]); }
    pb.rect(15, 5, 2, 3, '#5a5a6a'); pb.rect(10, 26, 12, 1, B[0]); pb.ell(16, 31, 2, 2, ['#5a5a6a', '#8a8a9a']);
    if (kind === 'bell') { pb.line(18, 12, 16, 17, '#3a2a10'); pb.line(16, 17, 19, 21, '#3a2a10'); pb.line(19, 21, 17, 25, '#3a2a10'); }
  } else if (kind === 'shell0') {
    pb = new PB(16, 16); pb.ell(8, 11, 3.5, 1.6, ['#c8a870', '#e0c890', '#f4e4b8']);
  } else if (kind === 'sign2') {
    return propArt('sign', th);
  }
  pb.outline();
  return XART[k] = { img: pb.canvas(), ox, oy };
}

// ---------- map runtime ----------
const OUT_SOLID = new Set('T#~FrbBLxqMwOnlceokyuC'.split(''));
const IN_SOLID = new Set('WnKBDCpkYutjeQAG'.split(''));
const PROP_OF = { L: 'lamp', x: 'sign', q: 'board', b: 'bush', r: 'rock', M: 'mailbox', w: 'well', O: 'icehole', n: 'snowman', l: 'sled', e: 'drum', C: 'chest' };

function buildMap(id) {
  const def = MAPS[id];
  const g = def.rows.map(r => r.split(''));
  if (def.ice) def.ice.rows.forEach((r, j) => r.split('').forEach((c, i) => g[def.ice.y + j][def.ice.x + i] = c));
  const h = g.length, w = g[0].length, th = def.theme;
  const m = { id, def, th, st: STYLE[th], indoor: !!def.indoor, w, h, g, objs: [], npcs: [], doors: {}, lightsDay: [], lightsNight: [] };
  m.at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? null : g[y][x];
  // ground layer with props replaced by what is under them
  const caveH = new Set();
  (def.buildings || []).forEach(b => {
    m.doors[(b.x + b.door) + ',' + (b.y + b.h - 1)] = b;
    if (b.style === 'cavemouth') for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) caveH.add(x + ',' + y);
  });
  const gr = g.map((row, y) => row.map((c, x) => {
    if (m.indoor) return c === 'n' ? 'W' : (c === 'A' || c === 'G') ? 'w' : c;
    if (c === 'H') return caveH.has(x + ',' + y) ? '#' : '.';
    if (c === 'k') return 'S';
    if (c === 'E') return ':';
    if ((c === 'r' || c === 'C') && def.ice && x >= def.ice.x && y >= def.ice.y && x < def.ice.x + 7 && y < def.ice.y + 6) return 'i';
    if ('TLxqbBrMwOnlZceouy'.includes(c)) {
      // props standing on the beach sit on sand, not on a square of grass
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => { const r = g[y + dy]; const q = r && r[x + dx]; return q === 'S' || q === 'k'; }).length;
      return n >= 2 ? 'S' : '.';
    }
    if (c === 'f' || c === 'g') return '.';
    return c;
  }).join(''));
  m.ground = renderGround({ theme: th, indoor: m.indoor, w, h, rows: gr });
  if (m.indoor) { // windows baked onto walls
    const gg = m.ground.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === 'n') gg.drawImage(furn('n', th), x * T, y * T - 12);
  }
  // static objects
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = g[y][x];
    if (m.indoor) {
      if (FURN_CH.has(c) || c === 'e') m.objs.push({ x, y, img: furn(c, th), ox: 0, oy: -12 });
      else if (c === 'A') m.objs.push(Object.assign({ x, y }, xart('anvil', th)));
      else if (c === 'G') m.objs.push({ x, y, bell: true });
      continue;
    }
    if (c === 'T') { const tr = treeFor(th, Math.floor(hash(x, y, 4) * 4)); m.objs.push({ x, y, img: tr.img, ox: tr.ox, oy: tr.oy, tree: true }); }
    else if (PROP_OF[c]) {
      const a = c === 'C' ? null : propArt(PROP_OF[c], th);
      m.objs.push(Object.assign({ x, y, kind: PROP_OF[c] }, a || {}));
      if (c === 'L') m.lightsNight.push({ x: x * T + 8, y: y * T - 10, r: 46, c: th === 'cave' ? '#60e0ff' : '#ffd890' });
    }
    else if (c === 'c') {
      const ck = ['cyan', 'violet', 'pink', 'gold'][Math.floor(hash(x, y, 9) * 4)];
      m.objs.push(Object.assign({ x, y, kind: 'crystal' }, propArt('crystal', th, ck)));
      m.lightsDay.push({ x: x * T + 8, y: y * T + 4, r: 40, c: CRYSTAL_LIGHT[ck], flick: hash(x, y, 2) * 6 });
    }
    else if (c === 'Z') m.objs.push(Object.assign({ x, y, kind: 'rubble' }, xart('rubble', th)));
    else if (GATHER[c]) m.objs.push({ x, y, gather: c });
    if (c === 'P') m.lightsDay.push({ x: x * T + 8, y: y * T + 8, r: 34, c: '#80f0ff', flick: hash(x, y, 3) * 6 });
    if (c === 'u') m.lightsDay.push({ x: x * T + 8, y: y * T + 10, r: 22, c: '#f0a0ff' });
    if (c === '~' && th === 'cave' && hash(x, y, 5) < 0.25) m.lightsDay.push({ x: x * T + 8, y: y * T + 8, r: 30, c: '#40c0c0', flick: hash(x, y, 6) * 6 });
  }
  (def.buildings || []).forEach(b => {
    const day = makeBuilding(b, th, false), night = b.style === 'cavemouth' ? day : makeBuilding(b, th, true);
    m.objs.push({ x: b.x, y: b.y + b.h - 1, bld: b, img: day.img, imgN: night.img, ox: 0, oy: -12 - (b.h - 1) * T, lights: night.lights });
    night.lights.forEach(l => m.lightsNight.push({ x: b.x * T + l.x, y: b.y * T - 12 + l.y, r: l.r + 8, c: l.c }));
    if (b.style === 'tent') m.lightsDay.push({ x: (b.x + b.door) * T + 8, y: (b.y + b.h) * T - 6, r: 30, c: '#ffb060' });
  });
  (def.npcs || []).forEach(n => m.npcs.push(new Actor(n)));
  return m;
}

function isDoor(m, x, y) { return m.doors[x + ',' + y]; }
function tileSolid(m, x, y) {
  const c = m.at(x, y);
  if (c === null) return true;
  if (m.indoor) return IN_SOLID.has(c);
  if (c === 'H') return !isDoor(m, x, y);
  if (c === 'Z') return !(S && S.flags.rubble);
  if (c === 'v') return true;
  return OUT_SOLID.has(c);
}
function actorAt(x, y, except) {
  if (G.player && G.player !== except && (G.player.x === x && G.player.y === y || G.player.moving && G.player.tx === x && G.player.ty === y)) return G.player;
  for (const a of G.map.npcs) {
    if (a === except || !a.visible()) continue;
    if ((a.x === x && a.y === y) || (a.moving && a.tx === x && a.ty === y)) return a;
  }
  return null;
}
function blocked(x, y, except) { return tileSolid(G.map, x, y) || !!actorAt(x, y, except); }

// ---------- sprites ----------
const SPRITES = {};
function spritesFor(def) {
  const key = def.critter ? 'c_' + def.critter : JSON.stringify(def.look);
  if (!SPRITES[key]) SPRITES[key] = def.critter ? makeCritter(def.critter) : makePerson(def.look);
  return SPRITES[key];
}
function playerLook() {
  const top = S.outfit || (S.look === 'girl' ? '#e05a6a' : '#3a78c0');
  return S.look === 'girl'
    ? { style: 'long', hair: '#7a3a24', top, bottom: '#3e4f8a', pack: '#f0c050', small: true, skin: '#f0c8a0' }
    : { style: 'cap', cap: '#d0484a', capW: '#fff6e8', hair: '#4a2a1a', top, bottom: '#3e4f8a', pack: '#f0c050', small: true };
}

// ---------- actors ----------
class Actor {
  constructor(def) {
    this.def = def || {}; this.id = this.def.id; this.name = this.def.name;
    this.x = this.def.x || 0; this.y = this.def.y || 0; this.hx = this.x; this.hy = this.y;
    this.dir = this.def.dir || 'down'; this.moving = false; this.prog = 0; this.speed = 1;
    this.tx = this.x; this.ty = this.y; this.parity = 0; this.timer = 60 + Math.floor(Math.random() * 120);
    this.jump = 0; this.slide = false; this.hidden = false; this.frozen = false; this.anim = 0;
    if (def) this.spr = spritesFor(def);
  }
  visible() {
    if (this.hidden) return false;
    const w = this.def.when; if (!w) return true;
    return w === 'night' ? Clock.isNight() : !Clock.isNight();
  }
  get px() { return this.x * T + (this.moving ? DIRS[this.dir][0] * this.prog * (this.jump ? 2 : 1) : 0); }
  get py() { return this.y * T + (this.moving ? DIRS[this.dir][1] * this.prog * (this.jump ? 2 : 1) : 0); }
  start(dir, speed, opts = {}) {
    this.dir = dir; const [dx, dy] = DIRS[dir];
    this.jump = opts.jump ? 1 : 0; this.slide = !!opts.slide;
    this.tx = this.x + dx * (this.jump ? 2 : 1); this.ty = this.y + dy * (this.jump ? 2 : 1);
    this.moving = true; this.prog = 0; this.speed = speed; this.parity ^= 1;
  }
  update() {
    if (!this.moving) return false;
    this.prog += this.jump ? this.speed * 0.5 : this.speed;
    this.anim++;
    if (this.prog >= T) { this.x = this.tx; this.y = this.ty; this.moving = false; this.prog = 0; const j = this.jump; this.jump = 0; return j ? 'land' : true; }
    return false;
  }
  frame() {
    if (this.def.critter) return this.spr[this.dir][Math.floor((G.t + (this.x * 7)) / (this.moving ? 8 : 24)) % 2];
    const set = this.spr[this.dir];
    if (!this.moving || this.slide) return set[0];
    const half = this.prog < T / 2;
    if (this.dir === 'left' || this.dir === 'right') return half ? set[this.parity ? 1 : 2] : set[0];
    return half ? set[this.parity ? 1 : 2] : set[0];
  }
  // NPC idle behaviour
  think() {
    if (this.moving || this.frozen || G.busy) return;
    if (--this.timer > 0) return;
    this.timer = 70 + Math.floor(Math.random() * 160);
    // stand still while the player is right next to us (or one step away and facing us), so talking isn't a chase
    const pl = G.player;
    if (pl) {
      const d = Math.abs(pl.x - this.x) + Math.abs(pl.y - this.y);
      const [fx, fy] = DIRS[pl.dir];
      const facingMe = Math.sign(this.x - pl.x) === fx && Math.sign(this.y - pl.y) === fy;
      if (d <= 1 || (d === 2 && facingMe)) return;
    }
    const r = this.def.wander;
    const ds = Object.keys(DIRS), d = ds[Math.floor(Math.random() * 4)];
    if (!r) { if (!this.def.fixed && Math.random() < 0.35) this.dir = d; return; }
    const [dx, dy] = DIRS[d], nx = this.x + dx, ny = this.y + dy;
    if (Math.abs(nx - this.hx) > r || Math.abs(ny - this.hy) > r) { this.dir = d; return; }
    const c = G.map.at(nx, ny);
    if (!this.def.fly && (c === 'g' && !this.def.critter)) { this.dir = d; return; }
    if (isDoor(G.map, nx, ny) || c === 'm' || c === 'i' || c === 'E' || (G.map.def.exits || []).some(e => e.x === nx && e.y === ny)) { this.dir = d; return; }
    if (blocked(nx, ny, this)) { this.dir = d; return; }
    const p = G.player; if (p && Math.abs(nx - p.x) + Math.abs(ny - p.y) < 1) return;
    this.start(d, this.def.critter ? 1 : 0.75);
  }
  draw(g, cx, cy) {
    const X = Math.round(this.px - cx), Y = Math.round(this.py - cy);
    let lift = 0;
    if (this.jump) { const f = this.prog / T; lift = Math.round(Math.sin(f * Math.PI) * 10); }
    if (this.def.fly) lift = 4 + Math.round(Math.sin(G.t * 0.08 + this.x) * 2);
    const img = this.frame();
    if (this.def.critter) g.drawImage(img, X, Y - lift);
    else g.drawImage(img, X, Y - 6 - lift);
    // tall grass covers the feet (fake depth)
    const tx = Math.round(this.px / T), ty = Math.round(this.py / T);
    if (!lift && !this.moving && G.map.at(tx, ty) === 'g') drawTall(g, G.map.th, G.map.st, tx * T - cx, ty * T - cy, tx, ty, G.t, true, 0);
    else if (!lift && this.moving && G.map.at(this.tx, this.ty) === 'g' && this.prog > 8) drawTall(g, G.map.th, G.map.st, this.tx * T - cx, this.ty * T - cy, this.tx, this.ty, G.t, true, DIRS[this.dir][0]);
  }
}

// ---------- player movement ----------
const Player = {
  turnDelay: 0, held: false,
  update() {
    const p = G.player;
    if (p.scripted) return;
    if (p.moving) {
      const r = p.update();
      if (r) this.arrive(r);
      return;
    }
    if (G.busy || UI.active()) { this.held = false; return; }
    if (Input.hit('a')) { Input.consume(); interact(); return; }
    if (Input.hit('start')) { Input.consume(); Sound.sfx.select(); UI.startMenu(); return; }
    const d = Input.dir();
    if (!d) { this.held = false; this.turnDelay = 0; return; }
    if (d !== p.dir && !this.held) { p.dir = d; this.turnDelay = 6; this.held = true; return; }
    this.held = true;
    if (this.turnDelay > 0) { this.turnDelay--; return; }
    this.tryMove(d);
  },
  tryMove(d) {
    const p = G.player, m = G.map;
    p.dir = d;
    const [dx, dy] = DIRS[d], nx = p.x + dx, ny = p.y + dy;
    // leave building via the mat
    if (m.indoor && d === 'down' && m.at(p.x, p.y) === 'm') { leaveInterior(); return; }
    // ledge hop
    if (d === 'down' && m.at(nx, ny) === 'v' && !blocked(nx, ny + 1)) { p.start(d, 2, { jump: true }); Sound.sfx.jump(); return; }
    if (blocked(nx, ny)) {
      if (G.t - G.lastBump > 18) { Sound.sfx.bump(); G.lastBump = G.t; }
      if (window.onBump) onBump(nx, ny);
      return;
    }
    const run = Input.held.b || (Opts.run === 'toggle' && S.runOn);
    p.start(d, run && !m.indoor ? 2 : run ? 2 : 1);
  },
  arrive(r) {
    const p = G.player, m = G.map, c = m.at(p.x, p.y);
    G.steps++; S.steps = (S.steps || 0) + 1;
    if (r === 'land') { Sound.sfx.land(); puff(p.x * T + 8, p.y * T + 14, 6); }
    // ice: keep sliding
    if (c === 'i') {
      const [dx, dy] = DIRS[p.dir];
      if (!blocked(p.x + dx, p.y + dy)) { p.start(p.dir, 2, { slide: true }); if (G.t % 3 === 0) Sound.sfx.slide(); return; }
    }
    if (c === 'g') Sound.sfx.rustle();
    else if (m.th === 'snow' && !m.indoor) { Sound.sfx.stepSnow(); puff(p.x * T + 8, p.y * T + 14, 2); }
    // exits / doors
    const ex = (m.def.exits || []).find(e => e.x === p.x && e.y === p.y);
    if (ex) { runScript(() => warpTo(ex.to, ex.tx, ex.ty, ex.dir, true)); return; }
    const b = isDoor(m, p.x, p.y);
    if (b) { Sound.sfx.door(); runScript(() => enterBuilding(b)); return; }
    if (window.onStep) onStep(p.x, p.y);
    // keep walking smoothly if the key is held
    const d = Input.dir();
    if (d && !G.busy && !UI.active()) { this.turnDelay = 0; this.held = true; this.tryMove(d); }
  }
};

function facing() { const p = G.player, [dx, dy] = DIRS[p.dir]; return [p.x + dx, p.y + dy]; }

// ---------- warps ----------
async function fadeOut(n = 14, col = '#000') { G.fadeCol = col; for (let i = 1; i <= n; i++) { G.fade = i / n; await wait(1); } }
async function fadeIn(n = 14) { for (let i = n - 1; i >= 0; i--) { G.fade = i / n; await wait(1); } }
function loadMap(id) {
  G.map = buildMap(id);
  S.map = id;
  G.parts = []; initWeather();
  const mus = G.map.def.music;
  if (!G.minigame) Sound.play(Clock.isNight() && G.map.def.nightMusic ? G.map.def.nightMusic : mus);
}
async function warpTo(id, x, y, dir, banner) {
  const changed = !G.map || G.map.id !== id;
  await fadeOut();
  if (changed) loadMap(id);
  const p = G.player; p.x = p.tx = x; p.y = p.ty = y; p.dir = dir || p.dir; p.moving = false;
  updateCam(true);
  await wait(4);
  if (changed && banner && !G.map.indoor) showBanner(G.map.def.name);
  await fadeIn();
  if (window.onEnterMap) onEnterMap(id);
}
async function enterBuilding(b) {
  S.ret = { map: G.map.id, x: G.player.x, y: G.player.y + 1 };
  const dest = MAPS[b.to];
  if (b.tx != null) { await warpTo(b.to, b.tx, b.ty, 'up', true); return; }
  // arrive on the mat facing up
  let mx = 1, my = 1;
  dest.rows.forEach((r, y) => { const i = r.indexOf('m'); if (i >= 0) { mx = i; my = y; } });
  await warpTo(b.to, mx, my, 'up', false);
}
function leaveInterior() {
  Sound.sfx.door();
  const r = S.ret || { map: 'town', x: 6, y: 6 };
  runScript(() => warpTo(r.map, r.x, r.y, 'down', false));
}

function showBanner(text) { G.banner = { text, t: 0 }; }

// ---------- camera ----------
function updateCam() {
  const p = G.player, m = G.map;
  const mw = m.w * T, mh = m.h * T;
  let cx = p.px + 8 - W / 2, cy = p.py + 8 - H / 2;
  cx = mw <= W ? (mw - W) / 2 : clamp(cx, 0, mw - W);
  cy = mh <= H ? (mh - H) / 2 : clamp(cy, 0, mh - H);
  G.cam.x = Math.round(cx); G.cam.y = Math.round(cy);
}

// ---------- particles / weather ----------
function puff(x, y, n) {
  const col = G.map.th === 'snow' ? '#ffffff' : G.map.th === 'cave' ? '#8a80a8' : '#d8c8a0';
  for (let i = 0; i < n; i++) G.parts.push({ x: x + (Math.random() - 0.5) * 8, y, vx: (Math.random() - 0.5) * 0.6, vy: -Math.random() * 0.5, life: 20 + Math.random() * 14, col, s: 1 });
}
function sparkle(x, y, col = '#ffffff', n = 8) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 0.5 + Math.random(); G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 24 + Math.random() * 16, col, s: 1, star: true }); }
}
function initWeather() {
  G.weather = [];
  const m = G.map; if (m.indoor) return;
  if (m.def.snowfall) for (let i = 0; i < 70; i++) G.weather.push({ k: 'snow', x: Math.random() * 260, y: Math.random() * 170, z: Math.random() < 0.3 ? 2 : 1, ph: Math.random() * 6 });
  if (m.def.motes) for (let i = 0; i < 26; i++) G.weather.push({ k: 'mote', x: Math.random() * 240, y: Math.random() * 160, ph: Math.random() * 6, c: pick(['#80f0ff', '#f0a0ff', '#ffe080']) });
  if (m.th === 'town') for (let i = 0; i < 16; i++) G.weather.push({ k: 'fly', x: Math.random() * 240, y: Math.random() * 160, ph: Math.random() * 6 });
}
let lastCam = { x: 0, y: 0 };
function drawWeather(g) {
  const dcx = G.cam.x - lastCam.x, dcy = G.cam.y - lastCam.y; lastCam = { x: G.cam.x, y: G.cam.y };
  const night = Clock.dark();
  for (const p of G.weather) {
    if (p.k === 'snow') {
      p.y += 0.25 * p.z + 0.1; p.x += Math.sin(G.t * 0.02 + p.ph) * 0.25 * p.z - 0.1;
      p.x -= dcx * (p.z === 2 ? 1.3 : 1); p.y -= dcy * (p.z === 2 ? 1.3 : 1);
      p.x = ((p.x % 260) + 260) % 260; p.y = ((p.y % 170) + 170) % 170;
      g.fillStyle = p.z === 2 ? '#ffffff' : 'rgba(255,255,255,0.75)';
      g.fillRect(Math.round(p.x) - 10, Math.round(p.y) - 5, p.z, p.z);
    } else if (p.k === 'mote') {
      p.y -= 0.12; p.x += Math.sin(G.t * 0.015 + p.ph) * 0.15; p.x -= dcx; p.y -= dcy;
      p.x = ((p.x % 240) + 240) % 240; p.y = ((p.y % 160) + 160) % 160;
      const a = 0.4 + Math.sin(G.t * 0.05 + p.ph) * 0.35;
      g.globalAlpha = Math.max(0, a); g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); g.globalAlpha = 1;
    } else if (p.k === 'fly') {
      if (night < 0.5) continue;
      p.x += Math.sin(G.t * 0.02 + p.ph) * 0.3 - dcx; p.y += Math.cos(G.t * 0.017 + p.ph * 2) * 0.2 - dcy;
      p.x = ((p.x % 240) + 240) % 240; p.y = ((p.y % 160) + 160) % 160;
      const a = Math.sin(G.t * 0.06 + p.ph * 3);
      if (a > 0) { g.globalAlpha = a * (night - 0.4); g.fillStyle = '#e8ff80'; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); g.fillStyle = 'rgba(232,255,128,0.3)'; g.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); g.globalAlpha = 1; }
    }
  }
}
function drawParts(g, cx, cy) {
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i];
    p.x += p.vx; p.y += p.vy; p.vy += p.star ? 0.03 : 0; p.life--;
    if (p.life <= 0) { G.parts.splice(i, 1); continue; }
    g.globalAlpha = Math.min(1, p.life / 12); g.fillStyle = p.col;
    if (p.star && p.life > 16) { g.fillRect(Math.round(p.x - cx) - 1, Math.round(p.y - cy), 3, 1); g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy) - 1, 1, 3); }
    else g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), p.s, p.s);
  }
  g.globalAlpha = 1;
}

// ---------- lighting (multiply layer with additive light holes) ----------
const [lightCv, lightG] = mkCanvas(W, H);
function lightColor(hex, k) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${k})`; }
function drawLighting(g) {
  const m = G.map; if (m.indoor) return;
  const cx = G.cam.x, cy = G.cam.y;
  let dark = m.def.dark != null ? m.def.dark : Clock.dark() * 0.62;
  const h = Clock.hour();
  // dusk / dawn warmth
  if (m.def.dark == null && ((h >= 16.5 && h < 19.5) || (h >= 5 && h < 7.2))) {
    const k = h >= 16.5 ? Math.sin(clamp((h - 16.5) / 3, 0, 1) * Math.PI) : Math.sin(clamp((h - 5) / 2.2, 0, 1) * Math.PI);
    g.fillStyle = h >= 16.5 ? `rgba(255,120,50,${(0.16 * k).toFixed(3)})` : `rgba(255,150,170,${(0.13 * k).toFixed(3)})`;
    g.fillRect(0, 0, W, H);
  }
  if (dark <= 0.01) return;
  const base = m.def.dark != null ? [70, 56, 120] : [52, 60, 128];
  const r = Math.round(lerp(255, base[0], dark)), gg = Math.round(lerp(255, base[1], dark)), b = Math.round(lerp(255, base[2], dark));
  lightG.globalCompositeOperation = 'source-over';
  lightG.fillStyle = `rgb(${r},${gg},${b})`; lightG.fillRect(0, 0, W, H);
  lightG.globalCompositeOperation = 'lighter';
  const lights = m.lightsDay.slice();
  if (Clock.isNight() || m.def.dark != null || Clock.dark() > 0.4) lights.push(...m.lightsNight);
  if (m.def.dark != null) lights.push({ x: G.player.px + 8, y: G.player.py + 4, r: 36, c: '#8078a0' });
  for (const l of lights) {
    const X = l.x - cx, Y = l.y - cy;
    if (X < -l.r || Y < -l.r || X > W + l.r || Y > H + l.r) continue;
    const fl = l.flick != null ? 0.85 + Math.sin(G.t * 0.06 + l.flick) * 0.15 : 1;
    const gr = lightG.createRadialGradient(X, Y, 0, X, Y, l.r * fl);
    gr.addColorStop(0, lightColor(l.c, 0.95 * dark + 0.1)); gr.addColorStop(0.5, lightColor(l.c, 0.45 * dark)); gr.addColorStop(1, lightColor(l.c, 0));
    lightG.fillStyle = gr; lightG.fillRect(X - l.r, Y - l.r, l.r * 2, l.r * 2);
  }
  g.globalCompositeOperation = 'multiply'; g.drawImage(lightCv, 0, 0); g.globalCompositeOperation = 'source-over';
}

// ---------- world rendering ----------
function gatherState(o) {
  const key = G.map.id + ':' + o.x + ',' + o.y;
  return S.gathered[key] === S.day ? 'empty' : 'full';
}
function drawObj(g, o, cx, cy) {
  const X = o.x * T - cx, Y = o.y * T - cy;
  if (o.bell) { const a = xart(S.flags.bellFixed ? 'bellok' : 'bell', 'town'); const sw = G.bellSwing ? Math.round(Math.sin(G.t * 0.3) * 2 * G.bellSwing) : 0; g.drawImage(a.img, X + a.ox + sw, Y + a.oy); return; }
  if (o.gather) {
    const gd = GATHER[o.gather], full = gatherState(o) === 'full';
    const a = full ? propArt(gd.prop, G.map.th) : (o.gather === 'k' ? xart('shell0', 'town') : propArt(gd.empty, G.map.th));
    if (a) g.drawImage(a.img, X + a.ox, Y + a.oy);
    if (full && (G.t + o.x * 13) % 90 < 8) { g.fillStyle = '#ffffff'; const sx = X + 4 + ((o.x * 5) % 8), sy = Y + 3; g.fillRect(sx, sy, 1, 1); if ((G.t + o.x * 13) % 90 < 4) { g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3); } }
    return;
  }
  if (o.kind === 'rubble' && S.flags.rubble) return;
  if (o.kind === 'chest') { const a = propArt(S.flags.iceChest ? 'chestopen' : 'chest', G.map.th); g.drawImage(a.img, X, Y); return; }
  if (o.bld) { const night = Clock.dark() > 0.45 && G.map.th !== 'cave'; g.drawImage(night ? o.imgN : o.img, X + o.ox, Y + o.oy); return; }
  if (o.tree && !G.map.indoor && G.map.th !== 'cave') {
    // pixel-shift sway on the canopy only
    const s = Math.sin(G.t * 0.022 + o.x * 0.9 + o.y * 0.37);
    const sx = s > 0.75 ? 1 : s < -0.75 ? -1 : 0;
    const img = o.img, cut = 14;
    g.drawImage(img, 0, 0, img.width, cut, X + o.ox + sx, Y + o.oy, img.width, cut);
    g.drawImage(img, 0, cut, img.width, img.height - cut, X + o.ox, Y + o.oy + cut, img.width, img.height - cut);
    return;
  }
  if (o.img) g.drawImage(o.img, X + (o.ox || 0), Y + (o.oy || 0));
}
function objVisible(o, cx, cy) {
  const X = o.x * T - cx, Y = o.y * T - cy;
  const w = o.bld ? o.bld.w * T : 32;
  return X > -w - 8 && X < W + 16 && Y > -24 && Y < H + 80;
}
function drawWorld(g) {
  const m = G.map, cx = G.cam.x, cy = G.cam.y, th = m.th, st = m.st;
  g.fillStyle = m.indoor ? '#000' : st.dark; g.fillRect(0, 0, W, H);
  g.drawImage(m.ground, -cx, -cy);
  const x0 = Math.max(0, Math.floor(cx / T)), y0 = Math.max(0, Math.floor(cy / T));
  const x1 = Math.min(m.w - 1, Math.floor((cx + W) / T)), y1 = Math.min(m.h - 1, Math.floor((cy + H) / T));
  // animated tiles
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = m.g[y][x], X = x * T - cx, Y = y * T - cy;
    if (c === '~') drawWater(g, st, X, Y, x, y, G.t, m.at, th);
    else if (c === 'f') drawFlowers(g, th, st, X, Y, x, y, G.t);
    else if (c === 'g') drawTall(g, th, st, X, Y, x, y, G.t, false, 0);
    else if (c === 'i') drawIceGlint(g, X, Y, x, y, G.t);
    else if (c === 'P') drawLightPool(g, X, Y, x, y, G.t);
  }
  // shadows (fake depth)
  const list = [];
  for (const o of m.objs) if (objVisible(o, cx, cy) && !(o.kind === 'rubble' && S.flags.rubble)) list.push({ y: o.y * T + 15 + (o.bld ? 0.5 : 0), x: o.x, o });
  for (const o of list) {
    const ob = o.o, X = ob.x * T - cx, Y = ob.y * T - cy;
    if (ob.tree) { g.fillStyle = 'rgba(20,10,30,0.22)'; g.beginPath(); g.ellipse(X + 9, Y + 14, 9, 3, 0, 0, 6.29); g.fill(); }
    else if (ob.bld && ob.bld.style !== 'cavemouth') { g.fillStyle = 'rgba(20,10,30,0.2)'; g.fillRect(X + ob.bld.w * T, Y - 20, 4, 34); g.fillRect(X + 4, Y + 14, ob.bld.w * T, 3); }
    else if (ob.kind && ob.kind !== 'icehole' && !m.indoor) drawShadow(g, X + 8, Y + 14, 12);
  }
  const actors = m.npcs.filter(a => a.visible());
  actors.push(G.player);
  for (const a of actors) {
    const X = Math.round(a.px - cx), Y = Math.round(a.py - cy);
    if (X < -20 || X > W + 4 || Y < -24 || Y > H + 8) continue;
    if (!(a.def.fly)) drawShadow(g, X + 8, Y + 14, a.def.critter ? 10 : 10);
    else drawShadow(g, X + 8, Y + 14, 6);
    list.push({ y: a.py + 15 + 0.25, x: a.px / T, a });
  }
  list.sort((p, q) => p.y - q.y || p.x - q.x);
  for (const it of list) { if (it.a) it.a.draw(g, cx, cy); else drawObj(g, it.o, cx, cy); }
  drawParts(g, cx, cy);
  // emotes
  for (let i = G.emotes.length - 1; i >= 0; i--) {
    const e = G.emotes[i]; e.t++;
    if (e.t > e.dur) { G.emotes.splice(i, 1); continue; }
    const X = Math.round(e.a.px - cx) + 4, Y = Math.round(e.a.py - cy) - 20 - (e.t < 6 ? 6 - e.t : 0);
    g.fillStyle = OUT; g.fillRect(X - 1, Y - 1, 10, 12); g.fillStyle = '#ffffff'; g.fillRect(X, Y, 8, 10);
    g.fillRect(X + 2, Y + 10, 3, 2); g.fillStyle = OUT; g.fillRect(X + 2, Y + 12, 3, 1);
    Font.draw(g, e.ch, X + (e.ch === '!' ? 3 : e.ch === '?' ? 2 : 1), Y + 1, e.ch === '♥' ? '#e04858' : '#d04040');
  }
  drawClouds(g);
  drawWeather(g);
  drawLighting(g);
}
// drifting cloud shadows (fake depth: something tall is passing overhead)
function drawClouds(g) {
  const m = G.map; if (m.indoor || m.th === 'cave') return;
  const day = 1 - Clock.dark(); if (day < 0.2) return;
  const mw = m.w * T + 260;
  g.fillStyle = 'rgba(30,30,70,' + (0.085 * day).toFixed(3) + ')';
  for (let i = 0; i < 4; i++) {
    const x = ((G.t * 0.12 + i * 211) % mw) - 130 - G.cam.x, y = (i * 97 + 40) % (m.h * T) - G.cam.y;
    if (x < -80 || x > W + 80 || y < -50 || y > H + 50) continue;
    g.beginPath();
    g.ellipse(x, y, 34, 14, 0, 0, 6.29); g.ellipse(x + 22, y - 6, 22, 12, 0, 0, 6.29); g.ellipse(x - 20, y + 4, 20, 10, 0, 0, 6.29);
    g.fill();
  }
}
function emote(a, ch = '!', dur = 40) { G.emotes.push({ a, ch, t: 0, dur }); return wait(dur); }

// ---------- banner (FireRed-style area name) ----------
function drawBanner(g) {
  const b = G.banner; if (!b) return;
  b.t++;
  const T0 = 16, HOLD = 130;
  let y = b.t < T0 ? -26 + (b.t / T0) * 30 : b.t < T0 + HOLD ? 4 : 4 - ((b.t - T0 - HOLD) / T0) * 30;
  if (b.t > T0 * 2 + HOLD) { G.banner = null; return; }
  y = Math.round(y);
  const w = Math.max(80, Font.width(b.text) + 24);
  const th = G.map.th;
  const wood = th === 'snow' ? ['#5a6a86', '#8a9ab8', '#d8e4f4'] : th === 'cave' ? ['#3a2e58', '#5a4a80', '#c0b0f0'] : ['#7a4a2a', '#b07a48', '#f4dca8'];
  g.fillStyle = OUT; g.fillRect(3, y - 1, w + 2, 22);
  g.fillStyle = wood[1]; g.fillRect(4, y, w, 20);
  g.fillStyle = wood[2]; g.fillRect(6, y + 2, w - 4, 16);
  g.fillStyle = wood[0]; g.fillRect(4, y + 18, w, 2);
  Font.center(g, b.text, 4 + w / 2, y + 6, '#3a2a2a', null);
}

// ---------- script runner ----------
function runScript(fn) {
  G.busy++;
  Input.consume();
  return Promise.resolve().then(fn).catch(e => console.error(e)).finally(() => { G.busy = Math.max(0, G.busy - 1); Input.consume(); });
}
// walk an actor along a list of dirs (scripts)
async function walk(a, dirs, speed = 1) {
  a.scripted = true;
  try {
    for (const d of dirs.split(' ')) {
      if (!d) continue;
      if (d.startsWith('face:')) { a.dir = d.slice(5); continue; }
      a.start(d, speed);
      await until(() => !!a.update());
    }
  } finally { a.scripted = false; }
}
function faceTo(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}
function npc(id) { return G.map.npcs.find(n => n.id === id); }

function updateWorld() {
  G.t++;
  if (!UI.active() && !G.minigame) Clock.tick(1 / 60);
  Player.update();
  for (const a of G.map.npcs) { if (a.scripted) continue; const r = a.update(); if (!a.moving) a.think(); }
  updateCam();
  // music swap at dusk / dawn
  const want = Clock.isNight() && G.map.def.nightMusic ? G.map.def.nightMusic : G.map.def.music;
  if (!G.minigame && Sound.current !== want && !G.holdMusic) Sound.play(want);
}
