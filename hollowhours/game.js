import * as THREE from 'three';
import { initTouch } from '../shared/touch.js';
import * as SIM from './sim.js';
import { Net } from './net.js';
import { Sound } from './audio.js';
import { buildWorld, makeTextures, makeMonster, makeSurvivor, animateChar, H } from './world.js';

const $ = id => document.getElementById(id), qa = s => [...document.querySelectorAll(s)];
const store = { get(k, d) { try { const v = localStorage.getItem('hh_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('hh_' + k, JSON.stringify(v)); } catch (e) { } } };
const S = { sens: store.get('sens', 4), vol: store.get('vol', .8), fov: store.get('fov', 76), shadows: store.get('sh', true), dpi: store.get('dpi', false), fps: store.get('fps', false) };
const snd = new Sound(); snd.vol = S.vol;
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- renderer
const canvas = $('gl');
const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.shadowMap.enabled = S.shadows; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020303); scene.fog = new THREE.FogExp2(0x020303, 0.07);
const cam = new THREE.PerspectiveCamera(S.fov, innerWidth / innerHeight, 0.05, 160); cam.rotation.order = 'YXZ'; scene.add(cam);
function resize() { R.setPixelRatio(S.dpi ? Math.min(devicePixelRatio, (matchMedia("(pointer: coarse)").matches ? 1.25 : 2)) : 1); R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = S.fov; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const hemi = new THREE.HemisphereLight(0x8890a0, 0x181410, 0.1); scene.add(hemi);
const spot = new THREE.SpotLight(0xfff0cf, 500, 40, 0.4, 0.55, 1.6); spot.castShadow = S.shadows; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.camera.near = 0.2; spot.shadow.camera.far = 40;
spot.position.set(0.18, -0.15, 0); cam.add(spot); const spotT = new THREE.Object3D(); spotT.position.set(0, 0, -6); cam.add(spotT); spot.target = spotT;
const fill = new THREE.PointLight(0xfff0cf, 0, 6, 2); fill.position.set(0, 0, 0.3); cam.add(fill);
let T = null; // textures (built lazily; keeps menu instant)

// ---------- state
const net = new Net();
let G = null; // game session
let inLobby = null;
const keys = {}; let mouseDown = false, locked = false, pitch = 0;
let wantFlash = true, flashEdge = false;

// ---------- UI helpers
const show = id => { qa('.ov').forEach(e => e.classList.remove('on')); if (id) $(id).classList.add('on'); };
const toast = (t, ms = 4000) => { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = 'none', ms); };
const sub = id => { qa('#menu .sub').forEach(e => e.classList.remove('on')); $(id).classList.add('on'); };
function msg(t, ms = 3200) { const e = $('msg'); e.textContent = t; e.style.opacity = 1; clearTimeout(msg.t); msg.t = setTimeout(() => e.style.opacity = 0, ms); }

// settings UI
$('st-sens').value = S.sens; $('st-vol').value = S.vol; $('st-fov').value = S.fov; $('st-sh').checked = S.shadows; $('st-dpi').checked = S.dpi; $('st-fps').checked = S.fps; $('fps').style.display = S.fps ? 'block' : 'none';
$('st-sens').oninput = e => { S.sens = +e.target.value; store.set('sens', S.sens); };
$('st-vol').oninput = e => { S.vol = +e.target.value; snd.setVol(S.vol); store.set('vol', S.vol); };
$('st-fov').oninput = e => { S.fov = +e.target.value; store.set('fov', S.fov); resize(); };
$('st-sh').onchange = e => { S.shadows = e.target.checked; R.shadowMap.enabled = S.shadows; spot.castShadow = S.shadows; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); store.set('sh', S.shadows); };
$('st-dpi').onchange = e => { S.dpi = e.target.checked; store.set('dpi', S.dpi); resize(); };
$('st-fps').onchange = e => { S.fps = e.target.checked; $('fps').style.display = S.fps ? 'block' : 'none'; store.set('fps', S.fps); };
qa('[data-back]').forEach(b => b.onclick = () => { show('menu'); sub('m-main'); });
$('b-how').onclick = () => show('howto'); $('b-set').onclick = () => show('settings');
$('b-solo').onclick = () => sub('m-solo'); $('b-join').onclick = () => { sub('m-join'); $('jcode').focus(); }; $('b-srv').onclick = () => sub('m-srv');
const defSrv = (location.protocol.startsWith('http') && !/github\.io$/.test(location.hostname) && location.hostname) ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws' : (store.get('srv', '') || '');
$('srvurl').value = defSrv; $('srvcode').value = '';
$('jcode').value = new URLSearchParams(location.search).get('room') || '';
if ($('jcode').value) { sub('m-join'); }

// ---------- connecting
function wire() {
  net.onmsg = onNet; net.onstatus = t => $('lstat').textContent = t;
}
async function begin(fn) {
  snd.start(); wire(); toast('Connecting…', 15000);
  try { await fn(); $('toast').style.display = 'none'; } catch (e) { console.error(e); net.close(); toast(e.message || String(e), 6000); show('menu'); sub('m-main'); }
}
$('s-s').onclick = () => { snd.start(); wire(); net.solo('s'); };
$('s-m').onclick = () => { snd.start(); wire(); net.solo('m'); };
$('b-host').onclick = () => begin(() => net.host('r'));
$('j-go').onclick = () => { const c = $('jcode').value.trim(); if (c.length < 4) return toast('Enter the room code'); begin(() => net.join(c)); };
$('jcode').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('j-go').click(); };
$('sv-host').onclick = () => { const u = $('srvurl').value.trim(); if (!u) return toast('Enter the server address'); store.set('srv', u); begin(() => net.wsConnect(u, { t: 'host', role: 'r' })); };
$('sv-join').onclick = () => { const u = $('srvurl').value.trim(), c = $('srvcode').value.trim(); if (!u || !c) return toast('Enter server address and room code'); store.set('srv', u); begin(() => net.wsConnect(u, { t: 'join', code: c })); };
$('srvurl').onkeydown = $('srvcode').onkeydown = e => e.stopPropagation();
qa('#rolepick button').forEach(b => b.onclick = () => net.send({ t: 'role', role: b.dataset.r }));
$('l-start').onclick = () => net.send({ t: 'start' });
$('l-leave').onclick = leave;
$('pa-leave').onclick = leave; $('en-menu').onclick = leave;
$('en-again').onclick = () => net.send({ t: 'again' });
function leave() { net.close(); G && G.dispose(); G = null; inLobby = null; if (document.pointerLockElement) document.exitPointerLock(); $('hud').style.display = 'none'; show('menu'); sub('m-main'); canvas.style.filter = 'none'; }

function onNet(m) {
  if (m.t === 'lobby') {
    if (G && G.over) { /* between rounds */ }
    inLobby = m; if (!G || G.over) { if (G) { G.dispose(); G = null; } }
    if (m.solo) { net.send({ t: 'start' }); return; }
    $('code').textContent = m.code; $('rolepick').style.display = m.host ? 'flex' : 'none'; $('l-start').style.display = m.host ? 'inline-block' : 'none'; $('l-start').disabled = m.n < 2;
    const roleName = (m.pref === 0) === (m.you === 0) ? 'the SURVIVOR' : 'the MONSTER';
    $('lstat').innerHTML = m.n < 2 ? (m.host ? 'Waiting for your friend… give them the code above.<br>They choose <b>Join a room</b> and type it in.' : 'Waiting for the host…') : 'Both players are in. ' + (m.host ? 'You will be <b>' + roleName + '</b>. Start when ready.' : 'You will be <b>' + roleName + '</b>. Waiting for the host to start.');
    $('lhint').textContent = m.host ? 'Direct link: ' + location.origin + location.pathname + '?room=' + m.code : '';
    if (!document.pointerLockElement && !(G && !G.over)) show('lobby');
  } else if (m.t === 'start') { startGame(m.seed, m.role); }
  else if (m.t === 'snap') { if (G) G.onSnap(m.s); }
  else if (m.t === 'err') { toast(m.m, 5000); }
  else if (m.t === 'left') { if (G && !G.over) { toast(m.server ? 'Lost the connection to the server' : 'The other player left', 6000); leave(); } else if (!G) { toast('The other player left', 4000); } }
}
if (location.search.includes('room=')) $('b-join').click();

// ---------- input
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.code; keys[k] = true;
  if (G && G.playing) {
    if (k === 'KeyF' && G.role === 's') { wantFlash = !wantFlash; flashEdge = true; snd.click(); }
    if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k)) e.preventDefault();
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousedown', e => { if (e.button === 0) mouseDown = true; if (G && G.playing && !locked) canvas.requestPointerLock && canvas.requestPointerLock(); });
addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });
addEventListener('mousemove', e => { if (!locked || !G || !G.playing) return; const s = 0.00055 * S.sens; G.yaw -= e.movementX * s; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * s)); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (!locked && G && G.playing && !G.over) { $('pause').classList.add('on'); } else if (locked) $('pause').classList.remove('on'); });
$('pa-res').onclick = () => { $('pause').classList.remove('on'); canvas.requestPointerLock(); };
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; });

// ---------- game session
function startGame(seed, role) {
  if (!T) T = makeTextures();
  if (G) G.dispose();
  G = new Session(seed, role); pitch = 0; wantFlash = true;
  const sv = role === 's';
  $('br-t').textContent = sv ? 'YOU ARE THE SURVIVOR' : 'YOU ARE THE MONSTER'; $('br-t').style.color = sv ? '#cfe3d4' : '#d96a5a';
  $('br-b').innerHTML = sv ? 'Find <b>5 fuses</b> in the dark halls and carry them to the <b>generator</b> in the central hall (<b>E</b>). Then run for the <b>exit gate</b>.<br>Your flashlight is <b>F</b> (it recharges while off), run is <b>Shift</b>. Keep your <b>sanity</b> up: stay near lamps, avoid the dark, avoid <i>it</i>.<br>Something is walking the halls. Do not trust everything you see.'
    : 'The Survivor is somewhere in the halls, afraid, and getting more afraid. <b>Click</b> to strike (3 hits). <b>Shift</b> to sprint. <b>Q</b> shriek · <b>R</b> mirage · <b>F</b> blackout.<br>Their <b>sanity</b> is your fuel: the lower it falls, the faster you move. Their flashlight stuns you if you stay in the beam.';
  show('brief');
}
$('br-go').onclick = () => { if (!G) return; snd.start(); show(null); $('hud').style.display = 'block'; canvas.requestPointerLock && canvas.requestPointerLock(); G.playing = true; G.t0 = performance.now(); const sv = G.role === 's'; $('abil').style.display = sv ? 'none' : 'flex'; $('l1').textContent = sv ? 'FLASHLIGHT' : 'SPRINT'; setObj(); };
function setObj() {
  if (!G) return; const s = G.snap; const sv = G.role === 's'; if (!s) return;
  let t; if (sv) t = s.power ? 'Power is on. RUN to the exit gate in the north-east corner!' : s.gen + s.p[0].fu >= SIM.FUSES && s.p[0].fu > 0 ? 'Bring the fuses to the generator in the central hall.' : 'Find the fuses (' + s.gen + '/' + SIM.FUSES + ' installed' + (s.p[0].fu ? ', carrying ' + s.p[0].fu : '') + ').';
  else t = s.power ? 'The gate is open. Do not let them leave.' : 'Hunt. Fuses installed: ' + s.gen + '/' + SIM.FUSES + '. Their sanity: ' + Math.round(s.p[0].san) + '%.';
  $('obj').textContent = t;
}

class Session {
  constructor(seed, role) {
    this.seed = seed; this.role = role; this.idx = role === 's' ? 0 : 1; this.map = SIM.genMap(seed); this.world = buildWorld(scene, this.map, T);
    this.me = { x: 0, z: 0, yaw: role === 's' ? Math.PI : 0 }; [this.me.x, this.me.z] = role === 's' ? this.map.startS : this.map.startM; this.yaw = this.me.yaw;
    this.opp = { x: 0, z: 0, yaw: 0, init: false }; this.snap = null; this.prev = null; this.playing = false; this.over = null; this.sendT = 0; this.t = 0; this.walk = 0; this.stepD = 0; this.ostepD = 0; this.lastPow = 0;
    this.oppMesh = role === 's' ? makeMonster(false) : makeSurvivor(); scene.add(this.oppMesh); this.oppMesh.visible = false;
    this.aura = null; if (role === 'm') { this.aura = makeSurvivor(); this.aura.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0xff3a22, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false }); o.renderOrder = 999; o.castShadow = false; } }); scene.add(this.aura); this.aura.visible = false; }
    this.decoyMeshes = []; this.ghosts = []; this.ghostT = 8; this.hallu = 0; this.hurtFx = 0; this.fovPunch = 0; this.shake = 0; this.msgT = 0; this.flicker = 0; this.alive = true;
    // light/atmosphere per role
    if (role === 's') { hemi.intensity = 0.07; hemi.color.set(0x8890a0); scene.fog.color.set(0x030405); scene.fog.density = 0.062; scene.background.set(0x030405); }
    else { hemi.intensity = 0.62; hemi.color.set(0xa86a66); hemi.groundColor.set(0x301412); scene.fog.color.set(0x1a0707); scene.fog.density = 0.042; scene.background.set(0x1a0707); }
    spot.visible = role === 's'; fill.visible = role === 's';
    if (role === 'm') this.buildClaws();
    this.unlit = new Set();
  }
  buildClaws() {
    const skin = new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: .7 }), bone = new THREE.MeshStandardMaterial({ color: 0xcfc6a8 });
    this.claws = [-1, 1].map(s => { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.1, 8), skin); a.rotation.x = Math.PI / 2 - 0.15; a.position.z = -0.55; g.add(a); for (let k = -1; k <= 1; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.34, 5), bone); c.rotation.x = -Math.PI / 2 - 0.2 * k * s; c.position.set(k * 0.05, -0.02, -1.25); c.rotation.z = k * 0.2; g.add(c); } g.position.set(s * 0.42, -0.5, -0.1); cam.add(g); return g; });
  }
  dispose() {
    scene.remove(this.world.group); scene.remove(this.oppMesh); this.aura && scene.remove(this.aura); this.decoyMeshes.forEach(m => scene.remove(m)); this.ghosts.forEach(g => scene.remove(g.m)); (this.claws || []).forEach(c => cam.remove(c));
    this.world.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.playing = false; spot.visible = true;
  }
  onSnap(s) {
    this.prev = this.snap; this.snap = s;
    if (!this.me.synced) { this.me.synced = 1; this.me.x = s.p[this.idx].x; this.me.z = s.p[this.idx].z; }
    const sp = s.p[this.idx], dx = sp.x - this.me.x, dz = sp.z - this.me.z, e = Math.hypot(dx, dz);
    if (e > 1.6) { this.me.x = sp.x; this.me.z = sp.z; } else if (e > 0.7) { this.me.x += dx * 0.3; this.me.z += dz * 0.3; }
    for (const ev of s.ev) this.onEvent(ev);
    if (s.power && !this.lastPow) { this.lastPow = 1; this.map.hw[0][SIM.N - 1] = 0; }
    if (s.over && !this.over) this.finish(s.over);
    this.objT = (this.objT || 0); if (s.tick % 10 === 0) setObj();
  }
  onEvent([type, a, b]) {
    const sv = this.role === 's';
    if (type === 'fuse') { snd.fuse(); if (sv) msg('Fuse ' + b + ' picked up'); else msg('The Survivor took a fuse'); }
    else if (type === 'bat') { snd.bat(); if (sv) msg('Battery'); }
    else if (type === 'gen') { snd.fuse(); msg('Generator: ' + a + ' / ' + SIM.FUSES + ' fuses installed'); }
    else if (type === 'power') { snd.siren(); msg('THE POWER IS ON — THE GATE IS OPEN', 5000); this.fovPunch = 6; }
    else if (type === 'shriek') { const d = Math.hypot(a - this.me.x, b - this.me.z); if (sv) { snd.shriek(); this.shake = 1; this.flicker = 2.5; msg('IT SCREAMED', 2000); } else { snd.shriek(); } this.world.moon.intensity = 0; }
    else if (type === 'mirage') { if (!sv) msg('Mirage placed', 1500); }
    else if (type === 'black') { snd.noise(1.2, 400, 60, 0.6, 'lowpass'); msg(sv ? 'THE LAMPS DIE' : 'Blackout', 2500); }
    else if (type === 'hit') { snd.hit(); this.hurtFx = 1; this.shake = 1.5; if (sv) msg('HIT. ' + a + ' ' + (a === 1 ? 'life' : 'lives') + ' left', 2200); }
    else if (type === 'swing') { snd.swing(); }
    else if (type === 'stun') { snd.stunSnd(); msg(sv ? 'IT IS BLINDED!' : 'YOU ARE BLINDED', 2200); }
  }
  finish(w) {
    this.over = w; this.playing = false; if (document.pointerLockElement) document.exitPointerLock(); $('pause').classList.remove('on'); $('hud').style.display = 'none';
    const sv = this.role === 's', won = (w === 's') === sv; won ? snd.win() : snd.lose();
    $('en-t').textContent = w === 's' ? (sv ? 'YOU ESCAPED' : 'IT GOT AWAY') : (sv ? 'YOU WERE TAKEN' : 'YOU FED'); $('en-t').style.color = won ? '#9fd8b0' : '#c33';
    const s = this.snap, tm = Math.round(s.t);
    $('en-b').innerHTML = (w === 's' ? 'The gate swings shut behind a pale, shaking figure. ' : 'The lamps steady. The halls are quiet again. ') + '<br><br>Time: <b>' + Math.floor(tm / 60) + 'm ' + (tm % 60) + 's</b> · Fuses installed: <b>' + s.gen + '/5</b> · Final sanity: <b>' + Math.round(s.p[0].san) + '%</b> · Lives left: <b>' + s.p[0].hp + '/3</b>';
    $('en-again').style.display = inLobby && inLobby.host ? 'inline-block' : 'none'; $('en-again').textContent = 'PLAY AGAIN (SWAP ROLES)'; show('end');
  }
  // ---------- per frame
  frame(dt) {
    const s = this.snap, sv = this.role === 's'; if (!s) return; this.t += dt;
    const me = s.p[this.idx], op = s.p[1 - this.idx], map = this.map;
    // ----- input
    const inp = { f: (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s: (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), yaw: this.yaw, run: !!(keys.ShiftLeft || keys.ShiftRight), act: !!keys.KeyE };
    if (sv) inp.flash = wantFlash; else { inp.atk = mouseDown; inp.q = !!keys.KeyQ; inp.r = !!keys.KeyR; inp.f2 = !!keys.KeyF; }
    if (!locked) { inp.f = inp.s = 0; inp.atk = false; }
    this.sendT -= dt; if (this.sendT <= 0 || flashEdge) { this.sendT = 1 / 30; flashEdge = false; net.send({ t: 'in', i: inp }); }
    // prediction
    const before = { x: this.me.x, z: this.me.z };
    SIM.stepMove(map, this.me, inp, dt, me.stun > 0 ? 0 : me.v);
    const moved = Math.hypot(this.me.x - before.x, this.me.z - before.z); this.stepD += moved; this.walk += moved * 1.7; this.me.yaw = this.yaw;
    const running = me.run && moved > 0.01;
    if (this.stepD > (running ? 1.7 : 1.15)) { this.stepD = 0; snd.step(sv ? (running ? 0.4 : 0.18) : 0.5, !sv, 0); }
    // opponent smoothing
    if (!this.opp.init) { this.opp.x = op.x; this.opp.z = op.z; this.opp.yaw = op.yaw; this.opp.init = true; }
    const k = 1 - Math.exp(-14 * dt), ox = this.opp.x, oz = this.opp.z; this.opp.x += (op.x - this.opp.x) * k; this.opp.z += (op.z - this.opp.z) * k;
    let dy = op.yaw - this.opp.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.opp.yaw += dy * k;
    const od = Math.hypot(this.opp.x - this.me.x, this.opp.z - this.me.z), omoved = Math.hypot(this.opp.x - ox, this.opp.z - oz) / Math.max(dt, 1e-3);
    // ----- camera
    const eye = sv ? 1.62 : 1.95, bob = Math.sin(this.walk * 2.2) * (moved > 0.001 ? (running ? 0.07 : 0.035) : 0.004) * (sv ? 1 : 0.6);
    const insane = sv ? 1 - me.san / 100 : 0; this.hallu = insane;
    this.shake = Math.max(0, this.shake - dt * 2.2); this.hurtFx = Math.max(0, this.hurtFx - dt * 1.3); this.fovPunch *= Math.exp(-3 * dt);
    const sh = this.shake * 0.04;
    cam.position.set(this.me.x + (Math.random() - .5) * sh, eye + bob + (Math.random() - .5) * sh, this.me.z + (Math.random() - .5) * sh);
    cam.rotation.y = this.yaw; cam.rotation.x = pitch + Math.sin(this.t * 0.9) * insane * 0.015; cam.rotation.z = Math.sin(this.t * 0.55) * insane * 0.07 + Math.sin(this.walk * 1.1) * (moved > 0.001 ? 0.006 : 0) + (me.stun > 0 ? 0.25 : 0);
    const fov = S.fov + (running ? 7 : 0) + this.fovPunch + Math.sin(this.t * 1.3) * insane * 4 + (this.hurtFx * 8);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix(); }
    // ----- flashlight
    if (sv) {
      let fl = me.fl; let q = 1; if (me.bat < 18) q *= Math.random() < (0.35 - me.bat / 60) ? 0 : 1; if (me.san < 28 || this.flicker > 0 || me.flick > 0) { q *= Math.random() < 0.1 + (28 - Math.min(me.san, 28)) / 120 + (me.flick > 0 ? 0.25 : 0) ? 0.05 : 1; }
      this.flicker = Math.max(0, this.flicker - dt);
      spot.intensity = fl ? 520 * q * (0.55 + 0.45 * Math.min(1, me.bat / 25)) : 0; fill.intensity = fl ? 0.5 * q : 0;
      spot.angle = 0.4 - insane * 0.06;
    }
    // ----- lamps
    const w = this.world, t = this.t, lit = [];
    for (const lm of w.lampMeshes) {
      const l = lm.l; let on = (s.power || l.id % 3 !== 0) && s.black <= 0;
      if (on && (l.id % 5 === 0 || this.hallu > 0.5) && Math.sin(t * 17 + lm.ph) + Math.sin(t * 7.3 + lm.ph * 2) < -1.3) on = false;
      if (s.black > 0 && s.black < 1.5 && Math.random() < 0.3) on = true;
      lm.mat.emissiveIntensity = on ? 1.5 : 0.03; if (on) lit.push([Math.hypot(lm.x - this.me.x, lm.z - this.me.z), lm]);
    }
    lit.sort((a, b) => a[0] - b[0]);
    w.pools.forEach((pl, i) => { const e = lit[i]; if (e && e[0] < 22) { pl.position.set(e[1].x, H - 0.55, e[1].z); pl.intensity = (s.power ? 5.5 : 4) * (0.9 + 0.1 * Math.sin(t * 40 + i)); pl.color.set(s.power ? 0xffe4c0 : 0xffc890); } else pl.intensity = 0; });
    // fuses, batteries, generator, gate
    map.fuses.forEach((f, i) => { const m = w.fuseMeshes[i]; m.g.visible = !s.fg[i]; m.g.userData.beam.visible = !s.fg[i]; m.pl.intensity = s.fg[i] ? 0 : 0.7 + 0.2 * Math.sin(t * 3 + i); m.g.rotation.y = t * 1.2 + i; m.g.position.y = 0.98 + Math.sin(t * 2 + i) * 0.03; });
    map.bats.forEach((b, i) => { const m = w.batMeshes[i]; m.g.visible = !s.bg[i]; m.pl.intensity = s.bg[i] ? 0 : 0.4; m.g.rotation.y = t; });
    w.genSlots.forEach((sl, i) => { const on = i < s.gen; sl.material.emissive.set(on ? (s.power ? 0x20ff60 : 0xffaa20) : 0x330000); });
    w.genLight.color.set(s.power ? 0x30ff60 : 0xff3010); w.genLight.intensity = s.power ? 2.2 : 0.5 + 0.3 * Math.sin(t * 5);
    w.gateArch.material.emissive.set(s.power ? 0x20ff50 : 0x550000); w.gateLight.color.set(s.power ? 0x30ff60 : 0xff2010); w.gateLight.intensity = s.power ? 3 : 1 + 0.5 * Math.sin(t * 3);
    w.gateBars.position.y += ((s.power ? 3.4 : 0) - w.gateBars.position.y) * Math.min(1, dt * 1.5);
    w.moon.intensity = s.power ? 0.5 : 0.0;
    // ----- opponent mesh
    const om = this.oppMesh, A = this.aura;
    om.position.set(this.opp.x, 0, this.opp.z); om.rotation.y = this.opp.yaw;
    const oMoving = omoved > 0.4; animateChar(om, t, oMoving, op.run, sv ? 'm' : 's');
    if (sv) { om.visible = true; om.userData.eyeLight.intensity = 0.7 * (op.stun > 0 ? 0.2 : 1); if (op.stun > 0) om.userData.hip.rotation.x = 0.5 + Math.sin(t * 20) * 0.05; else om.userData.hip.rotation.x *= 0.9; om.userData.arms[0].sh.rotation.z = op.atk > 0.45 ? 1.4 : 0.12; om.userData.arms[1].sh.rotation.z = op.atk > 0.45 ? -1.4 : -0.12; om.userData.arms[0].sh.rotation.x -= (op.atk > 0.45 ? 1.2 : 0); om.userData.arms[1].sh.rotation.x -= (op.atk > 0.45 ? 1.2 : 0); }
    else { om.visible = true; om.userData.beam.visible = !!op.fl && op.bat > 0; om.userData.beam.material.opacity = 0.1 + 0.05 * Math.sin(t * 8); const los = SIM.los(map, this.me.x, this.me.z, this.opp.x, this.opp.z); const reveal = op.ping > 0 || op.run || op.san < 40 || od < 9; A.visible = reveal && !los && od < 45; if (A.visible) { A.position.copy(om.position); A.rotation.y = this.opp.yaw; animateChar(A, t, oMoving, op.run, 's'); } om.userData.hurtT = op.hurt; }
    // claws
    if (!sv && this.claws) { const sw = me.atk > 0.4 ? 1 : 0; this.claws.forEach((c, i) => { c.rotation.x += ((sw ? -0.9 : Math.sin(this.walk * 1.5 + i * 3) * 0.12 * (moved > 0.001 ? 1 : 0.2)) - c.rotation.x) * Math.min(1, dt * 20); c.rotation.y = (i ? -1 : 1) * (sw ? 0.5 : 0); c.position.y = -0.5 + bob * 2; }); }
    // decoys (mirages from server)
    while (this.decoyMeshes.length < s.dec.length) { const m = makeMonster(false); scene.add(m); this.decoyMeshes.push(m); }
    this.decoyMeshes.forEach((m, i) => { const d = s.dec[i]; if (!d) { m.visible = false; return; } const dd = Math.hypot(d[0] - this.me.x, d[1] - this.me.z); m.visible = sv ? dd > 3.2 : true; m.position.set(d[0], 0, d[1]); m.rotation.y = d[3] + Math.sin(t * 0.7) * 0.2; animateChar(m, t, false, 0, 'm'); m.traverse(o => { if (o.material && !sv) { o.material.transparent = true; o.material.opacity = 0.45; } }); if (sv && dd < 3.4 && !m.userData.popped) { m.userData.popped = 1; snd.scare(); } });
    // ----- survivor hallucinations
    if (sv) this.hallucinate(dt, me, op);
    // ----- audio
    const dmon = sv ? od : od; const losO = SIM.los(map, this.me.x, this.me.z, this.opp.x, this.opp.z);
    let danger = Math.max(0, 1 - dmon / 24) * (losO ? 1 : 0.55); if (!sv) danger = Math.max(0, 1 - od / 30) * 0.6 + (s.power ? 0.2 : 0);
    snd.update(dt, { danger, sanity: sv ? me.san : 70, power: s.power, role: this.role });
    if (omoved > 0.8 && od < 28) { this.ostepD += omoved * dt; if (this.ostepD > (op.run ? 2.2 : 1.6)) { this.ostepD = 0; const ang = Math.atan2(-(this.opp.x - this.me.x), -(this.opp.z - this.me.z)) - this.yaw; snd.step(Math.max(0, 1 - od / 28) * (sv ? 1.2 : 0.4), sv, Math.sin(ang) * -1 * 0.9); } }
    // ----- HUD
    this.hud(me, op, s, danger, od);
    // vignette / filters
    if (sv) { const ins = insane; canvas.style.filter = ins > 0.3 ? `saturate(${1 - ins * 0.55}) contrast(${1 + ins * 0.25}) hue-rotate(${Math.sin(t * 0.4) * ins * 14}deg) blur(${ins > 0.65 ? (ins - 0.65) * 3 : 0}px)` : 'none'; }
    else canvas.style.filter = 'contrast(1.1) saturate(1.2)';
    $('blood').style.opacity = Math.min(1, this.hurtFx + (sv ? Math.max(0, 0.5 - me.san / 100) * 0.6 : 0));
    $('noise').style.opacity = sv ? Math.min(0.5, insane * 0.4 + this.shake * 0.2 + (danger > 0.8 ? 0.12 : 0)) : 0.06;
    $('vig').style.background = `radial-gradient(ellipse at center,transparent ${Math.round(48 - insane * 20 - danger * 8)}%,#000${sv ? 'd' : '9'} 100%)`;
  }
  hallucinate(dt, me, op) {
    const map = this.map; this.ghostT -= dt;
    if (me.san < 58 && this.ghostT <= 0 && this.ghosts.length < 2) {
      this.ghostT = 2 + (me.san / 58) * 14 * rnd(0.6, 1.4);
      const behind = me.san < 25 && Math.random() < 0.4; const ang = this.yaw + (behind ? Math.PI + rnd(-0.6, 0.6) : (Math.random() < .5 ? -1 : 1) * rnd(0.5, 1.1)); const d = behind ? rnd(4, 7) : rnd(6, 12);
      const x = this.me.x - Math.sin(ang) * d, z = this.me.z - Math.cos(ang) * d;
      if (!SIM.blocked(map, x, z) && SIM.los(map, this.me.x, this.me.z, x, z)) { const m = makeMonster(true); m.position.set(x, 0, z); scene.add(m); this.ghosts.push({ m, life: rnd(1.5, 3.2), seen: 0 }); snd.whisper(Math.sin(ang - this.yaw)); }
    }
    for (const g of this.ghosts) {
      g.life -= dt; const dx = g.m.position.x - this.me.x, dz = g.m.position.z - this.me.z, d = Math.hypot(dx, dz); g.m.rotation.y = Math.atan2(-(this.me.x - g.m.position.x), -(this.me.z - g.m.position.z)) + Math.PI; g.m.rotation.y = Math.atan2(dx, dz) + Math.PI; g.m.rotation.y = Math.atan2(-dx, -dz) + Math.PI; animateChar(g.m, this.t, false, 0, 'm');
      const rel = Math.atan2(-dx, -dz) - this.yaw, ar = Math.abs(Math.atan2(Math.sin(rel + Math.PI), Math.cos(rel + Math.PI)));
      if (ar < 0.22) g.seen += dt; if (g.seen > 0.35 || d < 3.4 || g.life <= 0) { if (g.seen > 0.35 || d < 3.4) { snd.scare(); this.shake = 0.6; } g.dead = true; }
    }
    this.ghosts = this.ghosts.filter(g => { if (g.dead) { scene.remove(g.m); return false; } return true; });
    // text whispers
    this.msgT -= dt; if (me.san < 32 && this.msgT <= 0) { this.msgT = rnd(10, 22); const L = ['behind you', 'it sees you', 'RUN', 'you are not alone', 'it is under the floor', 'nobody is coming', 'the lamps are lying', 'do not look']; msg(L[Math.floor(Math.random() * L.length)], 1500); }
  }
  hud(me, op, s, danger, od) {
    const sv = this.role === 's';
    const san = sv ? me.san : op.san; $('san').style.setProperty('--p', san); $('sanv').textContent = Math.round(san); $('san').style.setProperty('--c', san > 60 ? '#66d0b2' : san > 30 ? '#d9c36a' : '#d8453a');
    $('san').style.transform = san < 30 ? `translate(${(Math.random() - .5) * 2}px,${(Math.random() - .5) * 2}px)` : 'none';
    $('hp').textContent = '♥'.repeat(Math.max(0, s.p[0].hp)) + '♡'.repeat(Math.max(0, 3 - s.p[0].hp));
    const b1 = $('b1').firstChild, b2 = $('b2').firstChild;
    if (sv) { b1.style.width = me.bat + '%'; b1.style.background = me.bat < 20 ? '#d8453a' : '#d8c46a'; } else { b1.style.width = me.st + '%'; b1.style.background = '#d8a06a'; }
    $('l1').textContent = sv ? 'FLASHLIGHT' : 'SPRINT'; b2.style.width = (sv ? me.st : 100 - op.san) + '%'; b2.style.background = sv ? (me.exh ? '#d8453a' : '#7ab6d8') : '#d8453a';
    $('b2').previousSibling.textContent = sv ? 'STAMINA' : 'FEAR'; $('fuseL').textContent = 'FUSES ' + s.gen + '/' + SIM.FUSES + (sv && me.fu ? '  ·  CARRYING ' + me.fu : '');
    // prompt
    let pr = ''; if (sv) { const m = this.map; for (let i = 0; i < m.fuses.length; i++) if (!s.fg[i] && Math.hypot(m.fuses[i].x - this.me.x, m.fuses[i].z - this.me.z) < 2.1) pr = '[E] Take fuse'; if (me.fu > 0 && Math.hypot(m.gen.x - this.me.x, m.gen.z - this.me.z) < 3) pr = '[E] Install ' + me.fu + ' fuse' + (me.fu > 1 ? 's' : ''); }
    const pe = $('prompt'); pe.style.display = pr ? 'block' : 'none'; pe.textContent = pr;
    if (!sv) { const set = (id, cd, mx) => { $(id).querySelector('i').style.height = (cd > 0 ? Math.min(100, cd / mx * 100) : 0) + '%'; }; set('aq', me.cq, 25); set('ar', me.cr, 16); set('af', me.cf, 40); $('as').querySelector('i').style.height = '0'; $('as').querySelector('i').style.height = Math.min(100, me.sm) + '%'; $('stv').textContent = me.stun > 0 ? 'STUN' : Math.round(me.sm); }
    // arrow to survivor for monster
    const ar = $('arrow'); if (!sv && (op.ping > 0 || op.san < 30) && od > 4) { ar.style.display = 'block'; const rel = Math.atan2(-(this.opp.x - this.me.x), -(this.opp.z - this.me.z)) - this.yaw; ar.style.transform = `rotate(${-rel}rad)`; } else ar.style.display = 'none';
  }
}

// ---------- main loop
let last = performance.now(), fpsA = 0, fpsN = 0, fpsT = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (G && G.snap && (G.playing || G.over)) { try { G.frame(dt); } catch (e) { console.error(e); } }
  else { cam.position.set(45, 1.7, 45); cam.rotation.y += dt * 0.05; }
  if (G || true) R.render(scene, cam);
  if (S.fps) { fpsA += dt; fpsN++; fpsT += dt; if (fpsT > 0.5) { $('fps').textContent = Math.round(fpsN / fpsA) + ' fps'; fpsA = fpsN = fpsT = 0; } }
}
requestAnimationFrame(loop);
window.__hh = { get G() { return G; }, net, SIM };
// ---- touch screens (phones/tablets): joystick + drag-look + role buttons, no pointer lock (see ../shared/touch.js)
initTouch({ active: () => G && G.playing && !G.over && !document.querySelector('.ov.on'), look: (dy, dp) => { const k = S.sens / 4; G.yaw -= dy * k; pitch = Math.max(-1.3, Math.min(1.3, pitch - dp * k)); },
  buttons: () => G && G.role === 'm' ? [{ label: 'Strike', mouse: true, big: true }, { label: 'Shriek', key: 'KeyQ' }, { label: 'Mirage', key: 'KeyR' }, { label: 'Black-out', key: 'KeyF' }, { label: 'Run', key: 'ShiftLeft', toggle: true }]
    : [{ label: 'Use', key: 'KeyE', big: true }, { label: 'Light', key: 'KeyF' }, { label: 'Run', key: 'ShiftLeft', toggle: true }],
  pause: () => $('pause').classList.add('on'),
  css: '#tc-sys{top:calc(132px + env(safe-area-inset-top))!important;left:calc(16px + env(safe-area-inset-left))!important}#obj{max-width:42vw!important;font-size:13px!important}#abil{bottom:auto!important;left:auto!important;right:calc(12px + env(safe-area-inset-right));top:calc(74px + env(safe-area-inset-top));transform:scale(.5)!important;transform-origin:top right}' });
