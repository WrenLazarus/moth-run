'use strict';
// Wanderkin - core: canvas, input, helpers, save.
const W = 240, H = 160, T = 16;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

// ---------- scaling ----------
function fit() {
  const touch = document.body.classList.contains('touch');
  // sideways phone: the pad overlays the left/right edges (see the CSS media query), so leave room at the sides
  const side = touch && window.innerWidth > window.innerHeight && window.innerHeight <= 540;
  const padH = touch && !side ? (document.getElementById('pad').offsetHeight || 190) : 0;
  const aw = window.innerWidth - (side ? 2 * 186 : 12), ah = window.innerHeight - padH - 12;
  let s = Math.min(aw / W, ah / H);
  if (s >= 2) s = Math.floor(s);
  s = Math.max(s, 0.5);
  cv.style.width = Math.round(W * s) + 'px';
  cv.style.height = Math.round(H * s) + 'px';
}
window.addEventListener('resize', fit);
function enableTouch() {
  if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); fit(); }
}
if (window.matchMedia && matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
window.addEventListener('touchstart', enableTouch, { passive: true });
fit();

// ---------- input ----------
const Input = {
  held: { up: 0, down: 0, left: 0, right: 0, a: 0, b: 0, start: 0 },
  pressed: {},
  dirStack: [],
  anyPress: false,
  set(k, on) {
    if (on) {
      if (!this.held[k]) { this.pressed[k] = 1; this.anyPress = true; }
      this.held[k] = 1;
      if (DIRS[k]) { this.dirStack = this.dirStack.filter(d => d !== k); this.dirStack.push(k); }
    } else {
      this.held[k] = 0;
      if (DIRS[k]) this.dirStack = this.dirStack.filter(d => d !== k);
    }
  },
  dir() { // most recently pressed held direction
    for (let i = this.dirStack.length - 1; i >= 0; i--) if (this.held[this.dirStack[i]]) return this.dirStack[i];
    return null;
  },
  hit(k) { return !!this.pressed[k]; },
  endFrame() { this.pressed = {}; this.anyPress = false; },
  clearAll() { for (const k in this.held) this.held[k] = 0; this.dirStack = []; this.pressed = {}; }
};
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', KeyJ: 'a', Space: 'a', KeyX: 'b', KeyK: 'b', Backspace: 'b', ShiftLeft: 'b', ShiftRight: 'b',
  Enter: 'start', Escape: 'start', KeyP: 'start'
};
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
    e.preventDefault(); enableTouch(); Sound.unlock();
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
      e.preventDefault(); enableTouch(); Sound.unlock();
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

// ---------- save ----------
const SAVE_KEY = 'wanderkin_save_v1';
const Save = {
  has() { try { return !!localStorage.getItem(SAVE_KEY); } catch (_) { return false; } },
  load() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (_) { return null; } },
  write(o) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); return true; } catch (_) { return false; } },
  clear() { try { localStorage.removeItem(SAVE_KEY); } catch (_) {} },
  opt(k, v) {
    try {
      if (v === undefined) return localStorage.getItem('wanderkin_' + k);
      localStorage.setItem('wanderkin_' + k, v);
    } catch (_) { return null; }
  }
};

// ---------- async helpers (scripts run as async functions, ticked by the main loop) ----------
const Waits = [];
function wait(frames) { return new Promise(r => Waits.push({ n: frames, r })); }
function tickWaits() {
  for (let i = Waits.length - 1; i >= 0; i--) {
    if (--Waits[i].n <= 0) { const w = Waits.splice(i, 1)[0]; w.r(); }
  }
}
