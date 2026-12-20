'use strict';
// Tidewick - FireRed-style UI: dialog boxes, choice menus, start menu, bag, journal, quests, card, options, shop, naming.

const TXT = '#404850', TSH = '#d0d0c8', HI = '#e05040';
function frame(g, x, y, w, h, style) {
  const s = style || 'blue';
  const C = s === 'red' ? ['#a83838', '#e86858'] : s === 'wood' ? ['#7a4a2a', '#c89060'] : s === 'dark' ? ['#2a2438', '#5a4a80'] : ['#3a5a90', '#78a8e0'];
  g.fillStyle = OUT; g.fillRect(x + 1, y, w - 2, h); g.fillRect(x, y + 1, w, h - 2);
  g.fillStyle = C[0]; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = C[1]; g.fillRect(x + 2, y + 2, w - 4, h - 4);
  g.fillStyle = s === 'dark' ? '#16131d' : '#f8f8f0'; g.fillRect(x + 4, y + 4, w - 8, h - 8);
  if (s !== 'dark') { g.fillStyle = '#e4e4dc'; g.fillRect(x + 4, y + h - 5, w - 8, 1); }
}
function txt(g, s, x, y, col, sh) { return Font.draw(g, s, x, y, col || TXT, sh === undefined ? TSH : sh, HI); }
function cursor(g, x, y) { Font.draw(g, '▶', x, y + (Math.floor(G.t / 16) % 2 ? 0 : 0), TXT, TSH); }
function fmtTime(sec) { sec = Math.floor(sec); return Math.floor(sec / 3600) + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0'); }
// item name for a count: Tartberry -> Tartberries, Starore stays Starore, Sweet Bait stays
function plural(name, n) {
  if (n === 1 || /(s|ore|Bait|Cocoa)$/.test(name)) return name;
  return /[^aeiou]y$/.test(name) ? name.slice(0, -1) + 'ies' : name + 's';
}
function sub(s) { return String(s).replace(/\{name\}/g, S ? S.name : 'Kid'); }

const UI = {
  stack: [],
  active() { return this.stack.length > 0; },
  push(o) { this.stack.push(o); return o; },
  pop(o) { const i = this.stack.lastIndexOf(o); if (i >= 0) this.stack.splice(i, 1); },
  update() { const top = this.stack[this.stack.length - 1]; if (top) top.update(); },
  draw(g) { for (const o of this.stack) o.draw(g); },
  startMenu() { this.push(new StartMenu()); },
};

// ---------- dialog ----------
class Dialog {
  constructor(text, who, opts = {}) {
    this.lines = Font.wrap(sub(text), 214); this.who = who; this.opts = opts;
    this.page = 0; this.chars = 0; this.done = false; this.t = 0;
    this.promise = new Promise(r => this.res = r);
  }
  pageText() { return this.lines.slice(this.page * 2, this.page * 2 + 2); }
  update() {
    this.t++;
    const total = this.pageText().join('').replace(/\^/g, '').length;
    const sp = [0.5, 1, 3][Opts.textSpeed] || 1;
    if (this.chars < total) {
      const before = Math.floor(this.chars);
      this.chars += sp;
      if (Math.floor(this.chars) !== before && before % 3 === 0) Sound.sfx.blip();
      if (Input.hit('a') || Input.hit('b')) { this.chars = total; Input.consume(); }
      return;
    }
    if (this.opts.keep && this.page * 2 + 2 >= this.lines.length) { this.res(); return; }
    if (this.opts.auto != null) { if (--this.opts.auto <= 0) this.finish(); return; }
    if (Input.hit('a') || Input.hit('b')) {
      Input.consume();
      if ((this.page + 1) * 2 < this.lines.length) { this.page++; this.chars = 0; Sound.sfx.move(); }
      else this.finish();
    }
  }
  finish() { if (this.done) return; this.done = true; UI.pop(this); this.res(); }
  draw(g) {
    frame(g, 2, 114, 236, 44);
    if (this.who) {
      const w = Font.width(this.who) + 12;
      frame(g, 6, 102, w, 16, 'wood'); txt(g, this.who, 12, 106, '#5a3a2a', '#f0dcb0');
    }
    let left = Math.floor(this.chars);
    this.pageText().forEach((l, i) => {
      let vis = '', n = 0;
      for (const ch of l) { if (ch === '^') { vis += ch; continue; } if (n >= left) break; vis += ch; n++; }
      left -= n;
      txt(g, vis, 12, 122 + i * 15);
    });
    const total = this.pageText().join('').replace(/\^/g, '').length;
    if (this.chars >= total && !this.opts.keep && this.opts.auto == null && Math.floor(this.t / 16) % 2) Font.draw(g, '▼', 222, 144, HI, TSH);
  }
}
function say(text, who, opts) { const d = UI.push(new Dialog(text, who, opts)); return d.promise; }
async function says(lines, who) { for (const l of lines) await say(l, who); }

// ---------- choice ----------
class Choice {
  constructor(items, opts = {}) {
    this.items = items; this.i = opts.start || 0; this.opts = opts;
    this.w = Math.max(...items.map(s => Font.width(s))) + 26;
    this.h = items.length * 14 + 10;
    this.x = opts.x != null ? opts.x : W - this.w - 2; this.y = opts.y != null ? opts.y : 112 - this.h;
    this.promise = new Promise(r => this.res = r);
  }
  update() {
    if (Input.nav('up')) { this.i = (this.i + this.items.length - 1) % this.items.length; Sound.sfx.move(); }
    if (Input.nav('down')) { this.i = (this.i + 1) % this.items.length; Sound.sfx.move(); }
    if (Input.hit('a')) { Input.consume(); Sound.sfx.select(); UI.pop(this); this.res(this.i); }
    else if (Input.hit('b') && this.opts.cancel !== false) { Input.consume(); Sound.sfx.back(); UI.pop(this); this.res(-1); }
  }
  draw(g) {
    frame(g, this.x, this.y, this.w, this.h);
    this.items.forEach((s, i) => txt(g, s, this.x + 16, this.y + 6 + i * 14));
    cursor(g, this.x + 7, this.y + 6 + this.i * 14);
  }
}
function choose(items, opts) { const c = UI.push(new Choice(items, opts)); return c.promise; }
async function ask(text, items, who, opts = {}) {
  const d = new Dialog(text, who, { keep: true }); UI.push(d);
  await d.promise;
  const r = await choose(items, opts);
  UI.pop(d);
  return r;
}
async function yesno(text, who) { return (await ask(text, ['YES', 'NO'], who)) === 0; }

// ---------- generic list screen helper ----------
class Screen {
  constructor() { this.promise = new Promise(r => this.res = r); }
  close(v) { UI.pop(this); this.res(v); }
}

// ---------- start menu ----------
class StartMenu extends Screen {
  constructor() { super(); this.i = UI.lastStart || 0; }
  items() { return ['JOURNAL', 'BAG', 'QUESTS', S.name.toUpperCase(), 'SAVE', 'OPTIONS', 'EXIT']; }
  update() {
    const it = this.items();
    if (Input.nav('up')) { this.i = (this.i + it.length - 1) % it.length; Sound.sfx.move(); }
    if (Input.nav('down')) { this.i = (this.i + 1) % it.length; Sound.sfx.move(); }
    if (Input.hit('b') || Input.hit('start')) { Input.consume(); Sound.sfx.back(); this.close(); return; }
    if (Input.hit('a')) {
      Input.consume(); Sound.sfx.select(); UI.lastStart = this.i;
      const k = this.i;
      if (k === 0) UI.push(new JournalScreen());
      else if (k === 1) UI.push(new BagScreen());
      else if (k === 2) UI.push(new QuestScreen());
      else if (k === 3) UI.push(new CardScreen());
      else if (k === 4) { this.close(); runScript(saveFlow); }
      else if (k === 5) UI.push(new OptionsScreen());
      else this.close();
    }
  }
  draw(g) {
    const it = this.items();
    const w = 78, h = it.length * 14 + 10, x = W - w - 2;
    frame(g, x, 2, w, h);
    it.forEach((s, i) => txt(g, s, x + 16, 8 + i * 14));
    cursor(g, x + 7, 8 + this.i * 14);
    // clock / coins box
    frame(g, 2, 2, 92, 38);
    const ph = Clock.phase();
    txt(g, 'Day ' + S.day + '  ' + Clock.str(), 9, 8);
    txt(g, ph, 9, 22, ph === 'Night' ? '#5060b0' : ph === 'Day' ? '#d08020' : '#d06050');
    g.drawImage(icon('coin'), 60, 22); txt(g, String(S.coins), 74, 22);
    // hint for selected item
    const hints = ['Fish and critters you have met.', 'Items you are carrying.', 'What to do next.', 'Your Runner card.', 'Save your progress.', 'Change game settings.', 'Close this menu.'];
    frame(g, 2, 126, 236, 32); txt(g, hints[this.i], 10, 136);
  }
}

// ---------- bag ----------
const POCKETS = ['ITEMS', 'KEY ITEMS', 'FISH'];
function pocketOf(id) { const it = ITEMS[id]; return it.fish ? 2 : it.key ? 1 : 0; }
class BagScreen extends Screen {
  constructor(opts = {}) { super(); this.p = opts.pocket || 0; this.i = 0; this.top = 0; this.opts = opts; }
  list() { return Object.keys(S.bag).filter(k => S.bag[k] > 0 && ITEMS[k] && pocketOf(k) === this.p); }
  update() {
    const L = this.list();
    if (Input.nav('left')) { this.p = (this.p + 2) % 3; this.i = 0; this.top = 0; Sound.sfx.move(); }
    if (Input.nav('right')) { this.p = (this.p + 1) % 3; this.i = 0; this.top = 0; Sound.sfx.move(); }
    if (Input.nav('up') && L.length) { this.i = (this.i + L.length - 1) % L.length; Sound.sfx.move(); }
    if (Input.nav('down') && L.length) { this.i = (this.i + 1) % L.length; Sound.sfx.move(); }
    this.i = Math.min(this.i, Math.max(0, L.length - 1));
    if (this.i < this.top) this.top = this.i; if (this.i > this.top + 5) this.top = this.i - 5;
    if (Input.hit('b')) { Input.consume(); Sound.sfx.back(); this.close(null); return; }
    if (Input.hit('a') && L.length) {
      Input.consume();
      if (this.opts.pick) { Sound.sfx.select(); this.close(L[this.i]); return; }
      const id = L[this.i];
      if (id === 'cocoa') { runScript(async () => { S.bag.cocoa--; await say('You sip the hot cocoa. Warm all the way down!'); Sound.sfx.good(); }); this.close(); UI.stack.filter(o => o instanceof StartMenu).forEach(o => o.close()); }
      else Sound.sfx.bump();
    }
  }
  draw(g) {
    g.fillStyle = '#e8d8b0'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 8) { g.fillStyle = (y / 8) % 2 ? '#e0cfa4' : '#e8d8b0'; g.fillRect(0, y, W, 8); }
    // satchel picture
    frame(g, 2, 2, 74, 84, 'wood');
    const px = 14, py = 18;
    g.fillStyle = '#8a5a34'; g.fillRect(px, py + 8, 50, 40); g.fillStyle = '#b07a48'; g.fillRect(px + 2, py + 10, 46, 36);
    g.fillStyle = '#6e4428'; g.fillRect(px + 4, py + 2, 42, 18); g.fillStyle = '#e0b040'; g.fillRect(px + 22, py + 16, 6, 6);
    g.fillStyle = '#6e4428'; g.fillRect(px + 8, py - 6, 4, 14); g.fillRect(px + 38, py - 6, 4, 14); g.fillRect(px + 8, py - 8, 34, 3);
    txt(g, POCKETS[this.p], 39 - Font.width(POCKETS[this.p]) / 2, 70);
    Font.draw(g, '←', 6, 70, '#7a4a2a'); Font.draw(g, '→', 66, 70, '#7a4a2a');
    frame(g, 78, 2, 160, 98);
    const L = this.list();
    if (!L.length) txt(g, 'Nothing here yet.', 92, 12, '#909098');
    L.slice(this.top, this.top + 6).forEach((id, j) => {
      const i = j + this.top, it = ITEMS[id], y = 10 + j * 14;
      g.drawImage(icon(it.icon, it.col), 92, y - 1);
      txt(g, it.name, 108, y);
      if (!it.key) txt(g, '×' + S.bag[id], 212, y);
      if (i === this.i) cursor(g, 84, y);
    });
    frame(g, 2, 100, 236, 58);
    const sel = L[this.i];
    if (sel) {
      g.drawImage(icon(ITEMS[sel].icon, ITEMS[sel].col), 10, 110);
      Font.wrap(ITEMS[sel].desc, 196).slice(0, 3).forEach((l, i) => txt(g, l, 30, 110 + i * 13));
    } else txt(g, this.opts.pick ? 'Choose an item. B: cancel' : 'B: back', 12, 112, '#909098');
  }
}

// ---------- journal ----------
class JournalScreen extends Screen {
  constructor() { super(); this.p = 0; this.i = 0; this.top = 0; }
  list() { return this.p === 0 ? FISH : CRITTERS; }
  update() {
    const L = this.list();
    if (Input.nav('left') || Input.nav('right')) { this.p ^= 1; this.i = 0; this.top = 0; Sound.sfx.move(); }
    if (Input.nav('up')) { this.i = (this.i + L.length - 1) % L.length; Sound.sfx.move(); }
    if (Input.nav('down')) { this.i = (this.i + 1) % L.length; Sound.sfx.move(); }
    if (this.i < this.top) this.top = this.i; if (this.i > this.top + 6) this.top = this.i - 6;
    if (Input.hit('b') || Input.hit('a')) { Input.consume(); Sound.sfx.back(); this.close(); }
  }
  draw(g) {
    g.fillStyle = '#c84040'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#a83030'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    const L = this.list();
    const have = this.p === 0 ? FISH.filter(f => S.journal.fish[f.id]).length : CRITTERS.filter(c => S.journal.critters[c.id]).length;
    frame(g, 2, 2, 236, 18, 'red');
    txt(g, (this.p === 0 ? 'FISH' : 'CRITTERS') + '   ' + have + '/' + L.length, 10, 7);
    Font.draw(g, '← →', 206, 7, TXT);
    frame(g, 2, 20, 110, 138);
    L.slice(this.top, this.top + 7).forEach((e, j) => {
      const i = j + this.top, y = 28 + j * 18;
      const known = this.p === 0 ? S.journal.fish[e.id] : S.journal.critters[e.id];
      txt(g, String(i + 1).padStart(2, '0'), 18, y, '#909098');
      txt(g, known ? e.name : '?????', 34, y, known ? TXT : '#a0a0a8');
      if (i === this.i) cursor(g, 9, y);
    });
    frame(g, 112, 20, 126, 138);
    const e = L[this.i];
    const known = this.p === 0 ? S.journal.fish[e.id] : S.journal.critters[e.id];
    // picture
    g.fillStyle = '#d8e8f0'; g.fillRect(120, 28, 110, 44);
    if (known) {
      if (this.p === 0) { const ic = icon('fish', e.col); g.drawImage(ic, 175 - 18, 32, 36, 36); }
      else { const sp = spritesFor({ critter: e.id }); g.drawImage(sp.down[Math.floor(G.t / 20) % 2], 175 - 16, 34, 32, 32); }
    } else { txt(g, '?', 172, 44, '#a0a0a8'); }
    if (known) {
      txt(g, e.name, 120, 78);
      if (this.p === 0) { txt(g, 'Caught: ' + known.n, 120, 92, '#606878'); txt(g, 'Best: ' + known.best + ' cm', 120, 104, '#606878'); }
      else txt(g, e.where, 120, 92, '#606878');
      Font.wrap(e.desc, 112).slice(0, 3).forEach((l, i) => txt(g, l, 120, (this.p === 0 ? 118 : 106) + i * 12));
    } else {
      txt(g, 'Not found yet.', 120, 80, '#a0a0a8');
      if (this.p === 0) txt(g, 'Where: ' + ({ sea: 'the sea', pond: 'a pond', ice: 'ice holes', cave: 'a cave pool' })[e.zone], 120, 94, '#a0a0a8');
      else txt(g, e.where, 120, 94, '#a0a0a8');
    }
  }
}

// ---------- quests ----------
class QuestScreen extends Screen {
  update() { if (Input.hit('b') || Input.hit('a')) { Input.consume(); Sound.sfx.back(); this.close(); } }
  draw(g) {
    g.fillStyle = '#3a5a90'; g.fillRect(0, 0, W, H);
    frame(g, 2, 2, 236, 156);
    txt(g, 'QUESTS', 10, 8, '#3a5a90');
    let y = 24;
    const Q = questList();
    Q.forEach(q => {
      if (y > 140) return;
      Font.draw(g, q.done ? '★' : '●', 10, y, q.done ? '#d0a020' : '#c04040');
      const lines = Font.wrap(q.text, 206);
      lines.forEach((l, i) => { txt(g, l, 22, y, q.done ? '#909098' : TXT); y += 12; });
      y += 3;
    });
  }
}

// ---------- runner card ----------
class CardScreen extends Screen {
  update() { if (Input.hit('b') || Input.hit('a')) { Input.consume(); Sound.sfx.back(); this.close(); } }
  draw(g) {
    g.fillStyle = '#2a2438'; g.fillRect(0, 0, W, H);
    frame(g, 6, 6, 228, 148, 'red');
    g.fillStyle = '#f0e6d0'; g.fillRect(10, 10, 220, 140);
    g.fillStyle = '#c84040'; g.fillRect(10, 10, 220, 16);
    Font.draw(g, 'TIDEWICK RUNNER CARD', 18, 14, '#ffffff', '#802020');
    const rows = [['NAME', S.name], ['RANK', rankName()], ['STAMPS', String(S.stamps)], ['COINS', String(S.coins)], ['TIME', fmtTime(S.played)], ['DAY', String(S.day)]];
    rows.forEach(([k, v], i) => { txt(g, k, 18, 32 + i * 13, '#a05040'); txt(g, v, 70, 32 + i * 13); });
    // portrait
    g.fillStyle = '#d8e8f0'; g.fillRect(170, 32, 50, 56); g.fillStyle = '#b8d0e0'; g.fillRect(170, 76, 50, 12);
    const sp = G.player ? G.player.spr : makePerson(playerLook());
    g.drawImage(sp.down[0], 179, 38, 32, 44);
    // chimes
    txt(g, 'CHIMES', 18, 114, '#a05040');
    [['chimeShell', 'shell'], ['chimeFrost', 'icicle'], ['chimeGlass', 'gem']].forEach(([f, ic], i) => {
      g.fillStyle = '#d8cfb8'; g.fillRect(70 + i * 20, 111, 16, 16);
      if (S.flags[f]) g.drawImage(icon(ic), 72 + i * 20, 113);
    });
    txt(g, 'Best: Sled ' + (S.hi.sled || 0) + '  Echo ' + (S.hi.echo || 0) + '  Fish ' + (S.hi.fish || 0) + 'cm', 18, 134, '#606878');
  }
}

// ---------- options ----------
class OptionsScreen extends Screen {
  constructor() { super(); this.i = 0; }
  rows() {
    return [
      ['TEXT SPEED', ['SLOW', 'MID', 'FAST'][Opts.textSpeed]],
      ['VOLUME', Opts.vol + '/10'],
      ['MUSIC', Opts.music ? 'ON' : 'OFF'],
      ['SCREEN SHAKE', Opts.shake ? 'ON' : 'OFF'],
      ['TOUCH PAD', Opts.touch.toUpperCase()],
      ['RUN', Opts.run === 'hold' ? 'HOLD B' : 'TOGGLE B'],
      ['CANCEL', ''],
    ];
  }
  change(d) {
    const i = this.i;
    if (i === 0) Opts.textSpeed = (Opts.textSpeed + d + 3) % 3;
    if (i === 1) Opts.vol = clamp(Opts.vol + d, 0, 10);
    if (i === 2) Opts.music = !Opts.music;
    if (i === 3) Opts.shake = !Opts.shake;
    if (i === 4) { const o = ['auto', 'on', 'off']; Opts.touch = o[(o.indexOf(Opts.touch) + d + 3) % 3]; applyTouchOpt(); }
    if (i === 5) Opts.run = Opts.run === 'hold' ? 'toggle' : 'hold';
    saveOpts(); Sound.applyOpts(); Sound.sfx.move();
  }
  update() {
    const n = this.rows().length;
    if (Input.nav('up')) { this.i = (this.i + n - 1) % n; Sound.sfx.move(); }
    if (Input.nav('down')) { this.i = (this.i + 1) % n; Sound.sfx.move(); }
    if (Input.nav('left') && this.i < n - 1) this.change(-1);
    if (Input.nav('right') && this.i < n - 1) this.change(1);
    if (Input.hit('b') || (Input.hit('a') && this.i === n - 1)) { Input.consume(); Sound.sfx.back(); this.close(); }
    else if (Input.hit('a')) { Input.consume(); this.change(1); }
  }
  draw(g) {
    g.fillStyle = '#16131d'; g.fillRect(0, 0, W, H);
    frame(g, 2, 2, 236, 20); txt(g, 'OPTIONS', 10, 8);
    frame(g, 2, 24, 236, 108);
    this.rows().forEach(([k, v], i) => {
      const y = 31 + i * 14;
      txt(g, k, 18, y);
      if (v) { txt(g, v, 150, y, '#e05040'); if (i === this.i) { Font.draw(g, '<', 140, y, TXT); Font.draw(g, '>', 150 + Font.width(v) + 4, y, TXT); } }
      if (i === this.i) cursor(g, 8, y);
    });
    frame(g, 2, 132, 236, 26);
    txt(g, ['How fast text appears.', 'Overall sound volume.', 'Background music.', 'Screen shake effects.', 'On-screen buttons (AUTO = touch devices).', 'Running with B.', 'Back.'][this.i], 10, 140);
  }
}

// ---------- shop ----------
class ShopScreen extends Screen {
  constructor(stock) { super(); this.stock = stock; this.i = 0; this.msg = null; }
  update() {
    const n = this.stock.length + 1;
    if (this.msg) { if (Input.hit('a') || Input.hit('b')) { Input.consume(); this.msg = null; } return; }
    if (Input.nav('up')) { this.i = (this.i + n - 1) % n; Sound.sfx.move(); }
    if (Input.nav('down')) { this.i = (this.i + 1) % n; Sound.sfx.move(); }
    if (Input.hit('b') || (Input.hit('a') && this.i === n - 1)) { Input.consume(); Sound.sfx.back(); this.close(); return; }
    if (Input.hit('a')) {
      Input.consume();
      const s = this.stock[this.i];
      if (s.owned && s.owned()) { Sound.sfx.bump(); this.msg = 'You already have that!'; return; }
      if (S.coins < s.price) { Sound.sfx.bump(); this.msg = 'Not enough coins...'; return; }
      S.coins -= s.price; s.buy(); Sound.sfx.coin(); this.msg = 'Bought ' + s.name + '!';
    }
  }
  draw(g) {
    frame(g, 98, 2, 140, this.stock.length * 14 + 24);
    this.stock.forEach((s, i) => {
      const y = 9 + i * 14;
      txt(g, s.name, 114, y, s.owned && s.owned() ? '#a0a0a8' : TXT);
      txt(g, s.owned && s.owned() ? 'OWNED' : String(s.price), 230 - Font.width(s.owned && s.owned() ? 'OWNED' : String(s.price)), y);
      if (i === this.i) cursor(g, 104, y);
    });
    txt(g, 'CANCEL', 114, 9 + this.stock.length * 14); if (this.i === this.stock.length) cursor(g, 104, 9 + this.stock.length * 14);
    frame(g, 2, 2, 94, 22); g.drawImage(icon('coin'), 9, 7); txt(g, String(S.coins), 24, 8);
    frame(g, 2, 114, 236, 44);
    const s = this.stock[this.i];
    if (this.msg) txt(g, this.msg, 12, 124);
    else if (s) Font.wrap(s.desc, 214).slice(0, 2).forEach((l, i) => txt(g, l, 12, 122 + i * 15));
    else txt(g, 'Come again!', 12, 124);
  }
}

// ---------- request board ----------
class BoardScreen extends Screen {
  constructor() { super(); this.i = 0; }
  update() {
    const R = S.requests;
    if (Input.nav('left')) { this.i = (this.i + R.length - 1) % R.length; Sound.sfx.move(); }
    if (Input.nav('right')) { this.i = (this.i + 1) % R.length; Sound.sfx.move(); }
    if (Input.hit('b')) { Input.consume(); Sound.sfx.back(); this.close(-1); return; }
    if (Input.hit('a')) { Input.consume(); Sound.sfx.select(); this.close(this.i); }
  }
  draw(g) {
    g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 12) { g.fillStyle = '#6a3e22'; g.fillRect(x, 0, 1, H); }
    g.fillStyle = '#c8a070'; g.fillRect(6, 6, 228, 120);
    Font.center(g, 'REQUESTS  -  Day ' + S.day, 120, 10, '#5a3a2a');
    S.requests.forEach((r, i) => {
      const x = 12 + i * 74, y = 24, sel = i === this.i;
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 2, y + 2 + (sel ? -2 : 0), 68, 96);
      g.fillStyle = r.done ? '#d8d0c0' : ['#fff8e0', '#ffe8e8', '#e8f4ff'][i % 3]; g.fillRect(x, y + (sel ? -2 : 0), 68, 96);
      g.fillStyle = ['#e04040', '#4080e0', '#40a040'][i % 3]; g.fillRect(x + 31, y - 2 + (sel ? -2 : 0), 6, 6);
      const yy = y + (sel ? -2 : 0);
      g.drawImage(icon(r.icon, r.iconCol), x + 28, yy + 8);
      Font.wrap(r.title, 60).slice(0, 2).forEach((l, j) => Font.center(g, l, x + 34, yy + 24 + j * 11, '#3a2a2a'));
      Font.center(g, r.place, x + 34, yy + 50, '#806050');
      Font.center(g, r.reward + 'c', x + 34, yy + 64, '#a07010');
      if (r.done) Font.center(g, 'DONE!', x + 34, yy + 80, '#40a040');
      else if (r.taken) Font.center(g, 'TAKEN', x + 34, yy + 80, '#c04040');
      if (sel) { g.strokeStyle = '#e05040'; g.lineWidth = 1; g.strokeRect(x - 1.5, yy - 1.5, 71, 99); }
    });
    frame(g, 2, 128, 236, 30);
    const r = S.requests[this.i];
    Font.wrap(r.text, 220).slice(0, 2).forEach((l, i) => txt(g, l, 10, 134 + i * 11));
  }
}

// ---------- naming ----------
const NAME_ROWS = ['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ.-\' ', 'abcdefghij', 'klmnopqrst', 'uvwxyz!?&*'];
class NameScreen extends Screen {
  constructor(def, sprite) {
    super(); this.name = ''; this.def = def; this.cx = 0; this.cy = 0; this.sprite = sprite;
    this.grid = false; // true once the player moves the letter cursor with the arrows: then Z/X/Space act as A/B/START
    this.t0 = performance.now();
    this.key = e => {
      if (UI.stack[UI.stack.length - 1] !== this) return;
      const typed = e.key.length === 1 && /[A-Za-z0-9 .\-'!?&*]/.test(e.key);
      // key repeat (e.g. Z still held from the dialog before this screen) or a press right as the screen opens: never type it
      if (e.repeat || performance.now() - this.t0 < 250) { if (typed || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); } return; }
      if (e.key === 'Shift') { e.stopImmediatePropagation(); return; } // Shift is for capitals here, not B (which would delete a letter)
      if (this.grid && typed && KEYMAP[e.code] && !e.shiftKey) return; // picking letters with the cursor: let the game handle Z/X/Space as buttons
      if (typed) { e.preventDefault(); e.stopImmediatePropagation(); this.grid = false; if (this.name.length < 8) { this.name += e.key; Sound.sfx.move(); } }
      else if (e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); this.name = this.name.slice(0, -1); Sound.sfx.back(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); this.ok(); }
    };
    window.addEventListener('keydown', this.key, { capture: true });
  }
  ok() {
    const n = this.name.trim() || this.def;
    window.removeEventListener('keydown', this.key, { capture: true });
    Sound.sfx.select(); this.close(n);
  }
  update() {
    const rows = NAME_ROWS.length + 1;
    if (Input.held.up || Input.held.down || Input.held.left || Input.held.right) this.grid = true;
    if (Input.nav('up')) { this.cy = (this.cy + rows - 1) % rows; Sound.sfx.move(); }
    if (Input.nav('down')) { this.cy = (this.cy + 1) % rows; Sound.sfx.move(); }
    const cols = this.cy === NAME_ROWS.length ? 2 : 10;
    if (Input.nav('left')) { this.cx = (this.cx + cols - 1) % cols; Sound.sfx.move(); }
    if (Input.nav('right')) { this.cx = (this.cx + 1) % cols; Sound.sfx.move(); }
    this.cx = Math.min(this.cx, cols - 1);
    if (Input.hit('b')) { Input.consume(); this.name = this.name.slice(0, -1); Sound.sfx.back(); }
    if (Input.hit('start')) { Input.consume(); this.cy = NAME_ROWS.length; this.cx = 1; }
    if (Input.hit('a')) {
      Input.consume();
      if (this.cy === NAME_ROWS.length) { if (this.cx === 0) { this.name = this.name.slice(0, -1); Sound.sfx.back(); } else this.ok(); return; }
      const ch = NAME_ROWS[this.cy][this.cx];
      if (this.name.length < 8) { this.name += ch; Sound.sfx.move(); } else Sound.sfx.bump();
      if (this.name.length === 8) { this.cy = NAME_ROWS.length; this.cx = 1; }
    }
  }
  draw(g) {
    g.fillStyle = '#5a8ad0'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 * 8; x < W; x += 16) { g.fillStyle = '#5282c8'; g.fillRect(x, y, 8, 8); }
    frame(g, 2, 2, 236, 30);
    if (this.sprite) g.drawImage(this.sprite, 8, 4);
    txt(g, 'YOUR NAME?', 30, 7);
    for (let i = 0; i < 8; i++) {
      const x = 104 + i * 14;
      g.fillStyle = '#b0b8c8'; g.fillRect(x, 24, 10, 1);
      if (this.name[i]) txt(g, this.name[i], x + 2, 13);
      else if (i === this.name.length && Math.floor(G.t / 16) % 2) { g.fillStyle = HI; g.fillRect(x, 22, 10, 2); }
    }
    frame(g, 2, 34, 236, 124);
    NAME_ROWS.forEach((r, y) => { for (let x = 0; x < 10; x++) { const X = 22 + x * 21, Y = 42 + y * 15; txt(g, r[x] === ' ' ? '_' : r[x], X, Y, r[x] === ' ' ? '#b0b0b8' : TXT); if (this.cx === x && this.cy === y) { g.strokeStyle = HI; g.strokeRect(X - 3.5, Y - 2.5, 12, 13); } } });
    const by = 42 + NAME_ROWS.length * 15 + 2;
    [['DEL', 60], ['OK', 160]].forEach(([s, x], i) => { txt(g, s, x, by, i ? '#3a8a3a' : '#c04040'); if (this.cy === NAME_ROWS.length && this.cx === i) cursor(g, x - 10, by); });
    Font.center(g, isTouchUI() ? 'A: add   B: delete   START: go to OK' : 'Type, or arrows + Z to pick. Enter: done', 120, 145, '#6a7088');
  }
}

// ---------- get-item flash (FireRed jingle + text) ----------
async function getItem(id, n = 1, verb) {
  S.bag[id] = (S.bag[id] || 0) + n;
  const it = ITEMS[id];
  const big = it.key;
  big ? Sound.sfx.bigItem() : Sound.sfx.item();
  Sound.duck(big ? 1.6 : 0.8);
  G.itemFlash = { id, t: 0 };
  await say((verb || (sub('{name}') + ' got')) + ' ' + (n > 1 ? n + ' ' : '') + '^' + plural(it.name, n) + '^!');
  G.itemFlash = null;
}
function drawItemFlash(g) {
  const f = G.itemFlash; if (!f) return;
  f.t++;
  const it = ITEMS[f.id];
  frame(g, 196, 72, 40, 40);
  const s = Math.min(1, f.t / 8);
  const ic = icon(it.icon, it.col);
  g.drawImage(ic, 216 - 12 * s, 92 - 12 * s, 24 * s, 24 * s);
}
