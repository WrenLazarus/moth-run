import * as THREE from 'three';
const $ = id => document.getElementById(id), canvas = $('gl'), TS = 2.5, N = 24, G = N * 2 + 1, WH = 3.2;
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const show = id => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('on')); if (id) $(id).classList.add('on'); };
$('b-help').onclick = () => show('help'); $('h-back').onclick = () => show('menu'); $('b-cred').onclick = () => show('cred'); $('c-back').onclick = () => show('menu');
let renderer, scene, cam, S = null, models = null; const keys = {};
// ---- audio
const A = (() => { let c, m, ent; const ok = () => { if (!c) { c = new (window.AudioContext || window.webkitAudioContext)(); m = c.createGain(); m.gain.value = .6; m.connect(c.destination); [[60, .05], [120, .03], [180, .012], [7800, .004]].forEach(([f, v]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.type = f > 1000 ? 'square' : 'sawtooth'; g.gain.value = v; o.connect(g); g.connect(m); o.start(); }); const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 38; g.gain.value = 0; o.connect(g); g.connect(m); o.start(); ent = g; } if (c.state === 'suspended') c.resume(); };
  const tone = (f, f2, t, v, ty = 'sine') => { if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.setValueAtTime(f, c.currentTime); o.frequency.exponentialRampToValueAtTime(f2, c.currentTime + t); g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + t); o.connect(g); g.connect(m); o.start(); o.stop(c.currentTime + t); };
  return { start: ok, step() { tone(90, 50, .08, .1, 'triangle'); }, pick() { tone(600, 1200, .25, .18); }, scare() { tone(300, 40, 1.2, .5, 'sawtooth'); tone(2000, 100, .8, .2, 'square'); }, near(v) { if (ent) ent.gain.value = v * .25; }, click() { tone(3000, 800, .03, .08, 'square'); } }; })();
// ---- textures (ambientCG, CC0)
const tl = new THREE.TextureLoader(), tx = (f, rx, ry) => { const t = tl.load('tex/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
async function loadModels() { try { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), SU = await import('three/addons/utils/SkeletonUtils.js'); const g = await new Promise((res, rej) => { const to = setTimeout(() => rej(0), 20000); new GLTFLoader().load('models/Xbot.glb', x => { clearTimeout(to); res(x); }, undefined, rej); }); return { g, SU }; } catch (e) { console.warn(e); return null; } }
// ---- maze
function genMaze(seed) {
  const r = rng(seed), W = Array.from({ length: G }, () => new Uint8Array(G).fill(1)); const st = [[1, 1]]; W[1][1] = 0;
  while (st.length) { const [x, y] = st[st.length - 1], d = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => x + a > 0 && y + b > 0 && x + a < G - 1 && y + b < G - 1 && W[y + b][x + a]); if (!d.length) { st.pop(); continue; } const [a, b] = d[Math.floor(r() * d.length)]; W[y + b / 2][x + a / 2] = 0; W[y + b][x + a] = 0; st.push([x + a, y + b]); }
  for (let n = 0; n < G * 5; n++) { const x = 1 + Math.floor(r() * (G - 2)), y = 1 + Math.floor(r() * (G - 2)); if (W[y][x] && ((!W[y][x - 1] && !W[y][x + 1]) || (!W[y - 1][x] && !W[y + 1][x]))) W[y][x] = 0; } // loops
  for (let n = 0; n < 14; n++) { const x = 3 + Math.floor(r() * (G - 8)), y = 3 + Math.floor(r() * (G - 8)), w = 2 + Math.floor(r() * 4), h = 2 + Math.floor(r() * 4); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) W[j][i] = 0; } // rooms
  return { W, r };
}
const solid = (W, x, y) => x < 0 || y < 0 || x >= G || y >= G || W[y][x];
const ti = v => Math.floor(v / TS);
function bfs(W, sx, sy, tx2, ty) { const q = [[sx, sy]], prev = new Map([[sy * G + sx, -1]]); while (q.length) { const [x, y] = q.shift(); if (x === tx2 && y === ty) break; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, ny = y + b, k = ny * G + nx; if (!solid(W, nx, ny) && !prev.has(k)) { prev.set(k, y * G + x); q.push([nx, ny]); } } } let k = ty * G + tx2; if (!prev.has(k)) return null; let p = [k]; while (prev.get(k) !== -1) { k = prev.get(k); p.push(k); } return p.reverse().map(k => [k % G, Math.floor(k / G)]); }
function los(W, x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.8); for (let i = 1; i < n; i++) if (solid(W, ti(x0 + (x1 - x0) * i / n), ti(z0 + (z1 - z0) * i / n))) return false; return true; }
// ---- game
class Game {
  constructor(seed) {
    const { W, r } = genMaze(seed); this.W = W; this.r = r; const sc = this.scene = new THREE.Scene(); sc.background = new THREE.Color(0x2a2509); sc.fog = new THREE.FogExp2(0x3a330c, 0.055);
    sc.add(new THREE.AmbientLight(0xfff0a0, 0.55)); const open = []; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (!W[y][x]) open.push([x, y]); this.open = open;
    const wallsList = []; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (W[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !solid(W, x + a, y + b))) wallsList.push([x, y]);
    const wm = new THREE.InstancedMesh(new THREE.BoxGeometry(TS, WH, TS), new THREE.MeshLambertMaterial({ map: tx('Wallpaper001A_c.jpg', 1, 1) }), wallsList.length), d = new THREE.Object3D(); wallsList.forEach(([x, y], i) => { d.position.set((x + .5) * TS, WH / 2, (y + .5) * TS); d.updateMatrix(); wm.setMatrixAt(i, d.matrix); }); wm.frustumCulled = false; sc.add(wm);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(G * TS, G * TS), new THREE.MeshLambertMaterial({ map: tx('Carpet012_c.jpg', G * 1.2, G * 1.2), color: 0xd8c880 })); fl.rotation.x = -Math.PI / 2; fl.position.set(G * TS / 2, 0, G * TS / 2); sc.add(fl);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(G * TS, G * TS), new THREE.MeshLambertMaterial({ map: tx('OfficeCeiling005_c.jpg', G * 1.5, G * 1.5), color: 0xdcd090 })); ce.rotation.x = Math.PI / 2; ce.position.set(G * TS / 2, WH, G * TS / 2); sc.add(ce);
    this.panels = open.filter(([x, y]) => x % 3 === 1 && y % 3 === 1).map(([x, y]) => ({ x: (x + .5) * TS, z: (y + .5) * TS, ph: this.r() * 9 })); const pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshBasicMaterial({ color: 0xfffbd0 }), this.panels.length); this.panels.forEach((p, i) => { d.position.set(p.x, WH - .02, p.z); d.rotation.set(Math.PI / 2, 0, 0); d.updateMatrix(); pm.setMatrixAt(i, d.matrix); }); pm.frustumCulled = false; sc.add(pm);
    this.lights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xfff2a8, 14, 16, 1.6); sc.add(l); return l; });
    const sp = open.filter(([x, y]) => Math.hypot(x - 1, y - 1) < 4)[0] || open[0]; this.p = { x: (sp[0] + .5) * TS, z: (sp[1] + .5) * TS, yaw: 0, st: 100, san: 100, v: 0 }; this.pitch = 0;
    const far = [...open].sort((a, b) => Math.hypot(b[0] - sp[0], b[1] - sp[1]) - Math.hypot(a[0] - sp[0], a[1] - sp[1])); const ex = far[0]; this.exit = { x: (ex[0] + .5) * TS, z: (ex[1] + .5) * TS };
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, .15), new THREE.MeshBasicMaterial({ color: 0x35e87a })); door.position.set(this.exit.x, 1.2, this.exit.z); sc.add(door); const el = new THREE.PointLight(0x35e87a, 8, 10, 1.5); el.position.set(this.exit.x, 1.8, this.exit.z); sc.add(el); this.door = door;
    const pick = (n, col, geo) => { const a = []; for (let i = 0; i < n; i++) { const c = open[Math.floor(this.r() * open.length)]; const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: .6 })); m.position.set((c[0] + .5) * TS, 0.9, (c[1] + .5) * TS); sc.add(m); a.push(m); } return a; };
    this.cards = pick(3, 0xffd23a, new THREE.BoxGeometry(.3, .02, .2)); this.water = pick(6, 0x6ad0ff, new THREE.CylinderGeometry(.06, .07, .22, 8)); this.have = 0;
    this.ent = { x: 0, z: 0, state: 'patrol', path: null, pt: 0, lost: 0, tgt: null }; const e = far[Math.floor(far.length / 2)]; this.ent.x = (e[0] + .5) * TS; this.ent.z = (e[1] + .5) * TS;
    this.mon = new THREE.Group(); this.mixer = null; if (models) { const { g, SU } = models, inner = SU.clone(g.scene); inner.rotation.y = Math.PI; inner.scale.setScalar(1.55); const pale = new THREE.MeshLambertMaterial({ color: 0xcfc9b0, emissive: 0x181408 }); inner.traverse(o => { if (o.isMesh) { o.material = pale; o.frustumCulled = false; } }); this.mon.add(inner); this.mixer = new THREE.AnimationMixer(inner); this.acts = {}; for (const k of ['idle', 'walk', 'run']) { const c = THREE.AnimationClip.findByName(g.animations, k); if (c) this.acts[k] = this.mixer.clipAction(c); } this.play('idle'); } else { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.4, 1.8, 4, 8), new THREE.MeshLambertMaterial({ color: 0xcfc9b0 })); m.position.y = 1.3; this.mon.add(m); } sc.add(this.mon);
    sc.add(cam); this.t = 0; this.stepT = 0; this.over = false; this.playing = true; this.flash = 0; this.last = performance.now(); this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop); this.hint('Find 3 keycards, then the green EXIT door.');
  }
  play(k) { const a = this.acts && this.acts[k]; if (!a || this.cur === a) return; a.reset().fadeIn(.25).play(); if (this.cur) this.cur.fadeOut(.25); this.cur = a; }
  hint(t, ms = 3500) { const m = $('msg'); m.textContent = t; m.style.display = 'block'; clearTimeout(this.ht); this.ht = setTimeout(() => m.style.display = 'none', ms); }
  dispose() { cancelAnimationFrame(this.raf); this.playing = false; this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); $('msg').style.display = 'none'; }
  move(dx, dz) { const p = this.p, R = .32; for (const [ax, az] of [[dx, 0], [0, dz]]) { const nx = p.x + ax, nz = p.z + az; let hit = false; for (let j = ti(nz - R); j <= ti(nz + R); j++) for (let i = ti(nx - R); i <= ti(nx + R); i++) if (solid(this.W, i, j)) hit = true; if (!hit) { p.x = nx; p.z = nz; } } }
  end(win, why) { if (this.over) return; this.over = true; this.playing = false; if (document.pointerLockElement) document.exitPointerLock(); A.near(0); $('e-t').textContent = win ? 'You noclipped out' : 'It found you'; $('e-b').textContent = win ? 'The door opens onto a humming, endless warehouse: Level 1. (More levels coming.)' : why; setTimeout(() => { if (S === this) show('end'); }, win ? 600 : 1400); }
  loop(now) {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(.06, (now - this.last) / 1000); this.last = now; this.t += dt; const p = this.p, e = this.ent, W = this.W;
    if (this.playing) {
      const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), mv = Math.hypot(f, s), run = (keys.ShiftLeft || keys.ShiftRight) && p.st > 0 && mv > 0, sp = run ? 5.6 : 3.2;
      if (mv) { const l = Math.max(1, mv); this.move((-Math.sin(p.yaw) * f + Math.cos(p.yaw) * s) / l * sp * dt, (-Math.cos(p.yaw) * f - Math.sin(p.yaw) * s) / l * sp * dt); this.stepT -= dt * sp; if (this.stepT <= 0) { this.stepT = 2.2; A.step(); } }
      p.v = mv ? sp : 0; p.st = run ? Math.max(0, p.st - 22 * dt) : Math.min(100, p.st + (mv ? 8 : 16) * dt);
      // entity AI
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), see = d < 28 && los(W, e.x, e.z, p.x, p.z), hear = d < 20 && run;
      if (see || hear) { e.state = 'chase'; e.lost = 0; if (e.state0 !== 'chase') { e.state0 = 'chase'; A.scare(); this.hint('It has noticed you. RUN.', 2500); } } else if (e.state === 'chase') { e.lost += dt; if (e.lost > 6) { e.state = 'patrol'; e.state0 = 'patrol'; e.path = null; } }
      e.pt -= dt; const et = [ti(e.x), ti(e.z)];
      if (e.state === 'chase') { if (e.pt <= 0) { e.pt = .35; e.path = bfs(W, et[0], et[1], ti(p.x), ti(p.z)); } } else if (!e.path || e.path.length < 2) { const c = this.open[Math.floor(Math.random() * this.open.length)]; e.path = bfs(W, et[0], et[1], c[0], c[1]); }
      const spd = e.state === 'chase' ? 4.0 : 1.7; if (e.path && e.path.length > 1) { const [nx, ny] = e.path[1], tx2 = (nx + .5) * TS, tz2 = (ny + .5) * TS, ddx = tx2 - e.x, ddz = tz2 - e.z, dd = Math.hypot(ddx, ddz); if (dd < .3) e.path.shift(); else { e.x += ddx / dd * spd * dt; e.z += ddz / dd * spd * dt; this.mon.rotation.y += (Math.atan2(-ddx, -ddz) - this.mon.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI > 0 ? 0 : 0; this.mon.rotation.y = Math.atan2(ddx, ddz) + Math.PI; } }
      p.san = Math.max(0, Math.min(100, p.san + (e.state === 'chase' && d < 18 ? -6 : see ? -2 : 0.6) * dt)); A.near(Math.max(0, 1 - d / 26) * (e.state === 'chase' ? 1.5 : .5));
      if (d < 1.0) this.end(false, 'Something pale and too tall was standing behind you. Level 0 keeps what it finds.');
      if (p.san <= 0 && !this.hall) { this.hall = 1; this.hint('Your mind frays...'); }
      this.cards = this.cards.filter(c => { if (Math.hypot(c.position.x - p.x, c.position.z - p.z) < 1.2) { this.have++; this.scene.remove(c); A.pick(); this.hint('Keycard ' + this.have + '/3'); return false; } return true; });
      this.water = this.water.filter(c => { if (Math.hypot(c.position.x - p.x, c.position.z - p.z) < 1.2) { p.san = Math.min(100, p.san + 35); p.st = 100; this.scene.remove(c); A.pick(); this.hint('Almond water. Your mind clears.'); return false; } return true; });
      if (Math.hypot(this.exit.x - p.x, this.exit.z - p.z) < 1.4) { if (this.have >= 3) this.end(true); else this.hint('Locked. Keycards: ' + this.have + '/3', 1500); }
    }
    // render
    this.mon.position.set(e.x, 0, e.z); if (this.mixer) { const k = e.state === 'chase' ? 'run' : 'walk'; this.play(k); this.mixer.update(dt * (e.state === 'chase' ? 1.1 : .8)); }
    cam.position.set(p.x, 1.65 + Math.sin(this.t * p.v * 2.2) * .035 * Math.min(1, p.v), p.z); cam.rotation.order = 'YXZ'; cam.rotation.set(this.pitch, p.yaw, 0);
    const lp = this.panels.map(q => [Math.hypot(q.x - p.x, q.z - p.z), q]).sort((a, b) => a[0] - b[0]).slice(0, 4); lp.forEach(([, q], i) => { const l = this.lights[i], f = Math.sin(this.t * 31 + q.ph) * Math.sin(this.t * 17 + q.ph * 2) > .93 || (Math.sin(this.t * .7 + q.ph) > .985) ? .1 : 1; l.position.set(q.x, WH - .3, q.z); l.intensity = 14 * f * (1 - (1 - p.san / 100) * .3); });
    this.door.rotation.y = Math.sin(this.t) * .05; this.cards.forEach(c => { c.rotation.y = this.t * 2; c.position.y = .9 + Math.sin(this.t * 2) * .08; }); this.water.forEach(c => c.rotation.y = this.t * 2);
    $('st').style.width = p.st + '%'; $('sa').style.width = p.san + '%'; $('obj').textContent = 'KEYCARDS ' + this.have + '/3 · ' + (this.have >= 3 ? 'FIND THE EXIT' : 'EXPLORE'); $('dmg').style.opacity = Math.max(0, 1 - p.san / 60) * .8; $('vig').style.opacity = .7 + (1 - p.san / 100) * .3;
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
window.__B = { start, get S() { return S; }, keys };
