'use strict';
// Wanderkin - UI: dialogue, choices, pause menu, kin journal, bag. Modals live on a stack.
const UI = {
  stack: [],
  push(m) { this.stack.push(m); return m; },
  pop(m) { const i = this.stack.indexOf(m); if (i >= 0) this.stack.splice(i, 1); },
  active() { return this.stack.some(m => m.modal !== false); },
  update() {
    const top = this.stack[this.stack.length - 1];
    for (const m of this.stack) if (m !== top && m.idle) m.idle(); // keep scenes under dialogs animating
    if (top && top.update) top.update();
  },
  draw(g) { for (const m of this.stack) m.draw(g); },
};

// ---------- frames ----------
function frame(g, x, y, w, h, fill = '#fff4d6') {
  g.fillStyle = OUT; g.fillRect(x + 1, y, w - 2, h); g.fillRect(x, y + 1, w, h - 2);
  g.fillStyle = '#c99b62'; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = fill; g.fillRect(x + 3, y + 3, w - 6, h - 6);
  g.fillStyle = '#e8d2a6'; g.fillRect(x + 3, y + h - 4, w - 6, 1);
  g.fillStyle = '#f2b04a'; g.fillRect(x + 2, y + 2, 1, 1); g.fillRect(x + w - 3, y + 2, 1, 1); g.fillRect(x + 2, y + h - 3, 1, 1); g.fillRect(x + w - 3, y + h - 3, 1, 1);
}
function darkFrame(g, x, y, w, h) {
  g.fillStyle = OUT; g.fillRect(x + 1, y, w - 2, h); g.fillRect(x, y + 1, w, h - 2);
  g.fillStyle = '#5e3a44'; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = '#3a2830'; g.fillRect(x + 2, y + 2, w - 4, h - 4);
}
const TXT = '#3a2830', TXT_SH = '#e3c28a', HI = '#c0504a';

// ---------- dialogue ----------
const BOX = { x: 4, y: 110, w: 232, h: 46, tw: 214 };
class Dialog {
  constructor(speaker, pages, opts = {}) {
    this.speaker = speaker;
    this.pages = [];
    pages.forEach(p => {
      const lines = Font.wrap(p, BOX.tw);
      for (let i = 0; i < lines.length; i += 3) this.pages.push(lines.slice(i, i + 3));
    });
    this.pi = 0; this.n = 0; this.opts = opts; this.t = 0;
    this.promise = new Promise(r => this.resolve = r);
  }
  get total() { return this.pages[this.pi].reduce((a, l) => a + l.replace(/\^/g, '').length, 0); }
  update() {
    this.t++;
    if (this.n < this.total) {
      const sp = (Input.held.a || Input.held.b) ? 3 : 1;
      const before = this.n;
      this.n = Math.min(this.total, this.n + sp);
      if (Math.floor(before / 3) !== Math.floor(this.n / 3)) Sound.sfx.blip();
      if (this.t > 4 && (Input.hit('a') || Input.hit('b'))) this.n = this.total;
      return;
    }
    if (this.opts.hold) { this.resolve(); return; }
    if (Input.hit('a') || Input.hit('b')) {
      if (this.pi < this.pages.length - 1) { this.pi++; this.n = 0; this.t = 0; Sound.sfx.move(); }
      else { UI.pop(this); this.resolve(); }
    }
  }
  draw(g) {
    frame(g, BOX.x, BOX.y, BOX.w, BOX.h);
    if (this.speaker) {
      const w = Font.width(this.speaker) + 12;
      g.fillStyle = OUT; g.fillRect(BOX.x + 6, BOX.y - 11, w, 13);
      g.fillStyle = '#8a5234'; g.fillRect(BOX.x + 7, BOX.y - 10, w - 2, 11);
      g.fillStyle = '#a8703f'; g.fillRect(BOX.x + 7, BOX.y - 10, w - 2, 1);
      Font.draw(g, this.speaker, BOX.x + 12, BOX.y - 9, '#fff4d6', '#4a2a1e');
    }
    let left = this.n;
    this.pages[this.pi].forEach((l, i) => {
      if (left <= 0) return;
      // reveal by visible characters, keep ^ markers
      let out = '', c = 0;
      for (const ch of l) { if (ch === '^') { out += ch; continue; } if (c >= left) break; out += ch; c++; }
      left -= c;
      Font.draw(g, out, BOX.x + 9, BOX.y + 7 + i * Font.LH, TXT, TXT_SH, HI);
    });
    if (this.n >= this.total && !this.opts.hold) {
      const b = Math.floor(this.t / 15) % 2;
      Font.draw(g, '▼', BOX.x + BOX.w - 14, BOX.y + BOX.h - 12 + b, HI);
    }
  }
}
function say(speaker, ...pages) {
  const d = new Dialog(speaker, pages.filter(Boolean));
  if (!d.pages.length) return Promise.resolve();
  UI.push(d);
  return d.promise;
}
class Choice {
  constructor(opts, cancel) {
    this.opts = opts; this.i = 0; this.cancel = cancel;
    this.w = Math.max(...opts.map(o => Font.width(o))) + 26;
    this.h = opts.length * 12 + 10;
    this.promise = new Promise(r => this.resolve = r);
  }
  update() {
    if (Input.hit('up')) { this.i = (this.i + this.opts.length - 1) % this.opts.length; Sound.sfx.move(); }
    if (Input.hit('down')) { this.i = (this.i + 1) % this.opts.length; Sound.sfx.move(); }
    if (Input.hit('a')) { Sound.sfx.select(); UI.pop(this); this.resolve(this.i); }
    else if (Input.hit('b') && this.cancel !== undefined) { Sound.sfx.back(); UI.pop(this); this.resolve(this.cancel); }
  }
  draw(g) {
    // in a befriend scene the creature stands on the right, so keep the choices clear of it
    const left = UI.stack.some(m => m instanceof Encounter && !m.finale);
    const x = left ? 4 : W - this.w - 4, y = BOX.y - this.h - 2;
    frame(g, x, y, this.w, this.h);
    this.opts.forEach((o, i) => {
      Font.draw(g, o, x + 16, y + 6 + i * 12, TXT, TXT_SH);
      if (i === this.i) Font.draw(g, '▶', x + 7 + (Math.floor(Date.now() / 300) % 2), y + 6 + i * 12, HI);
    });
  }
}
async function ask(speaker, question, opts, cancel, start = 0) {
  const d = new Dialog(speaker, [question], { hold: true });
  UI.push(d);
  await d.promise; // fully typed
  const c = new Choice(opts, cancel === undefined ? opts.length - 1 : cancel);
  c.i = start;
  UI.push(c);
  const r = await c.promise;
  UI.pop(d);
  return r;
}
async function getItem(name) {
  Sound.sfx.item();
  await say(null, `You got the ^${name}^!`);
}

// ---------- pause menu ----------
class Menu {
  constructor() { this.i = 0; this.promise = new Promise(r => this.resolve = r); this.msg = 0; }
  get opts() { return ['Kin', 'Bag', 'Save', 'Sound: ' + (Sound.muted ? 'Off' : 'On'), 'Close']; }
  update() {
    const o = this.opts;
    if (this.msg > 0) this.msg--;
    if (Input.hit('up')) { this.i = (this.i + o.length - 1) % o.length; Sound.sfx.move(); }
    if (Input.hit('down')) { this.i = (this.i + 1) % o.length; Sound.sfx.move(); }
    if (Input.hit('b') || Input.hit('start')) { Sound.sfx.back(); this.close(); return; }
    if (Input.hit('a')) {
      const k = o[this.i];
      if (k === 'Kin') { Sound.sfx.select(); UI.push(new KinBook()); }
      else if (k === 'Bag') { Sound.sfx.select(); UI.push(new Bag()); }
      else if (k === 'Save') { Game.autosave(); Sound.sfx.save(); this.msg = 90; }
      else if (k.startsWith('Sound')) { Sound.setMuted(!Sound.muted); Sound.sfx.select(); }
      else { Sound.sfx.back(); this.close(); }
    }
  }
  close() { UI.pop(this); this.resolve(); }
  draw(g) {
    const o = this.opts, w = 80, h = o.length * 13 + 10, x = W - w - 4, y = 4;
    frame(g, x, y, w, h);
    o.forEach((s, i) => {
      Font.draw(g, s, x + 16, y + 6 + i * 13, TXT, TXT_SH);
      if (i === this.i) Font.draw(g, '▶', x + 7, y + 6 + i * 13, HI);
    });
    // status card
    frame(g, 4, 4, 122, 46);
    Font.draw(g, 'Pip', 12, 10, TXT, TXT_SH);
    const n = G.friends.length;
    Font.draw(g, `Wanderkin: ${n}/5`, 12, 22, TXT, TXT_SH);
    const mins = Math.floor(G.time / 3600), hrs = Math.floor(mins / 60);
    Font.draw(g, `Time: ${hrs}:${String(mins % 60).padStart(2, '0')}`, 12, 34, TXT, TXT_SH);
    for (let i = 0; i < 5; i++) g.drawImage(i < n ? HEART : HEART_E, 76 + i * 9, 12);
    if (this.msg > 0) { frame(g, 4, 54, 122, 20); Font.draw(g, 'Game saved.', 14, 60, TXT, TXT_SH); }
    else {
      const hint = G.flags.done ? 'The Lantern Tree is lit. Wander as you like!' : nextHint();
      const lines = Font.wrap(hint, 210);
      const hh = lines.length * 11 + 10;
      frame(g, 4, H - hh - 4, 232, hh);
      lines.forEach((l, i) => Font.draw(g, l, 12, H - hh + 1 + i * 11, TXT, TXT_SH, HI));
    }
  }
}
UI.pauseMenu = function () { const m = new Menu(); UI.push(m); return m.promise; };

class KinBook {
  constructor() { this.i = 0; this.t = 0; }
  update() {
    this.t++;
    if (Input.hit('up')) { this.i = (this.i + 4) % 5; Sound.sfx.move(); }
    if (Input.hit('down')) { this.i = (this.i + 1) % 5; Sound.sfx.move(); }
    if (Input.hit('b') || Input.hit('a') || Input.hit('start')) { Sound.sfx.back(); UI.pop(this); }
  }
  draw(g) {
    g.fillStyle = '#2b1d24'; g.fillRect(0, 0, W, H);
    frame(g, 2, 2, 78, 156);
    Font.draw(g, 'Kin', 12, 8, HI, TXT_SH);
    KIN_ORDER.forEach((id, i) => {
      const known = G.friends.includes(id);
      const y = 24 + i * 26;
      if (i === this.i) { g.fillStyle = '#f2d8a0'; g.fillRect(6, y - 3, 70, 24); }
      if (known) g.drawImage(KINART[id].small[Math.floor(this.t / 24) % 2], 9, y);
      else { g.globalAlpha = 0.25; g.drawImage(KINART[id].small[0], 9, y); g.globalAlpha = 1; }
      Font.draw(g, known ? KIN[id].name : '???', 28, y + 4, known ? TXT : '#a08870', known ? TXT_SH : null);
    });
    frame(g, 82, 2, 156, 156);
    const id = KIN_ORDER[this.i], k = KIN[id], known = G.friends.includes(id);
    // portrait on a little mound
    g.fillStyle = '#c9e2a0'; g.fillRect(92, 10, 136, 46);
    g.fillStyle = '#a8d070'; g.fillRect(92, 44, 136, 12);
    g.fillStyle = '#7cb85a'; g.beginPath(); g.ellipse(160, 50, 26, 6, 0, 0, 7); g.fill();
    const big = KINART[id].big;
    if (known) g.drawImage(big[(this.t % 180) > 170 ? 2 : Math.floor(this.t / 30) % 2], 144, 18 - (Math.floor(this.t / 30) % 2));
    else { g.globalAlpha = 0.2; g.drawImage(big[0], 144, 18); g.globalAlpha = 1; Font.center(g, '?', 160, 28, TXT); }
    if (known) {
      Font.draw(g, k.name, 92, 62, HI, TXT_SH);
      Font.draw(g, 'Met in ' + k.where, 92, 74, '#8a5234');
      Font.wrap(k.desc, 136).forEach((l, i) => Font.draw(g, l, 92, 88 + i * 11, TXT, TXT_SH));
      Font.wrap(k.quote, 136).forEach((l, i) => Font.draw(g, l, 92, 134 + i * 11, '#6a5490'));
    } else {
      Font.draw(g, 'Not met yet', 92, 62, '#8a5234');
      Font.wrap('Somewhere out there, a Wanderkin is waiting to be sung with.', 136).forEach((l, i) => Font.draw(g, l, 92, 80 + i * 11, TXT, TXT_SH));
    }
  }
}
class Bag {
  constructor() { this.i = 0; }
  update() {
    const n = G.items.length;
    if (n && Input.hit('up')) { this.i = (this.i + n - 1) % n; Sound.sfx.move(); }
    if (n && Input.hit('down')) { this.i = (this.i + 1) % n; Sound.sfx.move(); }
    if (Input.hit('b') || Input.hit('a') || Input.hit('start')) { Sound.sfx.back(); UI.pop(this); }
  }
  draw(g) {
    frame(g, 20, 14, 200, 132);
    Font.draw(g, 'Bag', 30, 20, HI, TXT_SH);
    if (!G.items.length) Font.draw(g, 'Empty. Just crumbs.', 30, 40, TXT, TXT_SH);
    G.items.forEach((id, i) => {
      Font.draw(g, ITEMS[id].name, 42, 38 + i * 13, TXT, TXT_SH);
      if (i === this.i) Font.draw(g, '▶', 32, 38 + i * 13, HI);
    });
    const it = G.items[this.i];
    if (it) Font.wrap(ITEMS[it].desc, 180).forEach((l, i) => Font.draw(g, l, 30, 108 + i * 11, '#6a5490'));
  }
}
