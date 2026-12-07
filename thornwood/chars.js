// Articulated low-poly characters with procedural animation (no external assets, instant load).
import * as THREE from 'three';
const L = c => new THREE.MeshLambertMaterial({ color: c }), B = c => new THREE.MeshBasicMaterial({ color: c });
const part = (par, geo, mat, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); par.add(m); return m; };
const piv = (par, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
export function makeMonster(glow) {
  const root = new THREE.Group(), fur = L(0x17120f), skin = L(0x2a211c), bone = L(0xcfc6aa), eye = B(0xff3a1a);
  const body = piv(root, 0, 1.45, 0); root.userData.body = body;
  const torso = piv(body, 0, 0, 0); torso.rotation.x = 0.28; // hunched
  part(torso, new THREE.CylinderGeometry(0.42, 0.3, 1.5, 7), fur, 0, 0.75, 0).scale.set(1, 1, 0.75);
  for (let i = 0; i < 5; i++) part(torso, new THREE.ConeGeometry(0.08, 0.5, 4), bone, 0, 0.35 + i * 0.28, 0.3, -0.5); // spine thorns
  const head = piv(torso, 0, 1.6, -0.1); head.rotation.x = -0.28;
  part(head, new THREE.SphereGeometry(0.3, 8, 6), bone, 0, 0, -0.05).scale.set(0.8, 1.1, 1.4);
  part(head, new THREE.ConeGeometry(0.2, 0.5, 5), bone, 0, -0.1, -0.5, -Math.PI / 2); // snout
  for (const s of [-1, 1]) { part(head, new THREE.SphereGeometry(0.06, 5, 4), eye, s * 0.12, 0.1, -0.35); for (let k = 0; k < 3; k++) part(head, new THREE.ConeGeometry(0.04, 0.7 - k * 0.12, 4), bone, s * (0.14 + k * 0.17), 0.35 + k * 0.12, 0.05, 0, -s * (0.35 + k * 0.2)); }
  const arm = s => { const sh = piv(torso, s * 0.52, 1.35, 0); part(sh, new THREE.CylinderGeometry(0.07, 0.1, 1.2, 5), skin, 0, -0.55, 0); const el = piv(sh, 0, -1.1, 0); part(el, new THREE.CylinderGeometry(0.05, 0.08, 1.1, 5), skin, 0, -0.5, 0); for (let k = -1; k <= 1; k++) part(el, new THREE.ConeGeometry(0.025, 0.4, 4), bone, k * 0.05, -1.15, 0, 0.1); sh.userData.el = el; return sh; };
  const aL = arm(-1), aR = arm(1);
  const leg = s => { const h = piv(body, s * 0.22, -0.1, 0); part(h, new THREE.CylinderGeometry(0.1, 0.13, 0.8, 5), fur, 0, -0.4, 0); const kn = piv(h, 0, -0.8, 0); part(kn, new THREE.CylinderGeometry(0.06, 0.09, 0.75, 5), skin, 0, -0.38, 0.05); part(kn, new THREE.BoxGeometry(0.16, 0.08, 0.34), bone, 0, -0.75, -0.08); h.userData.kn = kn; return h; };
  const lL = leg(-1), lR = leg(1); root.userData.r = { torso, head, aL, aR, lL, lR }; if (glow) { glow.position.set(0, 3.2, -0.6); root.add(glow); }
  root.scale.setScalar(1.1); root.userData.ph = 0; root.userData.sw = 0; return root;
}
export function animMonster(g, dt, o) { // o: {v,run,lunge,stun,swing}
  const u = g.userData, r = u.r; u.ph += dt * Math.min(12, 2.2 + o.v * 1.45); u.sw = Math.max(0, (o.swingT || 0));
  const mv = Math.min(1, o.v / 4), a = o.run ? 0.95 : 0.6, p = u.ph, t = performance.now() / 1000;
  const sl = o.stun ? 0 : mv; r.lL.rotation.x = Math.sin(p) * a * sl; r.lR.rotation.x = -Math.sin(p) * a * sl; r.lL.userData.kn.rotation.x = Math.max(0, -Math.sin(p)) * 0.9 * sl; r.lR.userData.kn.rotation.x = Math.max(0, Math.sin(p)) * 0.9 * sl;
  let armF = -Math.sin(p) * a * 0.9 * sl, armB = Math.sin(p) * a * 0.9 * sl, lean = 0.28 + (o.run ? 0.25 : 0) + (o.lunge ? 0.5 : 0);
  if (o.lunge) { armF = armB = 0.9; } if (o.stun) { lean = 0.7; armF = armB = 0.3 + Math.sin(t * 30) * 0.05; r.head.rotation.z = Math.sin(t * 40) * 0.15; } else r.head.rotation.z = Math.sin(t * 1.3) * 0.06;
  if (o.swingT > 0) { const k = 1 - o.swingT / 0.45; armF = -2.4 + k * 3.2; armB = -1.6 + k * 2.4; lean = 0.6 - k * 0.2; }
  r.aL.rotation.x += (armF - r.aL.rotation.x) * Math.min(1, dt * 18); r.aR.rotation.x += (armB - r.aR.rotation.x) * Math.min(1, dt * 18); r.aL.userData.el.rotation.x = -0.35 - (o.swingT > 0 ? 0.3 : 0); r.aR.userData.el.rotation.x = -0.35;
  r.torso.rotation.x += (lean + Math.sin(t * 1.8) * 0.02 - r.torso.rotation.x) * Math.min(1, dt * 10); u.body.position.y = 1.45 + Math.abs(Math.sin(p)) * 0.07 * sl + Math.sin(t * 1.8) * 0.015 - (o.stun ? 0.25 : 0);
}
export function makeSurvivor() {
  const root = new THREE.Group(), cloth = L(0x6e5a3a), pants = L(0x2b3140), skin = L(0xc9a98a), dark = L(0x15161a);
  const body = piv(root, 0, 0.95, 0); root.userData.body = body;
  const torso = piv(body, 0, 0, 0); part(torso, new THREE.CylinderGeometry(0.28, 0.24, 0.7, 7), cloth, 0, 0.35, 0).scale.set(1, 1, 0.7);
  const head = piv(torso, 0, 0.82, 0); part(head, new THREE.SphereGeometry(0.17, 8, 6), skin); part(head, new THREE.SphereGeometry(0.18, 8, 4, 0, 6.3, 0, 1.2), L(0x2a1d14), 0, 0.02, 0.01);
  const arm = s => { const sh = piv(torso, s * 0.34, 0.62, 0); part(sh, new THREE.CylinderGeometry(0.055, 0.065, 0.55, 5), cloth, 0, -0.26, 0); return sh; };
  const aL = arm(-1), aR = arm(1); // right arm aims the gun
  const gun = piv(aR, 0, -0.5, -0.05); part(gun, new THREE.BoxGeometry(0.07, 0.1, 0.4), dark, 0, 0, -0.18); part(gun, new THREE.BoxGeometry(0.05, 0.14, 0.08), dark, 0, -0.1, 0.0);
  const leg = s => { const h = piv(body, s * 0.13, 0, 0); part(h, new THREE.CylinderGeometry(0.08, 0.07, 0.95, 5), pants, 0, -0.47, 0); part(h, new THREE.BoxGeometry(0.14, 0.08, 0.28), dark, 0, -0.93, -0.05); return h; };
  const lL = leg(-1), lR = leg(1); root.userData.r = { torso, head, aL, aR, lL, lR }; root.userData.ph = 0; return root;
}
export function animSurvivor(g, dt, o) { // o: {v,run,dead,shotT,hurt}
  const u = g.userData, r = u.r; u.ph += dt * Math.min(12, 2 + o.v * 1.5); const mv = Math.min(1, o.v / 3.5), a = o.run ? 0.9 : 0.55, p = u.ph, t = performance.now() / 1000;
  r.lL.rotation.x = Math.sin(p) * a * mv; r.lR.rotation.x = -Math.sin(p) * a * mv; r.aL.rotation.x = -Math.sin(p) * a * 0.8 * mv - 0.2;
  const rec = Math.max(0, o.shotT || 0) * 2.2; r.aR.rotation.x = -1.35 + rec * 0.3 + (o.run ? 0.35 : 0); r.torso.rotation.x = (o.run ? 0.25 : 0.04) + (o.hurt ? 0.3 : 0); r.head.rotation.x = -0.05;
  u.body.position.y = 0.95 + Math.abs(Math.sin(p)) * 0.06 * mv + Math.sin(t * 1.6) * 0.008;
}

// ---- real skeletal models (Mixamo Soldier + Xbot from the three.js examples, glTF). Loaded once; procedural models above are the fallback.
let cache = null;
export async function loadModels() {
  if (cache !== null) return cache; cache = false;
  try {
    const [{ GLTFLoader }, SU] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
    const ld = new GLTFLoader(), get = u => new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('timeout')), 20000); ld.load(u, g => { clearTimeout(to); res(g); }, undefined, e => { clearTimeout(to); rej(e); }); });
    const [sol, bot] = await Promise.all([get('models/Soldier.glb'), get('models/Xbot.glb')]); cache = { sol, bot, SU };
  } catch (e) { console.warn('models failed, using procedural', e); cache = false; }
  return cache;
}
function realRig(gltf, SU, clipMap, scale) {
  const root = new THREE.Group(), inner = SU.clone(gltf.scene); inner.rotation.y = Math.PI; inner.scale.setScalar(scale); root.add(inner);
  inner.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  const mixer = new THREE.AnimationMixer(inner), act = {}; for (const [k, name] of Object.entries(clipMap)) { const c = THREE.AnimationClip.findByName(gltf.animations, name); if (c) act[k] = mixer.clipAction(c); }
  root.userData.real = { mixer, act, cur: null, inner }; play(root, 'idle'); return root;
}
function play(g, k, fade = 0.25, ts = 1) { const R = g.userData.real, a = R.act[k]; if (!a) return; a.timeScale = ts; if (R.cur === a) return; a.reset().fadeIn(fade).play(); if (R.cur) R.cur.fadeOut(fade); R.cur = a; }
export function realMonster(M, glow) {
  const g = realRig(M.bot, M.SU, { idle: 'idle', walk: 'walk', run: 'run', stun: 'sad_pose', shake: 'headShake' }, 1.45);
  const dark = new THREE.MeshLambertMaterial({ color: 0x0b0908, emissive: 0x1a0503 }), eye = new THREE.MeshBasicMaterial({ color: 0xff3318 }), bone = new THREE.MeshLambertMaterial({ color: 0xcfc6aa });
  let head = null; g.userData.real.inner.traverse(o => { if (o.isMesh) o.material = dark; if (o.isBone && o.name.endsWith(':Head')) head = o; });
  if (head) { const s = 1 / 1.45 / 0.01; // bone local units are ~cm in mixamo skeletons
    const hs = new THREE.Group(); hs.scale.setScalar(100); head.add(hs); hs.position.set(0, 0.07, 0.04);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), eye); e.position.set(sx * 0.04, 0.03, 0.09); hs.add(e); for (let k = 0; k < 3; k++) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.28 - k * 0.06, 4), bone); h.position.set(sx * (0.06 + k * 0.07), 0.15 + k * 0.05, -0.02); h.rotation.z = -sx * (0.35 + k * 0.2); hs.add(h); } } }
  if (glow) { glow.position.set(0, 2.5, 0.4); g.add(glow); } g.userData.tall = true; return g;
}
export function realSurvivor(M) {
  const g = realRig(M.sol, M.SU, { idle: 'Idle', walk: 'Walk', run: 'Run' }, 1);
  const gun = new THREE.Group(); const dk = new THREE.MeshLambertMaterial({ color: 0x15161a }); const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.5), dk); b.position.z = 0.25; gun.add(b);
  let hand = null; g.userData.real.inner.traverse(o => { if (o.isBone && o.name.endsWith(':RightHand')) hand = o; }); if (hand) { gun.scale.setScalar(100); gun.rotation.set(0, 0, 0); hand.add(gun); }
  return g;
}
export function animReal(g, dt, o) { // o: {v,run,stun,swingT,shotT,dead}
  const R = g.userData.real; let k = 'idle', ts = 1; if (o.stun && R.act.stun) k = 'stun'; else if (o.v > 5.2 || (o.run && o.v > 1)) { k = 'run'; ts = Math.max(0.7, o.v / 7) * (o.lunge ? 1.6 : 1); } else if (o.v > 0.3) { k = 'walk'; ts = Math.max(0.6, o.v / 4.4); }
  play(g, k, 0.2, ts); R.mixer.update(dt);
  const lean = o.swingT > 0 ? 0.5 * Math.sin((1 - o.swingT / 0.45) * Math.PI) : 0; g.userData.lean = (g.userData.lean || 0) + (lean - (g.userData.lean || 0)) * Math.min(1, dt * 20); R.inner.rotation.x = g.userData.lean;
}
