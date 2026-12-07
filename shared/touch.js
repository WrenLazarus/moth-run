// Shared mobile / touch controls for the moth-run games (no dependencies).
//
//   import { TOUCH, initTouch } from '../shared/touch.js';
//   initTouch({
//     active: () => bool,                // controls shown only while this is true (polled every frame)
//     look: (dyaw, dpitch) => {},        // radians to turn: yaw -= dyaw, pitch -= dpitch
//     buttons: [...] | () => [...],      // re-read each time the controls (re)appear
//     pause: () => {},                   // optional: shows the game's pause screen
//     css: '...',                        // optional: extra CSS applied only in touch mode
//   });
//
// A button is { label, key: 'KeyE' } (held key), { label, key, toggle: true } (latching key),
// { label, mouse: true } (held left mouse button) or { label, tap: fn }.
// Keys and mouse buttons are sent as synthetic window events, so each game's own keyboard/mouse
// handlers run unchanged. Detection: (pointer: coarse), or a touch screen with no hover-capable
// pointer; ?touch=1 forces touch mode on and ?touch=0 forces it off.
// When touch mode is off nothing here touches the page, so desktop behaviour is unchanged.

const q = new URLSearchParams(location.search).get('touch');
const mm = s => { try { return matchMedia(s).matches; } catch (e) { return false; } };
export const TOUCH = q === '1' ? true : q === '0' ? false
  : mm('(pointer: coarse)') || ((navigator.maxTouchPoints || 0) > 0 && !mm('(hover: hover)'));

const KEYNAME = { ShiftLeft: 'Shift', Space: ' ', KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' };
const CSS = `
html.touch,html.touch body{touch-action:manipulation;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
html.touch canvas{touch-action:none}
#tc{position:fixed;inset:0;z-index:50;display:none;touch-action:none;-webkit-user-select:none;user-select:none;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
#tc *{touch-action:none;box-sizing:border-box}
#tc-look{position:absolute;inset:0}
#tc-joy{position:absolute;left:0;bottom:0;width:42%;height:78%}
#tc-base{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;border:2px solid #ffffff40;background:#ffffff12;pointer-events:none;opacity:.55;transition:opacity .15s}
#tc-base.on{opacity:1}
#tc-knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:#ffffff40;border:2px solid #ffffff70}
#tc-btns{position:absolute;right:calc(10px + env(safe-area-inset-right));bottom:calc(12px + env(safe-area-inset-bottom));display:flex;flex-wrap:wrap-reverse;flex-direction:row-reverse;justify-content:flex-start;align-content:flex-start;gap:10px;max-width:220px}
#tc-sys{position:absolute;left:calc(10px + env(safe-area-inset-left));top:calc(10px + env(safe-area-inset-top));display:flex;gap:10px}
.tc-b{width:64px;height:64px;border-radius:50%;border:2px solid #ffffff55;background:#00000047;color:#ffffffd0;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11px;font-weight:600;letter-spacing:.04em;line-height:1.05;text-transform:uppercase;padding:4px;text-shadow:0 1px 2px #000}
.tc-b.big{width:76px;height:76px;font-size:12px;border-color:#ff8a7a88;background:#5a141047}
.tc-b.on{background:#ffffff40;border-color:#fff}
#tc-sys .tc-b{width:56px;height:56px;border-radius:12px;font-size:16px}
#tc-tip{position:absolute;left:50%;top:22%;transform:translateX(-50%);background:#000a;color:#fff;padding:8px 14px;border-radius:8px;font-size:13px;pointer-events:none;display:none;text-align:center;max-width:80vw}
`;

export function initTouch(cfg) {
  if (!TOUCH) return null;
  document.documentElement.classList.add('touch');
  // No pointer lock on touch screens: the games' "click to lock" calls become no-ops, so pointerlockchange
  // never fires and the lock-loss pause never triggers.
  const nop = function () { return Promise.resolve(); };
  try { Element.prototype.requestPointerLock = nop; } catch (e) { }
  let vm = document.querySelector('meta[name=viewport]'); if (!vm) { vm = document.createElement('meta'); vm.name = 'viewport'; document.head.appendChild(vm); }
  vm.content = 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
  const st = document.createElement('style'); st.textContent = CSS + (cfg.css || ''); document.head.appendChild(st);
  for (const ev of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart']) document.addEventListener(ev, e => { if (!(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false }); // pinch zoom

  const el = (tag, id, cls, par) => { const d = document.createElement(tag); if (id) d.id = id; if (cls) d.className = cls; if (par) par.appendChild(d); return d; };
  const root = el('div', 'tc', '', document.body), look = el('div', 'tc-look', '', root), joy = el('div', 'tc-joy', '', root);
  const base = el('div', 'tc-base', '', root), knob = el('div', 'tc-knob', '', base), btns = el('div', 'tc-btns', '', root), sys = el('div', 'tc-sys', '', root), tip = el('div', 'tc-tip', '', root);

  // ---- synthetic input
  const held = {}; let mouseHeld = false;
  const key = (code, down) => { if (!!held[code] === down) return; held[code] = down; dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: KEYNAME[code] || code.replace(/^Key/, '').toLowerCase(), bubbles: true, cancelable: true })); };
  const mouse = down => { if (mouseHeld === down) return; mouseHeld = down; dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button: 0, buttons: down ? 1 : 0, bubbles: true, cancelable: true })); };
  const releaseAll = () => { for (const k in held) key(k, false); mouse(false); joyEnd(); lookId = null; for (const b of btns.children) b.classList.remove('on'); };

  // ---- joystick (floating: appears under the left thumb; 8-way WASD)
  const R = 56; let joyId = null, jx = 0, jy = 0;
  const restBase = () => { base.style.left = `calc(${86}px + env(safe-area-inset-left))`; base.style.top = `calc(100% - ${96}px - env(safe-area-inset-bottom))`; knob.style.transform = ''; base.classList.remove('on'); };
  const joySet = (dx, dy) => {
    const m = Math.hypot(dx, dy), c = Math.min(1, m / R), ux = m ? dx / m : 0, uy = m ? dy / m : 0;
    knob.style.transform = `translate(${ux * c * R}px,${uy * c * R}px)`;
    const on = c > .22, T = .38; // sin(22.5deg): eight equal sectors
    key('KeyW', on && uy < -T); key('KeyS', on && uy > T); key('KeyA', on && ux < -T); key('KeyD', on && ux > T);
  };
  function joyEnd() { joyId = null; for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) key(k, false); restBase(); unlatchRun(); }
  joy.addEventListener('pointerdown', e => { e.preventDefault(); if (joyId !== null) return; joyId = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch (_) { } jx = e.clientX; jy = e.clientY; base.style.left = jx + 'px'; base.style.top = jy + 'px'; base.classList.add('on'); joySet(0, 0); });
  joy.addEventListener('pointermove', e => { if (e.pointerId !== joyId) return; e.preventDefault(); let dx = e.clientX - jx, dy = e.clientY - jy; const m = Math.hypot(dx, dy); if (m > R * 1.6) { jx += dx * (1 - R * 1.6 / m); jy += dy * (1 - R * 1.6 / m); base.style.left = jx + 'px'; base.style.top = jy + 'px'; dx = e.clientX - jx; dy = e.clientY - jy; } joySet(dx, dy); }); // base follows a thumb that drifts far
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) joy.addEventListener(ev, e => { if (e.pointerId === joyId) joyEnd(); });

  // ---- drag to look (anywhere that is not the joystick or a button)
  let lookId = null, lx = 0, ly = 0; const sens = cfg.sens || .0055;
  look.addEventListener('pointerdown', e => { e.preventDefault(); if (lookId !== null) return; lookId = e.pointerId; try { look.setPointerCapture(e.pointerId); } catch (_) { } lx = e.clientX; ly = e.clientY; });
  look.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; e.preventDefault(); const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; if (dx || dy) cfg.look(dx * sens, dy * sens); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) look.addEventListener(ev, e => { if (e.pointerId === lookId) lookId = null; });

  // ---- buttons
  let runBtn = null;
  function unlatchRun() { if (runBtn && runBtn.classList.contains('on')) { runBtn.classList.remove('on'); key(runBtn._b.key, false); } }
  const mkBtn = (b, par, cls) => {
    const d = el('div', '', 'tc-b' + (cls ? ' ' + cls : '') + (b.big ? ' big' : ''), par); d.textContent = b.label; d._b = b; let pid = null;
    if (b.toggle && /^Shift/.test(b.key)) runBtn = d;
    d.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); if (pid !== null) return; pid = e.pointerId; try { d.setPointerCapture(e.pointerId); } catch (_) { }
      if (b.toggle) { const on = !d.classList.contains('on'); d.classList.toggle('on', on); key(b.key, on); return; }
      d.classList.add('on'); if (b.key) key(b.key, true); if (b.mouse) mouse(true); if (b.tap) b.tap();
    });
    const up = e => { if (e.pointerId !== pid) return; pid = null; if (b.toggle) return; d.classList.remove('on'); if (b.key) key(b.key, false); if (b.mouse) mouse(false); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) d.addEventListener(ev, up);
    return d;
  };
  let sig = '';
  const build = () => {
    const list = (typeof cfg.buttons === 'function' ? cfg.buttons() : cfg.buttons) || [], s = JSON.stringify(list.map(b => [b.label, b.key, b.mouse, b.toggle]));
    if (s === sig) return; sig = s; btns.textContent = ''; runBtn = null; list.forEach(b => mkBtn(b, btns));
  };
  if (cfg.pause) mkBtn({ label: 'II', tap: () => { releaseAll(); cfg.pause(); } }, sys);
  const fsOK = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  if (fsOK) mkBtn({ label: '[ ]', tap: () => {
    const d = document, x = d.fullscreenElement || d.webkitFullscreenElement;
    if (x) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else { const r = d.documentElement, p = (r.requestFullscreen || r.webkitRequestFullscreen).call(r, { navigationUI: 'hide' }); if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { })).catch(() => { }); }
  } }, sys);

  // ---- show only while playing; release everything when hidden
  let shown = false, tipT = 0;
  const tick = () => {
    requestAnimationFrame(tick); let a = false; try { a = !!cfg.active(); } catch (e) { }
    if (a !== shown) {
      shown = a; root.style.display = a ? 'block' : 'none';
      if (a) { build(); restBase(); if (innerHeight > innerWidth) { tip.textContent = 'Turn your phone sideways for a wider view'; tip.style.display = 'block'; clearTimeout(tipT); tipT = setTimeout(() => tip.style.display = 'none', 4000); } }
      else releaseAll();
    } else if (a) build();
  };
  addEventListener('blur', () => releaseAll());
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  restBase(); requestAnimationFrame(tick);
  return { root, release: releaseAll };
}
