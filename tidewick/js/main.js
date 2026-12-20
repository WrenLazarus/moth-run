'use strict';
// Tidewick - main: boot splash, FireRed-style title, main menu, save slots, new-game intro, and the fixed-step game loop.

window.Sound = Sound; // core.js checks window.Sound for gamepad / touch audio unlock

const [buf, bg] = mkCanvas(W, H); // everything renders here at 240x160, then is blitted (with shake) to the screen
const App = { mode: 'boot', t: 0, title: null, intro: null };

// =====================================================================
// SAVE / LOAD
// =====================================================================
function snapshot() {
  const p = G.player;
  if (p && G.map) { S.x = p.x; S.y = p.y; S.dir = p.dir; S.map = G.map.id; }
  return JSON.parse(JSON.stringify(S));
}
function slotInfo(i) {
  const o = Save.load(i);
  if (!o) return null;
  return { name: o.name || '???', look: o.look || 'boy', outfit: o.outfit || null, played: o.played || 0, stamps: o.stamps || 0, day: o.day || 1,
    place: (MAPS[o.map] && MAPS[o.map].name) || 'Tidewick', chimes: ['chimeShell', 'chimeFrost', 'chimeGlass'].filter(k => o.flags && o.flags[k]).length };
}
// FireRed-style save: info panel + yes/no
class SaveInfo {
  update() {}
  draw(g) {
    frame(g, 2, 2, 132, 72);
    txt(g, MAPS[G.map.id].name, 10, 8, '#3a78c0');
    const rows = [['PLAYER', S.name], ['RANK', rankName()], ['STAMPS', String(S.stamps)], ['TIME', fmtTime(S.played)]];
    rows.forEach(([k, v], i) => { txt(g, k, 10, 22 + i * 12); txt(g, v, 126 - Font.width(v), 22 + i * 12); });
  }
}
async function saveFlow() {
  const info = UI.push(new SaveInfo());
  try {
    if (!await yesno('Would you like to save the game?')) return;
    if (S.fresh && Save.has(S.slot)) {
      if (!await yesno('There is already a save in this slot. Is it okay to overwrite it?')) return;
    }
    await say('Saving... Don\'t turn off the power.', null, { auto: 40 });
    delete S.fresh;
    const ok = Save.write(S.slot, snapshot());
    Save.last = S.slot;
    if (ok) { Sound.sfx.save(); await say('{name} saved the game.'); }
    else { Sound.sfx.bump(); await say('The save failed! (Browser storage may be full or disabled.)'); }
  } finally { UI.pop(info); }
}

// =====================================================================
// START A GAME
// =====================================================================
function resetG() {
  Object.assign(G, { map: null, player: null, busy: 0, fade: G.fade, banner: null, emotes: [], parts: [], weather: [], steps: 0,
    minigame: null, fishing: null, toast: null, fireworks: null, itemFlash: null, holdMusic: false, bellSwing: 0 });
  UI.stack.length = 0;
  Waits.length = 0;
}
function spawnPlayer() {
  G.player = new Actor({ id: 'player', name: S.name, look: playerLook() });
  const p = G.player;
  p.x = p.tx = S.x; p.y = p.ty = S.y; p.dir = S.dir || 'down';
}
// begin play from S (already set). Map loaded behind a black screen, then faded in.
async function enterWorld(banner) {
  resetG();
  G.fade = 1; G.fadeCol = '#000';
  spawnPlayer();
  loadMap(S.map);
  // an NPC standing where we saved? step them aside
  for (const a of G.map.npcs) if (a.x === S.x && a.y === S.y) a.hidden = true;
  updateCam();
  App.mode = 'world';
  G.busy++;
  try {
    await wait(10);
    if (banner && !G.map.indoor) showBanner(G.map.def.name);
    await fadeIn(20);
    for (const a of G.map.npcs) a.hidden = false;
  } finally { G.busy = Math.max(0, G.busy - 1); }
}
async function continueGame(slot) {
  const o = Save.load(slot);
  if (!o) return false;
  S = migrate(o); S.slot = slot;
  Save.last = slot;
  Sound.play(null);
  await enterWorld(true);
  toast('Day ' + S.day + '  ' + Clock.str(), '#ffe080');
  return true;
}

// =====================================================================
// BOOT SPLASH
// =====================================================================
const Boot = {
  t: 0, star: [],
  update() {
    this.t++;
    if (this.t > 30 && (Input.anyPress)) { Input.consume(); this.t = Math.max(this.t, 200); }
    if (this.t >= 200) { App.mode = 'title'; Title.enter(); }
  },
  draw(g) {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const t = this.t;
    // shooting star sweeping across
    if (t < 70) {
      const k = t / 70, x = lerp(250, 70, k), y = lerp(20, 74, k);
      for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(255,240,190,${(1 - i / 18).toFixed(2)})`; g.fillRect(Math.round(x + i * 3), Math.round(y - i * 0.9), 2, 1); }
      g.fillStyle = '#ffffff'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    }
    if (t >= 60) {
      const a = clamp((t - 60) / 30, 0, 1) * clamp((196 - t) / 20, 0, 1);
      g.globalAlpha = a;
      // little wren bird made of pixels
      const bx = 104, by = 58;
      const rows = ['....kkk.....', '...kbbbk....', '..kbbebbk...', 'kkkbbbbbbk..', '.kbbBBbbbbk.', '..kbBBBbbbbk', '...kbbbbbkk.', '....kkkkk...', '.....k..k...'];
      const pal = { k: '#2a1e2a', b: '#b07a48', B: '#e0b080', e: '#ffffff' };
      rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (pal[r[x]]) { g.fillStyle = pal[r[x]]; g.fillRect(bx + x * 2, by + y * 2, 2, 2); } });
      Font.center(g, 'a  W R E N  game', 120, 84, '#f0e6d0');
      if (t > 90) for (let i = 0; i < 6; i++) { const s = Math.sin(t * 0.1 + i * 1.7); if (s > 0.6) { g.fillStyle = '#fff4c0'; const sx = 70 + i * 21, sy = 76 + (i % 2) * 22; g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3); } }
      g.globalAlpha = 1;
    }
  }
};

// =====================================================================
// TITLE SCREEN
// =====================================================================
let LOGO = null;
function makeLogo() {
  const s = 'TIDEWICK', sc = 3;
  const w = Font.width(s) * sc + 16, h = 12 * sc + 10;
  const [c, g] = mkCanvas(w, h);
  Font.big(g, s, w / 2, 6, '#ffe8a0', '#2a1e2a', sc);
  // gradient sweep on the letters: shade the lower half warmer
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3] && d[i] > 200 && d[i + 1] > 180) {
      if (y > h * 0.52) { d[i] = 255; d[i + 1] = 170; d[i + 2] = 80; }
      else if (y > h * 0.4) { d[i] = 255; d[i + 1] = 206; d[i + 2] = 110; }
    }
  }
  g.putImageData(id, 0, 0);
  return c;
}
const Title = {
  t: 0, gulls: [], hero: null, ready: false,
  enter() {
    this.t = 0; this.ready = false;
    if (!LOGO) LOGO = makeLogo();
    this.hero = makePerson({ style: 'cap', cap: '#d0484a', capW: '#fff6e8', hair: '#4a2a1a', top: '#3a78c0', bottom: '#3e4f8a', pack: '#f0c050', small: true });
    this.gulls = Array.from({ length: 4 }, (_, i) => ({ x: 30 + i * 60, y: 30 + (i % 2) * 14, ph: i * 1.3, v: 0.15 + i * 0.03 }));
    Sound.play('title');
    G.fade = 1; fadeIn(24);
  },
  update() {
    this.t++;
    if (this.t > 20 && !this.ready && (Input.hit('a') || Input.hit('start'))) {
      Input.consume(); this.ready = true; Sound.unlock(); Sound.sfx.select();
      runScript(async () => { await fadeOut(16); App.mode = 'menu'; await fadeIn(10); await mainMenuFlow(); });
    }
  },
  draw(g) {
    const t = this.t;
    // sky bands (dusk), dithered between bands
    const sky = ['#2a2450', '#3a2e66', '#56387a', '#7a4282', '#a24e7e', '#cc6274', '#e8806a', '#f4a46a'];
    for (let i = 0; i < sky.length; i++) {
      const y0 = i * 12;
      g.fillStyle = sky[i]; g.fillRect(0, y0, W, 12);
      if (i < sky.length - 1) { g.fillStyle = sky[i + 1]; for (let x = (i % 2); x < W; x += 2) g.fillRect(x, y0 + 11, 1, 1); }
    }
    // stars in the top bands
    for (let i = 0; i < 24; i++) { const x = (i * 53) % W, y = (i * 29) % 30; if (Math.sin(t * 0.05 + i) > 0.2) { g.fillStyle = '#fff4e0'; g.fillRect(x, y, 1, 1); } }
    // sun on the horizon
    const sx = 168, sy = 100;
    for (let y = -22; y <= 0; y++) {
      const w = Math.floor(Math.sqrt(22 * 22 - y * y));
      if ((-y) % 5 === 3 && y > -12) continue; // horizontal sun stripes
      g.fillStyle = y < -14 ? '#ffe8a0' : y < -7 ? '#ffc870' : '#ff9a58';
      g.fillRect(sx - w, sy + y, w * 2, 1);
    }
    // drifting clouds
    for (let i = 0; i < 3; i++) {
      const x = ((t * (0.08 + i * 0.04) + i * 97) % (W + 80)) - 40, y = 40 + i * 14;
      g.fillStyle = i === 2 ? '#f0a07a' : '#c86a86';
      g.fillRect(Math.round(x), y, 34, 3); g.fillRect(Math.round(x) + 6, y - 2, 18, 2); g.fillRect(Math.round(x) + 22, y + 3, 20, 2);
    }
    // sea
    const seaY = 100;
    const sea = ['#5a3a7a', '#4a3470', '#3a2e66', '#2e2858', '#24224a'];
    for (let i = 0; i < 5; i++) { g.fillStyle = sea[i]; g.fillRect(0, seaY + i * 12, W, 12); }
    // sun reflection + shimmer lines
    for (let y = seaY + 2; y < H; y += 3) {
      const k = (y - seaY) / 60, w = Math.round(22 - k * 8 + Math.sin(t * 0.06 + y) * 4);
      const off = Math.round(Math.sin(t * 0.04 + y * 0.7) * 3);
      g.fillStyle = y < seaY + 20 ? '#ffc870' : '#e08a6a';
      g.fillRect(sx - w + off, y, w * 2, 1);
      g.fillStyle = 'rgba(255,220,200,0.25)';
      for (let x = (y * 7 + Math.floor(t / 6)) % 37; x < W; x += 37) g.fillRect(x, y, 6, 1);
    }
    // left headland: cliff, town, bell tower (silhouette with lit windows)
    g.fillStyle = '#1c1530';
    g.beginPath(); g.moveTo(0, 84); g.lineTo(20, 80); g.lineTo(46, 82); g.lineTo(80, 92); g.lineTo(96, 104); g.lineTo(108, 118); g.lineTo(108, H); g.lineTo(0, H); g.fill();
    const houses = [[6, 72, 14, 10], [22, 70, 12, 12], [36, 74, 14, 9], [54, 78, 12, 9]];
    for (const [x, y, w, h] of houses) {
      g.fillRect(x, y, w, h);
      g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x + w / 2, y - 6); g.lineTo(x + w + 2, y); g.fill();
    }
    g.fillRect(28, 52, 8, 20); g.beginPath(); g.moveTo(26, 52); g.lineTo(32, 44); g.lineTo(38, 52); g.fill(); // bell tower
    g.fillStyle = '#ffd77a';
    for (const [x, y, w] of houses) { if (Math.sin(t * 0.02 + x) > -0.6) g.fillRect(x + 3, y + 4, 2, 2); g.fillRect(x + w - 5, y + 4, 2, 2); }
    g.fillStyle = Math.floor(t / 30) % 4 === 0 ? '#fff4c0' : '#e0b040'; g.fillRect(31, 56, 2, 3); // the (cracked) tide bell glints
    // hero on the headland, watching the sea
    const hx = 72, hy = 66;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(hx + 6, hy + 42, 20, 3);
    g.drawImage(this.hero.right[0], hx, hy, 32, 44);
    // gulls
    for (const gl of this.gulls) {
      gl.x += gl.v; if (gl.x > W + 10) gl.x = -10;
      const X = Math.round(gl.x), Y = Math.round(gl.y + Math.sin(t * 0.03 + gl.ph) * 3), f = Math.floor(t / 12 + gl.ph * 3) % 2;
      g.fillStyle = '#2a1e3a';
      g.fillRect(X - 3, Y - f, 3, 1); g.fillRect(X + 1, Y - f, 3, 1); g.fillRect(X, Y, 1, 1);
    }
    // logo (bobbing slightly), subtitle
    const ly = 10 + Math.round(Math.sin(t * 0.04) * 1.5);
    g.drawImage(LOGO, Math.round(W / 2 - LOGO.width / 2), ly);
    Font.center(g, '~ the Tide Bell ~', 120, ly + 44, '#ffe8c0', '#2a1e2a');
    if (!this.ready ? Math.floor(t / 30) % 2 === 0 : Math.floor(t / 4) % 2 === 0) Font.center(g, 'PRESS START', 168, 136, '#ffffff', '#2a1e2a');
    Font.draw(g, '2026 WREN', 4, 150, '#a898c0', '#1c1530');
  }
};

// =====================================================================
// MAIN MENU (FireRed: CONTINUE / NEW GAME / OPTIONS)
// =====================================================================
function menuBg(g) {
  g.fillStyle = '#2c4c7c'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 8) for (let x = ((y / 8) % 2) * 8; x < W; x += 16) { g.fillStyle = '#28466f'; g.fillRect(x, y, 8, 8); }
}
class MainMenu extends Screen {
  constructor() {
    super();
    this.last = Save.has(Save.last) ? Save.last : [0, 1, 2].find(i => Save.has(i));
    this.items = this.last != null ? ['continue', 'new', 'load', 'options'] : ['new', 'options'];
    this.i = 0;
    this.info = this.last != null ? slotInfo(this.last) : null;
  }
  update() {
    const n = this.items.length;
    if (Input.nav('up')) { this.i = (this.i + n - 1) % n; Sound.sfx.move(); }
    if (Input.nav('down')) { this.i = (this.i + 1) % n; Sound.sfx.move(); }
    if (Input.hit('a')) { Input.consume(); Sound.sfx.select(); this.close(this.items[this.i]); }
    else if (Input.hit('b')) { Input.consume(); Sound.sfx.back(); this.close('back'); }
  }
  draw(g) {
    menuBg(g);
    let y = 4;
    this.items.forEach((k, i) => {
      const h = k === 'continue' ? 62 : 20;
      frame(g, 4, y, 232, h);
      const label = { continue: 'CONTINUE', new: 'NEW GAME', load: 'LOAD GAME', options: 'OPTIONS' }[k];
      txt(g, label, 22, y + 6);
      if (i === this.i) { g.strokeStyle = HI; g.lineWidth = 2; g.strokeRect(5, y + 1, 230, h - 2); cursor(g, 11, y + 6); }
      if (k === 'continue' && this.info) {
        const f = this.info;
        const rows = [['PLAYER', f.name], ['TIME', fmtTime(f.played)], ['STAMPS', String(f.stamps)]];
        rows.forEach(([a, b], j) => { txt(g, a, 22, y + 20 + j * 12, '#3a78c0'); txt(g, b, 80, y + 20 + j * 12); });
        txt(g, 'DAY ' + f.day, 150, y + 20, '#3a78c0'); txt(g, f.place, 150, y + 32);
        for (let c = 0; c < 3; c++) { g.fillStyle = c < f.chimes ? '#e0b040' : '#c8c8c0'; g.fillRect(150 + c * 10, y + 46, 7, 7); g.fillStyle = OUT; g.fillRect(150 + c * 10, y + 53, 7, 1); }
        txt(g, 'SLOT ' + (this.last + 1), 194, y + 6, '#909098');
      }
      y += h + 2;
    });
    Font.draw(g, 'A: select   B: back', 8, 150, '#a8c0e8', '#1c2c4c');
  }
}
// 3 save slots
class SlotScreen extends Screen {
  constructor(mode) {
    super(); this.mode = mode; this.i = mode === 'load' ? Math.max(0, [0, 1, 2].findIndex(k => Save.has(k))) : Math.max(0, [0, 1, 2].findIndex(k => !Save.has(k)));
    this.refresh();
  }
  refresh() { this.info = [0, 1, 2].map(slotInfo); this.spr = this.info.map(f => f && makePerson(f.look === 'girl' ? { style: 'long', hair: '#7a3a24', top: f.outfit || '#e05a6a', bottom: '#3e4f8a', pack: '#f0c050', small: true, skin: '#f0c8a0' } : { style: 'cap', cap: '#d0484a', capW: '#fff6e8', hair: '#4a2a1a', top: f.outfit || '#3a78c0', bottom: '#3e4f8a', pack: '#f0c050', small: true })); }
  update() {
    if (Input.nav('up')) { this.i = (this.i + 2) % 3; Sound.sfx.move(); }
    if (Input.nav('down')) { this.i = (this.i + 1) % 3; Sound.sfx.move(); }
    if (Input.hit('b')) { Input.consume(); Sound.sfx.back(); this.close(-1); return; }
    if (Input.hit('a')) {
      Input.consume();
      if (this.mode === 'load' && !this.info[this.i]) { Sound.sfx.bump(); return; }
      Sound.sfx.select(); this.close(this.i);
    }
  }
  draw(g) {
    menuBg(g);
    frame(g, 4, 2, 232, 20); txt(g, this.mode === 'load' ? 'LOAD WHICH FILE?' : 'START IN WHICH SLOT?', 12, 8);
    for (let k = 0; k < 3; k++) {
      const y = 24 + k * 42, f = this.info[k];
      frame(g, 4, y, 232, 40);
      txt(g, 'SLOT ' + (k + 1), 22, y + 6, '#909098');
      if (f) {
        g.drawImage(this.spr[k].down[0], 210, y + 10);
        txt(g, f.name, 70, y + 6); txt(g, f.place, 130, y + 6, '#3a78c0');
        txt(g, 'TIME ' + fmtTime(f.played) + '   DAY ' + f.day + '   STAMPS ' + f.stamps, 22, y + 22, '#606878');
      } else txt(g, '- EMPTY -', 70, y + 6, '#a0a0a8');
      if (k === this.i) { g.strokeStyle = HI; g.lineWidth = 2; g.strokeRect(5, y + 1, 230, 38); cursor(g, 11, y + 6); }
    }
  }
}

async function mainMenuFlow() {
  while (true) {
    const r = await UI.push(new MainMenu()).promise;
    if (r === 'back') {
      await fadeOut(10); UI.stack.length = 0; App.mode = 'title'; Title.enter(); return;
    }
    if (r === 'options') { await UI.push(new OptionsScreen()).promise; continue; }
    if (r === 'continue') {
      const m = new MainMenu();
      await fadeOut(14); UI.stack.length = 0;
      if (await continueGame(m.last)) return;
      App.mode = 'menu'; await fadeIn(10); continue;
    }
    if (r === 'load') {
      const s = UI.push(new SlotScreen('load'));
      const i = await s.promise;
      if (i < 0) continue;
      const act = await ask('Slot ' + (i + 1) + ': ' + slotInfo(i).name + '. What would you like to do?', ['LOAD', 'DELETE', 'CANCEL']);
      if (act === 0) { await fadeOut(14); UI.stack.length = 0; if (await continueGame(i)) return; App.mode = 'menu'; await fadeIn(10); continue; }
      if (act === 1 && await yesno('Delete this save forever? It can\'t be undone!')) { Save.clear(i); Sound.sfx.thud(); await say('The file was deleted.'); }
      continue;
    }
    if (r === 'new') {
      let slot = 0;
      if (Save.any()) {
        const s = UI.push(new SlotScreen('new'));
        slot = await s.promise;
        if (slot < 0) continue;
        if (Save.has(slot) && !await yesno('Slot ' + (slot + 1) + ' already has a save. Start over in this slot? (The old file is replaced when you save.)')) continue;
      }
      await fadeOut(20); UI.stack.length = 0;
      await newGameIntro(slot);
      return;
    }
  }
}

// =====================================================================
// NEW GAME INTRO (the FireRed "professor speech", told by Gran)
// =====================================================================
const Intro = {
  show: null, t: 0, choice: null, kid: { boy: null, girl: null }, shrink: 0,
  update() { this.t++; },
  draw(g) {
    // soft gradient stage
    const cols = ['#1c2a48', '#22325a', '#283a66', '#2e4472', '#344c7e'];
    for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.fillRect(0, i * 32, W, 32); }
    g.fillStyle = '#3c5a90'; g.beginPath(); g.ellipse(120, 104, 60, 12, 0, 0, 6.29); g.fill();
    g.fillStyle = '#4a6aa4'; g.beginPath(); g.ellipse(120, 102, 52, 9, 0, 0, 6.29); g.fill();
    const bob = Math.round(Math.sin(this.t * 0.06));
    if (this.show === 'gran' && this.gran) g.drawImage(this.gran.down[0], 104, 58 + bob, 32, 44);
    if (this.show === 'mochi') {
      if (this.gran) g.drawImage(this.gran.down[0], 76, 58, 32, 44);
      const c = makeCritterCached('cat'); g.drawImage(c.down[Math.floor(this.t / 20) % 2], 132, 72, 32, 32);
    }
    if (this.show === 'kids') {
      const sel = this.choice ? this.choice.i : 0;
      [['boy', 80], ['girl', 136]].forEach(([k, x], i) => {
        g.globalAlpha = sel === i ? 1 : 0.45;
        g.drawImage(this.kid[k].down[0], x - 8, 58 + (sel === i ? bob : 0), 32, 44);
        g.globalAlpha = 1;
      });
    }
    if (this.show === 'hero' || this.show === 'shrink') {
      const s = this.show === 'shrink' ? Math.max(0.05, 1 - this.shrink / 40) : 1;
      const spr = this.kid[S.look] || this.kid.boy;
      const w = 32 * s, h = 44 * s;
      g.drawImage(spr.down[0], Math.round(120 - w / 2), Math.round(102 - h), Math.round(w), Math.round(h));
    }
  }
};
const CRIT_CACHE = {};
function makeCritterCached(k) { return CRIT_CACHE[k] || (CRIT_CACHE[k] = makeCritter(k)); }

async function newGameIntro(slot) {
  S = newState(slot); S.fresh = true;
  resetG();
  App.mode = 'intro';
  Intro.t = 0; Intro.show = null;
  Intro.gran = makePerson(MAPS.home.npcs[0].look);
  S.look = 'boy'; Intro.kid.boy = makePerson(playerLook());
  S.look = 'girl'; Intro.kid.girl = makePerson(playerLook());
  S.look = 'boy';
  Sound.play('calm');
  await wait(20);
  Intro.show = 'gran';
  await fadeIn(30);
  await says(['Hello there! Welcome to the seaside town of ^Tidewick^!', 'My name is Maren, but everyone calls me Gran. I run the little Post House by the sea.'], 'Gran Maren');
  Intro.show = 'mochi'; Sound.sfx.squeak();
  await says(['This is Mochi. Mochi belongs to nobody and visits everybody.', 'Tidewick is full of people and critters. Up the mountain road is snowy ^Frostmere^... and past it, the glowing ^Glimmer Cavern^.'], 'Gran Maren');
  Intro.show = 'gran';
  await say('Now then. Let me get a good look at you, dear.', 'Gran Maren');
  // boy / girl
  Intro.show = 'kids';
  let looked = false;
  while (!looked) {
    const d = new Dialog('Are you a boy or a girl?', 'Gran Maren', { keep: true }); UI.push(d); await d.promise;
    const c = new Choice(['BOY', 'GIRL'], { cancel: false, x: 176, y: 70 }); Intro.choice = c; UI.push(c);
    const r = await c.promise; UI.pop(d); Intro.choice = null;
    S.look = r === 1 ? 'girl' : 'boy';
    looked = true;
  }
  Intro.show = 'hero';
  // name
  let named = false;
  while (!named) {
    await say('And what\'s your name?', 'Gran Maren');
    const sprite = makePerson(playerLook()).down[0];
    const ns = UI.push(new NameScreen(S.look === 'girl' ? 'Isla' : 'Rory', sprite));
    S.name = await ns.promise;
    named = await yesno('So your name is ' + S.name + '?', 'Gran Maren');
  }
  await says(['Right! ' + S.name + ', my favourite grandchild. Don\'t tell your cousins.', 'This summer, you\'re staying with me at the Post House. And I have a feeling it\'s going to be a big one.', 'People here need a quick pair of feet. A Runner! Are you ready?', 'Your very own Tidewick summer is about to begin! Let\'s go!'], 'Gran Maren');
  // shrink into the world, FireRed style
  Intro.show = 'shrink'; Sound.sfx.jump();
  for (Intro.shrink = 0; Intro.shrink < 40; Intro.shrink++) await wait(1);
  await fadeOut(24, '#ffffff');
  Sound.play(null);
  // into the Post House
  await enterWorld(false);
  await runScript(openingScene);
}
async function openingScene() {
  const gran = npc('gran');
  await wait(20);
  if (gran) { faceTo(gran, G.player); await emote(gran, '!', 30); }
  await says(['Morning, ' + S.name + '! Sleep well? The gulls were awful at dawn.', 'I need a favour. This parcel goes to Mayor Hobb at the Town Hall. Big purple roof, middle of town.'], 'Gran Maren');
  await getItem('parcel', 1, '{name} received the');
  await says(['Off you go! The door mat\'s just there. Walk down onto it to head outside.', 'Oh, and if you need to check your bag, quests or save your progress, open the menu with START.'], 'Gran Maren');
  await say(isTouchUI() ? 'Controls: D-pad to walk, A to talk and check, hold B to run. START opens the menu.' : 'Controls: arrows / WASD to walk, Z or Enter = A (talk, check), hold X or Shift = B (run, cancel), Space or C = START (menu). Gamepads work too!');
  S.flags.intro = true;
}

// =====================================================================
// MAIN LOOP (fixed 60 Hz logic, one step per animation frame at most)
// =====================================================================
function updateWorldMode() {
  if (G.minigame) { G.minigame.update(); return; }
  UI.update();
  // run toggle (Options > RUN: TOGGLE B)
  if (Opts.run === 'toggle' && !G.busy && !UI.active() && !G.player.moving && Input.hit('b')) {
    Input.consume(); S.runOn = !S.runOn; Sound.sfx.move(); toast(S.runOn ? 'RUNNING: ON' : 'RUNNING: OFF');
  }
  updateWorld();
  updateFireworks();
  S.played += 1 / 60;
}
function step() {
  Pad.poll();
  Input.beginFrame();
  App.t++;
  switch (App.mode) {
    case 'boot': G.t++; Boot.update(); break;
    case 'title': G.t++; if (!UI.active()) Title.update(); else UI.update(); break;
    case 'menu': G.t++; UI.update(); break;
    case 'intro': G.t++; Intro.update(); UI.update(); break;
    case 'world': updateWorldMode(); break;
  }
  tickWaits();
  Shake.update();
}
function render() {
  const g = bg;
  switch (App.mode) {
    case 'boot': Boot.draw(g); break;
    case 'title': Title.draw(g); break;
    case 'menu': menuBg(g); break;
    case 'intro': Intro.draw(g); break;
    case 'world':
      if (G.minigame) G.minigame.draw(g);
      else {
        drawWorld(g);
        drawFireworks(g);
        drawFishing(g);
        drawBanner(g);
      }
      break;
  }
  UI.draw(g);
  if (App.mode === 'world') { drawItemFlash(g); drawToast(g); }
  if (G.fade > 0) { g.globalAlpha = clamp(G.fade, 0, 1); g.fillStyle = G.fadeCol; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(buf, Shake.x, Shake.y);
}

let lastT = 0, acc = 0;
const STEP_MS = 1000 / 60;
function frameLoop(now) {
  requestAnimationFrame(frameLoop);
  if (!lastT) lastT = now;
  acc += Math.min(100, now - lastT); lastT = now;
  if (acc < STEP_MS - 2) return; // high refresh displays: skip until a logic step is due
  acc = Math.min(acc - STEP_MS, STEP_MS); // never run more than one step per frame (keeps async scripts in sync with input)
  if (acc < 0) acc = 0;
  try { step(); render(); }
  catch (e) { console.error(e); showCrash(e); }
}
let crashed = false;
function showCrash(e) {
  if (crashed) return; crashed = true;
  ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(0, 0, W, H);
  Font.draw(ctx, 'Oops! Something broke.', 8, 8, '#ffb0a0');
  Font.wrap(String(e && e.message || e), 224).slice(0, 8).forEach((l, i) => Font.draw(ctx, l, 8, 24 + i * 11, '#ffffff'));
  setTimeout(() => { crashed = false; }, 3000);
}
// keep music in sync with options when the tab returns
document.addEventListener('visibilitychange', () => { if (!document.hidden) { Input.clearAll(); Sound.applyOpts(); } });
fit();
requestAnimationFrame(frameLoop);
