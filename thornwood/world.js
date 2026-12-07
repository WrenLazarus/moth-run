import * as THREE from 'three';
import * as SIM from './sim.js';
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
const rnd = SIM.rng(7);
function groundTex() { return cv(256, 256, (g, w, h) => { g.fillStyle = '#1b2a22'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const a = rnd(); g.fillStyle = a < 0.4 ? 'rgba(10,22,16,.5)' : a < 0.7 ? 'rgba(52,70,48,.35)' : 'rgba(88,74,52,.25)'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); } for (let i = 0; i < 140; i++) { g.strokeStyle = 'rgba(60,92,56,.45)'; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + rnd() * 4 - 2, y - 4 - rnd() * 5); g.stroke(); } }); }
function barkTex() { return cv(64, 128, (g, w, h) => { g.fillStyle = '#2b2218'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = rnd() < .5 ? '#16110b' : '#3b3023'; g.fillRect(rnd() * w, 0, 1 + rnd() * 3, h); } }); }
function leafTex() { return cv(64, 64, (g, w, h) => { g.fillStyle = '#12261b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = ['#0d1c14', '#1c3a2a', '#24452f', '#10231a'][Math.floor(rnd() * 4)]; g.fillRect(rnd() * w, rnd() * h, 2, 3); } }); }
function wood() { return cv(128, 128, (g, w, h) => { g.fillStyle = '#3a2c1f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { g.fillStyle = y % 16 ? '#2c2117' : '#473728'; g.fillRect(0, y, w, 7); } for (let i = 0; i < 150; i++) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(rnd() * w, rnd() * h, 6, 1); } }); }
const inst = (geo, mat, list, f) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)), d = new THREE.Object3D(); list.forEach((o, i) => { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); f(d, o, i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.count = list.length; m.frustumCulled = false; return m; };
const glowTex = cv(64, 64, (g, w, h) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,230,160,1)'); r.addColorStop(.3, 'rgba(255,190,90,.45)'); r.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
export function buildWorld(scene, map, q) {
  const W = { g: new THREE.Group(), dyn: {} }; scene.add(W.g); const T = [];
  const gt = groundTex(); gt.repeat.set(50, 50); const gmat = new THREE.MeshLambertMaterial({ map: gt }); new THREE.TextureLoader().load('models/grasslight-big.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(36, 36); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; gmat.map = t; gmat.color.set(0x7d8f78); gmat.needsUpdate = true; }); const gm = new THREE.Mesh(new THREE.PlaneGeometry(SIM.SZ + 100, SIM.SZ + 100), gmat); gm.rotation.x = -Math.PI / 2; gm.position.set(SIM.SZ / 2, 0, SIM.SZ / 2); W.g.add(gm);
  const bt = barkTex(), lt = leafTex();
  const trunk = new THREE.CylinderGeometry(0.7, 1, 1, 6); trunk.translate(0, 0.5, 0);
  const cone = new THREE.ConeGeometry(1, 1, 7); cone.translate(0, 0.5, 0);
  const tr = map.trees; const dens = q.trees;
  const use = tr.filter((_, i) => i % 100 < dens);
  W.g.add(inst(trunk, new THREE.MeshLambertMaterial({ map: bt }), use, (d, o) => { d.position.set(o.x, 0, o.z); d.scale.set(o.r, o.h * 0.9, o.r); }));
  const fm = new THREE.MeshLambertMaterial({ map: lt, color: 0xcfe0d0 }); W.sway = { value: 0 }; fm.onBeforeCompile = sh => { sh.uniforms.uT = W.sway; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec4 wp = instanceMatrix * vec4(transformed,1.0); float sw = sin(uT*1.3 + wp.x*0.21 + wp.z*0.17) * 0.06 * max(0.0, position.y + 0.5); transformed.x += sw / max(0.3, length(vec3(instanceMatrix[0]))); transformed.z += sw*0.6 / max(0.3, length(vec3(instanceMatrix[2])));'); };
  [[0.18, 3.1, 0.5], [0.36, 2.8, 0.42], [0.54, 2.35, 0.36], [0.7, 1.8, 0.3], [0.84, 1.2, 0.24]].forEach(([y, s, hh]) => W.g.add(inst(cone, fm, use, (d, o) => { const sc = o.r * (3 + o.v * 0.5) * s / 2.9; d.position.set(o.x, o.h * y, o.z); d.scale.set(sc, o.h * hh, sc); d.rotation.y = o.x; })));
  const rg = new THREE.DodecahedronGeometry(1, 0), rm = new THREE.MeshLambertMaterial({ map: cv(64, 64, (g, w, h) => { g.fillStyle = '#4a4f4c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { g.fillStyle = rnd() < .5 ? '#363a38' : '#656b66'; g.fillRect(rnd() * w, rnd() * h, 3, 2); } }), flatShading: true });
  W.g.add(inst(rg, rm, map.rocks, (d, o) => { d.position.set(o.x, o.h * 0.35, o.z); d.scale.set(o.r, o.h, o.r * 0.85); d.rotation.y = o.x * 3; }));
  const bg = new THREE.IcosahedronGeometry(1, 0); W.g.add(inst(bg, new THREE.MeshLambertMaterial({ color: 0x1d3524, flatShading: true }), map.bushes.filter((_, i) => i % 100 < q.bush), (d, o) => { d.position.set(o.x, o.s * 0.45, o.z); d.scale.set(o.s, o.s * 0.7, o.s); d.rotation.y = o.a; }));
  // grass tufts: crossed alpha quads, scattered near trails and clearings
  { const gtex = cv(64, 64, (g, w, h) => { for (let i = 0; i < 18; i++) { const x = 4 + rnd() * 56, hh = 22 + rnd() * 38, lean = (rnd() - .5) * 14; g.strokeStyle = ['#2c4a2a', '#3a5c33', '#243d24', '#4b6b3a'][i & 3]; g.lineWidth = 1.6 + rnd() * 1.4; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + lean * .4, h - hh * .5, x + lean, h - hh); g.stroke(); } }); gtex.wrapS = gtex.wrapT = THREE.ClampToEdgeWrapping;
    const pg = new THREE.PlaneGeometry(1.1, 0.9); pg.translate(0, 0.45, 0); const pg2 = pg.clone().rotateY(Math.PI / 2); const gm2 = new THREE.MeshLambertMaterial({ map: gtex, alphaTest: 0.35, side: THREE.DoubleSide, color: 0x9fb89a }); const gr = SIM.rng(99), tufts = []; for (let n = 0; n < 7000 && tufts.length < (q.bush > 60 ? 5000 : 2800); n++) { const x = 2 + gr() * (SIM.SZ - 4), z = 2 + gr() * (SIM.SZ - 4); if (Math.abs(x - map.creek(z)) < 3) continue; tufts.push({ x, z, s: 0.6 + gr() * 1.1, a: gr() * 6.28 }); }
    for (const g of [pg, pg2]) W.g.add(inst(g, gm2, tufts, (d, o) => { d.position.set(o.x, 0, o.z); d.scale.set(o.s, o.s, o.s); d.rotation.y = o.a; })); }
  // creek
  const cr = []; for (let z = 0; z <= SIM.SZ; z += 4) cr.push(map.creek(z)); const cg = new THREE.PlaneGeometry(1, 1, 1, 1), pos = [], idx = [];
  cr.forEach((x, i) => { pos.push(x - 2.4, 0.05, i * 4, x + 2.4, 0.05, i * 4); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx); W.g.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0x0b1d2a })));
  // lodge
  const L = map.lodge, wm = new THREE.MeshLambertMaterial({ map: wood() }); const box = (x, y, z, w, h, d, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m || wm); b.position.set(x, y, z); W.g.add(b); return b; };
  box(L.x, 1.6, L.z - L.d / 2, L.w, 3.2, 0.5); box(L.x - L.w / 2, 1.6, L.z, 0.5, 3.2, L.d); box(L.x + L.w / 2, 1.6, L.z, 0.5, 3.2, L.d);
  box(L.x - L.w / 4 - 0.8, 1.6, L.z + L.d / 2, L.w / 2 - 1.6, 3.2, 0.5); box(L.x + L.w / 4 + 0.8, 1.6, L.z + L.d / 2, L.w / 2 - 1.6, 3.2, 0.5); box(L.x, 2.9, L.z + L.d / 2, 3.2, 0.7, 0.5);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(L.w * 0.78, 3, 4), new THREE.MeshLambertMaterial({ color: 0x2a1f1b })); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, L.d / L.w + 0.2); roof.position.set(L.x, 4.7, L.z); W.g.add(roof);
  box(L.x, 0.05, L.z, L.w - 0.6, 0.1, L.d - 0.6, new THREE.MeshLambertMaterial({ color: 0x241b14 }));
  // ward circle: standing stones + brazier
  const sg = new THREE.BoxGeometry(1, 1, 1), stones = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; stones.push({ x: SIM.CIRCLE.x + Math.cos(a) * 5.5, z: SIM.CIRCLE.z + Math.sin(a) * 5.5, a, h: 2.4 + (i % 3) * 0.5 }); }
  W.g.add(inst(sg, rm, stones, (d, o) => { d.position.set(o.x, o.h / 2, o.z); d.scale.set(0.9, o.h, 0.6); d.rotation.y = -o.a + 1.57; d.rotation.z = (o.h - 3) * 0.05; }));
  const mkGlow = (x, y, z, s, c) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(x, y, z); sp.scale.set(s, s, 1); W.g.add(sp); return sp; };
  W.ward = []; for (let i = 0; i < SIM.RELICS; i++) { const a = i / SIM.RELICS * 6.283; const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), new THREE.MeshBasicMaterial({ color: 0xffd27a })); m.position.set(SIM.CIRCLE.x + Math.cos(a) * 1.6, 0.9, SIM.CIRCLE.z + Math.sin(a) * 1.6); m.visible = false; W.g.add(m); W.ward.push(m); }
  W.wardGlow = mkGlow(SIM.CIRCLE.x, 1.4, SIM.CIRCLE.z, 2, 0x664422);
  // relics
  W.relics = map.poi.map(p => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshBasicMaterial({ color: 0xffd27a })); m.position.y = 1.1; g.add(m); const s = mkGlow(0, 1.1, 0, 3.2, 0xffbb55); W.g.remove(s); g.add(s); g.position.set(p.x, 0, p.z); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.5, 6), wm); base.position.y = 0.25; g.add(base); W.g.add(g); return { g, m }; });
  // exit gate
  const gx = SIM.EXIT.x, gz = SIM.EXIT.z, gmm = new THREE.MeshLambertMaterial({ color: 0x3a3028 }); [-3, 3].forEach(o => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.2, 0.7), gmm); p.position.set(gx + o, 2.1, gz); W.g.add(p); }); const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.5, 0.6), gmm); lintel.position.set(gx, 4.2, gz); W.g.add(lintel);
  W.exitLight = mkGlow(gx, 2.4, gz, 7, 0x224455); W.exitLight.visible = false;
  // far dark treeline ring to hide the edge
  const ringG = new THREE.CylinderGeometry(150, 150, 30, 24, 1, true), ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0x050a08, side: THREE.BackSide })); ring.position.set(SIM.SZ / 2, 10, SIM.SZ / 2); ring.scale.set(1.1, 1, 1.1); W.g.add(ring); W.ring = ring;
  // moon and stars
  const stars = new THREE.BufferGeometry(), sp = []; for (let i = 0; i < 250; i++) { const a = rnd() * 6.283, e = 0.15 + rnd() * 1.2; sp.push(Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400, Math.sin(a) * Math.cos(e) * 400); } stars.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); W.stars = new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xbfd0e0, size: 1.6, sizeAttenuation: false, fog: false })); scene.add(W.stars);
  W.moon = new THREE.Mesh(new THREE.CircleGeometry(22, 20), new THREE.MeshBasicMaterial({ color: 0xdfe8ef, fog: false })); scene.add(W.moon);
  // characters
  const mk = (c, e) => new THREE.MeshLambertMaterial({ color: c, emissive: e || 0 });
  const mon = new THREE.Group(), bm = mk(0x1a1614), bone = mk(0xb9b09a);
  const add = (g, geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  add(mon, new THREE.CylinderGeometry(0.28, 0.45, 1.9, 7), bm, 0, 1.6, 0); add(mon, new THREE.SphereGeometry(0.3, 8, 6), bone, 0, 2.75, 0.05).scale.set(0.8, 1.1, 1.3);
  [-1, 1].forEach(s => { add(mon, new THREE.CylinderGeometry(0.06, 0.1, 1.7, 5), bm, s * 0.45, 1.5, 0.15, -0.25, s * 0.1); add(mon, new THREE.CylinderGeometry(0.07, 0.12, 1.7, 5), bm, s * 0.2, 0.8, 0).scale.set(1, 1, 1); for (let k = 0; k < 4; k++) add(mon, new THREE.ConeGeometry(0.035, 0.6 - k * 0.08, 4), bone, s * (0.2 + k * 0.17), 3.2 + k * 0.14, 0, 0, -s * (0.4 + k * 0.12)); add(mon, new THREE.SphereGeometry(0.05, 5, 4), new THREE.MeshBasicMaterial({ color: 0xff3a1a }), s * 0.1, 2.8, 0.38); });
  mon.userData.glow = mkGlow(0, 2.8, 0.3, 2.2, 0xff2a10); W.g.remove(mon.userData.glow); mon.add(mon.userData.glow); mon.scale.setScalar(1.15); mon.visible = false; W.g.add(mon); W.mon = mon;
  const sv = new THREE.Group(); add(sv, new THREE.CylinderGeometry(0.28, 0.32, 1.1, 7), mk(0x6e5a3a), 0, 1.1, 0); add(sv, new THREE.SphereGeometry(0.2, 8, 6), mk(0xc9a98a), 0, 1.85, 0); add(sv, new THREE.CylinderGeometry(0.13, 0.17, 0.8, 6), mk(0x2b3140), 0, 0.4, 0);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 12, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })); beam.rotation.x = -Math.PI / 2; beam.position.set(0, 1.5, -6); sv.add(beam); sv.userData.beam = beam; sv.visible = false; W.g.add(sv); W.sv = sv;
  W.ping = mkGlow(0, 6, 0, 16, 0xff5030); W.ping.visible = false; W.dyn.mkGlow = mkGlow; W.exitLight.material.opacity = 0.9;
  return W;
}
