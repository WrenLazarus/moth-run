import * as THREE from 'three';
import { initTouch } from '../shared/touch.js';
const $ = id => document.getElementById(id), canvas = $('gl'), TS = 2.5, N = 14, G = N * 4 + 1, WH = 3.2;
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const show = id => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('on')); if (id) $(id).classList.add('on'); };
$('b-help').onclick = () => show('help'); $('h-back').onclick = () => show('menu'); $('b-cred').onclick = () => show('cred'); $('c-back').onclick = () => show('menu');
let renderer, scene, cam, S = null, models = null; const keys = {};
// ---- audio
const A = (() => { let c, m, ent; const ok = () => { if (!c) { c = new (window.AudioContext || window.webkitAudioContext)(); m = c.createGain(); m.gain.value = .6; m.connect(c.destination); [[60, .05], [120, .03], [180, .012], [7800, .004]].forEach(([f, v]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.type = f > 1000 ? 'square' : 'sawtooth'; g.gain.value = v; o.connect(g); g.connect(m); o.start(); }); const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 38; g.gain.value = 0; o.connect(g); g.connect(m); o.start(); ent = g; } if (c.state === 'suspended') c.resume(); };
  const tone = (f, f2, t, v, ty = 'sine') => { if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.setValueAtTime(f, c.currentTime); o.frequency.exponentialRampToValueAtTime(f2, c.currentTime + t); g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + t); o.connect(g); g.connect(m); o.start(); o.stop(c.currentTime + t); };
  return { start: ok, step() { tone(90, 50, .08, .1, 'triangle'); }, pick() { tone(600, 1200, .25, .18); }, scare() { tone(300, 40, 1.2, .5, 'sawtooth'); tone(2000, 100, .8, .2, 'square'); }, near(v) { if (ent) ent.gain.value = v * .25; }, click() { tone(3000, 800, .03, .08, 'square'); } }; })();
// ---- textures (ambientCG, CC0)
const tl = new THREE.TextureLoader(), tx = (f, rx, ry, lin) => { const t = tl.load('tex/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (!lin) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
async function loadModels() { const out = {}; try { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), SU = await import('three/addons/utils/SkeletonUtils.js'); out.SU = SU; const ld = f => new Promise((res, rej) => { const to = setTimeout(() => rej(0), 25000); new GLTFLoader().load(f, x => { clearTimeout(to); res(x); }, undefined, rej); }); try { out.g = await ld('models/Xbot.glb'); } catch (e) { } try { out.bug = await ld('models/AlienBug.glb'); } catch (e) { } } catch (e) { console.warn(e); } return out.g || out.bug ? out : null; }
// ---- monsters: kind -> builder (Mixamo Xbot rig re-skinned for the Smiler / Skin-Stealer, CDmir Alien Bug for the Hound)
const KINDS = {
  smiler: { name: 'The Smiler', pat: 1.3, chase: 4.4, sight: 30, h: 2.1, kill: 'A grin hung in the dark, and then it was close. The Smiler keeps what it finds.' },
  skin: { name: 'Skin-Stealer', pat: 1.7, chase: 3.9, sight: 22, h: 1.9, kill: 'Something thin and wrong wore a shape that almost matched yours. Level 0 keeps what it finds.' },
  hound: { name: 'Hound', pat: 2.6, chase: 6.2, sight: 16, h: 1.0, kill: 'Claws on the carpet, much too fast. The Hounds of Level 0 do not tire.' } };
function buildMon(kind) {
  const grp = new THREE.Group(), m = { grp, mixer: null, acts: {}, cur: null }; if (!models) return fallback();
  function fallback() { const c = new THREE.Mesh(new THREE.CapsuleGeometry(.4, KINDS[kind].h - .8, 4, 8), new THREE.MeshLambertMaterial({ color: 0x222218 })); c.position.y = KINDS[kind].h / 2; grp.add(c); return m; }
  const { SU } = models; let obj, clips, mat, xb = false;
  if (kind === 'hound' && models.bug) { obj = SU.clone(models.bug.scene); clips = models.bug.animations; mat = new THREE.MeshStandardMaterial({ color: 0x15110c, roughness: .35, metalness: .1 }); }
  else if (models.g) { obj = SU.clone(models.g.scene); clips = models.g.animations; xb = true;
    mat = kind === 'smiler' ? new THREE.MeshStandardMaterial({ color: 0x050403, roughness: .9, transparent: true, opacity: .9, depthWrite: false }) : new THREE.MeshStandardMaterial({ color: 0xcdb9a2, roughness: .55, metalness: 0 }); }
  else return fallback();
  obj.traverse(o => { if (o.isMesh) { o.material = mat; o.frustumCulled = false; } });
  let s; if (xb) { s = KINDS[kind].h / 1.8; obj.scale.setScalar(s); if (kind === 'skin') { obj.scale.x *= .78; obj.scale.z *= .78; } } // Xbot is 1.8 m with feet at 0 (skinned bbox is unreliable)
  else { obj.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(obj), h = bb.max.y - bb.min.y || 1; s = KINDS[kind].h / h; obj.scale.multiplyScalar(s); obj.position.y -= bb.min.y * s; }
  const w = new THREE.Group(); w.add(obj); grp.add(w);
  if (kind === 'smiler') { let head = null; obj.traverse(o => { if (o.isBone && /Head$/.test(o.name)) head = o; }); const f = new THREE.Mesh(new THREE.PlaneGeometry(.44, .33), new THREE.MeshBasicMaterial({ map: smileTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    if (head) { f.scale.setScalar(1 / (.01 * s)); f.position.set(0, 8, 14); f.renderOrder = 2; head.add(f); } else { f.position.set(0, KINDS[kind].h * .9, .2); w.add(f); } }
  if (clips && clips.length) { m.mixer = new THREE.AnimationMixer(obj); const f = re => clips.find(c => re.test(c.name)); const pick = { idle: f(/idle/i) || clips[0], walk: f(/walk/i) || f(/run/i) || f(/idle/i) || clips[0], run: f(/run/i) || f(/walk/i) || clips[0] }; for (const k in pick) m.acts[k] = m.mixer.clipAction(pick[k]); m.mixer.clipAction(pick.idle).play(); m.cur = m.acts.idle; }
  return m;
}
function setAct(m, k) { const a = m.acts[k]; if (!a || m.cur === a) return; a.reset().fadeIn(.25).play(); if (m.cur) m.cur.fadeOut(.25); m.cur = a; }
// ---- maze
function genMaze(seed) {
  const r = rng(seed), W = Array.from({ length: G }, () => new Uint8Array(G).fill(1)), vis = Array.from({ length: N }, () => new Uint8Array(N)), link = new Set();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let y = 4 * j + 1; y <= 4 * j + 3; y++) for (let x = 4 * i + 1; x <= 4 * i + 3; x++) W[y][x] = 0; // open-plan cells
  const door = (i, j, i2, j2) => { link.add(i + ',' + j + ',' + i2 + ',' + j2); const w = r() < .5 ? 2 : 3, o = w === 2 ? Math.floor(r() * 2) : 0; if (i2 !== i) { const x = 4 * Math.max(i, i2); for (let k = 0; k < w; k++) W[4 * j + 1 + o + k][x] = 0; } else { const y = 4 * Math.max(j, j2); for (let k = 0; k < w; k++) W[y][4 * i + 1 + o + k] = 0; } };
  const st = [[0, 0]]; vis[0][0] = 1; while (st.length) { const [i, j] = st[st.length - 1], d = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => i + a >= 0 && j + b >= 0 && i + a < N && j + b < N && !vis[j + b][i + a]); if (!d.length) { st.pop(); continue; } const [a, b] = d[Math.floor(r() * d.length)]; door(i, j, i + a, j + b); vis[j + b][i + a] = 1; st.push([i + a, j + b]); }
  for (let n = 0; n < N * N * .7; n++) { const i = Math.floor(r() * (N - 1)), j = Math.floor(r() * (N - 1)), h = r() < .5; h ? door(i, j, i + 1, j) : door(i, j, i, j + 1); } // loops + big halls
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = 4 * i + 2, y = 4 * j + 2, q = r(); if (q < .3) W[y][x] = 1; else if (q < .5) { W[4 * j + 1][x] = 1; W[4 * j + 1][x + 1] = 1; } else if (q < .6) { W[y][4 * i + 1] = 1; W[y + 1][4 * i + 1] = 1; } } // pillars + partition stubs
  W[1][1] = 0; W[2][1] = 0; W[1][2] = 0; return { W, r };
}
const solid = (W, x, y) => x < 0 || y < 0 || x >= G || y >= G || W[y][x];
const ti = v => Math.floor(v / TS);
function bfs(W, sx, sy, tx2, ty) { const q = [[sx, sy]], prev = new Map([[sy * G + sx, -1]]); while (q.length) { const [x, y] = q.shift(); if (x === tx2 && y === ty) break; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, ny = y + b, k = ny * G + nx; if (!solid(W, nx, ny) && !prev.has(k)) { prev.set(k, y * G + x); q.push([nx, ny]); } } } let k = ty * G + tx2; if (!prev.has(k)) return null; let p = [k]; while (prev.get(k) !== -1) { k = prev.get(k); p.push(k); } return p.reverse().map(k => [k % G, Math.floor(k / G)]); }
function los(W, x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.8); for (let i = 1; i < n; i++) if (solid(W, ti(x0 + (x1 - x0) * i / n), ti(z0 + (z1 - z0) * i / n))) return false; return true; }
// ---- procedural surfaces (drawn on canvas so the yellow wallpaper, acoustic ceiling tiles and baked light/AO match Level 0)
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const ctex = (c, srgb, flip = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = flip; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
function wallTex() { // one wall face (2.5 m x 3.2 m): mono-yellow striped wallpaper + scanned grunge + damp skirting
  const [c, g] = cv(512, 656), t = ctex(c, 1), R = rng(11);
  const draw = img => { g.globalCompositeOperation = 'source-over'; g.fillStyle = '#d6c26a'; g.fillRect(0, 0, 512, 656);
    for (let x = 0; x < 512; x += 64) { g.fillStyle = 'rgba(140,112,36,.20)'; g.fillRect(x, 0, 3, 656); g.fillRect(x + 8, 0, 1, 656); g.fillStyle = 'rgba(255,246,196,.16)'; g.fillRect(x + 3, 0, 2, 656); }
    g.strokeStyle = 'rgba(130,102,30,.20)'; g.lineWidth = 1.4; for (let x = 32; x < 512; x += 64) for (let y = 14, k = 0; y < 640; y += 36, k++) { g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 5, y); g.lineTo(x, y + 7); g.lineTo(x - 5, y); g.closePath(); g.stroke(); }
    if (img) { g.globalCompositeOperation = 'multiply'; g.drawImage(img, 0, 0, 512, 656); g.drawImage(img, 256, 0, 512, 656, 0, 0, 512, 656); g.globalCompositeOperation = 'source-over'; }
    for (let i = 0; i < 5; i++) { const x = R() * 512, w = 30 + R() * 90, h = 40 + R() * 160, gr = g.createLinearGradient(0, 656, 0, 656 - h); gr.addColorStop(0, 'rgba(90,66,16,.28)'); gr.addColorStop(1, 'rgba(90,66,16,0)'); g.fillStyle = gr; g.fillRect(x - w / 2, 656 - h, w, h); }
    let gr = g.createLinearGradient(0, 656, 0, 470); gr.addColorStop(0, 'rgba(70,52,12,.42)'); gr.addColorStop(1, 'rgba(70,52,12,0)'); g.fillStyle = gr; g.fillRect(0, 470, 512, 186);
    gr = g.createLinearGradient(0, 0, 0, 70); gr.addColorStop(0, 'rgba(60,46,12,.30)'); gr.addColorStop(1, 'rgba(60,46,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 70);
    g.fillStyle = '#9a844a'; g.fillRect(0, 634, 512, 22); g.fillStyle = 'rgba(255,240,190,.35)'; g.fillRect(0, 634, 512, 2); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 652, 512, 4);
    t.needsUpdate = true; };
  draw(null); new THREE.ImageLoader().load('tex/Wallpaper001B_c.jpg', draw); return t;
}
function ceilTex() { // one 2.5 m cell: 4x2 fissured acoustic tiles in a T-bar grid, centred so light panels sit in a tile
  const [c, g] = cv(512, 512), R = rng(5); g.fillStyle = '#e6dfba'; g.fillRect(0, 0, 512, 512);
  for (let ty = -128; ty < 512; ty += 256) for (let tx2 = -64; tx2 < 512; tx2 += 128) { g.fillStyle = `rgba(${R() < .5 ? '255,250,225' : '120,105,60'},${(R() * .08).toFixed(3)})`; g.fillRect(tx2, ty, 128, 256); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(110,98,64,${(.15 + R() * .35).toFixed(2)})`; g.fillRect(R() * 512, R() * 512, 1 + (R() < .3), 1 + (R() < .5)); }
  g.fillStyle = '#b3a780'; for (let x = 64; x < 512; x += 128) g.fillRect(x - 2, 0, 4, 512); for (let y = 128; y < 512; y += 256) g.fillRect(0, y - 2, 512, 4);
  g.fillStyle = 'rgba(255,250,230,.6)'; for (let x = 64; x < 512; x += 128) g.fillRect(x - 1, 0, 1, 512); for (let y = 128; y < 512; y += 256) g.fillRect(0, y - 1, 512, 1);
  return ctex(c, 1);
}
function panelTex() { // fluorescent troffer: frame + prismatic diffuser
  const [c, g] = cv(64, 128); g.fillStyle = '#fff6dc'; g.fillRect(0, 0, 64, 128); g.fillStyle = 'rgba(200,185,140,.25)'; for (let i = 6; i < 64; i += 6) g.fillRect(i, 0, 1, 128); for (let i = 6; i < 128; i += 6) g.fillRect(0, i, 64, 1);
  const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  g.strokeStyle = '#a89c78'; g.lineWidth = 6; g.strokeRect(0, 0, 64, 128); return ctex(c, 1);
}
function bakeMaps(W, panels, R) { // whole-level maps: wall-contact AO + damp stains, and light pools under each panel
  const P = 16, S = G * P, [m, mg] = cv(S, S); mg.fillStyle = '#fff'; mg.fillRect(0, 0, S, S); mg.fillStyle = '#000'; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (W[y][x]) mg.fillRect(x * P, y * P, P, P);
  const ao = (alpha, stains) => { const [c, g] = cv(S, S); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.filter = 'blur(7px)'; g.globalAlpha = alpha; g.drawImage(m, 0, 0); g.globalAlpha = 1;
    for (let i = 0; i < stains; i++) { g.fillStyle = `rgba(40,30,10,${(.12 + R() * .25).toFixed(2)})`; g.beginPath(); g.ellipse(R() * S, R() * S, P * (.4 + R() * 1.6), P * (.3 + R() * 1.2), R() * 3, 0, 7); g.fill(); } g.filter = 'none'; return c; };
  const [l, lg] = cv(S, S); lg.fillStyle = '#000'; lg.fillRect(0, 0, S, S); lg.globalCompositeOperation = 'lighter';
  for (const p of panels) { if (p.dead || p.bad) continue; const x = p.x / TS * P, y = p.z / TS * P, gr = lg.createRadialGradient(x, y, 0, x, y, P * 1.7); gr.addColorStop(0, 'rgba(255,238,180,.85)'); gr.addColorStop(.35, 'rgba(255,232,170,.4)'); gr.addColorStop(1, 'rgba(255,230,160,0)'); lg.fillStyle = gr; lg.fillRect(x - P * 2, y - P * 2, P * 4, P * 4); }
  lg.globalCompositeOperation = 'multiply'; lg.filter = 'blur(2px)'; lg.drawImage(m, 0, 0); lg.filter = 'none';
  const fa = ao(.55, 70), ca = ao(.45, 25);
  const lin = (c, flip) => { const t = ctex(c, 0, flip); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }, srgb = (c, flip) => { const t = lin(c, flip); t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { floorAO: lin(fa, true), ceilAO: lin(ca, false), floorLM: srgb(l, true), ceilLM: srgb(l, false) };
}
function smileTex() { // the Smiler: two pin-prick eyes and a too-wide grin of teeth, glowing out of a black shape
  const [c, g] = cv(256, 192); g.shadowColor = '#fffbe0'; g.shadowBlur = 12; g.fillStyle = '#fffdf0';
  for (const x of [88, 168]) { g.beginPath(); g.ellipse(x, 52, 13, 8, 0, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(20, 104); g.quadraticCurveTo(128, 196, 236, 104); g.quadraticCurveTo(128, 150, 20, 104); g.fill();
  g.shadowBlur = 0; g.strokeStyle = '#000'; g.lineWidth = 3; for (let x = 36; x < 230; x += 14) { g.beginPath(); g.moveTo(x, 100); g.lineTo(x + (x - 128) * .05, 170); g.stroke(); }
  g.beginPath(); g.moveTo(26, 110); g.quadraticCurveTo(128, 168, 230, 110); g.stroke(); return ctex(c, 1);
}
function exitDoor() { // free-standing door frame with a glowing EXIT sign (both sides)
  const g = new THREE.Group(), fm = new THREE.MeshStandardMaterial({ color: 0x4a4030, roughness: .6, metalness: .3 }), dm = new THREE.MeshStandardMaterial({ color: 0x8a7650, roughness: .7 });
  for (const sx of [-.78, .78]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.3, .22), fm); p.position.set(sx, 1.15, 0); g.add(p); } const top = new THREE.Mesh(new THREE.BoxGeometry(1.68, .12, .22), fm); top.position.y = 2.32; g.add(top);
  const dr = new THREE.Mesh(new THREE.BoxGeometry(1.44, 2.24, .06), dm); dr.position.y = 1.12; g.add(dr); const kn = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), fm); kn.position.set(.55, 1.05, .05); g.add(kn); const kn2 = kn.clone(); kn2.position.z = -.05; g.add(kn2);
  const [c, x] = cv(128, 48); x.fillStyle = '#0b3a1c'; x.fillRect(0, 0, 128, 48); x.fillStyle = '#5dff9a'; x.font = 'bold 34px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EXIT', 64, 26);
  const sg = new THREE.Mesh(new THREE.BoxGeometry(.6, .22, .06), new THREE.MeshBasicMaterial({ map: ctex(c, 1), toneMapped: false })); sg.position.y = 2.55; g.add(sg); return g;
}
// ---- game
class Game {
  constructor(seed) {
    const { W, r } = genMaze(seed); this.W = W; this.r = r; const sc = this.scene = new THREE.Scene(); sc.background = new THREE.Color(0x8a7a3c); sc.fog = new THREE.FogExp2(0x8a7a3c, 0.042);
    sc.add(new THREE.HemisphereLight(0xfff2c0, 0x7a6a30, 1.5)); const open = []; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (!W[y][x]) open.push([x, y]); this.open = open;
    const wallsList = []; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (W[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !solid(W, x + a, y + b))) wallsList.push([x, y]);
    // light panels: one per 2x2 tiles; some flicker, a few are dead
    this.panels = open.filter(([x, y]) => x % 2 === 1 && y % 2 === 1).map(([x, y]) => { const q = this.r(); return { x: (x + .5) * TS, z: (y + .5) * TS, ph: this.r() * 9, bad: q < .07, dead: q > .96 }; });
    const bk = bakeMaps(W, this.panels, this.r), d = new THREE.Object3D();
    const wmat = new THREE.MeshLambertMaterial({ map: wallTex(), normalMap: tx('Wallpaper001B_n.jpg', 1, 1, 1), normalScale: new THREE.Vector2(.5, .5) }), CH = 10, chunks = new Map(); // walls: only faces that border open floor, merged per 10x10-tile chunk so off-screen chunks are culled and near ones draw first
    for (const [x, y] of wallsList) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (solid(W, x + a, y + b)) continue; const k = ((x / CH) | 0) + ',' + ((y / CH) | 0); let c = chunks.get(k); if (!c) chunks.set(k, c = { p: [], n: [], u: [] }); const cx = (x + .5 + a / 2) * TS, cz = (y + .5 + b / 2) * TS, rx = b * TS / 2, rz = -a * TS / 2; // right = up x normal
      const v = [[cx - rx, 0, cz - rz, 0, 0], [cx + rx, 0, cz + rz, 1, 0], [cx + rx, WH, cz + rz, 1, 1], [cx - rx, 0, cz - rz, 0, 0], [cx + rx, WH, cz + rz, 1, 1], [cx - rx, WH, cz - rz, 0, 1]]; for (const q of v) { c.p.push(q[0], q[1], q[2]); c.n.push(a, 0, b); c.u.push(q[3], q[4]); } }
    for (const c of chunks.values()) { const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3)); gm.setAttribute('normal', new THREE.Float32BufferAttribute(c.n, 3)); gm.setAttribute('uv', new THREE.Float32BufferAttribute(c.u, 2)); gm.computeBoundingSphere(); sc.add(new THREE.Mesh(gm, wmat)); }
    const cr = G * TS / 1.6, fl = new THREE.Mesh(new THREE.PlaneGeometry(G * TS, G * TS), new THREE.MeshLambertMaterial({ map: tx('Carpet016_c.jpg', cr, cr), normalMap: tx('Carpet016_n.jpg', cr, cr, 1), color: 0xc9b07a, aoMap: bk.floorAO, aoMapIntensity: 1, lightMap: bk.floorLM, lightMapIntensity: 1.6 })); fl.rotation.x = -Math.PI / 2; fl.position.set(G * TS / 2, 0, G * TS / 2); sc.add(fl);
    const ct = ceilTex(); ct.repeat.set(G, G); const ce = new THREE.Mesh(new THREE.PlaneGeometry(G * TS, G * TS), new THREE.MeshLambertMaterial({ map: ct, aoMap: bk.ceilAO, aoMapIntensity: 1, lightMap: bk.ceilLM, lightMapIntensity: 1.3 })); ce.rotation.x = Math.PI / 2; ce.position.set(G * TS / 2, WH, G * TS / 2); sc.add(ce);
    const pm = this.pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(.6, 1.2), new THREE.MeshBasicMaterial({ map: panelTex(), toneMapped: false, fog: false }), this.panels.length); const pc = new THREE.Color(); this.panels.forEach((p, i) => { d.position.set(p.x, WH - .015, p.z); d.rotation.set(Math.PI / 2, 0, 0); d.updateMatrix(); pm.setMatrixAt(i, d.matrix); pm.setColorAt(i, pc.set(p.dead ? 0x2a2618 : 0xffffff)); }); pm.frustumCulled = false; sc.add(pm);
    this.lights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffefc0, 0, 9, 2); sc.add(l); return l; });
    const sp = open.filter(([x, y]) => Math.hypot(x - 1, y - 1) < 4)[0] || open[0]; this.p = { x: (sp[0] + .5) * TS, z: (sp[1] + .5) * TS, yaw: 0, st: 100, san: 100, v: 0 }; this.pitch = 0;
    const far = [...open].sort((a, b) => Math.hypot(b[0] - sp[0], b[1] - sp[1]) - Math.hypot(a[0] - sp[0], a[1] - sp[1])); const ex = far[0]; this.exit = { x: (ex[0] + .5) * TS, z: (ex[1] + .5) * TS };
    const door = exitDoor(); door.position.set(this.exit.x, 0, this.exit.z); door.rotation.y = Math.atan2(this.p.x - this.exit.x, this.p.z - this.exit.z); sc.add(door); this.door = door; this.exitQ = { x: this.exit.x, z: this.exit.z, exit: 1 }; // the exit's green glow borrows a slot from the pooled lights when near (fewer lights = much cheaper per-pixel shading)
    const pick = (n, col, geo) => { const a = []; for (let i = 0; i < n; i++) { const c = open[Math.floor(this.r() * open.length)]; const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: .6 })); m.position.set((c[0] + .5) * TS, 0.9, (c[1] + .5) * TS); sc.add(m); a.push(m); } return a; };
    this.cards = pick(3, 0xffd23a, new THREE.BoxGeometry(.3, .02, .2)); this.water = pick(6, 0x6ad0ff, new THREE.CylinderGeometry(.06, .07, .22, 8)); this.have = 0;
    const ks = ['smiler', 'skin', 'hound', 'skin', 'hound']; this.ents = ks.map((kind, n) => { const m = buildMon(kind), c = far[Math.floor(far.length * (.25 + .12 * n))] || far[0]; sc.add(m.grp); return Object.assign(m, { kind, x: (c[0] + .5) * TS, z: (c[1] + .5) * TS, state: 'patrol', state0: 'patrol', path: null, pt: 0, lost: 0 }); });

    sc.add(cam); this.t = 0; this.stepT = 0; this.over = false; this.playing = true; this.flash = 0; this.last = performance.now(); this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop); this.hint('Find 3 keycards, then the green EXIT door.');
  }
  play(k) { const a = this.acts && this.acts[k]; if (!a || this.cur === a) return; a.reset().fadeIn(.25).play(); if (this.cur) this.cur.fadeOut(.25); this.cur = a; }
  hint(t, ms = 3500) { const m = $('msg'); m.textContent = t; m.style.display = 'block'; clearTimeout(this.ht); this.ht = setTimeout(() => m.style.display = 'none', ms); }
  dispose() { cancelAnimationFrame(this.raf); this.playing = false; this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); $('msg').style.display = 'none'; }
  move(dx, dz) { const p = this.p, R = .32; for (const [ax, az] of [[dx, 0], [0, dz]]) { const nx = p.x + ax, nz = p.z + az; let hit = false; for (let j = ti(nz - R); j <= ti(nz + R); j++) for (let i = ti(nx - R); i <= ti(nx + R); i++) if (solid(this.W, i, j)) hit = true; if (!hit) { p.x = nx; p.z = nz; } } }
  end(win, why) { if (this.over) return; this.over = true; this.playing = false; if (document.pointerLockElement) document.exitPointerLock(); A.near(0); $('e-t').textContent = win ? 'You noclipped out' : 'It found you'; $('e-b').textContent = win ? 'The door opens onto a humming, endless warehouse: Level 1. (More levels coming.)' : why; setTimeout(() => { if (S === this) show('end'); }, win ? 600 : 1400); }
  loop(now) {
    this.raf = requestAnimationFrame(this.loop); { const fd = Math.min(.25, (now - this.last) / 1000); this._fa = (this._fa || .016) * .93 + fd * .07; this._ft = (this._ft || 0) + fd; if (!window.__rsLock && this._ft > 1.5 && this._fa > .026 && (window.__rs || 1) > .45) { this._ft = 0; window.__rs = Math.max(.45, (window.__rs || 1) - .15); renderer.setPixelRatio(Math.min(devicePixelRatio, 1) * window.__rs); renderer.setSize(innerWidth, innerHeight, false); } } const dt = Math.min(.06, (now - this.last) / 1000); this.last = now; this.t += dt; const p = this.p, e = this.ent, W = this.W;
    if (this.playing) {
      const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), mv = Math.hypot(f, s), run = (keys.ShiftLeft || keys.ShiftRight) && p.st > 0 && mv > 0, sp = run ? 5.6 : 3.2;
      if (mv) { const l = Math.max(1, mv); this.move((-Math.sin(p.yaw) * f + Math.cos(p.yaw) * s) / l * sp * dt, (-Math.cos(p.yaw) * f - Math.sin(p.yaw) * s) / l * sp * dt); this.stepT -= dt * sp; if (this.stepT <= 0) { this.stepT = 2.2; A.step(); } }
      p.v = mv ? sp : 0; p.st = run ? Math.max(0, p.st - 22 * dt) : Math.min(100, p.st + (mv ? 8 : 16) * dt);
      // entity AI
      let dmin = 99, anyChase = false, anySee = false, killer = null; const fr = this._fr || (this._fr = new THREE.Frustum()), sph = this._sph || (this._sph = new THREE.Sphere()), pm4 = this._pm4 || (this._pm4 = new THREE.Matrix4()); fr.setFromProjectionMatrix(pm4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (const e of this.ents) { const K = KINDS[e.kind], dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), see = d < K.sight && los(W, e.x, e.z, p.x, p.z), hear = d < 18 && run;
        if (see || hear) { e.state = 'chase'; e.lost = 0; if (e.state0 !== 'chase') { e.state0 = 'chase'; if (!this.cool || this.t > this.cool) { this.cool = this.t + 6; A.scare(); this.hint(K.name + ' has noticed you. RUN.', 2500); } } } else if (e.state === 'chase') { e.lost += dt; if (e.lost > 6) { e.state = 'patrol'; e.state0 = 'patrol'; e.path = null; } }
        e.pt -= dt; const et = [ti(e.x), ti(e.z)];
        if (e.state === 'chase') { if (e.pt <= 0) { e.pt = .35; e.path = bfs(W, et[0], et[1], ti(p.x), ti(p.z)); } } else if (!e.path || e.path.length < 2) { const c = this.open[Math.floor(Math.random() * this.open.length)]; e.path = bfs(W, et[0], et[1], c[0], c[1]); }
        const spd = e.state === 'chase' ? K.chase : K.pat; if (e.path && e.path.length > 1) { const [nx, ny] = e.path[1], tx2 = (nx + .5) * TS, tz2 = (ny + .5) * TS, ddx = tx2 - e.x, ddz = tz2 - e.z, dd = Math.hypot(ddx, ddz); if (dd < .3) e.path.shift(); else { e.x += ddx / dd * spd * dt; e.z += ddz / dd * spd * dt; e.grp.rotation.y = Math.atan2(ddx, ddz); } }
        e.grp.position.set(e.x, 0, e.z); setAct(e, e.state === 'chase' ? 'run' : 'walk'); e.ad = (e.ad || 0) + dt * (e.state === 'chase' ? 1.1 : .8); // skinned monsters are heavy: draw/animate only when inside fog range, the view frustum and not fully behind walls
        sph.center.set(e.x, K.h / 2, e.z); sph.radius = K.h; e.grp.visible = d < 40 && fr.intersectsSphere(sph) && (d < 8 || see || [[0, 0], [.6, .6], [-.6, .6], [.6, -.6], [-.6, -.6]].some(([u, v]) => los(W, p.x, p.z, e.x + u, e.z + v))); if (e.mixer && e.grp.visible) { e.mixer.update(e.ad); e.ad = 0; }
        if (d < dmin) dmin = d; if (e.state === 'chase') anyChase = true; if (see) anySee = true; if (d < (e.kind === 'hound' ? .9 : 1.0)) killer = e; }
      const d = dmin, e = { state: anyChase ? 'chase' : 'patrol' }, see = anySee;
      p.san = Math.max(0, Math.min(100, p.san + (e.state === 'chase' && d < 18 ? -6 : see ? -2 : 0.6) * dt)); A.near(Math.max(0, 1 - d / 26) * (e.state === 'chase' ? 1.5 : .5));
      if (killer) this.end(false, KINDS[killer.kind].kill);
      if (p.san <= 0 && !this.hall) { this.hall = 1; this.hint('Your mind frays...'); }
      this.cards = this.cards.filter(c => { if (Math.hypot(c.position.x - p.x, c.position.z - p.z) < 1.2) { this.have++; this.scene.remove(c); A.pick(); this.hint('Keycard ' + this.have + '/3'); return false; } return true; });
      this.water = this.water.filter(c => { if (Math.hypot(c.position.x - p.x, c.position.z - p.z) < 1.2) { p.san = Math.min(100, p.san + 35); p.st = 100; this.scene.remove(c); A.pick(); this.hint('Almond water. Your mind clears.'); return false; } return true; });
      if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 1.4) { if (this.have >= 3) this.end(true); else this.hint('Locked. Keycards: ' + this.have + '/3', 1500); }
    }
    // render

    cam.position.set(p.x, 1.65 + Math.sin(this.t * p.v * 2.2) * .035 * Math.min(1, p.v), p.z); cam.rotation.order = 'YXZ'; cam.rotation.set(this.pitch, p.yaw, 0);
    const ins = (this.t * 60 | 0) % 2 ? 1 : .985, fk = q => q.dead ? 0 : !q.bad ? 1 : (Math.sin(this.t * 31 + q.ph) * Math.sin(this.t * 17 + q.ph * 2) > .6 || Math.sin(this.t * .9 + q.ph) > .9) ? .08 : 1;
    const lp = [], ed = Math.hypot(this.exit.x - p.x, this.exit.z - p.z); if (ed < 14) lp.push([ed - 6, this.exitQ]); for (const q of this.panels) { if (q.dead) continue; const dd = Math.hypot(q.x - p.x, q.z - p.z); if (dd < 22) lp.push([dd, q]); } lp.sort((a, b) => a[0] - b[0]); const cut = lp[this.lights.length] ? lp[this.lights.length][0] : 30, sanF = 1 - (1 - p.san / 100) * .35;
    this.lights.forEach((l, i) => { const e2 = lp[i]; if (!e2) { l.intensity = 0; return; } const [dd, q] = e2; if (q.exit) { l.position.set(q.x, 2.6, q.z); l.color.setHex(0x35e87a); l.intensity = 6 * Math.min(1, (14 - ed) / 3); return; } l.color.setHex(0xffefc0); l.position.set(q.x, WH - .35, q.z); l.intensity = 7 * fk(q) * ins * sanF * Math.min(1, (cut - dd) / 2.5); });
    const pc = this._pc || (this._pc = new THREE.Color()); this.panels.forEach((q, i) => { if (q.bad) this.pm.setColorAt(i, pc.setScalar(fk(q) > .5 ? 1 : .22)); }); this.pm.instanceColor.needsUpdate = true;
     this.cards.forEach(c => { c.rotation.y = this.t * 2; c.position.y = .9 + Math.sin(this.t * 2) * .08; }); this.water.forEach(c => c.rotation.y = this.t * 2);
    const hk = (p.st | 0) + ',' + (p.san * 2 | 0) + ',' + this.have; if (hk !== this._hk) { this._hk = hk; $('st').style.width = p.st + '%'; $('sa').style.width = p.san + '%'; $('obj').textContent = 'KEYCARDS ' + this.have + '/3 · ' + (this.have >= 3 ? 'FIND THE EXIT' : 'EXPLORE'); $('dmg').style.opacity = Math.max(0, 1 - p.san / 60) * .8; $('vig').style.opacity = .55 + (1 - p.san / 100) * .45; } // touch the DOM only when HUD values change
    if (!this.seen) { this.seen = new Uint8Array(G * G); this.mf = 0; } const mm = $('mm'); if (mm) mm.hidden = !this.playing; if (mm && this.playing && (this.mf++ % 6) === 0) { const c = mm.getContext('2d'), R = 17, px = ti(p.x), py = ti(p.z); for (let j = py - 5; j <= py + 5; j++) for (let i = px - 5; i <= px + 5; i++) if (i >= 0 && j >= 0 && i < G && j < G) this.seen[j * G + i] = 1; c.clearRect(0, 0, 140, 140); const z = 5; for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) { const x = px + i, y = py + j; if (x < 0 || y < 0 || x >= G || y >= G || !this.seen[y * G + x]) continue; c.fillStyle = this.W[y][x] ? '#8a7a2a' : '#2a2509'; c.fillRect(70 + i * z - z / 2, 70 + j * z - z / 2, z, z); } c.fillStyle = '#fff'; c.fillRect(68, 68, 4, 4); }
    renderer.render(this.scene, cam);
  }
}
function initGL() { if (renderer) return true; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { alert('WebGL is not available in this browser.'); return false; } renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(Math.min(devicePixelRatio, 1)); renderer.setSize(innerWidth, innerHeight, false); cam = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .1, 70); return true; }
addEventListener('resize', () => { if (renderer) { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } });
async function start() { A.start(); if (!initGL()) return; if (models === null) { $('play').textContent = 'Loading…'; models = await loadModels() || false; $('play').textContent = 'Enter'; } if (S) S.dispose(); S = new Game((Math.random() * 2 ** 31) | 0); show(null); $('hud').style.display = 'block'; canvas.requestPointerLock && canvas.requestPointerLock(); }
$('play').onclick = start; $('again').onclick = start; const toMenu = () => { if (S) S.dispose(); S = null; $('hud').style.display = 'none'; show('menu'); }; $('e-menu').onclick = toMenu; $('p-quit').onclick = toMenu;
$('resume').onclick = () => { show(null); S.playing = true; canvas.requestPointerLock && canvas.requestPointerLock(); };
addEventListener('keydown', e => { keys[e.code] = true; }); addEventListener('keyup', e => keys[e.code] = false);
addEventListener('mousemove', e => { if (S && S.playing && document.pointerLockElement) { S.p.yaw -= e.movementX * .0022; S.pitch = Math.max(-1.3, Math.min(1.3, S.pitch - e.movementY * .0022)); } });
addEventListener('mousedown', () => { if (S && S.playing && !document.pointerLockElement) canvas.requestPointerLock && canvas.requestPointerLock(); });
document.addEventListener('pointerlockchange', () => { if (S && S.playing && !document.pointerLockElement && !S.over) { S.playing = false; show('pause'); } });
window.__B = { start, get S() { return S; }, get R() { return renderer; }, get cam() { return cam; }, keys };
// ---- touch screens (phones/tablets): joystick + drag-look + run toggle, no pointer lock (see ../shared/touch.js)
initTouch({ active: () => S && S.playing && !S.over && !document.querySelector('.ov.on'), look: (dy, dp) => { S.p.yaw -= dy; S.pitch = Math.max(-1.3, Math.min(1.3, S.pitch - dp)); },
  buttons: [{ label: 'Run', key: 'ShiftLeft', toggle: true }], pause: () => { S.playing = false; show('pause'); },
  css: '#hud .b{left:50%!important;bottom:calc(8px + env(safe-area-inset-bottom))!important;transform:translateX(-50%);width:150px!important;font-size:11px}' });
