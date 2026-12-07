// COLD SIGNAL - the creature. A gaunt, too-tall figure built procedurally on top of a motion-captured humanoid rig:
// the rig and its Idle/Walk/Run clips come from Soldier.glb (three.js examples, Mixamo animation); the visible body is
// generated here (rigid tapered limbs on each bone, elongated forearms and claws, split jaw, eyeshine) and the
// clips are bent at runtime (hunch, head tilt and twitches, attack reach, recoil from the flashlight).
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from '../vendor/jsm/utils/SkeletonUtils.js';

const SCALE = 1.2, U = 0.01; // rig world units are metres; body dimensions below are written in centimetres
let TEMPLATE = null, CLIPS = null, FWD = new THREE.Vector3(0, 0, 1);

function skinTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#b7afa2'; x.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 900; k++) { const r = 2 + Math.random() * 14, a = Math.random() * 0.08; x.fillStyle = Math.random() < 0.6 ? `rgba(60,40,45,${a})` : `rgba(230,225,215,${a})`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, r, 0, 7); x.fill(); }
  // veins
  x.strokeStyle = 'rgba(70,60,90,0.25)'; x.lineWidth = 1;
  for (let k = 0; k < 40; k++) { let px = Math.random() * 256, py = Math.random() * 256; x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 8; s++) { px += (Math.random() - 0.5) * 30; py += Math.random() * 20; x.lineTo(px, py); } x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export async function loadMonster(url, onProgress) {
  const gltf = await new GLTFLoader().loadAsync(url, onProgress);
  const scene = gltf.scene;
  CLIPS = {};
  for (const c of gltf.animations) { c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale')); CLIPS[c.name.toLowerCase()] = c; }
  // strip the soldier's skin; keep the bones
  const kill = []; scene.traverse(o => { if (o.isMesh || o.isSkinnedMesh) kill.push(o); });
  for (const o of kill) o.parent.remove(o);
  scene.updateMatrixWorld(true);
  const bone = n => { let f = null; scene.traverse(o => { if (!f && (o.isBone || o.type === 'Object3D') && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
  const wp = b => b.getWorldPosition(new THREE.Vector3());
  // which way does the rig face? (toe direction)
  const ft = wp(bone('LeftFoot')), te = wp(bone('LeftToe_End')); FWD = te.sub(ft).setY(0).normalize();
  const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(FWD, up).normalize();

  const skinMap = skinTexture();
  const skin = new THREE.MeshStandardMaterial({ color: 0xffffff, map: skinMap, roughness: 0.48, metalness: 0.0, vertexColors: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1012, roughness: 0.3 });
  const teeth = new THREE.MeshStandardMaterial({ color: 0xcfc6a8, roughness: 0.35 });
  const eye = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xd8e6c0, emissiveIntensity: 0.0, roughness: 0.2 });
  const MATS = { skin, dark, teeth, eye };

  // geometry helpers working in world space at bind pose, then re-parented to the bone
  const attach = (b, geo, mat, col) => {
    if (col && mat === skin) { const n = geo.attributes.position.count, c = new Float32Array(n * 3); for (let k = 0; k < n; k++) { c[k * 3] = col[0]; c[k * 3 + 1] = col[1]; c[k * 3 + 2] = col[2]; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    else if (mat === skin) { const n = geo.attributes.position.count, c = new Float32Array(n * 3).fill(1); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    const inv = new THREE.Matrix4().copy(b.matrixWorld).invert(); geo.applyMatrix4(inv);
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.frustumCulled = false; b.add(m); return m;
  };
  const seg = (b, a, c, r0, r1, col, flat = 1, seg2 = 9) => { // tapered limb from point a to c, attached to bone b
    r0 *= U; r1 *= U; const len = a.distanceTo(c); const g = new THREE.CylinderGeometry(r1, r0, len, seg2, 3, false);
    g.scale(1, 1, flat); g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
    g.applyQuaternion(q); g.translate(a.x, a.y, a.z); attach(b, g, skin, col);
    const s = new THREE.SphereGeometry(r0 * 1.02, seg2, 6); s.translate(a.x, a.y, a.z); attach(b, s, skin, col);
  };
  const P = n => wp(bone(n));
  const pale = [1, 1, 1], grey = [0.78, 0.74, 0.72], rot = [0.42, 0.3, 0.3], black = [0.22, 0.18, 0.18];

  // torso: pelvis, belly (sunken), ribcage, neck
  seg(bone('Hips'), P('Hips').add(new THREE.Vector3(0, -6 * U, 0)), P('Spine'), 13, 10, grey, 0.75);
  seg(bone('Spine'), P('Spine'), P('Spine1'), 8, 9, pale, 0.7);
  seg(bone('Spine1'), P('Spine1'), P('Spine2'), 10, 14, pale, 0.72);
  seg(bone('Spine2'), P('Spine2'), P('Neck'), 14, 9, pale, 0.75);
  { // ribs: thin bars wrapping the chest front
    const b = bone('Spine2'), c0 = P('Spine1'), c1 = P('Neck');
    for (let k = 0; k < 5; k++) {
      const y = c0.clone().lerp(c1, 0.12 + k * 0.15);
      for (const s of [-1, 1]) {
        const g = new THREE.TorusGeometry((11.5 - Math.abs(k - 2) * 0.8) * U, 0.75 * U, 4, 10, Math.PI * 0.42);
        g.rotateX(Math.PI / 2); g.rotateY(s > 0 ? -Math.PI * 0.08 : -Math.PI * 0.5); // arcs run from each flank round to the sternum
        const mtx = new THREE.Matrix4().makeBasis(right, up, FWD); g.applyMatrix4(mtx); g.scale(1, 1, 1);
        g.translate(y.x + FWD.x * -1.5 * U, y.y - k * 0.6 * U, y.z + FWD.z * -1.5 * U); attach(b, g, skin, grey);
      }
    }
  }
  seg(bone('Neck'), P('Neck'), P('Head'), 4.2, 3.6, grey);
  // head: long skull, eye pits, split jaw with teeth
  {
    const hb = bone('Head'), h0 = P('Head'), h1 = P('HeadTop_End'), c = h0.clone().lerp(h1, 0.45);
    const skull = new THREE.SphereGeometry(1, 14, 12); skull.scale(8.2 * U, 13.5 * U, 10 * U); skull.applyMatrix4(new THREE.Matrix4().makeBasis(right, up, FWD)); skull.translate(c.x, c.y + 1 * U, c.z); attach(hb, skull, skin, pale);
    for (const s of [-1, 1]) {
      const pit = new THREE.SphereGeometry(2.3 * U, 8, 6); const p = c.clone().add(FWD.clone().multiplyScalar(8.1 * U)).add(right.clone().multiplyScalar(s * 3.4 * U)).add(new THREE.Vector3(0, 2.6 * U, 0)); pit.translate(p.x, p.y, p.z); attach(hb, pit, dark);
      const e = new THREE.SphereGeometry(0.7 * U, 6, 5); const pe = p.clone().add(FWD.clone().multiplyScalar(1.4 * U)); e.translate(pe.x, pe.y, pe.z); attach(hb, e, eye);
    }
    // mouth cavity + jaw (jaw is a child group so it can open)
    const jaw = new THREE.Group(); const jp = c.clone().add(new THREE.Vector3(0, -3 * U, 0)).add(FWD.clone().multiplyScalar(2 * U));
    hb.add(jaw); jaw.position.copy(hb.worldToLocal(jp.clone())); jaw.userData.axisWorld = right.clone();
    const mouth = new THREE.SphereGeometry(1, 10, 8); mouth.scale(5.6 * U, 4 * U, 3.5 * U); mouth.applyMatrix4(new THREE.Matrix4().makeBasis(right, up, FWD)); const mp = c.clone().add(FWD.clone().multiplyScalar(6.6 * U)).add(new THREE.Vector3(0, -3.6 * U, 0)); mouth.translate(mp.x, mp.y, mp.z); attach(hb, mouth, dark);
    const jg = new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); jg.scale(6.4 * U, 9 * U, 8.6 * U); jg.applyMatrix4(new THREE.Matrix4().makeBasis(right, up, FWD)); jg.translate(c.x + FWD.x * 1.5 * U, c.y - 3.5 * U, c.z + FWD.z * 1.5 * U);
    const jm = attach(hb, jg, skin, grey); hb.remove(jm); jm.geometry.translate(-jaw.position.x, -jaw.position.y, -jaw.position.z); jaw.add(jm);
    for (let k = 0; k < 9; k++) { // teeth: upper row on the skull, lower row on the jaw
      const a = (k / 8 - 0.5) * 2.2, tp = c.clone().add(FWD.clone().multiplyScalar(7.4 * U * Math.cos(a * 0.5))).add(right.clone().multiplyScalar(Math.sin(a * 0.5) * 6 * U));
      const tu = new THREE.ConeGeometry(0.55 * U, (2.6 + (k % 3) * 0.7) * U, 4); tu.rotateX(Math.PI); tu.translate(tp.x, tp.y - 3.0 * U, tp.z); attach(hb, tu, teeth);
      const tl = new THREE.ConeGeometry(0.5 * U, (2.2 + ((k + 1) % 3) * 0.6) * U, 4); tl.translate(tp.x - FWD.x * 0.6 * U, tp.y - 6.0 * U, tp.z - FWD.z * 0.6 * U); const tm = attach(hb, tl, teeth); hb.remove(tm); tm.geometry.translate(-jaw.position.x, -jaw.position.y, -jaw.position.z); jaw.add(tm);
    }
    scene.userData.jaw = jaw;
  }
  // arms + claws
  for (const S of ['Left', 'Right']) {
    seg(bone(S + 'Shoulder'), P(S + 'Shoulder'), P(S + 'Arm'), 4, 3.6, pale);
    seg(bone(S + 'Arm'), P(S + 'Arm'), P(S + 'ForeArm'), 3.6, 2.6, pale);
    seg(bone(S + 'ForeArm'), P(S + 'ForeArm'), P(S + 'Hand'), 2.8, 1.9, grey);
    seg(bone(S + 'Hand'), P(S + 'Hand'), P(S + 'HandMiddle1'), 2.0, 2.2, rot, 0.45);
    for (const F of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      for (let k = 1; k <= 3; k++) { const a = P(S + 'Hand' + F + k), c = P(S + 'Hand' + F + (k + 1)); const ext = k === 3 ? c.clone().add(c.clone().sub(a).multiplyScalar(2.6)) : c; seg(bone(S + 'Hand' + F + k), a, ext, k === 3 ? 0.7 : 0.85, k === 3 ? 0.08 : 0.7, k === 3 ? black : rot, 1, 6); }
    }
    bone(S + 'ForeArm').userData.stretch = 1.38; bone(S + 'Hand').userData.stretch = 1.25;
    seg(bone(S + 'UpLeg'), P(S + 'UpLeg'), P(S + 'Leg'), 5.2, 3.6, grey);
    seg(bone(S + 'Leg'), P(S + 'Leg'), P(S + 'Foot'), 3.5, 2.4, grey);
    seg(bone(S + 'Foot'), P(S + 'Foot'), P(S + 'ToeBase'), 2.5, 2.2, rot, 0.6);
    seg(bone(S + 'ToeBase'), P(S + 'ToeBase'), P(S + 'Toe_End').add(FWD.clone().multiplyScalar(3 * U)), 2.1, 0.5, black, 0.5);
  }
  TEMPLATE = { scene, MATS };
  return TEMPLATE;
}

// One animated instance. update(dt, state) where state = { anim, speed, lit, attack, scream, twitch }
export function makeMonster() {
  const root = new THREE.Group(), body = SkeletonUtils.clone(TEMPLATE.scene);
  body.scale.setScalar(SCALE); root.add(body);
  // face along -z (sim yaw 0) : rotate the rig so its forward (FWD) maps to -z
  body.rotation.y = Math.atan2(-FWD.x, -FWD.z) + Math.PI;
  const B = {}; body.traverse(o => { if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o; if (o.userData.stretch) o.scale.y = o.userData.stretch; });
  let jaw = null; body.traverse(o => { if (o.userData.axisWorld) jaw = o; });
  const mixer = new THREE.AnimationMixer(body), act = {};
  for (const k of ['idle', 'walk', 'run']) { act[k] = mixer.clipAction(CLIPS[k]); act[k].play(); act[k].setEffectiveWeight(k === 'idle' ? 1 : 0); }
  const W = { idle: 1, walk: 0, run: 0 };
  let t = Math.random() * 10, twitchT = 0, twitch = new THREE.Vector3(), attackW = 0, litW = 0, jawOpen = 0, scream = 0, crouchW = 0;
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), axis = new THREE.Vector3();
  const rotW = (b, ax, ang) => { if (!b || !ang) return; b.parent.getWorldQuaternion(pq); q.setFromAxisAngle(ax, ang); const inv = pq.clone().invert(); b.quaternion.premultiply(inv.multiply(q).multiply(pq)); };
  const right = new THREE.Vector3(), fwd = new THREE.Vector3(), upv = new THREE.Vector3(0, 1, 0);

  function update(dt, s) {
    t += dt;
    const want = s.anim === 'run' ? 'run' : s.anim === 'walk' && s.speed > 0.1 ? 'walk' : 'idle';
    for (const k in W) { W[k] += ((k === want ? 1 : 0) - W[k]) * Math.min(1, dt * 7); act[k].setEffectiveWeight(W[k]); }
    act.walk.timeScale = Math.max(0.5, s.speed / 1.55); act.run.timeScale = Math.max(0.7, s.speed / 4.6);
    mixer.update(dt);
    for (const n in B) if (B[n].userData.stretch) B[n].scale.y = B[n].userData.stretch;
    attackW += ((s.anim === 'attack' ? 1 : 0) - attackW) * Math.min(1, dt * 12);
    litW += ((s.lit ? 1 : 0) - litW) * Math.min(1, dt * 6);
    scream = Math.max(0, scream - dt); if (s.scream) scream = 1.1;
    crouchW += ((s.crouch ? 1 : 0) - crouchW) * Math.min(1, dt * 4);
    // twitches: sudden head snaps at random intervals
    twitchT -= dt; if (twitchT <= 0) { twitchT = 0.4 + Math.random() * (W.idle > 0.5 ? 1.2 : 2.5); twitch.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * 0.9); }
    root.updateMatrixWorld(true);
    body.getWorldQuaternion(pq); fwd.set(0, 0, -1).applyQuaternion(root.quaternion); right.crossVectors(fwd, upv).normalize();
    // posture: hunched, head forward and cocked to one side
    rotW(B.Spine1, right, 0.22 + W.run * 0.25 + crouchW * 0.5);
    rotW(B.Spine2, right, 0.15 + attackW * -0.2);
    rotW(B.Neck, right, -0.25 - W.run * 0.2);
    rotW(B.Head, fwd, 0.38 + twitch.z * 0.3 + Math.sin(t * 0.7) * 0.06);
    rotW(B.Head, upv, twitch.y * 0.35 * (1 - attackW));
    // arms hang forward and a little out; attack = both arms thrown forward and up
    for (const [S, sg] of [['Left', 1], ['Right', -1]]) {
      rotW(B[S + 'Arm'], right, -0.25 * W.walk - attackW * 1.55 - litW * 1.2 * (sg > 0 ? 1 : 0.2));
      rotW(B[S + 'Arm'], fwd, sg * (0.15 + attackW * 0.25));
      rotW(B[S + 'ForeArm'], right, -attackW * 0.4 - litW * (sg > 0 ? 1.2 : 0));
    }
    // flashlight on it: the face turns away from the beam, shoulders recoil
    rotW(B.Head, upv, litW * 0.9); rotW(B.Head, right, litW * 0.35); rotW(B.Spine2, right, -litW * 0.2);
    if (jaw) { jawOpen += (Math.max(attackW * 0.8, scream > 0 ? 1 : 0, 0.1 + Math.max(0, Math.sin(t * 1.3)) * 0.12) - jawOpen) * Math.min(1, dt * 14); jaw.rotation.set(0, 0, 0); rotW(jaw, right, -jawOpen * 0.75); }
  }
  return { root, update, mats: TEMPLATE.MATS };
}
