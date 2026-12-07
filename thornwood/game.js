import * as THREE from 'three';
import { TOUCH, initTouch } from '../shared/touch.js';
import * as SIM from './sim.js';
import { buildWorld } from './world.js';
import { Net } from './net.js';
import { makeMonster, makeSurvivor, animMonster, animSurvivor, loadModels, realMonster, realSurvivor, animReal } from './chars.js';
const $ = id => document.getElementById(id), net = new Net(), canvas = $('gl');
const QUAL = { low: { trees: 55, bush: 40, pr: 0.8, fog: 0.05 }, med: { trees: 80, bush: 70, pr: 1, fog: 0.042 }, high: { trees: 100, bush: 100, pr: 1.25, fog: 0.036 } };
let qname = localStorage.getItem('tw-q') || 'auto', qlevel = qname === 'auto' ? 'med' : qname;
$('q-btn').textContent = qname[0].toUpperCase() + qname.slice(1);
$('q-btn').onclick = () => { qname = { auto: 'low', low: 'med', med: 'high', high: 'auto' }[qname]; localStorage.setItem('tw-q', qname); $('q-btn').textContent = qname[0].toUpperCase() + qname.slice(1); qlevel = qname === 'auto' ? 'med' : qname; };
// ---- audio (tiny synth)
const snd = (() => { let c, m, wind; const ok = () => c || (c = new (window.AudioContext || window.webkitAudioContext)()); const nz = () => { const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const tone = (f, f2, t, v, ty = 'sine') => { if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.setValueAtTime(f, c.currentTime); o.frequency.exponentialRampToValueAtTime(f2, c.currentTime + t); g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + t); o.connect(g); g.connect(m); o.start(); o.stop(c.currentTime + t); };
  const burst = (t, fq, v) => { if (!c) return; const s = c.createBufferSource(); s.buffer = nz(); const f = c.createBiquadFilter(), g = c.createGain(); f.frequency.value = fq; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + t); s.connect(f); f.connect(g); g.connect(m); s.start(); s.stop(c.currentTime + t); };
  return { muted: false, start() { try { ok(); if (c.state === 'suspended') c.resume(); if (!m) { m = c.createGain(); m.gain.value = 0.5; m.connect(c.destination); const s = c.createBufferSource(); s.buffer = nz(); s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; wind = c.createGain(); wind.gain.value = 0.05; s.connect(f); f.connect(wind); wind.connect(m); s.start(); } } catch (e) { } },
    step(v) { burst(0.12, 500, 0.05 * v); }, relic() { tone(660, 990, 0.6, 0.15); tone(990, 1320, 0.8, 0.08); }, ward() { tone(110, 220, 1.4, 0.3, 'triangle'); }, hit() { burst(0.3, 200, 0.5); tone(90, 40, 0.4, 0.4); }, ping() { tone(180, 60, 0.9, 0.18, 'sawtooth'); }, roar() { tone(120, 45, 1.2, 0.35, 'sawtooth'); burst(1, 300, 0.2); }, stun() { tone(900, 200, 0.5, 0.2, 'square'); }, click() { tone(900, 700, 0.05, 0.1); }, shot() { burst(0.18, 1800, 0.55); tone(220, 50, 0.2, 0.4, 'square'); }, dry() { tone(400, 300, 0.04, 0.12, 'square'); }, mhit() { tone(300, 120, 0.12, 0.2, 'sawtooth'); }, ammo() { tone(500, 800, 0.1, 0.15, 'square'); tone(800, 1000, 0.1, 0.1, 'square'); }, swing() { burst(0.3, 900, 0.3); },
    heart(fear) { tone(60, 40, 0.18, 0.08 + fear * 0.0014); }, mute(b) { if (m) m.gain.value = b ? 0 : 0.5; }, wind(v) { if (wind) wind.gain.value = v; } }; })();
// ---- ui helpers
const toastEl = $('toast'); let toastT; const toast = (t, ms = 3500) => { toastEl.textContent = t; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => toastEl.style.display = 'none', ms); };
const show = id => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('on')); if (id) $(id).classList.add('on'); };
const sub = id => { $('m-main').style.display = id === 'm-main' ? 'flex' : 'none'; $('m-join').style.display = id === 'm-join' ? 'flex' : 'none'; };
let renderer, scene, cam, G = null, lobby = null; const keys = {}; let mouseDown = false, wantFlash = true;
function initGL() {
  if (renderer) return true;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { toast('WebGL is not available in this browser.', 8000); return false; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(Math.min(devicePixelRatio, QUAL[qlevel].pr)); renderer.setSize(innerWidth, innerHeight, false); cam = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 160); return true;
}
addEventListener('resize', () => { if (renderer) { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } });
// ---- menu wiring
const begin = async fn => { snd.start(); net.onmsg = onNet; net.onstatus = t => $('lstat').textContent = t; toast('Connecting…', 15000); try { await fn(); toastEl.style.display = 'none'; } catch (e) { console.error(e); net.close(); toast(e.message || String(e), 7000); show('menu'); sub('m-main'); } };
$('s-s').onclick = () => { snd.start(); net.onmsg = onNet; net.solo('s'); }; $('s-m').onclick = () => { snd.start(); net.onmsg = onNet; net.solo('m'); };
$('b-host').onclick = () => begin(() => net.host('r')); $('b-join').onclick = () => { sub('m-join'); $('jcode').focus(); }; $('j-back').onclick = () => sub('m-main');
$('j-go').onclick = () => { const c = $('jcode').value.trim(); if (c.length < 4) return toast('Enter the room code'); begin(() => net.join(c)); }; $('jcode').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('j-go').click(); };
$('b-how').onclick = () => show('how'); $('how-back').onclick = () => show('menu');
$('rp-s').onclick = () => net.send({ t: 'role', role: 's' }); $('rp-m').onclick = () => net.send({ t: 'role', role: 'm' }); $('rp-r').onclick = () => net.send({ t: 'role', role: 'r' });
$('l-start').onclick = () => net.send({ t: 'start' }); $('l-leave').onclick = leave; $('pa-leave').onclick = leave; $('en-menu').onclick = leave; $('en-again').onclick = () => net.send({ t: 'again' });
$('pa-res').onclick = () => { show(null); canvas.requestPointerLock && canvas.requestPointerLock(); };
function leave() { net.close(); if (G) G.dispose(); G = null; lobby = null; if (document.pointerLockElement) document.exitPointerLock(); $('hud').style.display = 'none'; show('menu'); sub('m-main'); }
function onNet(m) {
  if (m.t === 'lobby') { lobby = m; if (G && G.over) { G.dispose(); G = null; } if (m.solo) { net.send({ t: 'start' }); return; } $('code').textContent = m.code; $('l-start').style.display = m.host ? 'inline-block' : 'none'; document.querySelectorAll('#lobby .row')[0].style.display = m.host ? 'flex' : 'none'; $('l-start').disabled = m.n < 2; const rn = (m.pref === 0) === (m.you === 0) ? 'the SURVIVOR' : 'the MONSTER'; $('lstat').innerHTML = m.n < 2 ? (m.host ? 'Waiting for your friend. Give them the code; they choose <b>Join with a code</b>.' : 'Waiting for the host…') : 'Both here. You are <b>' + rn + '</b>.' + (m.host ? ' Begin when ready.' : ' Waiting for the host.'); $('lhint').textContent = m.host ? 'Direct link: ' + location.origin + location.pathname + '?room=' + m.code : ''; if (!(G && !G.over)) show('lobby'); }
  else if (m.t === 'start') startGame(m.seed, m.role); else if (m.t === 'snap') { if (G) G.onSnap(m.s); } else if (m.t === 'err') toast(m.m, 5000);
  else if (m.t === 'left') { if (G && !G.over) { toast(m.server ? 'Lost connection' : 'The other player left', 6000); leave(); } else if (!G) toast('The other player left', 4000); }
}
const roomQ = new URLSearchParams(location.search).get('room'); if (roomQ) { $('jcode').value = roomQ; sub('m-join'); }
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; keys[e.code] = true; if (G && G.playing) { if (e.code === 'KeyF' && G.role === 's') { wantFlash = !wantFlash; flashEdge = true; snd.click(); } if (e.code === 'KeyN') { snd.muted = !snd.muted; snd.mute(snd.muted); } } if (e.code === 'Space') e.preventDefault(); });
let flashEdge = false;
addEventListener('keyup', e => keys[e.code] = false); addEventListener('mousedown', e => { if (e.button === 0) mouseDown = true; if (G && G.playing && !document.pointerLockElement) canvas.requestPointerLock && canvas.requestPointerLock(); }); addEventListener('mouseup', () => mouseDown = false);
addEventListener('mousemove', e => { if (G && G.playing && document.pointerLockElement) { G.yaw -= e.movementX * 0.0022; G.pitch = Math.max(-1.3, Math.min(1.3, G.pitch - e.movementY * 0.0022)); } });
document.addEventListener('pointerlockchange', () => { if (G && G.playing && !document.pointerLockElement && !G.over && !$('brief').classList.contains('on')) { show('pause'); } });
let MODELS;
async function startGame(seed, role) {
  if (!initGL()) { leave(); return; } if (MODELS === undefined) { toast('Loading models…', 20000); MODELS = await loadModels(); toastEl.style.display = 'none'; } if (G) G.dispose(); wantFlash = true; G = new Game(seed, role); const sv = role === 's';
  $('br-t').textContent = sv ? 'You are lost' : 'You are the Thornwood'; $('br-b').innerHTML = sv ? 'Five lantern relics glow somewhere in the dark. Carry them to the standing stones at the centre, then run for the gate in the north-east.<br><br><b>F</b> flashlight · <b>Shift</b> run · hold <b>E</b> still to crank the flashlight back to life.<br>Something is following the sound of your feet.' : 'Your eyes see in the dark. Every nine seconds your <b>scent ping</b> shows you the survivor for two seconds. Strike three times.<br><br><b>Click</b> strike · <b>R</b> lunge · <b>Q</b> roar · <b>Shift</b> sprint.<br>A light held on you will hurt. Hit them before they reach the gate.';
  show('brief'); $('hud').style.display = 'none'; $('l1').textContent = sv ? 'Flashlight' : 'Stamina'; $('l3').textContent = sv ? 'Nerve' : 'Scent ping';
}
$('br-go').onclick = () => { if (!G) return; show(null); G.playing = true; $('hud').style.display = 'block'; snd.start(); canvas.requestPointerLock && canvas.requestPointerLock(); };
// ---- game
class Game {
  constructor(seed, role) {
    this.role = role; this.sv = role === 's'; this.map = SIM.genMap(seed); this.q = QUAL[qlevel]; this.scene = scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.sv ? 0x070d12 : 0x0d2220); this.scene.fog = new THREE.FogExp2(this.sv ? 0x070d12 : 0x0d2a26, this.sv ? this.q.fog : this.q.fog * 0.45);
    this.amb = new THREE.HemisphereLight(this.sv ? 0x4a6a8a : 0x77ddc8, 0x0a100c, this.sv ? 0.34 : 1.25); this.scene.add(this.amb);
    this.moonL = new THREE.DirectionalLight(0x8aa6c8, this.sv ? 0.35 : 0.5); this.moonL.position.set(-60, 90, 40); this.scene.add(this.moonL);
    this.w = buildWorld(this.scene, this.map, this.q);
    { const n = 40, ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); this.fly = new THREE.Points(ge, new THREE.PointsMaterial({ color: this.sv ? 0xc8ff9a : 0xffd08a, size: 0.18, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); this.fly.frustumCulled = false; this.scene.add(this.fly); }
    { const top = this.sv ? '#02040a' : '#041412', hor = this.sv ? '#1c3550' : '#17564c'; const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 16, 10), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(hor) } }, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform vec3 a; uniform vec3 b; varying float h; void main(){ float k = smoothstep(-0.05, 0.75, h); gl_FragColor = vec4(mix(b, a, pow(k, 0.6)), 1.0); }' })); sky.frustumCulled = false; sky.renderOrder = -10; this.sky = sky; this.scene.add(sky); this.ward = new THREE.PointLight(0xffb060, 14, 26, 2); this.ward.position.set(SIM.CIRCLE.x, 3, SIM.CIRCLE.z); this.scene.add(this.ward); }
    this.scene.add(cam); this.buildChars(); this.buildAmmo(); this.fire = 0; this.shotT = 0; this.swingT = 0; this.gcd = 0; this.flashL = new THREE.PointLight(0xffc070, 0, 14, 2); cam.add(this.flashL); this.flashL.position.set(0.2, -0.1, -1);
    if (this.sv) { this.gun = new THREE.Group(); const dk = new THREE.MeshLambertMaterial({ color: 0x1a1b20 }), br = new THREE.MeshLambertMaterial({ color: 0x5a4128 }); const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.42), dk); b1.position.set(0, 0, -0.1); const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.09), br); b2.position.set(0, -0.09, 0.06); b2.rotation.x = 0.3; const b3 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), dk); b3.rotation.x = Math.PI / 2; b3.position.set(0, 0.02, -0.4); this.gun.add(b1, b2, b3); this.gun.position.set(0.24, -0.22, -0.5); cam.add(this.gun); this.mflash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd080 })); this.mflash.position.set(0, 0.02, -0.55); this.mflash.visible = false; this.gun.add(this.mflash); }
    this.spot = new THREE.SpotLight(0xfff0cc, 0, 38, 0.42, 0.55, 1.2); this.scene.add(this.spot, this.spot.target);
    this.me = { x: 0, z: 0, yaw: 0 }; this.yaw = 0; this.pitch = 0; this.snap = null; this.prev = null; this.opp = { x: 0, z: 0, yaw: 0, init: false }; this.playing = false; this.over = false; this.t = 0; this.sendT = 0; this.stepT = 0; this.heartT = 0; this.frames = 0; this.acc = 0; this.pingFade = 0; this.pingPos = null; this.bob = 0;
    this.loop = this.loop.bind(this); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); this.fpsT = 0; this.fpsN = 0;
  }
  buildChars() {
    const w = this.w, glow = w.mon.userData.glow; w.g.remove(w.mon, w.sv); const beam = w.sv.userData.beam; this.real = !!MODELS;
    w.mon = this.real ? realMonster(MODELS, glow) : makeMonster(glow); w.sv = this.real ? realSurvivor(MODELS) : makeSurvivor(); const bm = beam.clone(); bm.position.set(0, 1.5, -6); w.sv.add(bm); w.sv.userData.beam = bm;
    w.mon.visible = w.sv.visible = false; w.g.add(w.mon, w.sv);
  }
  buildAmmo() {
    const g = new THREE.Group(), bx = new THREE.MeshLambertMaterial({ color: 0x4a5a2a }), br = new THREE.MeshLambertMaterial({ color: 0xc9a14a, emissive: 0x6a4a10 }); this.ammoM = this.map.ammo.map(a => { const o = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.28), bx); b.position.y = 0.16; const t = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.3), br); t.position.y = 0.3; o.add(b, t, this.w.dyn.mkGlow ? (() => { const sp = this.w.dyn.mkGlow(0, 0.4, 0, 1.6, 0xffd070); this.w.g.remove(sp); return sp; })() : new THREE.Group()); o.position.set(a.x, 0, a.z); g.add(o); return o; }); this.scene.add(g);
  }
  dispose() { cancelAnimationFrame(this.raf); this.playing = false; if (this.scene) { this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map && m.map.dispose(); m.dispose(); }); } }); } }
  onSnap(s) {
    const first = !this.snap; this.snap = s; (this.buf = this.buf || []).push({ t: performance.now(), x: (this.sv ? s.m : s.s).x, z: (this.sv ? s.m : s.s).z, yaw: (this.sv ? s.m : s.s).yaw }); if (this.buf.length > 12) this.buf.shift(); const me = this.sv ? s.s : s.m, op = this.sv ? s.m : s.s;
    if (first) { this.me.x = me.x; this.me.z = me.z; this.yaw = this.sv ? Math.PI * 0.75 : 0; this.opp.x = op.x; this.opp.z = op.z; }
    for (const e of s.ev) { const [k, a] = e; if (k === 'relic') { snd.relic(); toast(this.sv ? 'Relic taken' : 'The survivor took a relic', 1800); } else if (k === 'ward') { snd.ward(); toast('The ward burns (' + a + '/5)', 2500); } else if (k === 'hit') { snd.hit(); $('hurt').style.opacity = 1; setTimeout(() => $('hurt').style.opacity = 0, 350); } else if (k === 'ping') { snd.ping(); if (!this.sv) { this.pingFade = 2.2; this.pingPos = { x: s.s.x, z: s.s.z }; } } else if (k === 'roar') { snd.roar(); } else if (k === 'shot') { snd.shot(); this.shotT = 0.25; if (!this.sv) this.opShot = 0.25; } else if (k === 'mhit') { snd.mhit(); if (this.sv) { $('hm').style.opacity = 1; setTimeout(() => $('hm').style.opacity = 0, 120); } } else if (k === 'down') { toast(this.sv ? 'It staggers! Keep moving.' : 'You are down. Get up.', 2500); } else if (k === 'ammo') { snd.ammo(); toast('Ammo +8 (' + a + ')', 1200); } else if (k === 'swing') { this.swingT = 0.45; snd.swing(); } else if (k === 'stun') { snd.stun(); toast(this.sv ? 'It recoils from the light' : 'The light burns!', 2000); } else if (k === 'exit') { toast('The gate is open. Run.', 5000); snd.ward(); } else if (k === 'over') { this.end(a); } }
  }
  end(win) { if (this.over) return; this.over = true; this.playing = false; if (document.pointerLockElement) document.exitPointerLock(); const won = win === this.role; $('en-t').textContent = won ? (this.sv ? 'You made it out' : 'The woods keep another') : (this.sv ? 'The woods keep you' : 'It slipped away'); $('en-b').textContent = win === 's' ? 'Five relics lit the ward and the gate opened.' : 'Three wounds. The Thornwood is quiet again.'; $('en-again').style.display = lobby && lobby.host ? 'inline-block' : 'none'; setTimeout(() => { if (G === this) show('end'); }, 900); }
  loop(now) {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.08, (now - this.last) / 1000); this.last = now; this.t += dt; if (!renderer) return;
    this.fpsT += dt; this.fpsN++; if (this.fpsT > 2) { const fps = this.fpsN / this.fpsT; this.fpsT = 0; this.fpsN = 0; if (qname === 'auto' && this.playing) { if (fps < 42 && renderer.getPixelRatio() > 0.5) { renderer.setPixelRatio(Math.max(0.5, renderer.getPixelRatio() - 0.15)); renderer.setSize(innerWidth, innerHeight, false); this.scene.fog.density *= 1.12; cam.far = Math.max(60, cam.far - 15); cam.updateProjectionMatrix(); } else if (fps > 58 && renderer.getPixelRatio() < 1) { renderer.setPixelRatio(Math.min(1, renderer.getPixelRatio() + 0.1)); renderer.setSize(innerWidth, innerHeight, false); } } }
    const s = this.snap; if (s) this.update(dt, s); this.draw(dt, s);
  }
  update(dt, s) {
    const me = this.sv ? s.s : s.m, op = this.sv ? s.m : s.s, sv = this.sv;
    if (this.playing && !this.over) { const inp = { f: (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s: (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), yaw: this.yaw, run: !!keys.ShiftLeft || !!keys.ShiftRight, x: this.me.x, z: this.me.z, fire: this.fire };
      this.gcd -= dt; this.shotT = Math.max(0, this.shotT - dt); if (sv) { inp.flash = wantFlash; inp.act = !!keys.KeyE; if (mouseDown && this.gcd <= 0 && (document.pointerLockElement || TOUCH)) { this.gcd = 0.32; if (me.ammo > 0 && me.stun <= 0) { this.fire = (this.fire + 1) % 1e6; inp.fire = this.fire; this.recoil = 1; this.mflash.visible = true; this.flashL.intensity = 8; setTimeout(() => { this.mflash.visible = false; this.flashL.intensity = 0; }, 50); this.pitch += 0.015; } else snd.dry(); } } else { inp.atk = mouseDown; inp.q = !!keys.KeyQ; inp.r = !!keys.KeyR; }
      this.sendT -= dt; if (this.sendT <= 0 || flashEdge) { this.sendT = 1 / 30; flashEdge = false; net.send({ t: 'in', i: inp }); }
      // prediction
      if (me.stun <= 0 && me.lunge) { SIM.move(this.map, this.me, -Math.sin(this.yaw) * 11 * dt, -Math.cos(this.yaw) * 11 * dt); } else if (me.stun <= 0 && Math.hypot(inp.f, inp.s) > 0.05 && me.v > 0) { const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), cx = Math.cos(this.yaw), cz = -Math.sin(this.yaw), l = Math.max(1, Math.hypot(inp.f, inp.s)); SIM.move(this.map, this.me, (fx * inp.f + cx * inp.s) / l * me.v * dt, (fz * inp.f + cz * inp.s) / l * me.v * dt); this.stepT -= dt * me.v; if (this.stepT <= 0) { this.stepT = 2.6; snd.step(me.v > 5.5 ? 1.6 : 1); } this.bob += dt * me.v * 1.7; }
    }
    const ex = me.x - this.me.x, ez = me.z - this.me.z, ed = Math.hypot(ex, ez); /* client-authoritative movement: the server adopts our position, so only snap on big divergences (teleport/start) */ if (ed > 9 || !this.playing || this.over) { this.me.x = me.x; this.me.z = me.z; }
    { const b = this.buf, tt = performance.now() - 120; if (b && b.length) { let i = b.length - 1; while (i > 0 && b[i - 1].t > tt) i--; const a = b[Math.max(0, i - 1)], c = b[i], k = c.t > a.t ? Math.max(0, Math.min(1.3, (tt - a.t) / (c.t - a.t))) : 1; this.opp.x = a.x + (c.x - a.x) * k; this.opp.z = a.z + (c.z - a.z) * k; let dy = c.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.opp.yaw = a.yaw + dy * Math.min(1, k); } }
    this.swingT = Math.max(0, this.swingT - dt); this.opShot = Math.max(0, (this.opShot || 0) - dt);
    this.pingFade = Math.max(0, this.pingFade - dt);
    if (sv) { this.heartT -= dt; if (this.heartT <= 0 && me.fear > 35) { this.heartT = 1.2 - me.fear * 0.008; snd.heart(me.fear); } snd.wind(0.04 + me.fear * 0.0006); }
  }
  draw(dt, s) {
    const sv = this.sv, me = s && (sv ? s.s : s.m), op = s && (sv ? s.m : s.s), w = this.w;
    if (s) {
      cam.position.set(this.me.x, 1.65 + Math.sin(this.bob) * 0.04, this.me.z); cam.rotation.order = 'YXZ'; cam.rotation.set(this.pitch, this.yaw, 0);
      // flashlight
      if (sv) { let q = 1; if (me.fear > 70 || me.bat < 18) q = Math.random() < 0.08 + (me.bat < 18 ? 0.25 : 0) + (me.fear - 70) * 0.004 ? 0.05 : 1; this.spot.intensity = me.fl && !me.dead ? 3.2 * q * (0.5 + 0.5 * Math.min(1, me.bat / 30)) * 60 : 0; this.spot.position.copy(cam.position); const f = new THREE.Vector3(0, 0, -1).applyEuler(cam.rotation); this.spot.target.position.copy(cam.position).addScaledVector(f, 10); }
      else this.spot.intensity = 0;
      // opponent
      const dist = Math.hypot(op.x - this.me.x, op.z - this.me.z);
      if (sv) { const m = w.mon; m.visible = dist < 60; m.position.set(this.opp.x, 0, this.opp.z); m.rotation.y = this.opp.yaw; const o = { v: op.v, run: op.run, lunge: op.lunge, stun: op.stun > 0, swingT: this.swingT }; this.real ? animReal(m, dt, o) : animMonster(m, dt, o); w.sv.visible = false; w.ping.visible = false; }
      else { const v = w.sv; v.visible = dist < 30 || this.pingFade > 0; v.position.set(this.opp.x, 0, this.opp.z); v.rotation.y = this.opp.yaw; v.userData.beam.visible = !!op.fl; const o = { v: op.v, run: op.run, shotT: this.opShot, hurt: op.hurt > 1 }; this.real ? animReal(v, dt, o) : animSurvivor(v, dt, o); w.mon.visible = false; w.ping.visible = this.pingFade > 0; if (this.pingPos) w.ping.position.set(this.pingPos.x, 6, this.pingPos.z); w.ping.material.opacity = Math.min(1, this.pingFade); }
      if (this.gun) { this.recoil = Math.max(0, (this.recoil || 0) - dt * 7); this.gun.position.set(0.24, -0.22 + Math.sin(this.bob) * 0.012 + this.recoil * 0.015, -0.5 + this.recoil * 0.08); this.gun.rotation.x = this.recoil * 0.12; }
      this.ammoM.forEach((o, i) => { o.visible = !!s.am[i] && Math.hypot(o.position.x - this.me.x, o.position.z - this.me.z) < 70; o.rotation.y = this.t * 1.2; });
      w.relics.forEach((r, i) => { r.g.visible = !s.rl[i]; r.m.rotation.y = this.t * 1.5; r.m.position.y = 1.1 + Math.sin(this.t * 2 + i) * 0.08; });
      w.ward.forEach((m, i) => m.visible = i < s.lit); w.wardGlow.scale.setScalar(2 + s.lit * 1.5 + Math.sin(this.t * 7) * 0.2); w.wardGlow.material.opacity = 0.2 + s.lit * 0.16;
      if (s.exit) { w.exitLight.visible = true; w.exitLight.scale.setScalar(7 + Math.sin(this.t * 3)); }
      this.sky.position.set(this.me.x, 0, this.me.z); this.sky.scale.setScalar(cam.far * 0.92 / 150); this.ward.intensity = 10 + s.lit * 5 + Math.sin(this.t * 9) * 1.2 + Math.sin(this.t * 3.1) * 1.5; if (w.sway) w.sway.value = this.t; if (this.fly) { const fp = this.fly.geometry.attributes.position; for (let i = 0; i < fp.count; i++) { fp.setXYZ(i, this.me.x + Math.sin(this.t * 0.3 + i * 12.9) * (6 + (i % 7) * 3), 0.6 + (i % 5) * 0.5 + Math.sin(this.t * 0.7 + i) * 0.3, this.me.z + Math.cos(this.t * 0.25 + i * 7.3) * (6 + (i % 5) * 4)); } fp.needsUpdate = true; this.fly.material.opacity = 0.5 + 0.4 * Math.sin(this.t * 2); }
      w.moon.position.set(this.me.x - 140, 150, this.me.z - 150); w.moon.lookAt(cam.position); w.stars.position.copy(cam.position); w.ring.position.x = SIM.SZ / 2;
      this.hud(me, op, s);
    }
    renderer.render(this.scene, cam);
  }
  hud(me, op, s) {
    const sv = this.sv; $('b1').style.width = (sv ? me.bat : me.st) + '%'; $('b1').style.background = sv ? (me.bat < 20 ? '#a8311f' : '#e6b565') : '#9bb7a6'; $('b2').style.width = (sv ? me.st : 100 - Math.min(100, me.pcd / 9 * 100)) + '%'; $('b3').style.width = (sv ? me.fear : 100 - Math.min(100, me.pcd / 9 * 100)) + '%';
    $('b3').style.background = sv ? '#a8311f' : '#c9854a'; if (sv) { $('abil').textContent = ''; } else $('abil').textContent = 'R lunge ' + (me.lcd > 0 ? me.lcd.toFixed(0) + 's' : 'ready') + '   Q roar ' + (me.rcd > 0 ? me.rcd.toFixed(0) + 's' : 'ready');
    const hp = sv ? Math.max(0, 100 - s.s.hit * 34) : me.hp; $('hp').style.width = hp + '%'; $('hp').style.background = hp > 60 ? '#5fa86a' : hp > 30 ? '#d8a23a' : '#c0392b'; $('hpn').textContent = Math.round(hp); $('ammo').style.display = sv ? 'block' : 'none'; if (sv) { $('ammo').innerHTML = '<b>' + me.ammo + '</b> rounds'; $('ammo').style.color = me.ammo < 4 ? '#e0674f' : '#e6e0c8'; }
    const hurt = sv ? s.s.hit : 0; $('obj').innerHTML = s.exit ? 'Reach the gate in the north-east' : (sv ? 'Relics ' + (s.rl.reduce((a, b) => a + b, 0)) + '/5 found · ' + s.lit + '/5 lit' + (s.s.fu ? ' · carrying ' + s.s.fu : '') : 'Wounds ' + s.s.hit + '/3 · wards lit ' + s.lit + '/5');
    $('vig').style.opacity = sv ? 0.55 + me.fear * 0.004 : 0.2; canvas.style.filter = sv ? (me.fear > 80 ? 'contrast(1.15) saturate(.7)' : 'none') : 'saturate(1.2) hue-rotate(-8deg) brightness(1.05)';
    $('prompt').textContent = sv && me.dead ? 'Flashlight dead: stand still and hold E' : sv && Math.hypot(SIM.CIRCLE.x - me.x, SIM.CIRCLE.z - me.z) < 12 && me.fu ? 'Walk into the stones' : '';
    this.minimap(me, op, s);
  }
  minimap(me, op, s) {
    const c = $('mm'), g = c.getContext('2d'), R = 88, sv = this.sv, rad = sv ? 38 : 75, sc = R / rad, px = this.me.x, pz = this.me.z, yaw = this.yaw; g.clearRect(0, 0, 176, 176); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 6.283); g.clip(); g.fillStyle = sv ? '#0a1411' : '#10302b'; g.fillRect(0, 0, 176, 176);
    g.translate(R, R); g.rotate(yaw); const P = (x, z) => [(x - px) * sc, (z - pz) * sc];
    g.fillStyle = sv ? '#162a20' : '#2a5a48'; for (const t of this.map.trees) { if (Math.abs(t.x - px) > rad || Math.abs(t.z - pz) > rad) continue; const [x, y] = P(t.x, t.z); g.fillRect(x - 1, y - 1, 2, 2); }
    g.fillStyle = sv ? '#233' : '#365a66'; g.beginPath(); let f = true; for (let z = Math.max(0, pz - rad); z < Math.min(200, pz + rad); z += 4) { const [x, y] = P(this.map.creek(z), z); f ? g.moveTo(x, y) : g.lineTo(x, y); f = false; } g.strokeStyle = sv ? '#1d3a4a' : '#3d8aa5'; g.lineWidth = 3; g.stroke();
    const L = this.map.lodge, [lx, ly] = P(L.x - L.w / 2, L.z - L.d / 2); g.strokeStyle = '#8a7a5a'; g.lineWidth = 1; g.strokeRect(lx, ly, L.w * sc, L.d * sc);
    const mark = (x, z, col, r, edge) => { let [mx, my] = P(x, z); const d = Math.hypot(mx, my), lim = R - 8; if (d > lim) { if (!edge) return; mx *= lim / d; my *= lim / d; } g.fillStyle = col; g.beginPath(); g.arc(mx, my, r, 0, 6.283); g.fill(); };
    mark(SIM.CIRCLE.x, SIM.CIRCLE.z, '#e6b565', 5, true); if (s.exit) mark(SIM.EXIT.x, SIM.EXIT.z, '#6ad0ff', 5, true);
    if (sv) { this.map.poi.forEach((p, i) => { if (!s.rl[i] && Math.hypot(p.x - px, p.z - pz) < 26) mark(p.x, p.z, '#ffd27a', 3, false); }); const dm = Math.hypot(op.x - px, op.z - pz); if (dm < 22) mark(op.x, op.z, 'rgba(210,50,30,' + (0.4 + 0.4 * Math.sin(this.t * 8)) + ')', 4, false); }
    else { this.map.poi.forEach((p, i) => { if (!s.rl[i]) mark(p.x, p.z, '#8a7a4a', 2.5, false); }); if (this.pingFade > 0 && this.pingPos) { mark(this.pingPos.x, this.pingPos.z, 'rgba(255,90,60,' + Math.min(1, this.pingFade) + ')', 5 + (2.2 - this.pingFade) * 6, true); } }
    g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(R, R - 7); g.lineTo(R - 5, R + 5); g.lineTo(R + 5, R + 5); g.fill();
  }
}
// ---- touch screens (phones/tablets): joystick + drag-look + role buttons, no pointer lock (see ../shared/touch.js)
initTouch({ active: () => G && G.playing && !G.over && !document.querySelector('.ov.on'), look: (dy, dp) => { G.yaw -= dy; G.pitch = Math.max(-1.3, Math.min(1.3, G.pitch - dp)); },
  buttons: () => G && G.role === 'm' ? [{ label: 'Strike', mouse: true, big: true }, { label: 'Lunge', key: 'KeyR' }, { label: 'Roar', key: 'KeyQ' }, { label: 'Sprint', key: 'ShiftLeft', toggle: true }]
    : [{ label: 'Shoot', mouse: true, big: true }, { label: 'Light', key: 'KeyF' }, { label: 'Crank (hold)', key: 'KeyE' }, { label: 'Run', key: 'ShiftLeft', toggle: true }],
  pause: () => show('pause'),
  css: '#bars{left:50%!important;bottom:calc(8px + env(safe-area-inset-bottom))!important;transform:translateX(-50%) scale(.85);transform-origin:bottom center}#mm{top:calc(10px + env(safe-area-inset-top))!important;right:calc(10px + env(safe-area-inset-right))!important;bottom:auto!important;width:110px!important;height:110px!important}#ammo{right:calc(12px + env(safe-area-inset-right))!important;bottom:auto!important;top:calc(128px + env(safe-area-inset-top));font-size:15px!important;background:none!important;border:0!important;padding:0!important}' });
