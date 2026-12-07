// COLD SIGNAL - solo client. Wires the simulation (sim.js) to the renderer (world.js, props.js, monster.js),
// procedural audio (audio.js), HUD/menus (index.html) and desktop / touch input.
import * as THREE from 'three';
import * as S from './sim.js';
import { CELL, W, H, floorAt, roomLabelAt, ZONES } from './map.js';
import { NOTES, RADIO_LINES, ENDINGS } from './story.js';
import { buildWorld, LightPool } from './world.js';
import { loadMonster, makeMonster } from './monster.js';
import { Sound } from './audio.js';
import { TOUCH, initTouch } from '../../shared/touch.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const qs = new URLSearchParams(location.search);

// ------------------------------------------------------------------ preferences
const PREF_KEY = 'coldsignal.prefs';
const prefs = Object.assign({ sens: 1, vol: 0.8, q: TOUCH ? 'low' : 'high', invert: false, diff: 'normal' }, JSON.parse(localStorage.getItem(PREF_KEY) || '{}'));
if (qs.get('q') === 'low' || qs.get('q') === 'high') prefs.q = qs.get('q');
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { } };
const LITE = prefs.q === 'low'; // material model is chosen once at load
const QUAL = () => prefs.q === 'low' ? { pr: Math.min(devicePixelRatio, 1) * (TOUCH ? 0.75 : 0.85), shadow: 512, pool: 3 } : { pr: Math.min(devicePixelRatio, TOUCH ? 1.25 : 1.5), shadow: 1024, pool: 4 };

// ------------------------------------------------------------------ renderer / scene
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TOUCH && !LITE, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
let resScale = 1;
const applySize = () => { renderer.setPixelRatio(QUAL().pr * resScale); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(TOUCH ? 75 : 70, innerWidth / innerHeight, 0.05, 70);
scene.add(camera);
const fog = new THREE.FogExp2(0x000000, 0.05); scene.fog = fog; scene.background = new THREE.Color(0);
addEventListener('resize', applySize); applySize();

// ------------------------------------------------------------------ assets
const manager = new THREE.LoadingManager();
let texDone = 0, texTotal = 0, glbP = 0;
const progress = () => { $('loadBar').style.width = Math.round((texTotal ? texDone / texTotal : 0) * 60 + glbP * 40) + '%'; };
const TL = new THREE.TextureLoader(manager);
const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), TOUCH ? 2 : 4);
const tex = (file, srgb) => { texTotal++; const t = TL.load(file, () => { texDone++; progress(); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const T = {};
for (const n of ['ceiling', 'concrete', 'corrugated', 'paintmetal', 'plaster', 'plates', 'snow', 'tiles']) T[n] = { c: tex(`tex/${n}_c.jpg`, true), n: LITE ? null : tex(`tex/${n}_n.jpg`), r: LITE ? null : tex(`tex/${n}_rm.jpg`) };

const Mat = (o) => {
  if (LITE) { const p = { ...o }; delete p.roughness; delete p.metalness; delete p.normalMap; delete p.roughnessMap; delete p.normalScale; return new THREE.MeshLambertMaterial(p); }
  return new THREE.MeshStandardMaterial(o);
};
const surf = (n, o = {}) => Mat({ map: o.noMap ? null : T[n].c, normalMap: T[n].n, roughnessMap: T[n].r, roughness: o.rough || 1, metalness: o.metal || 0, vertexColors: true, color: o.color || 0xffffff, normalScale: new THREE.Vector2(o.ns || 1, o.ns || 1) });
const BM = { // bucket materials (merged, vertex coloured)
  f_tiles: surf('tiles', { ns: 0.6 }), f_plates: surf('plates', { metal: 0.35, rough: 0.9 }), f_concrete: surf('concrete'), f_snow: surf('snow', { ns: 0.8 }),
  w_plaster: surf('plaster', { ns: 0.6 }), w_paintmetal: surf('paintmetal', { metal: 0.2 }), w_concrete: surf('concrete'), w_corrugated: surf('corrugated', { metal: 0.3 }), w_snow: surf('snow'),
  c_ceiling: surf('ceiling', { ns: 0.7 }), c_concrete: surf('concrete'), c_corrugated: surf('corrugated', { metal: 0.3 }),
  paint: surf('paintmetal', { noMap: true, metal: 0.15, ns: 0.5 }), plain: Mat({ vertexColors: true, roughness: 0.8 }), wood: Mat({ vertexColors: true, roughness: 0.65 }),
  fabric: Mat({ vertexColors: true, roughness: 1 }), glass: Mat({ vertexColors: true, color: 0x9fb4bd, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.45 }),
  ice: Mat({ vertexColors: true, color: 0xcfe6f2, roughness: 0.15, transparent: true, opacity: 0.7 }), lampDead: Mat({ vertexColors: true, color: 0x333333, roughness: 0.5 }),
  lampOn: Mat({ vertexColors: true, color: 0x777777, emissive: 0xfff1de, emissiveIntensity: 0 }), lampBroken: Mat({ vertexColors: true, color: 0x777777, emissive: 0xfff1de, emissiveIntensity: 0 }),
  lampEm: Mat({ vertexColors: true, color: 0x331111, emissive: 0xff2a1a, emissiveIntensity: 1.6 }), lampOut: Mat({ vertexColors: true, color: 0x777777, emissive: 0xffc68a, emissiveIntensity: 0 }),
};
const doorCache = new Map();
const mats = {
  B: BM,
  doorPaint: col => { if (!doorCache.has(col)) doorCache.set(col, Mat({ color: col, normalMap: T.paintmetal.n, roughnessMap: T.paintmetal.r, roughness: 1, metalness: 0.25, normalScale: new THREE.Vector2(0.6, 0.6) })); return doorCache.get(col); },
  steel: Mat({ color: 0x8b9194, roughness: 0.35, metalness: 0.85 }), plainDark: Mat({ color: 0x1b1d1e, roughness: 0.6 }), glass: Mat({ color: 0x6f8a95, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.5 }),
  ice: Mat({ color: 0xd4ecf7, roughness: 0.12, transparent: true, opacity: 0.75 }), signBlue: Mat({ color: 0x1f4f86, roughness: 0.5 }),
  ledRed: Mat({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 2.5 }), ledGreen: Mat({ color: 0x002200, emissive: 0x20ff40, emissiveIntensity: 2.5 }),
  itemDark: Mat({ color: 0x1c1e20, roughness: 0.45, metalness: 0.3 }), lens: Mat({ color: 0xdfe8ee, emissive: 0x8899aa, emissiveIntensity: 0.4, roughness: 0.05 }),
  ceramic: Mat({ color: 0xe8e2d4, roughness: 0.35 }), brass: Mat({ color: 0xc8a24a, roughness: 0.3, metalness: 0.9 }), keycard: Mat({ color: 0xdfe7ee, emissive: 0x16324f, emissiveIntensity: 0.3, roughness: 0.4 }),
  jerry: Mat({ color: 0x9e1f14, roughness: 0.45, metalness: 0.2 }), pcb: Mat({ color: 0x1f5a2a, roughness: 0.5 }), battery: Mat({ color: 0xc46a12, roughness: 0.35, metalness: 0.4 }),
  paper: Mat({ color: 0xd9d4c4, roughness: 0.9, side: THREE.DoubleSide }),
};

// ------------------------------------------------------------------ lights
const hemi = new THREE.HemisphereLight(0x5a6b7a, 0x0c0c0e, 0.06); scene.add(hemi);
function cookie() { // flashlight beam pattern: hot centre, faint ring, soft falloff
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(0.18, '#f4f1ea'); g.addColorStop(0.32, '#b9b6ad'); g.addColorStop(0.42, '#cfcbc0'); g.addColorStop(0.5, '#7c7a74'); g.addColorStop(0.8, '#2a2a28'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 400; k++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; x.beginPath(); x.arc(64 + (Math.random() - 0.5) * 70, 64 + (Math.random() - 0.5) * 70, 2 + Math.random() * 6, 0, 7); x.fill(); } // lens grime
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const flash = new THREE.SpotLight(0xfff0dc, 0, 32, 0.52, 0.5, 1.8);
flash.castShadow = true; flash.shadow.camera.near = 0.12; flash.shadow.camera.far = 32; flash.shadow.bias = -0.0006; flash.shadow.normalBias = 0.035; flash.map = cookie();
scene.add(flash, flash.target);
const bounce = new THREE.PointLight(0xd8d2c8, 0, 7, 2); scene.add(bounce); // fake first bounce of the beam
let pool = null;

// ------------------------------------------------------------------ snow (blizzard outside)
const SNOW_N = TOUCH ? 700 : 1400;
const snowGeo = new THREE.BufferGeometry(), snowPos = new Float32Array(SNOW_N * 3), snowVel = new Float32Array(SNOW_N);
for (let i = 0; i < SNOW_N; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 26; snowPos[i * 3 + 1] = Math.random() * 12; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 26; snowVel[i] = 0.8 + Math.random() * 1.4; }
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const flake = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#ffffffaa'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.06, map: flake, transparent: true, opacity: 0.85, depthWrite: false, color: 0xdfe8ef }));
snow.frustumCulled = false; snow.visible = false; scene.add(snow);
const snowOrigin = new THREE.Vector3();

// ------------------------------------------------------------------ helicopter (procedural)
function makeHeli() {
  const g = new THREE.Group(), red = Mat({ color: 0xb3241a, roughness: 0.5, metalness: 0.3 }), white = Mat({ color: 0xd9dcdc, roughness: 0.5, metalness: 0.3 }), dark = mats.itemDark, glass = Mat({ color: 0x0d1418, roughness: 0.05, metalness: 0.8 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o; };
  add(new THREE.SphereGeometry(1, 20, 14), red, 0, 1.7, 0, 0, 0, 0, 1.25, 1.05, 2.3);
  add(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), glass, 0, 1.85, -1.3, -1.25, 0, 0, 1.05, 0.95, 1.1);
  add(new THREE.BoxGeometry(2.3, 0.15, 2.6), white, 0, 1.0, 0.2);
  add(new THREE.CylinderGeometry(0.22, 0.38, 5.2, 10), red, 0, 2.05, 4.3, Math.PI / 2 - 0.06);
  add(new THREE.BoxGeometry(0.12, 1.4, 0.9), white, 0, 2.7, 6.7, 0.3);
  add(new THREE.BoxGeometry(1.6, 0.08, 0.5), white, 0, 2.2, 6.2);
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), dark, s * 1.05, 0.12, 0, Math.PI / 2); for (const z of [-0.8, 0.9]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6), dark, s * 0.95, 0.5, z, 0, 0, s * 0.3); }
  add(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8), dark, 0, 3.0, 0);
  const rotor = new THREE.Group(); rotor.position.set(0, 3.25, 0); g.add(rotor);
  const blurMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 5.4), dark); b.position.z = 0; b.rotation.y = k * Math.PI / 4 * 2; const arm = new THREE.Group(); arm.add(b); b.position.z = 2.7; arm.rotation.y = k * Math.PI / 2; rotor.add(arm); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.5, 32), blurMat); disc.rotation.x = -Math.PI / 2; rotor.add(disc);
  const tail = new THREE.Group(); tail.position.set(0.18, 2.75, 6.75); g.add(tail);
  for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.3, 0.12), dark); b.rotation.x = k * Math.PI / 2; tail.add(b); }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2200 })); beacon.position.set(0, 0.6, 0.4); g.add(beacon);
  const sl = new THREE.SpotLight(0xe6eeff, 0, 40, 0.42, 0.6, 1.2); sl.position.set(0, 0.7, -1.9); sl.target.position.set(0, -10, -6); g.add(sl, sl.target);
  const pl = new THREE.PointLight(0xffe6c8, 0, 14, 2); pl.position.set(0, 1.5, -1.2); g.add(pl);
  g.visible = false; g.rotation.y = Math.PI * 0.75;
  return { g, rotor, tail, beacon, sl, pl, y: 40, state: 'off' };
}

// ------------------------------------------------------------------ game state
let G = null, P = null, world = null, mon = null, phantom = null, heli = null, M0 = null;
let mode = 'load'; // load | menu | play | end
let ui = null; // null | 'pause' | 'inv' | 'note' | 'dlg'
let yaw = 0, pitch = 0, choice = null, wasHidden = null, deadT = 0, bob = 0, shake = 0, kick = 0, hurtT = 0, flickT = 0;
let mStepD = 0, flickBroken = 1, flickAll = 1, locLabel = '', locT = 0, locShownT = 0, objSig = '', timed = [], outdoorK = 0, nearOutT = 0, nearOut = false, monLitPrev = 0, monScream = false, endShown = false, introT = 0;
const sound = new Sound(); sound.vol = prefs.vol;
const keys = {}, edge = {};
const flashDir = new THREE.Vector3(0, 0, -1), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const glints = [];

// ------------------------------------------------------------------ boot
async function boot() {
  progress();
  const monP = loadMonster('models/Soldier.glb', e => { if (e.total) { glbP = e.loaded / e.total; progress(); } }).then(() => { glbP = 1; progress(); });
  const texP = new Promise((res, rej) => { manager.onLoad = res; manager.onError = u => rej(new Error('Could not load ' + u)); });
  M0 = S.createGame({ seed: 1 }).M;
  world = buildWorld(M0, mats, {});
  scene.add(world.root);
  pool = new LightPool(scene, QUAL().pool, null);
  // item glints: a tiny additive sparkle so items catch the beam
  const gl = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.15, '#fffbe8cc'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.fillStyle = '#ffffff70'; x.fillRect(30, 0, 4, 64); x.fillRect(0, 30, 64, 4); return new THREE.CanvasTexture(c); })();
  for (const [id, o] of world.items) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gl, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); s.scale.setScalar(0.22); s.position.copy(o.position).y += 0.1; scene.add(s); glints.push({ id, s, ph: Math.random() * 6 }); }
  heli = makeHeli(); scene.add(heli.g);
  await Promise.all([texP, monP]);
  mon = makeMonster(); phantom = makeMonster(); scene.add(mon.root, phantom.root); mon.root.visible = phantom.root.visible = false;
  // compile shaders up front so the first flashlight sweep does not hitch
  camera.position.set((M0.start.x + 0.5) * CELL, 1.6, M0.start.z * CELL); renderer.compile(scene, camera);
  $('load').classList.add('hide'); toMenu();
}

// ------------------------------------------------------------------ menu
let snowAnim = 0;
function menuSnow() {
  const c = $('snowbg'), x = c.getContext('2d'), fl = [];
  const size = () => { c.width = innerWidth; c.height = innerHeight; }; size(); addEventListener('resize', size);
  for (let i = 0; i < 160; i++) fl.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 });
  const tick = () => {
    if (mode !== 'menu') { snowAnim = 0; return; } snowAnim = requestAnimationFrame(tick);
    const w = c.width, h = c.height; const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#05080c'); g.addColorStop(1, '#0d141b'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (const f of fl) { f.y += 0.0012 * f.z * 3; f.x += 0.0025 * f.z * 2 + Math.sin(f.y * 9 + f.z * 10) * 0.0006; if (f.y > 1) { f.y = -0.02; f.x = Math.random(); } if (f.x > 1) f.x -= 1; x.fillStyle = `rgba(220,230,238,${0.15 + f.z * 0.5})`; x.fillRect(f.x * w, f.y * h, 1 + f.z * 2, 1 + f.z * 2); }
  };
  tick();
}
const DIFF_NOTE = { easy: 'Three hits to kill. The creature is slower, hears less, and gives up sooner.', normal: 'Two hits. It hunts by sound and by sight - your flashlight makes you easier to spot.', hard: 'One hit. It is fast, it listens closely, and the batteries drain quickly.' };
function toMenu() {
  mode = 'menu'; ui = null; sound.stopAll(); for (const id of ['pause', 'inv', 'note', 'dlg', 'end']) $(id).classList.add('hide');
  $('end').classList.remove('on'); $('hud').classList.add('hide'); $('slats').classList.remove('on'); $('hurt').style.opacity = 0;
  $('menu').classList.remove('hide'); $('fade').style.opacity = 0; if (document.pointerLockElement) document.exitPointerLock();
  for (const b of $('diffRow').children) b.classList.toggle('sel', b.dataset.d === prefs.diff); $('diffNote').textContent = DIFF_NOTE[prefs.diff];
  if (!snowAnim) menuSnow();
}
for (const b of $('diffRow').children) b.onclick = () => { prefs.diff = b.dataset.d; savePrefs(); for (const c of $('diffRow').children) c.classList.toggle('sel', c === b); $('diffNote').textContent = DIFF_NOTE[prefs.diff]; };
$('bStart').onclick = () => { sound.init(); newGame(); lockPointer(); };

// ------------------------------------------------------------------ new game / restart
function newGame() {
  G = S.createGame({ difficulty: prefs.diff, seed: (Math.random() * 1e9) | 0 }); P = G.players[0]; pool.G = G;
  yaw = P.yaw; pitch = 0; choice = null; wasHidden = null; deadT = 0; shake = kick = hurtT = flickT = 0; endShown = false; timed = []; objSig = ''; locLabel = ''; locShownT = 0; mStepD = 0;
  for (const k in keys) keys[k] = false; for (const k in edge) delete edge[k];
  heli.state = 'off'; heli.g.visible = false; heli.y = 40; heli.sl.intensity = 0; heli.pl.intensity = 0;
  for (const o of world.doors) { o.swing = 1; o.leaf.rotation.set(0, 0, 0); o.leaf.position.set(0, 0, 0); o.holder.rotation.set(0, 0, 0); if (o.pivot.userData.leds) for (const l of o.pivot.userData.leds) l.material = mats.ledRed; }
  sound.stopAll(); $('subs').textContent = '';
  mode = 'play'; ui = null; for (const id of ['menu', 'pause', 'inv', 'note', 'dlg', 'end']) $(id).classList.add('hide'); $('end').classList.remove('on');
  $('hud').classList.remove('hide'); $('timer').classList.add('hide'); $('mBat').style.opacity = 0; $('mSta').style.opacity = 0;
  // intro card
  introT = 4.2; $('fade').style.transition = 'none'; $('fade').style.opacity = 1; $('fade').style.background = '#000';
  const card = document.createElement('div'); card.id = 'intro'; card.style.cssText = 'position:fixed;inset:0;z-index:21;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--mono);letter-spacing:.4em;color:#c5d0d6;font-size:12px;pointer-events:none;transition:opacity 1.2s;text-align:center;line-height:2.4';
  card.innerHTML = '<div style="font-size:15px;letter-spacing:.5em">HALVARD STATION</div><div>DEEP FIELD 4 &middot; 3,140 M ABOVE THE LAKE</div><div style="color:#7d8a90">ELEVEN DAYS SINCE LAST CONTACT</div>';
  document.getElementById('intro')?.remove(); document.body.appendChild(card);
  setTimeout(() => { card.style.opacity = 0; $('fade').style.transition = 'opacity 2.2s'; $('fade').style.opacity = 0; }, 2600);
  setTimeout(() => card.remove(), 4200);
  $('hint').textContent = TOUCH ? '' : 'Click to look around'; $('hint').style.opacity = 1;
}

// ------------------------------------------------------------------ input
const canvasLocked = () => document.pointerLockElement === canvas;
function lockPointer() { if (TOUCH) return; try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { canvas.requestPointerLock(); } catch (e) { } }); } catch (e) { try { canvas.requestPointerLock(); } catch (e2) { } } }
function unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }
document.addEventListener('pointerlockchange', () => {
  if (canvasLocked()) { $('hint').style.opacity = 0; return; }
  if (mode === 'play' && !TOUCH) { $('hint').textContent = 'Click to look around'; $('hint').style.opacity = 1; }
  if (mode === 'play' && !ui && !G.ending) openPause();
});
canvas.addEventListener('click', () => { if (mode === 'play' && !ui && !canvasLocked()) { sound.init(); lockPointer(); } });
addEventListener('mousedown', e => { if (e.button === 0 && mode === 'play' && !ui && canvasLocked()) edge.interact = true; });
addEventListener('mousemove', e => {
  if (!canvasLocked() || mode !== 'play' || ui) return;
  const k = 0.0021 * prefs.sens; yaw -= e.movementX * k; pitch -= e.movementY * k * (prefs.invert ? -1 : 1); pitch = clamp(pitch, -1.4, 1.4);
});
addEventListener('keydown', e => {
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  if (e.repeat) return; keys[e.code] = true;
  if (mode !== 'play') return;
  if (ui === 'note') { if (['KeyE', 'Escape', 'Tab', 'Space', 'Enter'].includes(e.code)) closeNote(); return; }
  if (ui === 'inv') { if (['Tab', 'KeyI', 'Escape'].includes(e.code)) closeInv(); return; }
  if (ui === 'dlg') { if (e.code === 'Digit1') pick(0); if (e.code === 'Digit2' || e.code === 'Escape') pick(1); return; }
  if (ui === 'pause') { if ((e.code === 'Escape' || e.code === 'KeyP') && performance.now() - pauseAt > 400) resume(); return; }
  if ((e.code === 'Escape' && (TOUCH || !canvasLocked())) || e.code === 'KeyP') { openPause(); return; }
  if (e.code === 'KeyE') edge.interact = true;
  if (e.code === 'KeyF') edge.flash = true;
  if (e.code === 'KeyR') edge.battery = true;
  if (e.code === 'KeyC' || e.code === 'ControlLeft') edge.crouch = true;
  if (e.code === 'Tab' || e.code === 'KeyI') openInv();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

initTouch({
  active: () => mode === 'play' && !ui && !(G && G.ending),
  look: (dy, dp) => { yaw -= dy * prefs.sens; pitch = clamp(pitch - dp * prefs.sens * (prefs.invert ? -1 : 1), -1.4, 1.4); },
  buttons: () => {
    const b = [{ label: 'Use', key: 'KeyE', big: true }, { label: 'Light', key: 'KeyF' }, { label: 'Run', key: 'ShiftLeft', toggle: true }, { label: 'Crouch', key: 'KeyC' }, { label: 'Bag', key: 'Tab' }];
    if (P && P.inv.batteries > 0) b.push({ label: 'Battery', key: 'KeyR' });
    return b;
  },
  pause: () => openPause(),
  css: '#tc-btns{max-width:240px}',
});

// ------------------------------------------------------------------ overlays
let pauseAt = 0;
function openPause() { if (mode !== 'play' || G.ending || ui) return; pauseAt = performance.now(); ui = 'pause'; $('pause').classList.remove('hide'); sound.suspend(true); syncPauseUI(); }
function resume() { ui = null; $('pause').classList.add('hide'); sound.suspend(false); lockPointer(); }
function syncPauseUI() { $('sens').value = prefs.sens; $('vol').value = prefs.vol; $('qualTxt').textContent = (prefs.q === 'low' ? 'Low' : 'High') + (prefs.q !== (LITE ? 'low' : 'high') ? ' (materials after reload)' : ''); $('invTxt').textContent = prefs.invert ? 'On' : 'Off'; }
$('bResume').onclick = resume;
$('sens').oninput = e => { prefs.sens = +e.target.value; savePrefs(); };
$('vol').oninput = e => { prefs.vol = +e.target.value; sound.setVolume(prefs.vol); savePrefs(); };
$('bQual').onclick = () => { prefs.q = prefs.q === 'low' ? 'high' : 'low'; savePrefs(); resScale = 1; applySize(); setShadowRes(); syncPauseUI(); };
$('bInvert').onclick = () => { prefs.invert = !prefs.invert; savePrefs(); syncPauseUI(); };
$('bRestart').onclick = () => { sound.suspend(false); newGame(); lockPointer(); };
$('bQuit').onclick = () => { sound.suspend(false); toMenu(); };
$('bAgain').onclick = () => { newGame(); lockPointer(); };
$('bMenu').onclick = () => toMenu();
function setShadowRes() { const s = QUAL().shadow; if (flash.shadow.mapSize.x !== s) { flash.shadow.mapSize.set(s, s); if (flash.shadow.map) { flash.shadow.map.dispose(); flash.shadow.map = null; } } }
setShadowRes();

const ICONS = {
  flashlight: '<path d="M6 20h18l8-6v20l-8-6H6z"/><path d="M36 17l5-3M37 24h5M36 31l5 3"/>',
  battery: '<rect x="8" y="16" width="30" height="16" rx="2"/><path d="M38 21h4v6h-4M14 24h8M18 20v8"/>',
  fuse: '<rect x="14" y="17" width="20" height="14" rx="3"/><path d="M8 20h6v8H8zM34 20h6v8h-6z"/><path d="M18 24h12"/>',
  keycard: '<rect x="8" y="12" width="32" height="22" rx="2"/><path d="M8 18h32M13 27h10"/>',
  fuel: '<path d="M14 14h14l8 8v16H14z"/><path d="M28 14v-4h6v6M18 22l12 12M30 22L18 34"/>',
  radiopart: '<rect x="8" y="18" width="32" height="16" rx="1"/><path d="M14 18V10M26 26h8M14 26h6"/><circle cx="14" cy="9" r="1.5"/>',
};
function slot(icon, name, n, has) { return `<div class="slot${has ? '' : ' empty'}"><svg viewBox="0 0 48 48">${ICONS[icon]}</svg><div>${name}</div><div class="n">${n || '&nbsp;'}</div></div>`; }
function openInv() {
  if (P.dead || P.dialog) return; ui = 'inv'; unlockPointer();
  const I = P.inv, fz = I.fuses;
  $('slots').innerHTML = slot('flashlight', 'Flashlight', I.flashlight ? Math.round(P.battery * 100) + '% charge' : '', I.flashlight) + slot('battery', 'Batteries', I.batteries ? 'x' + I.batteries : '', I.batteries > 0) +
    slot('fuse', 'Fuses', fz ? 'x' + fz : G.fusesIn ? G.fusesIn + '/3 installed' : '', fz > 0) + slot('keycard', 'Keycard', I.keycard ? 'Security' : '', I.keycard) +
    slot('fuel', 'Fuel can', I.fuel ? 'full' : G.fuelIn ? 'poured' : '', I.fuel) + slot('radiopart', 'Transceiver', I.radiopart ? 'radio module' : G.radioFixed ? 'installed' : '', I.radiopart);
  $('logCount').textContent = `${I.notes.length}/${NOTES.length}`;
  $('logs').innerHTML = I.notes.length ? '' : '<div style="font-size:12px;color:var(--dim)">None found yet.</div>';
  for (const n of [...I.notes].sort((a, b) => a - b)) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = NOTES[n].title; b.onclick = () => { $('inv').classList.add('hide'); openNote(n); }; $('logs').appendChild(b); }
  $('inv').classList.remove('hide');
}
function closeInv() { ui = null; $('inv').classList.add('hide'); lockPointer(); }
$('invClose').onclick = closeInv; $('inv').onclick = e => { if (e.target.id === 'inv') closeInv(); };
function openNote(n) {
  const N = NOTES[n]; if (!N) return; ui = 'note'; unlockPointer();
  $('paper').className = 'paper ' + (N.hand || 'neat'); $('noteT').textContent = N.title; $('noteB').textContent = N.body; $('paper').scrollTop = 0;
  $('note').classList.remove('hide'); sound.rustle();
}
function closeNote() { ui = null; $('note').classList.add('hide'); P.reading = null; lockPointer(); sound.rustle(); }
$('note').onclick = () => closeNote();
function openDialog(id) {
  const D = S.dialogInfo(id); if (!D) return; ui = 'dlg'; unlockPointer();
  $('dlgT').textContent = D.title; $('dlgP').textContent = D.text; $('dlgO').innerHTML = '';
  D.options.forEach((o, i) => { const b = document.createElement('button'); b.className = 'btn'; b.innerHTML = `${o}<small>${i + 1}</small>`; b.onclick = () => pick(i); $('dlgO').appendChild(b); });
  $('dlg').classList.remove('hide');
}
function pick(i) { choice = i; ui = null; $('dlg').classList.add('hide'); lockPointer(); }

// ------------------------------------------------------------------ HUD
function sub(text, dur = 4, cls = '') {
  const box = $('subs'), d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls; box.appendChild(d);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 900); }, dur * 1000);
}
function hud(dt) {
  // objective
  const L = S.objective(G, P), sig = L.join('|').replace(/\d+:\d\d/g, '');
  if (sig !== objSig) { $('obj').classList.remove('flash'); void $('obj').offsetWidth; if (objSig) $('obj').classList.add('flash'); objSig = sig; }
  $('obj').innerHTML = L.map((l, i) => i === 0 ? `<b>${esc(l.replace(/\s+\d+:\d\d$/, ''))}</b>` : `<div class="${l.startsWith('✓') ? 'done' : ''}">${esc(l.replace(/^[✓·]\s*/, l.startsWith('✓') ? '— ' : '· '))}</div>`).join('');
  // timer
  const tm = $('timer');
  if (G.overload && !G.ending) { tm.classList.remove('hide'); tm.classList.add('red'); tm.innerHTML = `${S.fmt(G.overload.t)}<small>OVERLOAD</small>`; }
  else if (G.phase === 'holdout') { tm.classList.remove('hide', 'red'); tm.innerHTML = `${S.fmt(G.holdT)}<small>RESCUE ETA</small>`; }
  else if (G.phase === 'evac') { tm.classList.remove('hide', 'red'); tm.innerHTML = `${S.fmt(G.heliT)}<small>HELICOPTER</small>`; }
  else tm.classList.add('hide');
  // prompt
  const f = P.focus, pr = $('prompt');
  if (f && f.label && !P.dead && !ui) { pr.classList.add('on'); pr.classList.toggle('no', !f.ok); pr.querySelector('.t').textContent = f.label; pr.querySelector('.k').textContent = TOUCH ? 'USE' : 'E'; }
  else pr.classList.remove('on');
  $('cross').classList.toggle('f', !!(f && f.ok));
  // meters
  const bat = $('mBat'); bat.style.opacity = P.inv.flashlight ? (P.flashOn || P.battery < 0.3 ? 0.9 : 0.4) : 0; bat.querySelector('i').style.width = (P.battery * 100).toFixed(1) + '%'; bat.classList.toggle('low', P.battery < 0.15);
  const st = $('mSta'); st.style.opacity = P.stamina < 0.98 ? 0.9 : 0; st.querySelector('i').style.width = (P.stamina * 100).toFixed(1) + '%'; st.querySelector('i').style.background = P.exhausted ? 'var(--warn)' : '';
  // location
  locT -= dt; const lab = roomLabelAt(G.M, P.x, P.z);
  if (lab && lab !== locLabel) { locLabel = lab; locShownT = 0.7; }
  if (locShownT > 0) { locShownT -= dt; if (locShownT <= 0) { $('loc').textContent = locLabel; $('loc').classList.add('on'); locT = 3; } }
  if (locT <= 0) $('loc').classList.remove('on');
  // hurt
  const hpFrac = 1 - P.hp / G.diff.hp; hurtT = Math.max(0, hurtT - dt);
  $('hurt').style.opacity = Math.min(1, hpFrac * 0.55 + hurtT * 0.9 + (P.dead ? 0.8 : 0));
  $('slats').classList.toggle('on', P.hidden !== null);
}
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// ------------------------------------------------------------------ events from the sim
function handleEvents() {
  const ev = G.events; if (!ev.length) return; G.events = [];
  const ctx = { floor: (x, z) => floorAt(G.M, x, z), los: (x, z) => S.los(G, camera.position.x, camera.position.z, x, z, false) };
  for (const e of ev) {
    switch (e.t) {
      case 'msg': sub(e.text, e.dur); break;
      case 'snd': sound.event(e, ctx); if (['roar', 'shriek', 'lunge'].includes(e.name)) monScream = true; if (e.name === 'click' && P.inv.flashlight) $('hint').style.opacity = 0; break;
      case 'step': if (e.pid === P.id) sound.step(e.surf, e.run, e.crouch, null); break;
      case 'take': break;
      case 'note': if (e.pid === P.id) openNote(e.note); break;
      case 'dialog': if (e.pid === P.id) { if (e.id) openDialog(e.id); else if (ui === 'dlg') { ui = null; $('dlg').classList.add('hide'); } } break;
      case 'power': flickT = 1.2; break;
      case 'radio': for (const [t, line] of RADIO_LINES) timed.push({ at: G.t + t + 0.8, fn: () => sub(line, 5, 'radio') }); timed.push({ at: G.t + 20, fn: () => sub(`Hold out. The helicopter is ${S.fmt(G.diff.holdout)} away. It knows where you are now.`, 6) }); break;
      case 'heli': heli.state = 'descend'; heli.y = 38; heli.g.visible = true; break;
      case 'overload': break;
      case 'hit': if (e.pid === P.id) { hurtT = 1; shake = 0.6; sound.hit(); } break;
      case 'death': if (e.pid === P.id) { deadT = 0.001; sound.vocal([e.x || P.x, 1.6, e.z || P.z], { vol: 1, dur: 1.6, f0: 120, f1: 70, form: [700, 1800], peak: 0.7, att: 0.02 }); } break;
      case 'end': onEnd(e.ending); break;
      case 'scare': scare(e); break;
      case 'doorHit': { const o = world.doors.find(o => o.d.id === e.door); if (o) o.shake = 0.35; break; }
      case 'doorBreak': { const o = world.doors.find(o => o.d.id === e.door); if (o) o.shake = 0.6; if (camera.position.distanceTo(o.pivot.position) < 10) shake = Math.max(shake, 0.3); break; }
      case 'lit': break;
    }
  }
}
function scare(e) {
  const pos = e.x !== undefined ? [e.x, floorAt(G.M, e.x, e.z) + 1.4, e.z] : null;
  sound.scare(e.kind, pos);
  if (e.kind === 'flicker') flickT = 1.6;
  if (e.kind === 'jump') { shake = 0.35; kick = 1; }
  if (e.kind === 'spotted') kick = 0.6;
}
function onEnd(kind) {
  sound.stopLoop('alarm'); sound.stopLoop('gen', 2);
  const f = $('fade');
  if (kind === 'destroy' || kind === 'sacrifice' || kind === 'consumed') { f.style.transition = 'none'; f.style.background = '#fff'; f.style.opacity = 1; sound.thud(null, { vol: 2.2, f: 200, dec: 3 }); setTimeout(() => { f.style.transition = 'opacity 2.5s, background 2.5s'; f.style.background = '#000'; }, 120); }
  else { f.style.transition = kind === 'dead' ? 'opacity 2.5s 1.2s' : 'opacity 2.5s'; f.style.background = '#000'; f.style.opacity = 1; }
  if (kind === 'escape' || kind === 'destroy') heli.state = 'leave';
  if (kind === 'stranded') heli.state = 'leave';
  unlockPointer();
}
function showEnd() {
  endShown = true; const E = ENDINGS[G.ending] || { title: 'THE END', text: '' };
  $('endT').textContent = E.title; $('endP').textContent = E.text;
  $('endS').innerHTML = `${S.fmt(G.t)} survived &middot; ${P.inv.notes.length}/${NOTES.length} logs &middot; ${G.diff.label}` + (G.stats.stalls ? ` &middot; held it off ${G.stats.stalls}x` : '');
  $('hud').classList.add('hide'); $('slats').classList.remove('on'); $('hurt').style.opacity = 0;
  $('end').classList.remove('hide'); requestAnimationFrame(() => $('end').classList.add('on'));
  sound.stopAll(); mode = 'end';
}

// ------------------------------------------------------------------ per-frame world visuals
const FACE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
function updateWorld(dt, power) {
  // doors
  for (const o of world.doors) {
    const d = G.doors[o.d.id], t = d.t, e = t * t * (3 - 2 * t);
    if (o.big) o.leaf.position.y = e * (o.top - 0.3);
    else {
      if (t > 0 && o.last === 0) { // choose the swing direction away from whoever opened it
        const who = Math.hypot(P.x - o.pivot.position.x, P.z - o.pivot.position.z) < 3.5 ? P : G.monster;
        tmpV.set(who.x, 0, who.z); o.pivot.worldToLocal(tmpV); o.swing = tmpV.z < 0 ? -1 : 1;
      }
      o.holder.rotation.y = o.swing * e * 1.62;
      if (d.broken) { o.leaf.rotation.x += ((-o.swing) * 1.48 - o.leaf.rotation.x) * Math.min(1, dt * 9); o.holder.rotation.y = o.swing * 0.25; o.leaf.position.y = 0.04; }
    }
    o.last = t;
    if (o.shake > 0) { o.shake -= dt; o.leaf.position.z = Math.sin(o.shake * 90) * 0.03 * Math.min(1, o.shake * 4); } else if (o.leaf.position.z) o.leaf.position.z = 0;
    if (o.pivot.userData.leds && d.lock !== 'key' && o.pivot.userData.leds[0].material !== mats.ledGreen) for (const l of o.pivot.userData.leds) l.material = mats.ledGreen;
  }
  // items + glints
  const fdx = flashDir.x, fdy = flashDir.y, fdz = flashDir.z, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, tt = performance.now() / 1000;
  for (const g of glints) {
    const it = G.items[g.id], o = world.items.get(g.id); o.visible = !it.taken; g.s.visible = !it.taken; if (it.taken) continue;
    const dx = g.s.position.x - cx, dy = g.s.position.y - cy, dz = g.s.position.z - cz, d = Math.hypot(dx, dy, dz) || 1;
    let a = 0;
    if (d < 14) {
      const inBeam = P.flashOn && (dx * fdx + dy * fdy + dz * fdz) / d > 0.93;
      if (inBeam) a = 0.35 + 0.35 * Math.max(0, Math.sin(tt * 2.3 + g.ph));
      else if (d < 4 && !P.inv.flashlight) a = 0.25 + 0.2 * Math.sin(tt * 1.7 + g.ph);
      if (P.focus && P.focus.kind === 'item' && P.focus.id === g.id) a = 0.85;
      if (a > 0 && d > 2 && !S.los(G, cx, cz, g.s.position.x, g.s.position.z, false)) a = 0;
    }
    g.s.material.opacity += (a - g.s.material.opacity) * Math.min(1, dt * 8); g.s.scale.setScalar(0.12 + 0.1 * g.s.material.opacity + d * 0.008);
  }
  // lamp materials
  flickBroken = Math.random() < (flickBroken > 0.5 ? 0.04 : 0.15) ? (flickBroken > 0.5 ? 0.05 : 1) : flickBroken;
  flickT = Math.max(0, flickT - dt); flickAll = flickT > 0 ? (Math.random() < 0.45 ? 0.1 : 1) : 1;
  const pw = power ? 1 : 0;
  BM.lampOn.emissiveIntensity = 2.2 * pw * flickAll; BM.lampBroken.emissiveIntensity = 2.2 * pw * flickBroken * flickAll; BM.lampOut.emissiveIntensity = 3 * pw;
  BM.lampEm.emissiveIntensity = power ? 0.7 : 1.4 + Math.sin(tt * 2.2) * 0.15;
  pool.update(world, camera, power, dt, { all: flickAll, broken: flickBroken });
}

function updateMonster(dt) {
  const m = G.monster, show = G.active && m.visible && m.state !== 'vent' && !(m.state === 'dormant');
  mon.root.visible = show;
  if (show) {
    mon.root.position.set(m.x, m.y, m.z); mon.root.rotation.y = m.yaw;
    const litNow = m.lit > monLitPrev + 1e-5; monLitPrev = m.lit;
    const d = Math.hypot(m.x - camera.position.x, m.z - camera.position.z);
    if (d < 40) mon.update(dt, { anim: m.anim, speed: m.speed, lit: litNow, scream: monScream, crouch: m.state === 'checkLocker' || m.state === 'search' && m.speed < 0.1 });
    // eyeshine: the eyes catch the beam
    const beam = P.flashOn ? (() => { tmpV.set(m.x - camera.position.x, m.y + 1.9 - camera.position.y, m.z - camera.position.z); const l = tmpV.length(); return tmpV.dot(flashDir) / l; })() : 0;
    mon.mats.eye.emissiveIntensity = beam > 0.9 ? 4 : 0.25;
    // heavy footsteps
    mStepD += m.speed * dt; const stride = m.anim === 'run' ? 2.4 : 1.5;
    if (mStepD > stride) { mStepD = 0; if (d < 30) sound.mstep([m.x, m.y + 0.2, m.z], m.anim === 'run', !S.los(G, camera.position.x, camera.position.z, m.x, m.z, false)); }
  }
  monScream = false;
  // phantom glimpses (scripted, pre-wake)
  const ph = G.phantom; phantom.root.visible = !!ph;
  if (ph) {
    if (ph.lunge) { const dx = P.x - ph.x, dz = P.z - ph.z, dd = Math.hypot(dx, dz); if (dd > 1.2) { ph.x += dx / dd * 7 * dt; ph.z += dz / dd * 7 * dt; } ph.yaw = Math.atan2(-dx, -dz); }
    phantom.root.position.set(ph.x, floorAt(G.M, ph.x, ph.z), ph.z); phantom.root.rotation.y = ph.yaw;
    phantom.update(dt, { anim: ph.lunge ? 'run' : 'idle', speed: ph.lunge ? 6 : 0, scream: ph.lunge && ph.t > 0.8 });
  }
}

function updateHeli(dt, tt) {
  if (heli.state === 'off') return;
  const hx = (G.M.helipad.x + 0.5) * CELL, hz = (G.M.helipad.z + 0.5) * CELL, f = floorAt(G.M, hx, hz);
  if (heli.state === 'descend') { heli.y = Math.max(0, heli.y - dt * Math.max(1.2, heli.y * 0.35)); if (heli.y === 0) heli.state = 'landed'; }
  if (heli.state === 'leave') heli.y += dt * (2 + heli.y * 0.3);
  heli.g.position.set(hx, f + heli.y, hz); heli.rotor.rotation.y += dt * 28; heli.tail.rotation.x += dt * 40;
  heli.beacon.visible = Math.sin(tt * 7) > 0.6; heli.sl.intensity = 260; heli.pl.intensity = heli.y < 2 ? 7 : 0;
  if (heli.y > 80) { heli.state = 'off'; heli.g.visible = false; heli.sl.intensity = 0; }
}

// ------------------------------------------------------------------ camera / flashlight
const camDir = new THREE.Vector3();
function updateCamera(dt, tt) {
  let x = P.x, z = P.z, y = P.y + (P.crouch ? S.PLAYER.crouchEye : S.PLAYER.eye);
  camera.userData.eye = camera.userData.eye === undefined ? y : camera.userData.eye + (y - camera.userData.eye) * Math.min(1, dt * 10);
  y = camera.userData.eye;
  if (P.hidden !== null) { const p = G.M.props[P.hidden], f = FACE[p.face] || [0, 1]; x = (p.x + 0.5 + f[0] * 0.15) * CELL; z = (p.z + 0.5 + f[1] * 0.15) * CELL; y = P.y + 1.6; }
  // head bob from actual speed
  const sp = P.hidden === null ? P.speed : 0; bob += dt * sp * (P.sprinting ? 2.3 : 2.6);
  const bobA = Math.min(1, sp / 3) * (P.sprinting ? 0.055 : 0.032);
  let roll = Math.sin(bob) * bobA * 0.35;
  y += Math.abs(Math.cos(bob)) * bobA - bobA * 0.5;
  // death: fall to the floor, rolled, looking up at it
  if (P.dead) { deadT += dt; const k = Math.min(1, deadT / 0.9); y = P.y + (y - P.y) * (1 - k) + 0.25 * k; roll += k * 1.1; }
  shake = Math.max(0, shake - dt); kick = Math.max(0, kick - dt * 1.5);
  const sh = shake * shake * 0.25;
  camera.position.set(x + (Math.random() - 0.5) * sh, y + (Math.random() - 0.5) * sh, z + (Math.random() - 0.5) * sh);
  const p = P.dead ? Math.min(0.9, pitch + deadT * 0.8) : pitch;
  camera.rotation.set(0, 0, 0); camera.rotation.order = 'YXZ'; camera.rotation.y = yaw; camera.rotation.x = p + Math.sin(bob * 0.5) * bobA * 0.1; camera.rotation.z = roll;
  const fov = (TOUCH ? 75 : 70) + (P.sprinting ? 4 : 0) - kick * 6; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  // flashlight: held low and right, lags slightly behind the view
  camera.getWorldDirection(camDir);
  flashDir.lerp(camDir, 1 - Math.exp(-dt * (P.sprinting ? 9 : 14))).normalize();
  tmpV.set(0.2, -0.25, -0.1).applyQuaternion(camera.quaternion).add(camera.position);
  flash.position.copy(tmpV); flash.target.position.copy(tmpV).addScaledVector(flashDir, 10);
  const on = P.flashOn && P.hidden === null && !P.dead;
  let I = on ? 55 : 0;
  if (on && P.battery < 0.2) { I *= 0.35 + P.battery * 3; if (Math.random() < 0.06 * (1 - P.battery * 5)) I *= 0.15; } // a dying battery sputters
  if (on && G.monster.lit > 0 && G.active) I *= 0.85 + Math.random() * 0.3; // interference when it is in the beam
  flash.intensity += (I - flash.intensity) * Math.min(1, dt * 25);
  // fake bounce: a soft light where the beam lands
  if (on) { const hit = probe(flash.position, flashDir, 10); bounce.position.copy(flash.position).addScaledVector(flashDir, Math.max(0.3, hit - 0.4)); bounce.intensity = flash.intensity * 0.012 * clamp(3 / (hit + 1), 0.2, 1); } else bounce.intensity = 0;
}
function probe(o, d, max) { // march the grid to estimate how far the beam travels
  for (let s = 0.4; s < max; s += 0.4) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; const k = G.M.kindAt(Math.floor(x / CELL), Math.floor(z / CELL)); if (k === 0) return s; const f = floorAt(G.M, x, z); if (y < f + 0.02) return s; const zn = G.M.zone[G.M.idx(Math.floor(x / CELL), Math.floor(z / CELL))]; const cH = zn && ZONES[zn] && !ZONES[zn].outdoor ? ZONES[zn].ceil : 99; if (y > f + cH) return s; }
  return max;
}

// ------------------------------------------------------------------ environment (fog, ambience, snow)
function updateEnv(dt, power) {
  const out = P.zone === 'yard' && P.hidden === null;
  nearOutT -= dt; if (nearOutT <= 0) { nearOutT = 0.4; const ci = Math.floor(P.x / CELL), cj = Math.floor(P.z / CELL); nearOut = false; for (let j = cj - 3; j <= cj + 3 && !nearOut; j++) for (let i = ci - 3; i <= ci + 3; i++) if (i >= 0 && j >= 0 && i < W && j < H && G.M.zone[G.M.idx(i, j)] === 'yard') { nearOut = true; break; } }
  outdoorK += ((out ? 1 : 0) - outdoorK) * Math.min(1, dt * 1.5);
  const inC = power ? 0x020304 : 0x000000;
  fog.color.setHex(inC).lerp(tmpColor.setHex(0x1a232c), outdoorK); scene.background.copy(fog.color);
  fog.density = 0.045 * (1 - outdoorK) + 0.085 * outdoorK;
  hemi.intensity = (power ? 0.14 : 0.085) * (1 - outdoorK) + 0.55 * outdoorK;
  // snow follows the camera, drifting east with the wind
  snow.visible = out || nearOut;
  if (snow.visible) {
    const c = camera.position; snowOrigin.set(c.x, P.y, c.z);
    for (let i = 0; i < SNOW_N; i++) {
      let x = snowPos[i * 3] + dt * (3.5 + snowVel[i]), y = snowPos[i * 3 + 1] - dt * snowVel[i], z = snowPos[i * 3 + 2] + dt * Math.sin(i + y) * 0.6;
      if (y < 0) y += 12; if (x > 13) x -= 26; if (z > 13) z -= 26; if (z < -13) z += 26;
      snowPos[i * 3] = x; snowPos[i * 3 + 1] = y; snowPos[i * 3 + 2] = z;
    }
    snow.position.copy(snowOrigin).add(tmpV2.set(0, -1, 0)); snowGeo.attributes.position.needsUpdate = true;
    snow.material.opacity = 0.35 + 0.5 * outdoorK;
  }
  // ambience
  const m = G.monster; let danger = 0;
  if (G.active && !G.ending) {
    if (m.state === 'chase' || m.state === 'attack') danger = 1;
    else if (m.visible && m.near < 22) danger = (1 - m.near / 22) * (m.state === 'investigate' || m.state === 'search' || m.state === 'checkLocker' ? 0.85 : 0.6);
    if (P.hidden !== null && m.state === 'checkLocker') danger = 1;
  }
  const gen = G.M.props.find(p => p.type === 'generator');
  sound.update(dt, { outdoor: out, nearOut, power, danger, ended: !!G.ending, x: P.x, y: P.y, z: P.z, genPos: [(gen.x + gen.w / 2) * CELL, 1, (gen.z + gen.d / 2) * CELL],
    heli: heli.state !== 'off' && heli.y < 70, heliPos: [heli.g.position.x, heli.g.position.y + 2, heli.g.position.z], alarm: !!G.overload && !G.ending });
  $('vig').style.opacity = 0.75 + danger * 0.25;
  camera.getWorldDirection(camDir); sound.listener(camera.position.x, camera.position.y, camera.position.z, camDir.x, camDir.y, camDir.z);
}
const tmpColor = new THREE.Color();

// ------------------------------------------------------------------ main loop
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (mode === 'load' || mode === 'menu') return;
  const tt = now / 1000;
  if (mode === 'play' && ui !== 'pause' && ui !== 'note' && ui !== 'inv') {
    // input -> sim
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (P.hidden !== null && wasHidden === null) { const p = G.M.props[P.hidden], fc = FACE[p.face] || [0, 1]; yaw = Math.atan2(-fc[0], -fc[1]); pitch = 0; }
    if (P.hidden === null && wasHidden !== null) { yaw = P.yaw; pitch = 0; }
    if (P.hidden !== null) { const p = G.M.props[P.hidden], fc = FACE[p.face] || [0, 1], base = Math.atan2(-fc[0], -fc[1]); let d = yaw - base; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; yaw = base + clamp(d, -0.7, 0.7); pitch = clamp(pitch, -0.4, 0.4); }
    wasHidden = P.hidden;
    const input = { f: ui ? 0 : f, s: ui ? 0 : s, yaw, pitch, sprint: !!(keys.ShiftLeft || keys.ShiftRight), crouch: edge.crouch, interact: edge.interact, flash: edge.flash, battery: edge.battery, choice };
    for (const k in edge) delete edge[k]; choice = null;
    let rem = dt; while (rem > 1e-4) { const h = Math.min(rem, 1 / 30); S.step(G, { [P.id]: input }, h); rem -= h; input.crouch = input.interact = input.flash = input.battery = false; input.choice = null; }
    for (let i = timed.length - 1; i >= 0; i--) if (G.t >= timed[i].at) { timed[i].fn(); timed.splice(i, 1); }
    handleEvents();
    if (G.ending && !endShown && G.endT > (G.ending === 'dead' ? 4.2 : 3.2)) showEnd();
  }
  if (mode === 'end') return;
  const power = G.power && G.powerCut <= 0;
  updateCamera(dt, tt);
  updateWorld(dt, power);
  updateMonster(dt);
  updateHeli(dt, tt);
  updateEnv(dt, power);
  hud(dt);
  renderer.render(scene, camera);
  // adaptive resolution: keep phones responsive
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 2) { const fps = fpsN / fpsAcc; fpsT = fpsAcc = fpsN = 0; if (fps < 28 && resScale > 0.55) { resScale = Math.max(0.55, resScale - 0.12); applySize(); } else if (fps > 55 && resScale < 1) { resScale = Math.min(1, resScale + 0.06); applySize(); } }
}
requestAnimationFrame(frame);
boot().catch(err => { console.error(err); $('loadErr').classList.remove('hide'); $('loadErr').textContent = 'Something went wrong while loading: ' + (err && err.message || err) + '. Try reloading the page.'; });

// debug hooks for automated testing (harmless in normal play)
window.__cs = { get G() { return G; }, get P() { return P; }, get mode() { return mode; }, start: d => { prefs.diff = d || prefs.diff; sound.init(); newGame(); }, look: (y, p) => { yaw = y; pitch = p; }, renderer };
