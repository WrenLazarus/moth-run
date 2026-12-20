'use strict';
// Tidewick - core: canvas, scaling, input (keys / touch / gamepad), options, save slots, helpers.
const W = 240, H = 160, T = 16;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w); c.height = Math.max(1, h);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// small seeded rng (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

// ---------- options ----------
const OPT_KEY = 'tidewick_opts_v1';
const Opts = Object.assign({ textSpeed: 1, vol: 7, music: true, shake: true, touch: 'auto', run: 'hold' }, (() => {
  try { return JSON.parse(localStorage.getItem(OPT_KEY)) || {}; } catch (_) { return {}; }
})());
function saveOpts() { try { localStorage.setItem(OPT_KEY, JSON.stringify(Opts)); } catch (_) {} }

// ---------- scaling ----------
function isTouchUI() {
  if (Opts.touch === 'on') return true;
  if (Opts.touch === 'off') return false;
  return document.body.classList.contains('touch');
}
function applyTouchOpt() {
  document.body.classList.toggle('notouch', Opts.touch === 'off');
  if (Opts.touch === 'on') document.body.classList.add('touch');
  fit();
}
function fit() {
  const touch = isTouchUI();
  const side = touch && window.innerWidth > window.innerHeight && window.innerHeight <= 560;
  const padH = touch && !side ? (document.getElementById('pad').offsetHeight || 200) : 0;
  const aw = window.innerWidth - (side ? 2 * 190 : 12), ah = window.innerHeight - padH - 12;
  let s = Math.min(aw / W, ah / H);
  if (s >= 2) s = Math.floor(s);
  s = Math.max(s, 0.5);
  cv.style.width = Math.round(W * s) + 'px';
  cv.style.height = Math.round(H * s) + 'px';
}
window.addEventListener('resize', fit);
function enableTouch() {
  if (Opts.touch === 'off') return;
  if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); fit(); }
}
if (window.matchMedia && matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
window.addEventListener('touchstart', enableTouch, { passive: true });
applyTouchOpt();

// ---------- input ----------
const Input = {
  held: { up: 0, down: 0, left: 0, right: 0, a: 0, b: 0, start: 0 },
  pressed: {},
  queue: {},
  rep: {},
  dirStack: [],
  anyPress: false,
  set(k, on) {
    if (on) {
      if (!this.held[k]) { this.queue[k] = 1; this.rep[k] = 0; }
      this.held[k] = 1;
      if (DIRS[k]) { this.dirStack = this.dirStack.filter(d => d !== k); this.dirStack.push(k); }
    } else {
      this.held[k] = 0;
      if (DIRS[k]) this.dirStack = this.dirStack.filter(d => d !== k);
    }
  },
  dir() {
    for (let i = this.dirStack.length - 1; i >= 0; i--) if (this.held[this.dirStack[i]]) return this.dirStack[i];
    return null;
  },
  hit(k) { return !!this.pressed[k]; },
  // menu-style: pressed, or held with auto-repeat
  nav(k) {
    if (this.pressed[k]) return true;
    if (this.held[k]) { this.rep[k] = (this.rep[k] || 0) + 1; if (this.rep[k] > 18 && this.rep[k] % 5 === 0) return true; }
    return false;
  },
  // presses are double-buffered: events fill the queue, beginFrame() makes them visible for one whole frame
  // (including async script continuations that run after the frame's synchronous work).
  beginFrame() { this.pressed = this.queue; this.queue = {}; this.anyPress = Object.keys(this.pressed).length > 0; },
  endFrame() {},
  clearAll() { for (const k in this.held) this.held[k] = 0; this.dirStack = []; this.pressed = {}; this.queue = {}; },
  consume() { this.pressed = {}; }
};
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', Enter: 'a', NumpadEnter: 'a', KeyJ: 'a',
  KeyX: 'b', Escape: 'b', KeyK: 'b', Backspace: 'b', ShiftLeft: 'b', ShiftRight: 'b',
  Space: 'start', KeyC: 'start', Tab: 'start', KeyM: 'start', KeyP: 'start'
};
let lastEscape = false;
window.addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  if (e.repeat) return;
    Input.set(k, 1);
});
window.addEventListener('keyup', e => {
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  Input.set(k, 0);
});
window.addEventListener('blur', () => Input.clearAll());

// gamepad (polled once per frame by the main loop)
const Pad = {
  prev: {},
  poll() {
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const g of gps) if (g && g.connected) { gp = g; break; }
    if (!gp) return;
    const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const st = {
      up: b(12) || ay < -0.5, down: b(13) || ay > 0.5, left: b(14) || ax < -0.5, right: b(15) || ax > 0.5,
      a: b(0), b: b(1) || b(2), start: b(9) || b(3) || b(8)
    };
    for (const k in st) {
      if (st[k] !== !!this.prev[k]) { Input.set(k, st[k] ? 1 : 0); if (st[k] && window.Sound) Sound.unlock(); }
      this.prev[k] = st[k];
    }
  }
};

// touch pad
(function () {
  const pad = document.getElementById('pad');
  if (!pad) return;
  const dpad = document.getElementById('dpad');
  const dbtn = {};
  dpad.querySelectorAll('[data-k]').forEach(b => dbtn[b.dataset.k] = b);
  let dPointer = null, curDir = null;
  function setDir(d) {
    if (d === curDir) return;
    if (curDir) { Input.set(curDir, 0); dbtn[curDir].classList.remove('on'); }
    curDir = d;
    if (d) { Input.set(d, 1); dbtn[d].classList.add('on'); }
  }
  function dirFrom(e) {
    const r = dpad.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return curDir;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }
  dpad.addEventListener('pointerdown', e => {
    e.preventDefault(); enableTouch(); if (window.Sound) Sound.unlock();
    dPointer = e.pointerId; try { dpad.setPointerCapture(e.pointerId); } catch (_) {}
    setDir(dirFrom(e));
  });
  dpad.addEventListener('pointermove', e => { if (e.pointerId === dPointer) setDir(dirFrom(e)); });
  const dEnd = e => { if (e.pointerId === dPointer) { dPointer = null; setDir(null); } };
  dpad.addEventListener('pointerup', dEnd);
  dpad.addEventListener('pointercancel', dEnd);
  pad.querySelectorAll('.rb,#ks').forEach(b => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); enableTouch(); if (window.Sound) Sound.unlock();
      try { b.setPointerCapture(e.pointerId); } catch (_) {}
      Input.set(k, 1); b.classList.add('on');
    });
    const up = () => { Input.set(k, 0); b.classList.remove('on'); };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
  });
  pad.addEventListener('contextmenu', e => e.preventDefault());
})();
cv.addEventListener('pointerdown', () => { if (window.Sound) Sound.unlock(); });

// ---------- save slots ----------
const SLOTS = 3;
const Save = {
  key: i => 'tidewick_slot' + i + '_v1',
  has(i) { try { return !!localStorage.getItem(this.key(i)); } catch (_) { return false; } },
  any() { for (let i = 0; i < SLOTS; i++) if (this.has(i)) return true; return false; },
  load(i) { try { const s = localStorage.getItem(this.key(i)); return s ? JSON.parse(s) : null; } catch (_) { return null; } },
  write(i, o) { try { localStorage.setItem(this.key(i), JSON.stringify(o)); return true; } catch (_) { return false; } },
  clear(i) { try { localStorage.removeItem(this.key(i)); } catch (_) {} },
  get last() { try { return +localStorage.getItem('tidewick_last') || 0; } catch (_) { return 0; } },
  set last(i) { try { localStorage.setItem('tidewick_last', i); } catch (_) {} },
};

// ---------- async helpers (scripts are async functions ticked by the main loop) ----------
const Waits = [];
function wait(frames) { return new Promise(r => Waits.push({ n: frames, r })); }
function tickWaits() {
  for (let i = Waits.length - 1; i >= 0; i--) {
    if (--Waits[i].n <= 0) { const w = Waits.splice(i, 1)[0]; w.r(); }
  }
}
// wait until fn() is truthy (checked each frame)
function until(fn) {
  return new Promise(r => { const chk = () => fn() ? r() : Waits.push({ n: 1, r: chk }); chk(); });
}

// ---------- screen shake ----------
const Shake = { t: 0, mag: 0, x: 0, y: 0,
  add(mag, t) { if (!Opts.shake) return; this.mag = Math.max(this.mag, mag); this.t = Math.max(this.t, t); },
  update() {
    if (this.t > 0) { this.t--; this.x = Math.round((Math.random() * 2 - 1) * this.mag); this.y = Math.round((Math.random() * 2 - 1) * this.mag); if (this.t <= 0) this.mag = 0; }
    else { this.x = 0; this.y = 0; }
  }
};
