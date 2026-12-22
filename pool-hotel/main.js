import * as THREE from './vendor/three.module.min.js';
import { buildWorld, buildDoor, POOL, WL, SUN, SUN_E, STEPS, poolFloor, inPool, BAKE_RANGE } from './world.js?v=3';
import { Water, waterSurface, poolShell, U } from './water.js?v=3';
import { makeTextures } from './textures.js?v=3';
import { makeSky, makeMaterials, glassMaterial, Frame } from './render.js?v=3';
import { Sound } from './audio.js?v=3';

const $ = id => document.getElementById(id), canvas = $('c'), qs = new URLSearchParams(location.search);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), tick = () => new Promise(r => setTimeout(r, 0));
const fail = e => { console.error(e); $('err').style.display = 'grid'; };

async function boot() {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
  const snd = new Sound(); await tick();
  const T = makeTextures(Math.min(8, r.capabilities.getMaxAnisotropy())); await tick();
  const bakeData = new Uint8Array(await (await fetch(new URL('./bake.bin?v=3', import.meta.url))).arrayBuffer());
  const { B, doors, windows, bell, spawn } = buildWorld(), mats = makeMaterials(T), sky = makeSky(r);
  const scene = new THREE.Scene(), over = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1, .05, 300); cam.rotation.order = 'YXZ';
  scene.background = sky.cube; scene.environment = sky.env;

  // ---- static world
  let off = 0; const total = Object.values(B.g).reduce((s, g) => s + g.count * 3, 0), baked = total === bakeData.length;
  if (!baked) console.warn('bake.bin does not match world.js; run tools/bake.mjs');
  for (const [m, G] of Object.entries(B.g)) {
    const g = G.toBuffer(), n = G.count * 3; g.setAttribute('bake', new THREE.BufferAttribute(baked ? bakeData.slice(off, off + n) : new Uint8Array(n).fill(80), 3, true)); off += n;
    const me = new THREE.Mesh(g, mats[m]); me.castShadow = m !== 'glow' && m !== 'far'; me.receiveShadow = m !== 'glow'; me.matrixAutoUpdate = false; scene.add(me);
  }
  const constBake = (g, e) => { const n = g.attributes.position.count, a = new Uint8Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = 255 * Math.sqrt(e[i % 3] / BAKE_RANGE); g.setAttribute('bake', new THREE.BufferAttribute(a, 3, true)); return g; };
  scene.add(poolShell());
  const sun = new THREE.DirectionalLight(new THREE.Color(...SUN_E), 1); sun.position.copy(SUN).multiplyScalar(40).add(new THREE.Vector3(0, 0, 5)); sun.target.position.set(0, 0, 5); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 14, bottom: -14, near: 5, far: 75 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .025; scene.add(sun, sun.target);

  // ---- grass blades near the paving
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([-.012, 0, 0, .012, 0, 0, .02, .09, .015], 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute([.45, .5, .4, .45, .5, .4, 1.25, 1.2, 1], 3)); constBake(bg, [1.3, 1.6, 1.9]);
  const NB = 26000, blades = new THREE.InstancedMesh(bg, mats.leaf, NB), dm = new THREE.Object3D(), bc = new THREE.Color(); let bi = 0;
  while (bi < NB) { const x = (Math.random() * 2 - 1) * 15.9, z = -6.8 + Math.random() * 24.3; if ((Math.abs(x) < 9.55 && z > 0 && z < 15.25) || (Math.abs(x) < 11.05 && z < .05)) continue; dm.position.set(x, -.015, z); dm.rotation.set(Math.random() * .5 - .25, Math.random() * 6.3, Math.random() * .5 - .25); dm.scale.set(1, .5 + Math.random() * .8, 1); dm.updateMatrix(); blades.setMatrixAt(bi, dm.matrix); const s = .7 + Math.random() * .6; bc.setRGB(.95 * s, .95 * s, .8 * s); blades.setColorAt(bi++, bc); }
  blades.receiveShadow = true; blades.frustumCulled = false; scene.add(blades);

  // ---- sign
  { const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const x = c.getContext('2d'); x.font = '600 128px "Avenir Next","Segoe UI",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; try { x.letterSpacing = '26px'; } catch { /* optional */ } x.fillStyle = '#fff'; x.fillText('HOTEL LIDO', 524, 86); const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
    const g = new THREE.PlaneGeometry(7.2, 1.125), back = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, alphaTest: .5, color: 0x1c1512 })); back.position.set(.03, 7.3, .1); const s = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, alphaTest: .5, color: new THREE.Color(5.5, 3.3, 1.5) })); s.position.set(0, 7.33, .16); scene.add(back, s); }
  // room numbers
  const plate = n => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#b98a45'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#2a1c10'; x.font = '600 44px "Avenir Next","Segoe UI",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 64, 35); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, roughness: .4, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .3 }); return m; };

  // ---- glass + doors
  const glass = glassMaterial(sky.cube), pane = (w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); m.renderOrder = 2; over.add(m); return m; };
  for (const w of windows) pane(w[1] - w[0] - .1, w[3] - w[2] - .1).position.set((w[0] + w[1]) / 2, (w[2] + w[3]) / 2, -.09);
  for (const d of doors) {
    d.g = new THREE.Group(); d.g.position.set(d.x, 0, d.z); d.a = d.to = 0; for (const [m, G] of Object.entries(buildDoor(d).g)) { const me = new THREE.Mesh(constBake(G.toBuffer(), d.type === 'glass' ? [1.7, 1.5, 1.4] : [1.5, 1.2, .9]), mats[m]); me.castShadow = me.receiveShadow = true; d.g.add(me); }
    if (d.num) for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.2, .1), plate(d.num)); p.position.set(d.w / 2, 1.55 + .47, s * .024); if (s < 0) p.rotation.y = Math.PI; d.g.add(p); }
    if (d.type === 'glass') { d.pane = new THREE.Group(); d.pane.position.copy(d.g.position); const p = pane(d.w - .18, d.h - .34); p.position.set(d.w / 2, (d.h - .1 + .24) / 2, 0); d.pane.add(p); over.add(d.pane); }
    scene.add(d.g);
  }
  const poseDoor = d => { d.g.rotation.y = d.base + d.a; if (d.pane) d.pane.rotation.y = d.g.rotation.y; }; doors.forEach(poseDoor);

  // ---- water, floats, droplets
  const water = new Water(r, T.tile[0]), frame = new Frame(r, scene, over, cam), surface = waterSurface(frame.refl); surface.renderOrder = 1; over.add(surface);
  const floats = [];
  { const g = new THREE.SphereGeometry(.24, 48, 32).toNonIndexed(), P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) { const k = i - i % 3, x = P.getX(k) + P.getX(k + 1) + P.getX(k + 2), z = P.getZ(k) + P.getZ(k + 1) + P.getZ(k + 2), y = Math.abs(P.getY(k) + P.getY(k + 1) + P.getY(k + 2)) / 3; const s = Math.floor((Math.atan2(z, x) + Math.PI + 1e-4) / (Math.PI / 3)); c.push(...(y > .228 ? [.9, .88, .82] : [[.85, .1, .05], [.9, .88, .82], [.95, .55, .06], [.9, .88, .82], [.04, .3, .5], [.9, .88, .82]][s % 6])); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); constBake(g, [1.9, 1.9, 2]);
    const m = new THREE.Mesh(g, mats.toy); floats.push({ m, r: .24, h: .24, eq: .2, p: new THREE.Vector3(.6, WL + .1, 7.6), v: new THREE.Vector3(.12, 0, .05), ball: true, mass: .4 }); }
  { const g = new THREE.TorusGeometry(.4, .14, 20, 60).rotateX(Math.PI / 2), P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) c.push(...(Math.floor((Math.atan2(P.getZ(i), P.getX(i)) + Math.PI + .02) / (Math.PI / 5)) % 2 ? [.92, .3, .27] : [.92, .89, .84])); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); constBake(g, [1.9, 1.9, 2]);
    floats.push({ m: new THREE.Mesh(g, mats.toy), r: .54, h: .14, eq: .28, p: new THREE.Vector3(-2.2, WL + .06, 9.8), v: new THREE.Vector3(-.05, 0, .06), mass: .8, spin: .15, tilt: new THREE.Vector2() }); }
  for (const f of floats) { f.m.castShadow = f.m.receiveShadow = true; f.last = f.p.clone(); scene.add(f.m); }
  const ND = 260, dropM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xdff2f5, roughness: .08, emissive: 0x9fc4cc, emissiveIntensity: .45 }), ND), D = Array.from({ length: ND }, () => ({ l: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); dropM.frustumCulled = false; dropM.visible = false; scene.add(dropM); let dn = 0;
  const spray = (x, z, n, up, out, rad) => { for (let i = 0; i < n; i++) { const d = D[dn = (dn + 1) % ND], a = Math.random() * 6.283, k = .4 + Math.random() * .8; d.p.set(x + Math.cos(a) * rad, WL + .03, z + Math.sin(a) * rad); d.v.set(Math.cos(a) * out * k, up * (.35 + Math.random() * .8), Math.sin(a) * out * k); d.s = .006 + Math.random() * .013; d.l = 2.5; } };
  const splash = (x, z, a) => { water.drop(x, z, .18 + a * .45, -.07 - a * .2); if (a > .5) water.drop(x, z, .22, .16); spray(x, z, Math.round(8 + a * 90), 1.3 + a * 3, .5 + a * 1.6, .06 + a * .25); snd.splash(a); };

  // ---- quality
  let mode = qs.get('q') ?? 'auto', q = 2, scale = 1; if (!['auto', '0', '1', '2'].includes(mode)) mode = 'auto'; $('q').value = mode;
  const applyQ = () => { frame.resize(innerWidth, innerHeight, q, scale); water.setQuality(q); const s = [1024, 2048, 2048][q]; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; } r.shadowMap.needsUpdate = true; U.uShimmer.value = q ? 1 : 0; blades.count = [6000, 16000, NB][q]; };
  const setMode = m => { mode = m; scale = 1; q = m === 'auto' ? 2 : +m; applyQ(); ft = 0; fn = -20; };
  let ft = 0, fn = -20; setMode(mode); $('q').onchange = e => setMode(e.target.value); addEventListener('resize', () => frame.resize(innerWidth, innerHeight, q, scale));
  const autoQ = dt => { if (mode !== 'auto' || document.hidden) return; if (++fn <= 0) return; ft += dt; if (fn >= 60 || ft > 3) { const ms = ft / fn * 1000; fn = 0; ft = 0; if (ms > 25) { if (q) { q--; applyQ(); } else if (scale > .5) { scale = Math.max(.5, scale - .2); applyQ(); } fn = -20; } } };

  // ---- player
  const P = { p: new THREE.Vector3(...spawn), v: new THREE.Vector3(), yaw: Math.PI, pitch: -.04, eye: 1.62, swim: false, ey: 0, ground: true, bob: 0, stepD: 0, wasWet: 0 }, RAD = .27, keys = {};
  let playing = false, locked = false, camY = 1.62, touch = null, joy = { x: 0, y: 0 }, holding = false;
  const doorHit = d => { const t = d.base + d.a, dx = Math.cos(t), dz = -Math.sin(t), rx = P.p.x - d.x, rz = P.p.z - d.z, k = clamp(rx * dx + rz * dz, 0, d.w), nx = rx - dx * k, nz = rz - dz * k, l = Math.hypot(nx, nz); return l < RAD + .03 && P.p.y < d.h ? [nx / (l || 1), nz / (l || 1), RAD + .03 - l] : null; };
  function collide(doorsToo = true) {
    let sup = inPool(P.p.x, P.p.z) ? poolFloor(P.p.x) : 0; const p = P.p, st = P.swim ? .1 : p.y < -.02 ? .45 : .36; // the top pool step is .38 below the deck
    for (let it = 0; it < 2; it++) for (const b of B.col) {
      if (p.x < b[0] - RAD || p.x > b[3] + RAD || p.z < b[2] - RAD || p.z > b[5] + RAD || b[1] > p.y + 1.7) continue;
      if (b[4] <= p.y + st) { if (b[4] > sup && p.x > b[0] - .12 && p.x < b[3] + .12 && p.z > b[2] - .12 && p.z < b[5] + .12) sup = b[4]; continue; }
      const cx = clamp(p.x, b[0], b[3]), cz = clamp(p.z, b[2], b[5]); let dx = p.x - cx, dz = p.z - cz, l = Math.hypot(dx, dz);
      if (l > 1e-6) { if (l < RAD) { p.x += dx / l * (RAD - l); p.z += dz / l * (RAD - l); } } else { const e = [p.x - b[0], b[3] - p.x, p.z - b[2], b[5] - p.z], m = e.indexOf(Math.min(...e)); if (m === 0) p.x = b[0] - RAD; else if (m === 1) p.x = b[3] + RAD; else if (m === 2) p.z = b[2] - RAD; else p.z = b[5] + RAD; }
    }
    if (doorsToo) for (const d of doors) { const h = doorHit(d); if (h) { p.x += h[0] * h[2]; p.z += h[1] * h[2]; } }
    if (p.y < -st && inPool(p.x, p.z, -.02)) { p.x = clamp(p.x, POOL.x0 + RAD, POOL.x1 - RAD); p.z = clamp(p.z, POOL.z0 + RAD, POOL.z1 - RAD); if (!P.swim && p.x < STEPS[2][1] + RAD) { for (const s of STEPS) if (s[2] > p.y + st && p.x < s[1] + RAD * .5) p.x = Math.max(p.x, s[1] + RAD * .5); } }
    return sup;
  }
  const nearEdge = () => Math.min(P.p.x - POOL.x0, POOL.x1 - P.p.x, P.p.z - POOL.z0, POOL.z1 - P.p.z) < .5;
  function movePlayer(dt) {
    const p = P.p, v = P.v; let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y, s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x; const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    const run = keys.ShiftLeft || keys.ShiftRight, jump = keys.Space, dive = keys.KeyC, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), pool = inPool(p.x, p.z), fl = pool ? poolFloor(p.x) : 0, wet = pool ? clamp(WL - p.y, 0, 1.6) : 0;
    const x0 = p.x, z0 = p.z, sp = P.swim ? (run ? 2.3 : 1.6) : (run ? 4.6 : 2.7) * (1 - .55 * Math.min(1, wet / 1.0)), ac = 1 - Math.exp(-dt * (P.swim ? 2.6 : P.ground ? 13 : 2.5));
    v.x += ((-sy * f + cy * s) * sp - v.x) * ac; v.z += ((-cy * f - sy * s) * sp - v.z) * ac;
    if (P.swim) {
      const wave = water.height(p.x, p.z), top = wave + .13; let t = 0; if (dive) t = -1.7; else if (jump) t = 1.7; else if (f > 0 && P.pitch < -.45) t = Math.sin(P.pitch) * 1.7 * f; else if (P.ey < top) t = P.ey < top - .7 ? .55 : (top - P.ey) * 2.2;
      v.y += (t - v.y) * (1 - Math.exp(-dt * 4)); p.x += v.x * dt; p.z += v.z * dt; P.ey += v.y * dt; if (P.ey > top) { P.ey += (top - P.ey) * Math.min(1, dt * 8); if (v.y > 0) v.y *= .8; }
      P.ey = Math.max(P.ey, fl + .4); P.eye = clamp(P.ey - fl, .4, 1.62); p.y = P.ey - P.eye; collide();
      if (jump && nearEdge() && P.ey > top - .25) { P.swim = false; v.y = 6.5; P.eye = 1.62; p.y = Math.max(P.ey - 1.62, fl); P.hop = .7; snd.splash(.25); }
      else if (!dive && poolFloor(p.x) > WL - 1.42 && P.ey > WL - .02) { P.swim = false; v.y = 0; p.y = poolFloor(p.x); P.eye = Math.max(.4, P.ey - p.y); } // shallow: stand up
      else if (!inPool(p.x, p.z)) P.swim = false;
    } else {
      P.hop = Math.max(0, (P.hop || 0) - dt); v.y -= (wet > .9 && P.hop <= 0 ? 3 : 11) * dt; if (wet > .4 && v.y < -1 && P.hop <= 0) v.y += (-1 - v.y) * Math.min(1, dt * 7);
      if (jump && P.ground) { v.y = wet > .5 ? 4.2 + 1.65 * wet : 3.9; if (wet > .5) P.hop = .7; P.ground = false; }
      p.x += v.x * dt; p.z += v.z * dt; const py = p.y; p.y += v.y * dt; const sup = collide();
      if (p.y <= sup || (P.ground && v.y <= 0 && p.y - sup < .36)) { if (!P.ground && v.y < -2.5 && !wet) snd.step('hard'); p.y = p.y < sup ? Math.min(sup, py + Math.max(dt * 4, 0) + .0) : Math.max(sup, p.y - dt * 3); if (p.y < sup - .5) p.y = sup; v.y = 0; P.ground = true; } else P.ground = false;
      P.eye += (1.62 - P.eye) * Math.min(1, dt * 6);
      const wn = inPool(p.x, p.z) ? WL - p.y : 0; if (inPool(p.x, p.z) && P.hop <= 0 && ((wn > 1.42 && poolFloor(p.x) < WL - 1.42) || (dive && wn > .7))) { P.swim = true; P.ey = p.y + P.eye; }
      const moved = Math.hypot(p.x - x0, p.z - z0); if (P.ground && moved > 0) { P.stepD += moved; P.bob += moved; if (P.stepD > (run ? 1.05 : .74)) { P.stepD = 0; const out = Math.abs(p.x) > 9.6 || p.z > 15.2; snd.step(wn > .08 ? 'wade' : p.z > 0 && out ? 'grass' : 'hard'); if (wn > .05) spray(p.x, p.z, 3, 1, .5, .15); } }
    }
    const w1 = inPool(p.x, p.z) && p.y < WL ? 1 : 0; // entering the water
    if (w1 && !P.wasWet && (v.y < -1.2)) { const a = clamp(-v.y / 5.5, .2, 1); splash(p.x, p.z, a); } P.wasWet = w1;
    const headUp = p.y + 1.7 > WL && (!P.swim || P.ey > WL - .6), mv = Math.hypot(p.x - x0, p.z - z0); if (w1 && headUp && mv > 1e-4) { P.acc = (P.acc || 0) + mv; if (P.acc > .05) { const k = clamp(P.acc / dt * .0011, 0, .035) * (P.swim ? .8 : 1) * Math.min(1, dt * 60); water.displace(P.lx ?? x0, P.lz ?? z0, p.x, p.z, .26, k + .006); P.acc = 0; P.lx = p.x; P.lz = p.z; } } else { P.lx = p.x; P.lz = p.z; }
    p.x = clamp(p.x, -15.7, 15.7); p.z = clamp(p.z, -6.75, 17.3);
  }

  function moveDoors(dt) { for (const d of doors) { const e = d.to - d.a; if (Math.abs(e) < .001) { if (e) { d.a = d.to; poseDoor(d); r.shadowMap.needsUpdate = true; if (!d.a) snd.thud(); } continue; } const old = d.a; d.a += Math.sign(e) * Math.min(Math.abs(e), dt * clamp(Math.abs(e) * 4.5, .35, 2.4)); if (doorHit(d)) { const o = P.p.clone(); collide(); const h = doorHit(d); if (h && h[2] > .015) { P.p.copy(o); d.a = old; } } poseDoor(d); r.shadowMap.needsUpdate = true; } }
  const useDoor = d => { const n = d.base, side = Math.sin(n) * (P.p.x - d.x) + Math.cos(n) * (P.p.z - d.z), open = d.to === 0; for (const e of doors) if (e.set === d.set) { const s = Math.sin(e.base) * (P.p.x - e.x) + Math.cos(e.base) * (P.p.z - e.z); e.to = open ? (s > 0 ? 1 : -1) * 1.62 : 0; } snd.door(open); return side; };

  const qt = new THREE.Quaternion(), ax = new THREE.Vector3(), e1 = .15;
  function moveFloats(dt) {
    let any = false;
    for (const f of floats) {
      const p = f.p, v = f.v, pool = inPool(p.x, p.z, -.02) && p.y < .35;
      if (pool) { const h = water.height(p.x, p.z) + .006 * Math.sin(U.uTime.value * 1.3 + p.x), sub = clamp((h - (p.y - f.h)) / (2 * f.h), 0, 1), gx = (water.height(p.x + .3, p.z) - water.height(p.x - .3, p.z)) / .6, gz = (water.height(p.x, p.z + .3) - water.height(p.x, p.z - .3)) / .6;
        if (sub > 0 && v.y < -1.4 && !f.wet) splash(p.x, p.z, clamp(-v.y / 9, .1, .5)); f.wet = sub > 0; v.y += (9.8 * (Math.min(sub / f.eq, 3) - 1) - v.y * (sub > 0 ? 5 : 0)) * dt; v.x -= gx * 7 * dt; v.z -= gz * 7 * dt; const k = Math.exp(-dt * (sub > 0 ? .55 : .05)); v.x *= k; v.z *= k; v.x += Math.sin(U.uTime.value * .21 + f.r * 9) * .012 * dt; v.z += Math.cos(U.uTime.value * .17 + f.r * 5) * .012 * dt;
        if (f.tilt) { f.tilt.x += (gx - f.tilt.x) * Math.min(1, dt * 7); f.tilt.y += (gz - f.tilt.y) * Math.min(1, dt * 7); }
        const m = f.r * .98; if (p.y - f.h < .03) { if (p.x < POOL.x0 + m) { p.x = POOL.x0 + m; v.x = Math.abs(v.x) * .6; } if (p.x > POOL.x1 - m) { p.x = POOL.x1 - m; v.x = -Math.abs(v.x) * .6; } if (p.z < POOL.z0 + m) { p.z = POOL.z0 + m; v.z = Math.abs(v.z) * .6; } if (p.z > POOL.z1 - m) { p.z = POOL.z1 - m; v.z = -Math.abs(v.z) * .6; } }
      } else { f.wet = false; v.y -= 9.8 * dt; if (p.y <= f.h + .001 && v.y <= 0) { if (v.y < -.8) snd.bounce(-v.y); v.y = v.y < -.6 ? -v.y * (f.ball ? .62 : .2) : 0; p.y = f.h; const k = Math.exp(-dt * (f.ball ? .7 : 4)); v.x *= k; v.z *= k; } if (f.tilt) f.tilt.multiplyScalar(Math.exp(-dt * 5)); }
      // player, doors, furniture
      const dx = p.x - P.p.x, dz = p.z - P.p.z, l = Math.hypot(dx, dz), m = f.r + RAD; if (playing && l < m && p.y + f.h > P.p.y && p.y - f.h < P.p.y + P.eye + .1) { const nx = dx / (l || 1), nz = dz / (l || 1), rel = (P.v.x - v.x) * nx + (P.v.z - v.z) * nz; p.x += nx * (m - l); p.z += nz * (m - l); if (rel > 0) { v.x += nx * rel * 1.15; v.z += nz * rel * 1.15; if (f.ball && !pool) v.y += rel * .35; } }
      if (!pool) for (const b of B.col) { if (b[4] < p.y - f.h + .02 || b[1] > p.y + f.h) continue; const cx = clamp(p.x, b[0], b[3]), cz = clamp(p.z, b[2], b[5]), ex = p.x - cx, ez = p.z - cz, d = Math.hypot(ex, ez); if (d < f.r && d > 1e-5) { const nx = ex / d, nz = ez / d, k = v.x * nx + v.z * nz; p.x += nx * (f.r - d); p.z += nz * (f.r - d); if (k < 0) { v.x -= 1.6 * k * nx; v.z -= 1.6 * k * nz; } } }
      p.addScaledVector(v, dt); p.x = clamp(p.x, -15.6, 15.6); p.z = clamp(p.z, -6.6, 17.2);
      if (f.ball) { const s = Math.hypot(v.x, v.z); if (s > .003) { ax.set(v.z / s, 0, -v.x / s); f.m.quaternion.premultiply(qt.setFromAxisAngle(ax, s * dt / f.r * (pool ? .5 : 1))); } } else { f.yaw = (f.yaw || 0) + f.spin * dt * (pool ? 1 : 0); f.m.rotation.set(f.tilt.y * e1 * 5, f.yaw, -f.tilt.x * e1 * 5, 'XZY'); }
      f.m.position.copy(p); const mv = p.distanceTo(f.last); if (mv > .012) { if (f.wet) water.displace(f.last.x, f.last.z, p.x, p.z, f.r * .9, clamp(mv * .22, .001, .03)); f.last.copy(p); any = true; }
    }
    const [a, b] = floats, dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, l = Math.hypot(dx, dz), m = a.r + b.r; if (l < m && l > .01 && Math.abs(a.p.y - b.p.y) < .3) { const nx = dx / l, nz = dz / l, k = (a.v.x - b.v.x) * nx + (a.v.z - b.v.z) * nz; a.p.x -= nx * (m - l) * .6; a.p.z -= nz * (m - l) * .6; b.p.x += nx * (m - l) * .4; b.p.z += nz * (m - l) * .4; if (k > 0) { a.v.x -= nx * k; a.v.z -= nz * k; b.v.x += nx * k * .5; b.v.z += nz * k * .5; } }
    if (any) r.shadowMap.needsUpdate = true;
  }
  function moveDrops(dt) { let live = 0; for (const d of D) { if (d.l <= 0) continue; d.l -= dt; d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); const pool = inPool(d.p.x, d.p.z); if (d.p.y < (pool ? WL : .005) && d.v.y < 0) { if (pool && Math.random() < .4) water.drop(d.p.x, d.p.z, .09, -.012); d.l = 0; continue; } dm.position.copy(d.p); dm.rotation.set(0, 0, 0); dm.scale.set(d.s, d.s * 1.3, d.s); dm.updateMatrix(); dropM.setMatrixAt(live++, dm.matrix); } dropM.count = live; dropM.visible = live > 0; dropM.instanceMatrix.needsUpdate = true; }

  // ---- interaction
  const ray = new THREE.Ray(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3(), bx = new THREE.Box3(), im = new THREE.Matrix4(), lr = new THREE.Ray();
  function aim(x = 0, y = 0) { ray.origin.copy(cam.position); ray.direction.set(x, y, .5).unproject(cam).sub(ray.origin).normalize(); }
  function pick() {
    let best = { k: null, d: 14 }; const under = cam.position.y < WL;
    for (const b of B.occ) { bx.min.fromArray(b.b); bx.max.fromArray(b.b, 3); const h = ray.intersectBox(bx, tmp); if (h) { const d = h.distanceTo(ray.origin); if (d > .02 && d < best.d) best = { k: null, d }; } }
    bx.min.set(bell[0] - .1, bell[1] - .05, bell[2] - .1); bx.max.set(bell[0] + .1, bell[1] + .08, bell[2] + .1); if (ray.intersectBox(bx, tmp)) { const d = tmp.distanceTo(ray.origin); if (d < 2.6 && d < best.d + .15) best = { k: 'bell', d }; }
    for (const o of doors) { o.g.updateMatrixWorld(); im.copy(o.g.matrixWorld).invert(); lr.copy(ray).applyMatrix4(im); bx.min.set(0, 0, -.05); bx.max.set(o.w, o.h, .05); if (lr.intersectBox(bx, tmp)) { const d = tmp.distanceTo(lr.origin); if (d < best.d + .06) best = { k: d < 2.9 ? 'door' : null, d, o }; } }
    for (const f of floats) { tmp.copy(f.p).sub(ray.origin); const t = tmp.dot(ray.direction), m = tmp.lengthSq() - t * t; if (t > 0 && m < f.r * f.r && t - f.r < best.d) { best = { k: t < 9 ? 'float' : null, d: Math.max(.1, t - f.r), o: f }; } }
    if (ray.direction.y < 0 !== under) { const t = (WL - ray.origin.y) / ray.direction.y, x = ray.origin.x + ray.direction.x * t, z = ray.origin.z + ray.direction.z * t; if (t > 0 && t < best.d && inPool(x, z)) best = { k: 'water', d: t, x, z }; }
    return best;
  }
  let lastDrag = null;
  function use(first) { const h = pick(); if (h.k === 'water') { if (first) { splash(h.x, h.z, .12); snd.drip(); } else if (lastDrag) { const m = Math.hypot(h.x - lastDrag.x, h.z - lastDrag.z); if (m > .04) { if (m < 1.5) water.displace(lastDrag.x, lastDrag.z, h.x, h.z, .16, .035); if (m > .25 && Math.random() < .2) snd.drip(); } else return; } lastDrag = h; } else { lastDrag = null; if (first && h.k === 'door') useDoor(h.o); if (first && h.k === 'bell') snd.bell(); if (first && h.k === 'float') { const f = h.o; f.v.x += ray.direction.x * 1.5 / (f.mass + .5); f.v.z += ray.direction.z * 1.5 / (f.mass + .5); f.v.y += .9; if (f.wet) splash(f.p.x, f.p.z, .15); else snd.bounce(2); } } return h; }
  const hint = $('hint'), dot = $('dot'), label = h => h.k === 'door' ? (h.o.to ? 'Close door' : 'Open door') : h.k === 'bell' ? 'Ring bell' : h.k === 'float' ? 'Push' : '';
  const toast = (s, ms = 4000) => { $('toast').textContent = s; $('toast').style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').style.opacity = 0, ms); };

  // ---- input
  let lockT = 0;
  const lock = () => { if (touch !== null) return; try { const p = canvas.requestPointerLock(); p?.catch?.(() => {}); } catch { /* drag to look still works; next click retries */ } };
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; lockT = performance.now() + 150; if (!locked) { holding = false; if (playing) toast('Click to capture the mouse again'); } });
  const look = (dx, dy, k = .0022) => { P.yaw -= dx * k; P.pitch = clamp(P.pitch - dy * k, -1.52, 1.52); };
  document.addEventListener('mousemove', e => { if (locked && playing && performance.now() > lockT) look(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200)); });
  const ptr = new Map(); canvas.addEventListener('contextmenu', e => e.preventDefault());
  const toN = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  canvas.addEventListener('pointerdown', e => { if (!playing) return; if (locked) { aim(); use(true); holding = true; return; } try { canvas.setPointerCapture(e.pointerId); } catch { /* gone */ } const t = e.pointerType === 'touch'; if (t) { touch = true; document.querySelectorAll('.touch').forEach(b => b.classList.add('show')); } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, m: 0, t: performance.now(), joy: t && e.clientX < innerWidth * .4 && e.clientY > innerHeight * .4 }); });
  canvas.addEventListener('pointermove', e => { const s = ptr.get(e.pointerId); if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; s.x = e.clientX; s.y = e.clientY; s.m += Math.abs(dx) + Math.abs(dy); if (s.joy) { joy.x = clamp((s.x - s.sx) / 50, -1, 1); joy.y = clamp((s.y - s.sy) / 50, -1, 1); } else if (s.m > 5) look(-dx, -dy, e.pointerType === 'touch' ? .006 : .0045); });
  const up = e => { holding = false; const s = ptr.get(e.pointerId); if (!s) return; ptr.delete(e.pointerId); if (s.joy) joy = { x: 0, y: 0 }; if (e.type === 'pointerup' && s.m < 7 && performance.now() - s.t < 600) { const n = toN(e); aim(...n); use(true); lastDrag = null; if (e.pointerType === 'mouse') lock(); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', e => { if (!playing || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = true; if (e.code === 'KeyE') { aim(); use(true); holding = true; } if (e.code === 'KeyM') toast(snd.mute() ? 'Sound off' : 'Sound on', 1200); });
  addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyE') holding = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; holding = false; });
  for (const [id, k] of [['bj', 'Space'], ['bd', 'KeyC']]) { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { keys[k] = false; }); }
  if (matchMedia('(pointer:coarse)').matches) $('keys').innerHTML = '<span class="key">Left thumb</span><span>walk</span><span class="key">Right thumb</span><span>look</span><span class="key">Tap</span><span>doors, water, floats</span>';
  $('go').onclick = () => { playing = true; document.body.classList.add('playing'); $('start').classList.add('off'); $('start').inert = true; $('go').blur(); canvas.focus(); snd.start(); fade = 1; lock(); toast('Room 101. The glass door leads to the pool.', 6000); };

  // ---- loop
  let last = performance.now(), fade = 1, n = 0, dripT = 3;
  function step(dt) { U.uTime.value += dt; moveDoors(dt); if (playing) movePlayer(dt); moveFloats(dt); moveDrops(dt); }
  function loop(now) {
    requestAnimationFrame(loop); const raw = Math.min((now - last) / 1000, 1); last = now; let dt = Math.min(raw, .25); autoQ(raw); while (dt > 1e-5) { const h = Math.min(dt, 1 / 50); step(h); dt -= h; }
    if (playing) { const b = P.ground && !P.swim ? Math.sin(P.bob * 8.4) * .012 * Math.min(1, Math.hypot(P.v.x, P.v.z) / 2) : 0; const y = P.p.y + P.eye + b; camY = y; cam.position.set(P.p.x, camY, P.p.z); const h = water.height(P.p.x, P.p.z); if (inPool(P.p.x, P.p.z) && Math.abs(camY - h) < .07) cam.position.y = h + (camY > h ? .07 : -.07); cam.rotation.set(P.pitch, P.yaw, 0); }
    else { const t = U.uTime.value * .05; cam.position.set(7.4 + Math.sin(t) * .8, 1.75, 14.6 + Math.cos(t) * .3); cam.lookAt(-2.4, .9, 3.5); if ((dripT -= raw) < 0) { dripT = 2.5 + Math.random() * 3; water.drop(-3 + Math.random() * 7, 6.5 + Math.random() * 4, .16, -.06); } }
    if (window.__cam) { cam.position.fromArray(window.__cam.p); cam.lookAt(...window.__cam.t); } // test hook
    cam.updateMatrixWorld(); if (playing && n % 3 === 0) { aim(); const h = pick(), s = label(h); hint.textContent = s; hint.style.opacity = s ? 1 : 0; dot.classList.toggle('on', !!s); } if (holding) { aim(); use(false); } else if (locked) lastDrag = null;
    fade = Math.max(0, fade - raw * 1.4); frame.final.uniforms.uFade.value = fade; r.info.reset(); water.update(raw, sun); const sy = inPool(cam.position.x, cam.position.z) ? water.height(cam.position.x, cam.position.z) : -9; frame.render(sy);
    const dx = Math.max(0, Math.abs(cam.position.x) - 6), dz = Math.max(0, Math.abs(cam.position.z - 8.75) - 3.75); snd.update(Math.hypot(dx, dz), cam.position.y < sy); n++;
  }
  window.__demo = { P, doors, floats, water, keys, frame, r, get q() { return q; }, get scale() { return scale; }, get frames() { return n; }, step, pick: () => { aim(); return pick(); }, use: () => { aim(); return use(true); }, baked };
  requestAnimationFrame(loop); $('go').disabled = false; $('go').textContent = 'Check in';
}
boot().catch(fail);
