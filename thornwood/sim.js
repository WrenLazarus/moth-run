// THORNWOOD shared simulation (Node or host browser). x,z metres. yaw: forward=(-sin,-cos).
export const SZ = 200, RELICS = 5, EXIT = { x: 188, z: 12 }, CIRCLE = { x: 100, z: 100 }, PR = 0.45;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const H = 8; // hash cell
export function genMap(seed) {
  const r = rng(seed), obs = [], grid = new Map();
  const add = (x, z, rad, kind, extra) => { const o = { x, z, r: rad, k: kind, ...extra }; obs.push(o); const i0 = Math.floor((x - rad) / H), i1 = Math.floor((x + rad) / H), j0 = Math.floor((z - rad) / H), j1 = Math.floor((z + rad) / H); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 100 + j; (grid.get(k) || grid.set(k, []).get(k)).push(o); } return o; };
  const lodge = { x: 40, z: 150, w: 16, d: 11 }; // hunting lodge, door on south side
  const clear = [{ x: 100, z: 100, r: 14 }, { x: 12, z: 188, r: 9 }, { x: 188, z: 12, r: 10 }, { x: 40, z: 150, r: 14 }, { x: 14, z: 14, r: 9 }, { x: 186, z: 186, r: 9 }];
  // creek: sinuous band x = f(z); impassable except ford crossings (rendered as water; slows)
  const creek = z => 128 + Math.sin(z / 23) * 18 + Math.sin(z / 9) * 3;
  const POI = []; // relic sites
  const nearClear = (x, z, m) => clear.some(c => Math.hypot(x - c.x, z - c.z) < c.r + m);
  for (let i = 0; i < RELICS; i++) for (let n = 0; n < 200; n++) { const a = (i / RELICS) * Math.PI * 2 + r() * 0.8, d = 40 + r() * 52, x = 100 + Math.cos(a) * d, z = 100 + Math.sin(a) * d; if (x < 12 || z < 12 || x > 188 || z > 188 || nearClear(x, z, 4) && n < 190 && Math.hypot(x - 100, z - 100) < 16) continue; if (POI.every(p => Math.hypot(p.x - x, p.z - z) > 30)) { POI.push({ x, z }); break; } }
  while (POI.length < RELICS) POI.push({ x: 30 + r() * 140, z: 30 + r() * 140 });
  // lodge walls as circle chains with a door gap
  const wall = (x0, z0, x1, z1, gap) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.9); for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (gap && Math.abs(x - gap) < 1.6) continue; add(x, z, 0.55, 'wall'); } };
  const L = lodge; wall(L.x - L.w / 2, L.z - L.d / 2, L.x + L.w / 2, L.z - L.d / 2); wall(L.x - L.w / 2, L.z + L.d / 2, L.x + L.w / 2, L.z + L.d / 2, L.x); wall(L.x - L.w / 2, L.z - L.d / 2, L.x - L.w / 2, L.z + L.d / 2); wall(L.x + L.w / 2, L.z - L.d / 2, L.x + L.w / 2, L.z + L.d / 2);
  const free = (x, z, rad) => !nearClear(x, z, 0) && POI.every(p => Math.hypot(p.x - x, p.z - z) > 4 + rad) && (x < L.x - L.w / 2 - 2 || x > L.x + L.w / 2 + 2 || z < L.z - L.d / 2 - 2 || z > L.z + L.d / 2 + 2) && !(Math.abs(x - creek(z)) < 3.2 + rad);
  // paths: winding trails from clearings keep trees out
  const paths = [[12, 188, 100, 100], [100, 100, 188, 12], [14, 14, 100, 100], [186, 186, 100, 100], [40, 150, 100, 100]];
  const onPath = (x, z) => paths.some(([a, b, c, d]) => { const dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz))), px = a + dx * t + Math.sin(t * 9 + a) * 6, pz = b + dz * t + Math.cos(t * 7 + b) * 6; return Math.hypot(x - px, z - pz) < 3.2; });
  const trees = [], rocks = [], logs = [];
  for (let n = 0; n < 9000 && trees.length < 1100; n++) { const x = 2 + r() * (SZ - 4), z = 2 + r() * (SZ - 4), rad = 0.35 + r() * 0.35; if (!free(x, z, rad) || onPath(x, z) || obs.some(() => false)) continue; const near = grid.get(Math.floor(x / H) * 100 + Math.floor(z / H)); if (near && near.some(o => Math.hypot(o.x - x, o.z - z) < o.r + rad + 1.1)) continue; const o = add(x, z, rad, 'tree', { h: 7 + r() * 8, v: Math.floor(r() * 3) }); trees.push(o); }
  for (let n = 0; n < 160; n++) { const x = 3 + r() * (SZ - 6), z = 3 + r() * (SZ - 6), rad = 0.8 + r() * 1.5; if (!free(x, z, rad)) continue; const near = grid.get(Math.floor(x / H) * 100 + Math.floor(z / H)); if (near && near.some(o => Math.hypot(o.x - x, o.z - z) < o.r + rad + 0.8)) continue; rocks.push(add(x, z, rad, 'rock', { h: rad * (0.7 + r() * 0.6) })); }
  const bushes = []; for (let n = 0; n < 500; n++) { const x = 2 + r() * (SZ - 4), z = 2 + r() * (SZ - 4); if (nearClear(x, z, -2) || Math.abs(x - creek(z)) < 3) continue; bushes.push({ x, z, s: 0.6 + r() * 0.9, a: r() * 6.28 }); }
  for (let z = 0; z <= SZ; z += 2) { const cx = creek(z); if (!paths.some(p => false)) for (const dx of [-1, 0, 1]) { const x = cx + dx * 2; /* creek banks are soft: rendered only; player slowed */ } }
  const R2 = rng(seed ^ 0x5bd1e995), ammo = []; for (let n = 0; n < 400 && ammo.length < 16; n++) { const x = 8 + R2() * 184, z = 8 + R2() * 184; if (!free(x, z, 1) || onPath(x, z) && R2() < 0.5) continue; if (near({ grid }, x, z).some(o => Math.hypot(o.x - x, o.z - z) < o.r + 1.2)) continue; if (ammo.every(a => Math.hypot(a.x - x, a.z - z) > 18)) ammo.push({ x, z }); }
  for (const a of [{ x: 100, z: 112 }, { x: 40, z: 141 }, { x: 14, z: 22 }]) ammo.push(a);
  const lamps = [{ x: 100, z: 100 }, ...clear.slice(1).map(c => ({ x: c.x, z: c.z }))];
  return { ammo, obs, grid, trees, rocks, bushes, lodge, creek, poi: POI, clear, lamps, spawnS: { x: 14, z: 14 }, spawnM: { x: 150, z: 160 } };
}
function near(map, x, z) { const o = [], i = Math.floor(x / H), j = Math.floor(z / H); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const c = map.grid.get(a * 100 + b); if (c) for (const q of c) o.push(q); } return o; }
export function los(map, x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 1.2); for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; for (const o of near(map, x, z)) if (o.k !== 'tree' ? Math.hypot(o.x - x, o.z - z) < o.r : Math.hypot(o.x - x, o.z - z) < o.r * 0.9) return false; } return true; }
export function move(map, p, dx, dz) {
  p.x = Math.max(1, Math.min(SZ - 1, p.x + dx)); p.z = Math.max(1, Math.min(SZ - 1, p.z + dz));
  for (let it = 0; it < 2; it++) for (const o of near(map, p.x, p.z)) { const ddx = p.x - o.x, ddz = p.z - o.z, d = Math.hypot(ddx, ddz), m = o.r + PR; if (d < m) { const k = (m - (d || 0.001)) / (d || 1); p.x += (ddx || 0.01) * k; p.z += (ddz || 0) * k; } }
}
const mkp = (role, s) => ({ role, x: s.x, z: s.z, yaw: 0, v: 0, st: 100, exh: false, fear: 0, bat: 100, fl: true, dead: false, hit: 0, hurt: 0, stun: 0, fu: 0, run: false, imm: 0, sm: 0, flick: 0, lunge: 0, lcd: 6, pcd: 6, rcd: 14, ping: 0, slow: 0, atkcd: 0, wp: null, aiT: 0, hd: 0, ammo: 15, hp: 100, gcd: 0, lf: 0, sw: 0, pk: 0 });
export function newWorld(seed, opts = {}) {
  const map = genMap(seed), W = { seed, map, t: 0, over: 0, win: '', rl: Array(RELICS).fill(0), lit: 0, ev: [], aiM: !!opts.aiM, aiS: !!opts.aiS, inp: [{}, {}], exit: 0, am: map.ammo.map(() => 0) };
  W.p = [mkp('s', map.spawnS), mkp('m', map.spawnM)]; W.p[0].yaw = Math.PI * 0.75; W.p[1].yaw = 0; return W;
}
const emit = (W, ...a) => W.ev.push(a);
function steer(W, p, tx, tz, run, avoid) { // returns input toward target with tree avoidance
  const want = Math.atan2(-(tx - p.x), -(tz - p.z)); let best = want, bs = -1e9;
  for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) { const a = want + off, px = p.x - Math.sin(a) * 2.6, pz = p.z - Math.cos(a) * 2.6; let clear = true; for (const o of near(W.map, px, pz)) if (Math.hypot(o.x - px, o.z - pz) < o.r + 0.9) { clear = false; break; } const s = (clear ? 10 : 0) - Math.abs(off) * 3 + (avoid ? Math.abs(off) : 0); if (s > bs) { bs = s; best = a; } }
  return { f: 1, s: 0, yaw: best, run };
}
function ai(W, p, dt) {
  const S = W.p[0], M = W.p[1], i = { f: 0, s: 0, yaw: p.yaw, run: false, flash: true }; p.aiT -= dt;
  if (p.role === 'm') {
    const d = Math.hypot(S.x - M.x, S.z - M.z), known = d < 22 && los(W.map, M.x, M.z, S.x, S.z) || M.ping > 0;
    if (known) { Object.assign(i, steer(W, M, S.x, S.z, d < 14 && !M.exh)); if (d < 2.1) { i.atk = true; i.f = 0.2; } if (d < 11 && d > 6 && M.lcd <= 0 && Math.random() < 0.02) i.r = true; if (d < 9 && M.rcd <= 0) i.q = true; M.wp = null; }
    else { if (!M.wp || Math.hypot(M.wp.x - M.x, M.wp.z - M.z) < 4 || p.aiT < -12) { const r = Math.random(); M.wp = r < 0.45 ? { x: CIRCLE.x + (Math.random() - .5) * 30, z: CIRCLE.z + (Math.random() - .5) * 30 } : { x: 15 + Math.random() * 170, z: 15 + Math.random() * 170 }; p.aiT = 0; } Object.assign(i, steer(W, M, M.wp.x, M.wp.z, false)); }
  } else {
    const d = Math.hypot(S.x - M.x, S.z - M.z); let tgt;
    const nr = W.rl.findIndex(c => !c);
    if (S.fu > 0 && (nr < 0 || S.fu >= 2 || W.rl.filter(c => !c).length <= S.fu)) tgt = CIRCLE; else if (nr >= 0) { let b = 1e9; W.rl.forEach((c, k) => { if (!c) { const dd = Math.hypot(W.map.poi[k].x - S.x, W.map.poi[k].z - S.z); if (dd < b) { b = dd; tgt = W.map.poi[k]; } } }); } else tgt = W.exit ? EXIT : CIRCLE;
    if (d < 22 && d > 4 && S.ammo > 0 && los(W.map, S.x, S.z, M.x, M.z)) { i.yaw = Math.atan2(-(M.x - S.x), -(M.z - S.z)); i.f = -0.6; i.fire = (S.lf + (S.gcd <= 0 ? 1 : 0)) % 1e6; Object.assign(i, { s: 0 }); W.inp[0] = i; return; }
    if (d < 16 && los(W.map, S.x, S.z, M.x, M.z)) { const aw = { x: S.x + (S.x - M.x), z: S.z + (S.z - M.z) }; Object.assign(i, steer(W, S, (aw.x + tgt.x) / 2, (aw.z + tgt.z) / 2, !S.exh)); i.yaw = i.yaw; }
    else Object.assign(i, steer(W, S, tgt.x, tgt.z, d < 30 && !S.exh)); i.act = true; i.flash = S.bat > 20 && d < 25;
  }
  W.inp[p.role === 's' ? 0 : 1] = i;
}
export function step(W, dt) {
  if (W.over) return; W.t += dt; const S = W.p[0], M = W.p[1], map = W.map;
  if (W.aiS) ai(W, S, dt); if (W.aiM) ai(W, M, dt);
  for (const p of W.p) {
    const inp = W.inp[p.role === 's' ? 0 : 1] || {}; p.hurt = Math.max(0, p.hurt - dt); p.stun = Math.max(0, p.stun - dt); p.imm = Math.max(0, p.imm - dt); p.slow = Math.max(0, p.slow - dt); p.atkcd = Math.max(0, p.atkcd - dt);
    p.yaw = isFinite(inp.yaw) ? inp.yaw : p.yaw; const f = Math.max(-1, Math.min(1, inp.f || 0)), s = Math.max(-1, Math.min(1, inp.s || 0)), want = Math.hypot(f, s) > 0.05;
    let base = p.role === 's' ? 4.4 : 4.3, sprint = p.role === 's' ? 7.2 : 7.0; if (p.role === 'm') { base *= 1 + (S.fear > 60 ? 0.1 : 0); sprint *= 1 + (S.fear > 60 ? 0.08 : 0); if (p.lunge > 0) sprint = base = 11; } if (p.slow > 0) { const k = p.role === 's' ? 0.6 : 0.5; base *= k; sprint *= k; }
    if (Math.abs(map.creek(p.z) - p.x) < 2.6) { base *= 0.7; sprint *= 0.7; }
    const run = !!inp.run && want && !p.exh && p.st > 0; let v = run ? sprint : base; if (p.stun > 0) v = 0; if (p.hurt > 1.5) v *= 0.55;
    p.run = run && p.stun <= 0; if (p.lunge > 0) { p.lunge -= dt; p.run = true; } else if (p.run) { p.st = Math.max(0, p.st - (p.role === 's' ? 20 : 22) * dt); if (p.st <= 0) p.exh = true; } else { p.st = Math.min(100, p.st + (want ? 8 : 18) * dt); if (p.exh && p.st > 30) p.exh = false; }
    const ln = Math.hypot(f, s) || 1, cx = Math.cos(p.yaw), cz = -Math.sin(p.yaw), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const mx = (fx * f + cx * s) / Math.max(1, ln) * v, mz = (fz * f + cz * s) / Math.max(1, ln) * v; p.v = want ? v : 0; if (p.lunge > 0) { move(map, p, fx * v * dt, fz * v * dt); } else if (want && v > 0) move(map, p, mx * dt, mz * dt);
    if (Number.isFinite(inp.x) && Number.isFinite(inp.z) && Math.hypot(inp.x - p.x, inp.z - p.z) < 9 && inp.x > 0 && inp.z > 0 && inp.x < SZ && inp.z < SZ) { p.x = inp.x; p.z = inp.z; }
    if (p.role === 's') { p.gcd = Math.max(0, p.gcd - dt); const fr = inp.fire | 0; if (fr !== p.lf) { const fired = (fr - p.lf + 1e6) % 1e6; p.lf = fr; if (fired > 0 && fired < 50 && p.gcd <= 0 && p.ammo > 0 && !p.stun) { p.ammo--; p.gcd = 0.32; emit(W, 'shot'); const Mo = W.p[1], dx = Mo.x - p.x, dz = Mo.z - p.z, d = Math.hypot(dx, dz), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); if (d < 60 && d > 0.1 && (dx * fx + dz * fz) / d > 0 && Math.abs(dx * fz - dz * fx) < 0.75 + d * 0.03 && los(map, p.x, p.z, Mo.x, Mo.z)) { Mo.hp -= 14; Mo.slow = 0.35; emit(W, 'mhit', Math.max(0, Mo.hp)); if (Mo.hp <= 0) { Mo.hp = 60; Mo.stun = 4.5; Mo.imm = 6; emit(W, 'down'); } } } }
      if (inp.flash !== undefined && inp.flash !== p.fl) p.fl = !!inp.flash && !p.dead; if (p.fl) { p.bat = Math.max(0, p.bat - 1.6 * dt); if (p.bat <= 0) { p.fl = false; p.dead = true; } } else { p.bat = Math.min(100, p.bat + (inp.act && !want ? 14 : 5) * dt); if (p.dead && p.bat >= 18) p.dead = false; } }
  }
  // relics, circle, exit
  if (!S.stun) {
    map.ammo.forEach((a, i) => { W.am[i] = Math.max(0, W.am[i] - dt); if (!W.am[i] && Math.hypot(a.x - S.x, a.z - S.z) < 1.8 && S.ammo < 45) { S.ammo = Math.min(45, S.ammo + 8); W.am[i] = 75; emit(W, 'ammo', S.ammo); } });
    W.rl.forEach((c, i) => { if (!c && Math.hypot(map.poi[i].x - S.x, map.poi[i].z - S.z) < 2.2 && S.fu < 3) { W.rl[i] = 1; S.fu++; S.fear = Math.max(0, S.fear - 10); emit(W, 'relic', i); } });
    if (S.fu > 0 && Math.hypot(CIRCLE.x - S.x, CIRCLE.z - S.z) < 4.5) { W.lit += S.fu; emit(W, 'ward', W.lit, S.fu); S.fu = 0; S.fear = Math.max(0, S.fear - 15); if (W.lit >= RELICS && !W.exit) { W.exit = 1; emit(W, 'exit'); } }
    if (W.exit && Math.hypot(EXIT.x - S.x, EXIT.z - S.z) < 4) { W.over = 1; W.win = 's'; emit(W, 'over', 's'); }
  }
  // monster abilities
  const mi = W.inp[1] || {}; M.lcd = Math.max(0, M.lcd - dt); M.rcd = Math.max(0, M.rcd - dt); M.pcd -= dt; M.ping = Math.max(0, M.ping - dt);
  if (M.pcd <= 0) { M.pcd = 9; M.ping = 2.2; emit(W, 'ping'); }
  if (mi.r && M.lcd <= 0 && M.stun <= 0) { M.lcd = 14; M.lunge = 0.6; emit(W, 'lunge'); }
  if (mi.q && M.rcd <= 0 && M.stun <= 0) { M.rcd = 20; emit(W, 'roar'); if (Math.hypot(S.x - M.x, S.z - M.z) < 30) { S.slow = 3; S.fear = Math.min(100, S.fear + 15); } }
  const dSM = Math.hypot(S.x - M.x, S.z - M.z);
  if (mi.atk && M.atkcd <= 0 && M.stun <= 0 && dSM < 2.3 && S.imm <= 0) { M.atkcd = 0.9; emit(W, 'swing'); S.hit++; S.imm = 2.2; S.hurt = 3; S.fear = Math.min(100, S.fear + 25); emit(W, 'hit', S.hit); if (S.hit >= 3) { W.over = 1; W.win = 'm'; emit(W, 'over', 'm'); } } else if (mi.atk && M.atkcd <= 0) { M.atkcd = 0.3; emit(W, 'swing'); }
  // flashlight stun
  const dx = M.x - S.x, dz = M.z - S.z, fwx = -Math.sin(S.yaw), fwz = -Math.cos(S.yaw), ang = Math.acos(Math.max(-1, Math.min(1, (dx * fwx + dz * fwz) / (dSM || 1))));
  if (S.fl && dSM < 16 && ang < 0.4 && los(map, S.x, S.z, M.x, M.z) && M.imm <= 0 && M.stun <= 0) { M.sm += dt; if (M.sm >= 1.5) { M.sm = 0; M.stun = 2.2; M.imm = 8; emit(W, 'stun'); } } else M.sm = Math.max(0, M.sm - dt * 0.7);
  // fear
  const lamp = map.lamps.some(l => Math.hypot(l.x - S.x, l.z - S.z) < 9), moon = 0;
  let df = (lamp ? -4 : S.fl ? 0.5 : 2.0) + (dSM < 25 ? (25 - dSM) / 25 * 5 : 0) + (S.run ? 0.6 : 0); S.fear = Math.max(0, Math.min(100, S.fear + df * dt)); S.flick = S.fear > 70 ? 1 : 0;
}
export function snap(W) {
  const [S, M] = W.p, q = v => Math.round(v * 100) / 100, ev = W.ev; W.ev = [];
  return { t: q(W.t), s: { x: q(S.x), z: q(S.z), yaw: q(S.yaw), st: Math.round(S.st), fear: Math.round(S.fear), bat: Math.round(S.bat), fl: S.fl ? 1 : 0, hit: S.hit, stun: q(S.stun), fu: S.fu, run: S.run ? 1 : 0, hurt: q(S.hurt), slow: q(S.slow), dead: S.dead ? 1 : 0, v: q(S.v), exh: S.exh ? 1 : 0, ammo: S.ammo },
    m: { x: q(M.x), z: q(M.z), yaw: q(M.yaw), st: Math.round(M.st), lcd: q(M.lcd), rcd: q(M.rcd), pcd: q(M.pcd), ping: q(M.ping), run: M.run ? 1 : 0, stun: q(M.stun), sm: q(M.sm), v: q(M.v), hp: Math.max(0, Math.round(M.hp)), lunge: M.lunge > 0 ? 1 : 0, exh: M.exh ? 1 : 0 }, rl: W.rl.slice(), am: W.am.map(v => v > 0 ? 0 : 1), lit: W.lit, exit: W.exit, over: W.over, win: W.win, ev };
}
