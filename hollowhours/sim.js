// HOLLOW HOURS - shared simulation. Runs in Node (dedicated server) or in the host's browser.
// Coordinates: x,z in metres. yaw: forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw).
export const C = 6, N = 15, WT = 0.3, PR = 0.45;
export const FUSES = 5;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const cellCenter = (i, j) => [(i + 0.5) * C, (j + 0.5) * C];

export function genMap(seed) {
  const r = rng(seed);
  const hw = Array.from({ length: N + 1 }, () => Array(N).fill(1));
  const vw = Array.from({ length: N }, () => Array(N + 1).fill(1));
  const seen = Array.from({ length: N }, () => Array(N).fill(false));
  const carve = (i, j, ni, nj) => { if (ni > i) vw[j][i + 1] = 0; else if (ni < i) vw[j][i] = 0; else if (nj > j) hw[j + 1][i] = 0; else hw[j][i] = 0; };
  const st = [[0, 0]]; seen[0][0] = true;
  while (st.length) {
    const [i, j] = st[st.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [i + d[0], j + d[1]]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen[b][a]);
    if (!nb.length) { st.pop(); continue; }
    const [a, b] = nb[Math.floor(r() * nb.length)]; carve(i, j, a, b); seen[b][a] = true; st.push([a, b]);
  }
  const rooms = [];
  const room = (i0, j0, w, h) => {
    for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w - 1; i++) vw[j][i + 1] = 0;
    for (let j = j0; j < j0 + h - 1; j++) for (let i = i0; i < i0 + w; i++) hw[j + 1][i] = 0;
    rooms.push({ i0, j0, w, h });
  };
  room(6, 6, 3, 3); // generator hall
  for (let k = 0; k < 6; k++) {
    const w = 2 + Math.floor(r() * 2), h = 2 + Math.floor(r() * 2);
    const i0 = 1 + Math.floor(r() * (N - w - 2)), j0 = 1 + Math.floor(r() * (N - h - 2));
    if (rooms.some(q => i0 < q.i0 + q.w + 1 && i0 + w + 1 > q.i0 && j0 < q.j0 + q.h + 1 && j0 + h + 1 > q.j0)) continue;
    room(i0, j0, w, h);
  }
  for (let k = 0; k < N * N * 0.16; k++) { // loops
    const i = 1 + Math.floor(r() * (N - 2)), j = 1 + Math.floor(r() * (N - 2));
    if (r() < 0.5) hw[j][i] = 0; else vw[j][i] = 0;
  }
  hw[0][N - 1] = 1; // exit gate (sealed until power)
  const inRoom = (i, j) => rooms.findIndex(q => i >= q.i0 && i < q.i0 + q.w && j >= q.j0 && j < q.j0 + q.h);
  for (let j = 1; j < N; j++) for (let i = 0; i < N; i++) if (hw[j][i] === 0 && !(inRoom(i, j) >= 0 && inRoom(i, j) === inRoom(i, j - 1)) && r() < 0.7) hw[j][i] = 2;
  for (let j = 0; j < N; j++) for (let i = 1; i < N; i++) if (vw[j][i] === 0 && !(inRoom(i, j) >= 0 && inRoom(i, j) === inRoom(i - 1, j)) && r() < 0.7) vw[j][i] = 2;
  const taken = [];
  const far = (i, j, d) => taken.every(t => Math.abs(t[0] - i) + Math.abs(t[1] - j) >= d);
  const pick = (minFromStart, minGap, avoidCenter) => {
    for (let n = 0; n < 500; n++) {
      const i = Math.floor(r() * N), j = Math.floor(r() * N);
      if (i + j < minFromStart) continue; if (avoidCenter && i >= 5 && i <= 9 && j >= 5 && j <= 9) continue;
      if (i === N - 1 && j === 0) continue; if (!far(i, j, minGap)) continue;
      taken.push([i, j]); return cellCenter(i, j);
    }
    const i = Math.floor(r() * N), j = Math.floor(r() * N); taken.push([i, j]); return cellCenter(i, j);
  };
  taken.push([0, 0], [N - 1, N - 1], [7, 7]);
  const fuses = Array.from({ length: FUSES }, () => { const [x, z] = pick(7, 5, true); return { x, z }; });
  const bats = Array.from({ length: 5 }, () => { const [x, z] = pick(3, 3, false); return { x, z }; });
  const lamps = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (r() < 0.22 || (inRoom(i, j) >= 0 && r() < 0.4)) { const [x, z] = cellCenter(i, j); lamps.push({ x, z, id: lamps.length }); }
  const props = [], pby = new Map();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if ((i === 0 && j === 0) || (i === N - 1 && j === N - 1) || r() > 0.55) continue;
    const sx = r() < 0.5 ? -1 : 1, sz = r() < 0.5 ? -1 : 1, [cx, cz] = cellCenter(i, j), k = Math.floor(r() * 4);
    if (i >= 7 && i <= 7 && j >= 7 && j <= 7) continue;
    const p = { x: cx + sx * 2.1, z: cz + sz * 2.1, r: k === 3 ? 0.5 : 0.62, k, a: r() * 6.28, i, j }; props.push(p);
    const key = j * N + i; if (!pby.has(key)) pby.set(key, []); pby.get(key).push(p);
  }
  return { seed, hw, vw, rooms, props, pby, fuses, bats, lamps, gen: { x: 7.5 * C, z: 7.5 * C }, exit: { x: (N - 0.5) * C, z: 0 }, startS: cellCenter(0, 0), startM: cellCenter(N - 1, N - 1) };
}

const DW = 1.3; // half door width
const wallRects = (map, x, z, out) => {
  const ci = Math.floor(x / C), cj = Math.floor(z / C);
  out.length = 0;
  for (let j = cj - 1; j <= cj + 2; j++) for (let i = ci - 1; i <= ci + 1; i++) if (j >= 0 && j <= N && i >= 0 && i < N) {
    const v = map.hw[j][i]; if (v === 1) out.push(i * C - WT, j * C - WT, (i + 1) * C + WT, j * C + WT);
    else if (v === 2) { const m = (i + 0.5) * C; out.push(i * C - WT, j * C - WT, m - DW, j * C + WT, m + DW, j * C - WT, (i + 1) * C + WT, j * C + WT); }
  }
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 2; i++) if (j >= 0 && j < N && i >= 0 && i <= N) {
    const v = map.vw[j][i]; if (v === 1) out.push(i * C - WT, j * C - WT, i * C + WT, (j + 1) * C + WT);
    else if (v === 2) { const m = (j + 0.5) * C; out.push(i * C - WT, j * C - WT, i * C + WT, m - DW, i * C - WT, m + DW, i * C + WT, (j + 1) * C + WT); }
  }
  return out;
};
const _r = [];
export function resolve(map, p, rad = PR) {
  const ci0 = Math.floor(p.x / C), cj0 = Math.floor(p.z / C);
  for (let j = cj0 - 1; j <= cj0 + 1; j++) for (let i = ci0 - 1; i <= ci0 + 1; i++) { const L = map.pby.get(j * N + i); if (L) for (const o of L) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = rad + o.r; if (d < m && d > 1e-6) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; } } }
  const R = wallRects(map, p.x, p.z, _r);
  for (let k = 0; k < R.length; k += 4) {
    const cx = Math.max(R[k], Math.min(p.x, R[k + 2])), cz = Math.max(R[k + 1], Math.min(p.z, R[k + 3]));
    let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 < rad * rad) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), s = (rad - d) / d; p.x += dx * s; p.z += dz * s; }
      else { // centre inside rect: push out the shortest way
        const l = p.x - R[k], rr = R[k + 2] - p.x, t = p.z - R[k + 1], b = R[k + 3] - p.z, m = Math.min(l, rr, t, b);
        if (m === l) p.x = R[k] - rad; else if (m === rr) p.x = R[k + 2] + rad; else if (m === t) p.z = R[k + 1] - rad; else p.z = R[k + 3] + rad;
      }
    }
  }
}
export function moveCircle(map, p, dx, dz, rad = PR) {
  // sub-step to avoid tunnelling
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
  for (let k = 0; k < n; k++) { p.x += dx / n; p.z += dz / n; resolve(map, p, rad); }
}
export function blocked(map, x, z) {
  if (x < 0 || x > N * C || z < 0 || z > N * C) return !(z < 0 && map.hw[0][N - 1] !== 1 && x > (N - 1) * C && x < N * C);
  const j = Math.round(z / C), i = Math.floor(x / C);
  if (Math.abs(z - j * C) < WT && map.hw[j] && (map.hw[j][i] === 1 || (map.hw[j][i] === 2 && Math.abs(x - (i + 0.5) * C) > DW))) return true;
  const ii = Math.round(x / C), jj = Math.floor(z / C);
  if (Math.abs(x - ii * C) < WT && map.vw[jj] && (map.vw[jj][ii] === 1 || (map.vw[jj][ii] === 2 && Math.abs(z - (jj + 0.5) * C) > DW))) return true;
  return false;
}
export function los(map, x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.4);
  for (let k = 1; k < n; k++) { const t = k / n; if (blocked(map, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
  return true;
}
// BFS over cells; returns world point of next cell centre toward target
export function nextWaypoint(map, x, z, tx, tz) {
  const ci = Math.max(0, Math.min(N - 1, Math.floor(x / C))), cj = Math.max(0, Math.min(N - 1, Math.floor(z / C)));
  const ti = Math.max(0, Math.min(N - 1, Math.floor(tx / C))), tj = Math.max(0, Math.min(N - 1, Math.floor(tz / C)));
  if (ci === ti && cj === tj) return [tx, tz];
  const prev = new Int16Array(N * N).fill(-1), q = [cj * N + ci]; prev[q[0]] = q[0];
  const open = (i, j, d) => d === 0 ? i < N - 1 && map.vw[j][i + 1] !== 1 : d === 1 ? i > 0 && map.vw[j][i] !== 1 : d === 2 ? j < N - 1 && map.hw[j + 1][i] !== 1 : j > 0 && map.hw[j][i] !== 1;
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = c % N, j = (c / N) | 0; if (i === ti && j === tj) break;
    for (let d = 0; d < 4; d++) if (open(i, j, d)) { const n = (j + D[d][1]) * N + i + D[d][0]; if (prev[n] < 0) { prev[n] = c; q.push(n); } }
  }
  const tgt = tj * N + ti; if (prev[tgt] < 0) return [tx, tz];
  let c = tgt; while (prev[c] !== cj * N + ci) c = prev[c];
  return cellCenter(c % N, (c / N) | 0);
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function newPlayer(role, map) {
  const [x, z] = role === 's' ? map.startS : map.startM;
  return { role, x, z, yaw: role === 's' ? Math.PI : 0, st: 100, exh: false, stun: 0, hp: 3, san: 100, bat: 100, fl: true, fu: 0, hurt: 0, cq: 0, cr: 0, cf: 0, sm: 0, imm: 0, run: false, mv: 0, v: 0, ping: 0, flick: 0, atk: 0, ai: false, wp: null, wpT: 0, tgt: null };
}
export function newWorld(seed, opts = {}) {
  const map = genMap(seed);
  const W = { map, seed, t: 0, tick: 0, p: [newPlayer('s', map), newPlayer('m', map)], fg: map.fuses.map(() => 0), bg: map.bats.map(() => 0), gen: 0, power: 0, powerT: 0, over: null, dec: [], black: 0, ev: [], inp: [{}, {}], lit: 0 };
  if (opts.aiS) W.p[0].ai = true; if (opts.aiM) W.p[1].ai = true;
  W.p[0].fl = true;
  return W;
}
const emit = (W, type, a, b) => W.ev.push([type, a ?? 0, b ?? 0]);

export function aiInput(W, p) {
  const me = p, o = W.p[p.role === 's' ? 1 : 0], map = W.map, inp = { f: 1, s: 0, yaw: p.yaw, run: false, act: false, q: false, r: false, f2: false, atk: false, flash: true };
  const go = (tx, tz, run) => {
    p.wpT -= 1 / 30; if (!p.wp || p.wpT <= 0 || Math.hypot(p.wp[0] - p.x, p.wp[1] - p.z) < 0.9) { p.wp = nextWaypoint(map, p.x, p.z, tx, tz); p.wpT = 0.5; }
    const dx = p.wp[0] - p.x, dz = p.wp[1] - p.z; inp.yaw = Math.atan2(-dx, -dz); inp.run = !!run;
  };
  if (p.role === 'm') {
    const d = dist(p, o), see = d < 22 && los(map, p.x, p.z, o.x, o.z), hear = d < 16 && o.run, rev = o.san <= 0 || p.ping > 0;
    if (see || hear || rev) { p.tgt = [o.x, o.z]; p.tt = 6; } else if (p.tt > 0) p.tt -= 1 / 30;
    if (!p.tgt || (p.tt <= 0 && Math.hypot(p.tgt[0] - p.x, p.tgt[1] - p.z) < 3)) { const i = Math.floor(Math.random() * N), j = Math.floor(Math.random() * N); p.tgt = cellCenter(i, j); p.tt = 0; }
    if (see) { const dx = o.x - p.x, dz = o.z - p.z; inp.yaw = Math.atan2(-dx, -dz); p.wp = null; inp.run = d > 3 && p.st > 20; } else go(p.tgt[0], p.tgt[1], p.tt > 0);
    inp.atk = d < 1.6; inp.q = see && d < 18 && p.cq <= 0 && Math.random() < 0.02; inp.r = !see && p.cr <= 0 && Math.random() < 0.004; inp.f2 = d < 12 && p.cf <= 0 && Math.random() < 0.003;
  } else {
    let tgt;
    const f = W.fg.findIndex(g => !g);
    if (W.power) tgt = [map.exit.x, -2]; else if (p.fu > 0 && (p.fu >= 3 || f < 0 || W.gen + p.fu >= FUSES)) tgt = [map.gen.x, map.gen.z]; else if (f >= 0) tgt = [map.fuses[f].x, map.fuses[f].z]; else tgt = [map.gen.x, map.gen.z];
    go(tgt[0], tgt[1], dist(p, o) < 14 && p.st > 20);
    inp.act = true; inp.flash = true;
    const dx = o.x - p.x, dz = o.z - p.z; if (dist(p, o) < 9 && los(map, p.x, p.z, o.x, o.z)) { inp.yaw = Math.atan2(-dx, -dz); inp.f = -0.0; inp.run = false; inp.flash = true; if (dist(p, o) < 3) { inp.f = -1; inp.yaw = Math.atan2(-dx, -dz); } }
  }
  return inp;
}

export function stepMove(map, p, inp, dt, v) {
  const f = Math.max(-1, Math.min(1, +inp.f || 0)), s = Math.max(-1, Math.min(1, +inp.s || 0));
  const yaw = +inp.yaw || 0; p.yaw = yaw;
  let dx = -Math.sin(yaw) * f + Math.cos(yaw) * s, dz = -Math.cos(yaw) * f - Math.sin(yaw) * s;
  const l = Math.hypot(dx, dz); if (l > 1) { dx /= l; dz /= l; }
  const m = Math.hypot(dx, dz);
  moveCircle(map, p, dx * v * dt, dz * v * dt);
  return m;
}

export function step(W, dt = 1 / 30) {
  if (W.over) return;
  W.t += dt; W.tick++;
  const [S, M] = W.p, map = W.map;
  for (const p of W.p) {
    const inp = p.ai ? aiInput(W, p) : (W.inp[p.role === 's' ? 0 : 1] || {});
    p.inp = inp;
    if (p.stun > 0) p.stun -= dt; if (p.hurt > 0) p.hurt -= dt; if (p.imm > 0) p.imm -= dt; if (p.atk > 0) p.atk -= dt;
    if (p.flick > 0) p.flick -= dt; if (p.ping > 0) p.ping -= dt;
    p.cq = Math.max(0, p.cq - dt); p.cr = Math.max(0, p.cr - dt); p.cf = Math.max(0, p.cf - dt);
    // speed
    let base = p.role === 's' ? 3.3 : 4.5, sprint = p.role === 's' ? 5.7 : 6.3;
    const want = (+inp.f || +inp.s) ? 1 : 0;
    const runWant = !!inp.run && want && !p.exh && p.st > 0;
    let v = runWant ? sprint : base;
    if (p.role === 's') { if (p.san <= 0) v *= 0.82; if (p.hurt > 1.6) v *= 0.55; }
    else { if (S.san < 40) v *= 1.1; if (p.sm > 25) v *= 0.6; if (p.hurt > 0) v *= 0.4; }
    if (p.stun > 0) v = 0;
    p.v = v; p.run = runWant && p.stun <= 0;
    if (p.run) { p.st = Math.max(0, p.st - (p.role === 's' ? 22 : 28) * dt); if (p.st <= 0) p.exh = true; }
    else { p.st = Math.min(100, p.st + (want ? 7 : 16) * dt); if (p.exh && p.st > 30) p.exh = false; }
    p.mv = stepMove(map, p, inp, dt, v);
    if (p.role === 's') {
      if (inp.flash !== undefined && inp.flash !== p.fl && !p._fk) { p.fl = !!inp.flash && !p.dead; }
      if (p.fl) { p.bat = Math.max(0, p.bat - 1.3 * dt); if (p.bat <= 0) { p.fl = false; p.dead = true; } } else { p.bat = Math.min(100, p.bat + 4 * dt); if (p.dead && p.bat >= 15) p.dead = false; }
    }
  }
  // collect
  if (!S.stun) {
    W.fg.forEach((g, i) => { if (!g && S.inp.act && Math.hypot(map.fuses[i].x - S.x, map.fuses[i].z - S.z) < 1.9) { W.fg[i] = 1; S.fu++; S.san = Math.min(100, S.san + 8); emit(W, 'fuse', i, S.fu); } });
    W.bg.forEach((g, i) => { if (!g && Math.hypot(map.bats[i].x - S.x, map.bats[i].z - S.z) < 1.3) { W.bg[i] = 1; S.bat = Math.min(100, S.bat + 45); emit(W, 'bat', i); } });
    if (S.inp.act && S.fu > 0 && Math.hypot(map.gen.x - S.x, map.gen.z - S.z) < 2.6) {
      W.gen += S.fu; emit(W, 'gen', W.gen, S.fu); S.fu = 0;
      if (W.gen >= FUSES && !W.power) { W.power = 1; map.hw[0][N - 1] = 0; S.san = Math.min(100, S.san + 15); M.ping = 10; emit(W, 'power'); }
    }
  }
  // monster abilities
  const mi = M.inp || {};
  if (M.stun <= 0) {
    if (mi.q && M.cq <= 0) { M.cq = 25; if (dist(S, M) < 28) { S.san = Math.max(0, S.san - 16); S.flick = 2.5; } emit(W, 'shriek', M.x, M.z); }
    if (mi.r && M.cr <= 0) { M.cr = 16; const a = M.yaw; const dx = -Math.sin(a), dz = -Math.cos(a); let d = 9; while (d > 2 && blocked(map, M.x + dx * d, M.z + dz * d)) d -= 1; W.dec.push({ x: M.x + dx * d, z: M.z + dz * d, ttl: 7, yaw: a + Math.PI }); emit(W, 'mirage'); }
    if (mi.f2 && M.cf <= 0) { M.cf = 40; W.black = 9; emit(W, 'black'); }
    if (mi.atk && M.atk <= 0) {
      M.atk = 0.9; if (dist(S, M) < 1.55 && S.imm <= 0 && los(map, M.x, M.z, S.x, S.z)) {
        S.hp--; S.imm = 2.2; S.hurt = 2.6; M.stun = 1.3; S.san = Math.max(0, S.san - 12); emit(W, 'hit', S.hp);
        const dx = S.x - M.x, dz = S.z - M.z, l = Math.hypot(dx, dz) || 1; moveCircle(map, S, dx / l * 1.6, dz / l * 1.6);
        if (S.hp <= 0) { W.over = 'm'; emit(W, 'over', 1); }
      } else emit(W, 'swing');
    }
  }
  W.black = Math.max(0, W.black - dt);
  for (const d of W.dec) d.ttl -= dt; W.dec = W.dec.filter(d => d.ttl > 0);
  // flashlight stuns monster
  const dx = M.x - S.x, dz = M.z - S.z, dm = Math.hypot(dx, dz), fwx = -Math.sin(S.yaw), fwz = -Math.cos(S.yaw);
  const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fwx + dz * fwz) / (dm || 1))));
  if (S.fl && S.flick <= 0 && dm < 14 && ang < 0.38 && los(map, S.x, S.z, M.x, M.z) && M.imm <= 0 && M.stun <= 0) {
    M.sm = Math.min(100, M.sm + 38 * dt);
    if (M.sm >= 100) { M.sm = 0; M.stun = 2.6; M.imm = 7; emit(W, 'stun'); }
  } else M.sm = Math.max(0, M.sm - 22 * dt);
  // sanity
  let lamp = false; for (const l of map.lamps) if ((W.power || !(W.black > 0)) && Math.abs(l.x - S.x) < 7 && Math.abs(l.z - S.z) < 7 && (W.power || (l.id % 3 !== 0)) && W.black <= 0 && Math.hypot(l.x - S.x, l.z - S.z) < 6.5) { lamp = true; break; }
  W.lit = lamp ? 1 : 0;
  let ds = lamp ? 2.4 : (S.fl ? -0.5 : -1.1);
  if (!lamp && S.fl && S.san > 60) ds = -0.25;
  const dd = dm;
  if (dd < 10 && los(map, S.x, S.z, M.x, M.z)) ds -= dd < 5 ? 8 : 4;
  for (const d of W.dec) if (Math.hypot(d.x - S.x, d.z - S.z) < 10) ds -= 3.2;
  if (W.power) ds += 0.6;
  S.san = Math.max(0, Math.min(100, S.san + ds * dt));
  if (S.san <= 0 || (S.san < 30 && dd < 30)) M.ping = Math.max(M.ping, 0.2);
  // exit
  if (W.power && S.z < -1.5 && S.x > (N - 1) * C && S.x < N * C) { W.over = 's'; emit(W, 'over', 0); }
}
export function snap(W) {
  const r = (v, k = 100) => Math.round(v * k) / k;
  const P = W.p.map(p => ({ x: r(p.x), z: r(p.z), yaw: r(p.yaw), st: r(p.st, 10), stun: r(p.stun, 10), hp: p.hp, san: r(p.san, 10), bat: r(p.bat, 10), fl: p.fl ? 1 : 0, fu: p.fu, hurt: r(p.hurt, 10), cq: r(p.cq, 10), cr: r(p.cr, 10), cf: r(p.cf, 10), sm: r(p.sm, 10), run: p.run ? 1 : 0, mv: r(p.mv), v: r(p.v), ping: r(p.ping, 10), flick: r(p.flick, 10), atk: r(p.atk, 10), exh: p.exh ? 1 : 0 }));
  const s = { t: r(W.t), tick: W.tick, p: P, fg: W.fg, bg: W.bg, gen: W.gen, power: W.power, over: W.over, dec: W.dec.map(d => [r(d.x), r(d.z), r(d.ttl, 10), r(d.yaw)]), black: r(W.black, 10), lit: W.lit, ev: W.ev };
  W.ev = []; return s;
}
