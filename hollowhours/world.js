import * as THREE from 'three';
import { C, N, WT, genMap, cellCenter } from './sim.js';
export const H = 3.2;
const rnd = (a, b) => a + Math.random() * (b - a);

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
function speckle(g, w, h, n, a, cols) { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.globalAlpha = rnd(0.02, a); g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4)); } g.globalAlpha = 1; }
function stains(g, w, h, n, col, amax) { for (let i = 0; i < n; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(w * 0.02, w * 0.12), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col.replace('A', rnd(0.05, amax))); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } }
export function makeTextures() {
  const T = {};
  const wall = variant => canvasTex(1024, 512, (g, w, h) => {
    const wain = h * 0.36;
    g.fillStyle = '#6e7a6c'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h * 0.64); gr.addColorStop(0, '#4d574d'); gr.addColorStop(1, '#8b9585'); g.fillStyle = gr; g.fillRect(0, 0, w, h * 0.64);
    speckle(g, w, h, 5000, 0.18, ['#222', '#cfd8c8', '#3b2f25']);
    // water streaks
    for (let i = 0; i < 40; i++) { const x = rnd(0, w), len = rnd(60, 300); const s = g.createLinearGradient(0, 0, 0, len); s.addColorStop(0, 'rgba(30,25,15,0.0)'); s.addColorStop(0.2, 'rgba(30,25,15,0.22)'); s.addColorStop(1, 'rgba(30,25,15,0)'); g.save(); g.translate(x, rnd(0, h * 0.5)); g.fillStyle = s; g.fillRect(0, 0, rnd(2, 9), len); g.restore(); }
    stains(g, w, h * 0.65, 14, 'rgba(40,30,18,A)', 0.4); stains(g, w, h * 0.65, 6, 'rgba(10,18,10,A)', 0.5);
    // peeling plaster patches
    for (let i = 0; i < 9; i++) { const x = rnd(0, w), y = rnd(0, h * 0.5), pw = rnd(30, 120), ph = rnd(20, 80); g.fillStyle = 'rgba(105,95,80,0.55)'; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) g.lineTo(x + Math.cos(k * 0.8) * pw * rnd(0.4, 1), y + Math.sin(k * 0.8) * ph * rnd(0.4, 1)); g.fill(); }
    // wainscot tiles
    g.fillStyle = '#25403a'; g.fillRect(0, h - wain, w, wain);
    const ts = 32; for (let y = h - wain; y < h; y += ts) for (let x = 0; x < w; x += ts) { const v = rnd(-14, 14); g.fillStyle = `rgb(${40 + v},${72 + v},${64 + v})`; g.fillRect(x + 1, y + 1, ts - 2, ts - 2); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x + 1, y + 1, ts - 2, 3); }
    g.fillStyle = '#10181a'; g.fillRect(0, h - wain - 6, w, 8); g.fillStyle = '#1b1812'; g.fillRect(0, h - 22, w, 22);
    const gr2 = g.createLinearGradient(0, h - wain, 0, h); gr2.addColorStop(0, 'rgba(0,0,0,0)'); gr2.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = gr2; g.fillRect(0, h - wain, w, wain);
    stains(g, w, h, 8, 'rgba(0,0,0,A)', 0.5);
    // cracks
    g.strokeStyle = 'rgba(15,12,10,0.7)'; g.lineWidth = 1.3; for (let i = 0; i < 6; i++) { let x = rnd(0, w), y = rnd(0, h * 0.5); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { x += rnd(-14, 14); y += rnd(6, 20); g.lineTo(x, y); } g.stroke(); }
    if (variant === 1) { g.fillStyle = '#d8d2c0'; g.fillRect(w * 0.3, h * 0.14, w * 0.22, h * 0.17); g.fillStyle = '#222'; g.font = 'bold 44px Georgia'; g.fillText('WARD ' + (3 + Math.floor(rnd(0, 6))), w * 0.32, h * 0.25); g.font = '20px Georgia'; g.fillText('SILENCE PLEASE', w * 0.325, h * 0.295); stains(g, w * 0.5, h * 0.4, 4, 'rgba(60,40,20,A)', 0.4); }
    if (variant === 2) { g.strokeStyle = 'rgba(110,8,8,0.85)'; g.lineCap = 'round'; for (let k = 0; k < 5; k++) { g.lineWidth = rnd(6, 16); g.beginPath(); const x = w * 0.55 + k * 16, y = h * 0.1; g.moveTo(x, y); g.bezierCurveTo(x + rnd(-30, 30), y + 60, x + rnd(-30, 30), y + 120, x + rnd(-10, 10), y + rnd(120, 230)); g.stroke(); } g.fillStyle = 'rgba(95,6,6,0.8)'; g.font = 'italic bold 38px Georgia'; g.fillText('it hears you', w * 0.1, h * 0.2); }
  });
  T.wall = [wall(0), wall(1), wall(2)];
  T.floor = canvasTex(512, 512, (g, w, h) => {
    const ts = 64; for (let y = 0; y < h; y += ts) for (let x = 0; x < w; x += ts) { const dark = ((x + y) / ts) % 2 === 0; const v = rnd(-10, 10); g.fillStyle = dark ? `rgb(${46 + v},${58 + v},${50 + v})` : `rgb(${150 + v},${150 + v},${132 + v})`; g.fillRect(x, y, ts, ts); }
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2; for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    stains(g, w, h, 26, 'rgba(20,14,8,A)', 0.55); stains(g, w, h, 6, 'rgba(70,5,5,A)', 0.5); speckle(g, w, h, 6000, 0.25, ['#000', '#fff', '#3a2a1a']);
  }, [N * C / 6, N * C / 6]);
  T.ceil = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#383c38'; g.fillRect(0, 0, w, h); g.strokeStyle = '#161816'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); stains(g, w, h, 8, 'rgba(30,24,10,A)', 0.6); speckle(g, w, h, 1500, 0.2, ['#000', '#777']); }, [N * C / 3, N * C / 3]);
  T.metal = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4a4f50'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, 0.3, ['#000', '#9aa', '#5a3a1a']); stains(g, w, h, 10, 'rgba(90,40,10,A)', 0.5); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, i * 32, w, 2); } });
  T.wood = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4b3722'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${20 + rnd(0, 30)},${12 + rnd(0, 18)},5,${rnd(.2, .6)})`; g.lineWidth = rnd(1, 3); g.beginPath(); const y = rnd(0, h); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + rnd(-6, 6), w * 2 / 3, y + rnd(-6, 6), w, y + rnd(-4, 4)); g.stroke(); } g.strokeStyle = '#1c130a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); });
  T.grass = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#16231a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, 0.4, ['#0a1a0c', '#2a4a2a', '#111']); }, [10, 10]);
  return T;
}

const lib = {};
function mat(c, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0.05 }, o)); }

export function buildWorld(scene, map, T) {
  const W = { group: new THREE.Group(), lampMeshes: [], fuseMeshes: [], batMeshes: [], pools: [], animated: [] };
  scene.add(W.group); const G = W.group;
  const size = N * C;
  // floor + ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size + 4, size + 4), new THREE.MeshStandardMaterial({ map: T.floor, roughness: 0.55, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(size / 2, 0, size / 2); floor.receiveShadow = true; G.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(size + 4, size + 4), new THREE.MeshStandardMaterial({ map: T.ceil, roughness: 0.95 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(size / 2, H, size / 2); G.add(ceil);
  // outside ground past the gate
  const out = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: T.grass, roughness: 1 })); out.rotation.x = -Math.PI / 2; out.position.set(map.exit.x, -0.02, -30); G.add(out);
  // walls (instanced)
  const L = C + 2 * WT, wallGeo = new THREE.BoxGeometry(L, H, 2 * WT), stubW = (C - 2 * 1.3) / 2 + WT, stubGeo = new THREE.BoxGeometry(stubW, H, 2 * WT), lintGeo = new THREE.BoxGeometry(2.6, H - 2.55, 2 * WT);
  const lists = [[], [], []], stubs = [[], [], []], lints = [];
  const dummy = new THREE.Object3D();
  const add = (arr, x, z, rot, y = H / 2) => { dummy.position.set(x, y, z); dummy.rotation.set(0, rot, 0); dummy.updateMatrix(); arr.push(dummy.matrix.clone()); };
  for (let j = 0; j <= N; j++) for (let i = 0; i < N; i++) { const v = map.hw[j][i]; if (!v || (j === 0 && i === N - 1)) continue; const k = (i * 7 + j * 13) % 3; if (v === 1) add(lists[k], (i + .5) * C, j * C, 0); else { const m = (i + .5) * C; add(stubs[k], m - 1.3 - stubW / 2 + WT, j * C, 0); add(stubs[k], m + 1.3 + stubW / 2 - WT, j * C, 0); add(lints, m, j * C, 0, 2.55 + (H - 2.55) / 2); } }
  for (let j = 0; j < N; j++) for (let i = 0; i <= N; i++) { const v = map.vw[j][i]; if (!v) continue; const k = (i * 5 + j * 11) % 3; if (v === 1) add(lists[k], i * C, (j + .5) * C, Math.PI / 2); else { const m = (j + .5) * C; add(stubs[k], i * C, m - 1.3 - stubW / 2 + WT, Math.PI / 2); add(stubs[k], i * C, m + 1.3 + stubW / 2 - WT, Math.PI / 2); add(lints, i * C, m, Math.PI / 2, 2.55 + (H - 2.55) / 2); } }
  const inst = (geo, arr, m) => { if (!arr.length) return; const im = new THREE.InstancedMesh(geo, m, arr.length); arr.forEach((mx, n) => im.setMatrixAt(n, mx)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; G.add(im); };
  for (let k = 0; k < 3; k++) { const m = new THREE.MeshStandardMaterial({ map: T.wall[k], roughness: 0.92 }); inst(wallGeo, lists[k], m); inst(stubGeo, stubs[k], m); }
  inst(lintGeo, lints, new THREE.MeshStandardMaterial({ map: T.wall[0], roughness: 0.92 }));
  // door frames (dark wood) around each doorway - thin trim boxes
  const trim = [], trimGeoV = new THREE.BoxGeometry(0.16, 2.55, 2 * WT + 0.16), trimGeoH = new THREE.BoxGeometry(2.76, 0.16, 2 * WT + 0.16);
  const trimV = [], trimH = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i < N; i++) if (map.hw[j][i] === 2) { const m = (i + .5) * C; add(trimV, m - 1.3 - 0.08, j * C, 0, 1.275); add(trimV, m + 1.3 + 0.08, j * C, 0, 1.275); add(trimH, m, j * C, 0, 2.55); }
  for (let j = 0; j < N; j++) for (let i = 0; i <= N; i++) if (map.vw[j][i] === 2) { const m = (j + .5) * C; add(trimV, i * C, m - 1.3 - 0.08, Math.PI / 2, 1.275); add(trimV, i * C, m + 1.3 + 0.08, Math.PI / 2, 1.275); add(trimH, i * C, m, Math.PI / 2, 2.55); }
  const tm = new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.8 }); inst(trimV.length ? trimGeoV : null, trimV, tm); inst(trimH.length ? trimGeoH : null, trimH, tm);
  // outer boundary skirts handled by walls. Pipes along the ceiling (long thin cylinders)
  const pipeG = new THREE.CylinderGeometry(0.07, 0.07, C, 8), pipes = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (((i * 31 + j * 17) % 5) === 0) { dummy.position.set((i + .5) * C, H - 0.2, (j + .5) * C + (((i + j) % 2) ? 1.6 : -1.6)); dummy.rotation.set(0, 0, Math.PI / 2); dummy.updateMatrix(); pipes.push(dummy.matrix.clone()); }
  inst(pipeG, pipes, new THREE.MeshStandardMaterial({ map: T.metal, roughness: 0.5, metalness: 0.6 }));
  // props
  const barrel = new THREE.CylinderGeometry(0.46, 0.5, 1.05, 16), band = new THREE.TorusGeometry(0.48, 0.03, 6, 16), crate = new THREE.BoxGeometry(1.1, 1.1, 1.1), pillar = new THREE.CylinderGeometry(0.38, 0.42, H, 14), gurneyTop = new THREE.BoxGeometry(0.8, 0.1, 1.9), gurneyLeg = new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), wheel = new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10);
  const mBarrel = new THREE.MeshStandardMaterial({ map: T.metal, color: 0x6a5a3a, roughness: 0.55, metalness: 0.5 }), mCrate = new THREE.MeshStandardMaterial({ map: T.wood }), mPil = new THREE.MeshStandardMaterial({ color: 0x59605a, roughness: 0.9 }), mSheet = new THREE.MeshStandardMaterial({ color: 0xb9b4a0, roughness: 1 }), mChrome = new THREE.MeshStandardMaterial({ color: 0x8c9396, metalness: 0.8, roughness: 0.35 });
  for (const p of map.props) {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.a;
    if (p.k === 0) { const b = new THREE.Mesh(barrel, mBarrel); b.position.y = 0.52; g.add(b); [-0.3, 0.3].forEach(y => { const t = new THREE.Mesh(band, mChrome); t.rotation.x = Math.PI / 2; t.position.y = 0.52 + y; g.add(t); }); const b2 = new THREE.Mesh(barrel, mBarrel); b2.position.set(0.7, 0.52, 0.2); b2.scale.set(0.85, 0.85, 0.85); b2.rotation.z = 0.04; g.add(b2); }
    else if (p.k === 1) { const c1 = new THREE.Mesh(crate, mCrate); c1.position.y = 0.55; g.add(c1); const c2 = new THREE.Mesh(crate, mCrate); c2.scale.set(0.7, 0.7, 0.7); c2.position.set(0.05, 1.5, 0.05); c2.rotation.y = 0.5; g.add(c2); }
    else if (p.k === 2) { const t = new THREE.Mesh(gurneyTop, mSheet); t.position.y = 0.85; g.add(t); [[-.35, -.85], [.35, -.85], [-.35, .85], [.35, .85]].forEach(([x, z]) => { const l = new THREE.Mesh(gurneyLeg, mChrome); l.position.set(x, 0.42, z); g.add(l); const w = new THREE.Mesh(wheel, mChrome); w.rotation.z = Math.PI / 2; w.position.set(x, 0.07, z); g.add(w); }); const stain = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshBasicMaterial({ color: 0x4a0a0a, transparent: true, opacity: 0.6 })); stain.rotation.x = -Math.PI / 2; stain.position.set(0.05, 0.905, 0.1); g.add(stain); }
    else { const pl = new THREE.Mesh(pillar, mPil); pl.position.y = H / 2; g.add(pl); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.25, 14), mPil); cap.position.y = H - 0.12; g.add(cap); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.3, 14), mPil); base.position.y = 0.15; g.add(base); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); G.add(g);
  }
  // lamps
  const lampGeo = new THREE.CylinderGeometry(0.22, 0.3, 0.14, 12), shadeGeo = new THREE.CylinderGeometry(0.34, 0.22, 0.18, 12), chain = new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4);
  for (const l of map.lamps) {
    const g = new THREE.Group(); g.position.set(l.x, H, l.z);
    const m = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd9a0, emissiveIntensity: 1.4 });
    const s = new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0x2c3030, roughness: 0.6, metalness: 0.5 })); s.position.y = -0.38; g.add(s);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m); bulb.position.y = -0.46; g.add(bulb);
    const ch = new THREE.Mesh(chain, mChrome); ch.position.y = -0.15; g.add(ch); const cap = new THREE.Mesh(lampGeo, mChrome); cap.position.y = -0.04; g.add(cap);
    G.add(g); W.lampMeshes.push({ mat: m, l, x: l.x, z: l.z, ph: Math.random() * 100 });
  }
  // point-light pool
  for (let i = 0; i < 4; i++) { const pl = new THREE.PointLight(0xffd0a0, 0, 15, 1.6); pl.position.set(0, H - 0.5, 0); G.add(pl); W.pools.push(pl); }
  // generator
  const gen = new THREE.Group(); gen.position.set(map.gen.x, 0, map.gen.z); G.add(gen);
  const gm = new THREE.MeshStandardMaterial({ map: T.metal, color: 0x7a8a6a, roughness: 0.5, metalness: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.5, 1.2), gm); body.position.y = 0.95; gen.add(body);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 20), gm); tank.rotation.z = Math.PI / 2; tank.position.set(0, 1.95, 0); gen.add(tank);
  for (let k = 0; k < 5; k++) { const slot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.12), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x330000, emissiveIntensity: 1 })); slot.position.set(-0.7 + k * 0.35, 1.1, 0.64); gen.add(slot); W.pools['slot' + k] = slot; }
  const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 8), mChrome); exh.position.set(0.7, 2.2, -0.3); gen.add(exh);
  [-0.8, 0.8].forEach(x => [-0.45, 0.45].forEach(z => { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.25, 8), mChrome); f.position.set(x, 0.12, z); gen.add(f); }));
  gen.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  W.genLight = new THREE.PointLight(0xff3010, 0.6, 9, 1.6); W.genLight.position.set(map.gen.x, 2.5, map.gen.z); G.add(W.genLight);
  W.genSlots = [0, 1, 2, 3, 4].map(k => W.pools['slot' + k]);
  // fuses
  const fuseG = new THREE.Group(); const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.38, 10), new THREE.MeshStandardMaterial({ color: 0xe8d8a0, emissive: 0xffd060, emissiveIntensity: 1.6 })); fb.rotation.z = Math.PI / 2; const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), mChrome); cap1.rotation.z = Math.PI / 2; cap1.position.x = 0.2; const cap2 = cap1.clone(); cap2.position.x = -0.2; fuseG.add(fb, cap1, cap2);
  map.fuses.forEach((f, i) => { const g = fuseG.clone(); g.position.set(f.x, 0.95, f.z); G.add(g); const pl = { intensity: 0 }; const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.28, H - 0.1, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.13, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.set(f.x, (H - 0.1) / 2, f.z); G.add(beam); g.userData.beam = beam;
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.8), new THREE.MeshStandardMaterial({ map: T.wood })); table.position.set(f.x, 0.8, f.z); G.add(table); [[-.33, -.33], [.33, -.33], [-.33, .33], [.33, .33]].forEach(([a, b]) => { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), mChrome); lg.position.set(f.x + a, 0.4, f.z + b); G.add(lg); }); W.fuseMeshes.push({ g, pl }); });
  // batteries
  const bg = new THREE.Group(); const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x2a8a3a, emissive: 0x30ff60, emissiveIntensity: 0.9 })); const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), mChrome); bt.position.y = 0.17; bg.add(bb, bt);
  map.bats.forEach(b => { const g = bg.clone(); g.position.set(b.x, 0.4, b.z); G.add(g); const pl = { intensity: 0 }; const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 14), mChrome); pad.position.set(b.x, 0.02, b.z); G.add(pad); W.batMeshes.push({ g, pl }); });
  // exit gate
  const gate = new THREE.Group(); gate.position.set(map.exit.x, 0, 0); G.add(gate);
  const barM = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, metalness: 0.8, roughness: 0.4 });
  const bars = new THREE.Group(); for (let k = -5; k <= 5; k++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, H, 8), barM); br.position.set(k * 0.5, H / 2, 0); bars.add(br); } for (const y of [0.3, 1.2, 2.3, 3.0]) { const hb = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.1, 0.1), barM); hb.position.set(0, y, 0); bars.add(hb); } gate.add(bars); W.gateBars = bars;
  const arch = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.3, 0.7), new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0x330000, emissiveIntensity: 1 })); arch.position.set(0, H - 0.1, 0); gate.add(arch); W.gateArch = arch;
  W.gateLight = new THREE.PointLight(0xff2010, 1.2, 12, 1.6); W.gateLight.position.set(map.exit.x, 2.4, 1.2); G.add(W.gateLight);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshBasicMaterial({ map: canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff3a2a'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.fillText('E X I T', w / 2, 46); }) })); sign.position.set(0, 2.85, 0.4); gate.add(sign);
  // outside: dead trees and moon glow
  const moon = new THREE.DirectionalLight(0x6a8cff, 0.0); moon.position.set(map.exit.x - 20, 40, -40); G.add(moon); W.moon = moon;
  const trunk = new THREE.CylinderGeometry(0.2, 0.45, 8, 7), crown = new THREE.ConeGeometry(2.2, 6, 9), mt = new THREE.MeshStandardMaterial({ color: 0x1a120c }), mc = new THREE.MeshStandardMaterial({ color: 0x0c1c10, roughness: 1 });
  for (let k = 0; k < 40; k++) { const t = new THREE.Group(); const a = new THREE.Mesh(trunk, mt); a.position.y = 4; const b = new THREE.Mesh(crown, mc); b.position.y = 9; t.add(a, b); t.position.set(map.exit.x + rnd(-30, 28), 0, -rnd(8, 55)); t.scale.setScalar(rnd(0.8, 1.6)); G.add(t); }
  return W;
}

// ---------- characters
function limb(len, r0, r1, m) { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 8), m); s.position.y = -len / 2; s.castShadow = true; g.add(s); return g; }
export function makeMonster(dark) {
  const g = new THREE.Group(); const skin = new THREE.MeshStandardMaterial({ color: dark ? 0x050505 : 0x1a1614, roughness: 0.7, emissive: dark ? 0x000000 : 0x0a0302, transparent: !!dark, opacity: dark ? 0.9 : 1 }), bone = new THREE.MeshStandardMaterial({ color: 0xcfc6a8, roughness: 0.5, transparent: !!dark, opacity: dark ? 0.9 : 1 });
  const hip = new THREE.Group(); hip.position.y = 1.15; g.add(hip);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 1.0, 12), skin); torso.position.set(0, 0.55, -0.12); torso.rotation.x = 0.35; torso.castShadow = true; hip.add(torso);
  for (let k = 0; k < 5; k++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(0.34 - k * 0.02, 0.018, 5, 14, Math.PI), bone); rib.position.set(0, 0.25 + k * 0.14, -0.1 - k * 0.04); rib.rotation.set(0.35, 0, Math.PI); hip.add(rib); }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 8), skin); neck.position.set(0, 1.18, -0.42); neck.rotation.x = 0.7; hip.add(neck);
  const head = new THREE.Group(); head.position.set(0, 1.35, -0.7); hip.add(head); g.userData.head = head;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), bone); skull.scale.set(0.85, 1.2, 1.1); head.add(skull);
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 8), bone); jaw.position.set(0, -0.3, -0.07); jaw.rotation.x = Math.PI + 0.2; head.add(jaw); g.userData.jaw = jaw;
  for (let k = -2; k <= 2; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.1, 4), bone); t.position.set(k * 0.045, -0.2, -0.17); t.rotation.x = Math.PI; head.add(t); }
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xff2a10 }); [-0.09, 0.09].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), eyeM); e.position.set(x, 0.04, -0.2); head.add(e); });
  g.userData.eyeLight = new THREE.PointLight(0xff2010, dark ? 0 : 0.7, 6, 2); g.userData.eyeLight.position.set(0, 0.05, -0.35); head.add(g.userData.eyeLight);
  const arms = [];
  [-1, 1].forEach(s => { const sh = new THREE.Group(); sh.position.set(s * 0.42, 1.1, -0.2); hip.add(sh); const up = limb(0.95, 0.08, 0.06, skin); sh.add(up); const el = new THREE.Group(); el.position.y = -0.95; up.add(el); const lo = limb(1.05, 0.06, 0.04, skin); el.add(lo); const hand = new THREE.Group(); hand.position.y = -1.05; lo.add(hand); for (let k = -1; k <= 1; k++) { const cl = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.38, 5), bone); cl.position.set(k * 0.045, -0.2, 0); hand.add(cl); } arms.push({ sh, el }); });
  const legs = []; [-1, 1].forEach(s => { const th = limb(0.65, 0.12, 0.09, skin); th.position.set(s * 0.2, 0, 0); hip.add(th); const sh2 = new THREE.Group(); sh2.position.y = -0.65; th.add(sh2); const sh = limb(0.65, 0.08, 0.05, skin); sh2.add(sh); const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.3), skin); foot.position.set(0, -0.67, -0.1); sh2.add(foot); legs.push({ th, sh2 }); });
  g.userData.arms = arms; g.userData.legs = legs; g.userData.hip = hip; g.scale.setScalar(1.18);
  g.traverse(o => { if (o.isMesh && dark) o.castShadow = false; });
  return g;
}
export function makeSurvivor() {
  const g = new THREE.Group(); const cloth = new THREE.MeshStandardMaterial({ color: 0x3a5a7a, roughness: 0.9 }), pants = new THREE.MeshStandardMaterial({ color: 0x2b2a2e, roughness: 0.9 }), skin = new THREE.MeshStandardMaterial({ color: 0xc9a58a, roughness: 0.8 });
  const hip = new THREE.Group(); hip.position.y = 0.95; g.add(hip);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 12), cloth); torso.position.y = 0.38; torso.castShadow = true; hip.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skin); head.position.y = 0.85; hip.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a1a10 })); hair.position.y = 0.87; hip.add(hair);
  const arms = []; [-1, 1].forEach(s => { const sh = new THREE.Group(); sh.position.set(s * 0.26, 0.62, 0); hip.add(sh); const a = limb(0.55, 0.05, 0.04, cloth); sh.add(a); arms.push(sh); });
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x222 })); fl.rotation.x = Math.PI / 2; fl.position.set(0, -0.5, -0.12); arms[1].add(fl);
  g.userData.beam = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.8, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); g.userData.beam.position.set(0, -1.4, 0); arms[1].add(g.userData.beam);
  const legs = []; [-1, 1].forEach(s => { const l = limb(0.95, 0.08, 0.06, pants); l.position.set(s * 0.1, 0, 0); hip.add(l); legs.push(l); });
  g.userData.arms = arms; g.userData.legs = legs; g.userData.hip = hip; return g;
}
export function animateChar(g, t, moving, run, role) {
  const u = g.userData, f = moving ? (run ? 11 : 7) : 0, a = Math.sin(t * f) * (moving ? (run ? 0.9 : 0.55) : 0);
  if (role === 'm') { u.legs[0].th.rotation.x = a; u.legs[1].th.rotation.x = -a; u.legs[0].sh2.rotation.x = Math.max(0, -a) * 0.9; u.legs[1].sh2.rotation.x = Math.max(0, a) * 0.9; u.arms[0].sh.rotation.x = -a * 0.5 + 0.1; u.arms[1].sh.rotation.x = a * 0.5 + 0.1; u.arms[0].el.rotation.x = -0.4 + Math.sin(t * 1.3) * 0.1; u.arms[1].el.rotation.x = -0.4 + Math.cos(t * 1.1) * 0.1; u.hip.position.y = 1.15 + Math.abs(Math.sin(t * f)) * 0.06; u.head.rotation.z = Math.sin(t * 0.7) * 0.15; u.jaw.rotation.x = Math.PI + 0.2 + (Math.sin(t * 3) * 0.5 + 0.5) * 0.35; }
  else { u.legs[0].rotation.x = a; u.legs[1].rotation.x = -a; u.arms[0].rotation.x = -a * 0.6; u.arms[1].rotation.x = -1.35; u.hip.position.y = 0.95 + Math.abs(Math.sin(t * f)) * 0.03; }
}
