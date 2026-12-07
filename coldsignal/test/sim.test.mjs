// Headless tests for Cold Signal's simulation: node coldsignal/test/sim.test.mjs
import * as S from '../js/sim.js';
import { buildMap, CELL, W, H, SOLID, DOOR, PROP, FLOOR, RAMP, floorAt } from '../js/map.js';
import { NOTES } from '../js/story.js';

let fails = 0, passes = 0;
const ok = (c, msg) => { if (c) passes++; else { fails++; console.log('FAIL:', msg); } };
const cc = i => (i + .5) * CELL, DT = 1 / 60;

// ---------- map sanity
{
  const M = buildMap();
  const open = (i, j) => { const k = M.kindAt(i, j); return k === FLOOR || k === RAMP || k === DOOR; };
  const seen = new Uint8Array(W * H), q = [[Math.floor(M.start.x), Math.floor(M.start.z / CELL)]]; seen[q[0][1] * W + q[0][0]] = 1;
  while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + b; if (open(ni, nj) && !seen[nj * W + ni]) { seen[nj * W + ni] = 1; q.push([ni, nj]); } } }
  const reach = (i, j) => seen[j * W + i] || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen[(j + b) * W + i + a]);
  for (const it of M.items) ok(reach(it.x, it.z), `item ${it.type} at ${it.x},${it.z} reachable`);
  for (const v of M.vents) ok(M.kindAt(v.x, v.z) === FLOOR || M.kindAt(v.x, v.z) === RAMP, `vent ${v.id} on floor`);
  for (const d of M.doors) if (d.lock !== 'sealed') { const a = M.isOpenCell; ok(d.axis === 'x' ? (a(d.x - 1, d.z) && a(d.x + 1, d.z)) : (a(d.x, d.z - 1) && a(d.x, d.z + 1)), `door ${d.id} ${d.label} has passages`); }
  ok(seen[M.helipad.z * W + M.helipad.x], 'helipad reachable');
  for (const p of M.props) if (['locker', 'radio', 'generator', 'fusebox'].includes(p.type)) ok([[p.x - 1, p.z], [p.x + p.w, p.z], [p.x, p.z - 1], [p.x, p.z + p.d]].some(([i, j]) => seen[j * W + i]), `${p.type} ${p.id} reachable`);
  const notes = M.items.filter(i => i.type === 'note').map(i => i.note).sort((a, b) => a - b);
  ok(notes.length === NOTES.length && notes.every((n, k) => n === k), 'every note placed once');
  ok(M.items.filter(i => i.type === 'fuse').length === 3, '3 fuses');
}

// ---------- bot helpers
function lookAt(P, x, y, z) { const dx = x - P.x, dz = z - P.z; return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - (P.y + 1.62), Math.hypot(dx, dz)) }; }
function walkTo(G, x, z, maxT = 90, opts = {}) {
  const P = G.players[0]; let doorTries = 0, t = 0, path = null, pi = 0, repath = 0, stuck = 0, lx = P.x, lz = P.z;
  while (t < maxT) {
    if (G.ending || P.dead) return false;
    if (Math.hypot(P.x - x, P.z - z) < (opts.tol || 0.6)) return true;
    if (!path || repath <= 0) { path = S.findPath(G, P.x, P.z, x, z, d => d.lock && !d.broken && !(d.lock === 'key' && P.inv.keycard) && !(d.lock === 'power' && G.power)); pi = 0; repath = 1; if (!path) return false; }
    repath -= DT;
    while (pi < path.length - 1 && Math.hypot(path[pi][0] - P.x, path[pi][1] - P.z) < 0.45) pi++;
    const [tx, tz] = path[pi]; const yaw = Math.atan2(-(tx - P.x), -(tz - P.z));
    // closed door ahead? interact with it
    let interact = false; const ci = Math.floor(tx / CELL), cj = Math.floor(tz / CELL), d = G.doors.find(d => d.x === ci && d.z === cj);
    if (d && !d.open && Math.hypot(tx - P.x, tz - P.z) < 2.2) { doorTries = (doorTries || 0) + 1; if (doorTries > 4) return 'door:' + d.label + ' focus=' + (P.focus && P.focus.label) + ' P=' + P.x.toFixed(1) + ',' + P.z.toFixed(1) + ' door ' + d.x + ',' + d.z; const L = lookAt(P, cc(d.x), P.y + 1.2, cc(d.z)); S.step(G, { 0: { yaw: L.yaw, pitch: L.pitch, f: 0, interact: true } }, DT); t += DT; for (let k = 0; k < 40; k++) S.step(G, { 0: { yaw: L.yaw, pitch: L.pitch } }, DT); t += 40 * DT; P.reading = null; continue; }
    S.step(G, { 0: { yaw, pitch: 0, f: 1, sprint: !!opts.sprint } }, DT); t += DT;
    if (Math.hypot(P.x - lx, P.z - lz) < 0.002) { if (++stuck > 90) return 'stuck at ' + P.x.toFixed(1) + ',' + P.z.toFixed(1); } else stuck = 0; lx = P.x; lz = P.z;
  }
  return 'timeout';
}
function interactWith(G, x, y, z, expect) {
  const P = G.players[0], L = lookAt(P, x, y, z);
  S.step(G, { 0: { yaw: L.yaw, pitch: L.pitch } }, DT);
  const f = P.focus; if (expect && !(f && f.label.includes(expect))) return 'focus was ' + (f ? f.label : 'none') + ' at ' + P.x.toFixed(1) + ',' + P.z.toFixed(1);
  S.step(G, { 0: { yaw: L.yaw, pitch: L.pitch, interact: true } }, DT); return true;
}
function fetchItem(G, type, extra = it => true) {
  const it = G.items.find(i => i.type === type && !i.taken && extra(i)); if (!it) return 'no item';
  const P = G.players[0];
  // stand on a free cell next to the item
  let best = null, bd = 1e9; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const k = G.M.kindAt(it.x + a, it.z + b); if (k === FLOOR || k === RAMP) { const d = Math.hypot(a, b) * 100 + Math.hypot(cc(it.x + a) - P.x, cc(it.z + b) - P.z); if (d < bd) { bd = d; best = [cc(it.x + a), cc(it.z + b)]; } } }
  const w = walkTo(G, best[0], best[1], 90, { tol: 0.35 }); if (w !== true) return `walk to ${type}: ${w}`;
  const r = interactWith(G, cc(it.x), it.y, cc(it.z)); if (r !== true) return r;
  if (!it.taken) return `not taken (focus ${P.focus && P.focus.label}) P=${P.x.toFixed(2)},${P.z.toFixed(2)} yaw=${P.yaw.toFixed(2)} pitch=${P.pitch.toFixed(2)} item=${cc(it.x)},${it.y},${cc(it.z)}`;
  if (P.reading !== null) P.reading = null;
  return true;
}
function useProp(G, type, expect) {
  const p = G.M.props.find(p => p.type === type), P = G.players[0];
  let best = null, bd = 1e9; for (let j = p.z - 1; j <= p.z + p.d; j++) for (let i = p.x - 1; i <= p.x + p.w; i++) { const k = G.M.kindAt(i, j); if (k === FLOOR && (i === p.x - 1 || i === p.x + p.w || j === p.z - 1 || j === p.z + p.d) && !((i === p.x - 1 || i === p.x + p.w) && (j === p.z - 1 || j === p.z + p.d))) { const d = Math.hypot(cc(i) - P.x, cc(j) - P.z); if (d < bd) { bd = d; best = [cc(i), cc(j)]; } } }
  const w = walkTo(G, best[0], best[1], 90, { tol: 0.35 }); if (w !== true) return `walk to ${type}: ${w}`;
  const px = (p.x + p.w / 2) * CELL, pz = (p.z + p.d / 2) * CELL;
  return interactWith(G, (px + P.x) / 2, P.y + 1.1, (pz + P.z) / 2, expect);
}

// ---------- full playthrough with the monster switched off (logic + collision + doors)
for (const ending of ['escape', 'destroy', 'sacrifice']) {
  const G = S.createGame({ seed: 7, difficulty: 'easy' }); G.monster.controller = 'off';
  const r = [];
  r.push(['flashlight', fetchItem(G, 'flashlight')]);
  ok(G.players[0].flashOn, 'flashlight on after pickup');
  for (let k = 0; k < 3; k++) r.push(['fuse' + k, fetchItem(G, 'fuse')]);
  r.push(['keycard', fetchItem(G, 'keycard')]);
  r.push(['fuel', fetchItem(G, 'fuel')]);
  r.push(['radiopart', fetchItem(G, 'radiopart')]);
  r.push(['fusebox', useProp(G, 'fusebox', 'Insert fuses')]);
  r.push(['fuel->gen', useProp(G, 'generator', 'Pour fuel')]);
  r.push(['start', useProp(G, 'generator', 'Start')]);
  ok(G.power, `${ending}: power on`);
  r.push(['radio install', useProp(G, 'radio', 'Install')]);
  r.push(['radio call', useProp(G, 'radio', 'Call')]);
  ok(G.phase === 'holdout', `${ending}: holdout started`);
  for (const [k, v] of r) ok(v === true, `${ending}: step ${k} -> ${v}`);
  const P = G.players[0]; let n = 0; while (G.phase === 'holdout' && n++ < 60 * 400) S.step(G, { 0: { yaw: P.yaw } }, DT);
  ok(G.phase === 'evac', `${ending}: helicopter landed`);
  if (ending === 'destroy' || ending === 'sacrifice') {
    const r2 = useProp(G, 'generator', 'Overload'); ok(r2 === true, `${ending}: overload focus ${r2}`);
    S.step(G, { 0: { choice: 0 } }, DT); ok(!!G.overload, `${ending}: overload armed`);
    if (ending === 'sacrifice') { const r3 = useProp(G, 'generator', 'Hold'); ok(r3 === true, 'hold focus ' + r3); S.step(G, { 0: { choice: 0 } }, DT); ok(G.ending === 'sacrifice', 'sacrifice ending: ' + G.ending); continue; }
  }
  const w = walkTo(G, cc(G.M.helipad.x) - 3, cc(G.M.helipad.z), 120, { sprint: true }); ok(w === true, `${ending}: walk to helipad ${w}`);
  const hi = interactWith(G, cc(G.M.helipad.x), P.y + 1.3, cc(G.M.helipad.z), 'Board'); ok(hi === true, `${ending}: heli focus ${hi}`);
  S.step(G, { 0: { choice: 0 } }, DT);
  ok(G.ending === ending, `${ending}: ending is ${G.ending} (t=${G.t.toFixed(0)}s)`);
  if (ending === 'escape') console.log(`playthrough took ${G.t.toFixed(0)}s of game time; notes ${G.stats.notes}`);
}

// ---------- locked doors
{
  const G = S.createGame({ seed: 3 }); G.monster.controller = 'off'; fetchItem(G, 'flashlight');
  const P = G.players[0]; P.x = cc(6); P.z = cc(9); const r = interactWith(G, cc(6), 1.2, cc(8), 'Locked'); ok(r === true, 'gen door locked without keycard: ' + r);
  P.inv.keycard = true; const r2 = interactWith(G, cc(6), 1.2, cc(8), 'keycard'); ok(r2 === true && G.doors.find(d => d.x === 6 && d.z === 8).open, 'keycard opens gen door ' + r2);
}

// ---------- monster AI
function aiGame(seed = 11, diff = 'normal') { const G = S.createGame({ seed, difficulty: diff }); const P = G.players[0]; P.inv.flashlight = true; G.active = true; G.monster.state = 'patrol'; G.monster.visible = true; return G; }
function place(G, who, i, j) { who.x = cc(i); who.z = cc(j); who.y = floorAt(G.M, who.x, who.z); }
{ // sees and chases a player in the open, then attacks
  const G = aiGame(); const P = G.players[0], m = G.monster; place(G, P, 18, 30); place(G, m, 18, 22); m.yaw = Math.PI; // facing +z (toward player)
  let chased = false, hit = false;
  for (let k = 0; k < 60 * 12; k++) { S.step(G, { 0: { yaw: 0 } }, DT); if (m.state === 'chase') chased = true; if (G.stats.hits) { hit = true; break; } }
  ok(chased, 'monster chases a visible player'); ok(hit, 'monster reaches and hits a standing player');
  ok(P.hp === G.diff.hp - 1, 'player lost 1 hp'); ok(m.state === 'flee' || m.state === 'vent', 'monster retreats after a hit: ' + m.state);
}
{ // hears sprinting from behind a wall and investigates
  const G = aiGame(5); const P = G.players[0], m = G.monster; place(G, P, 4, 12); place(G, m, 14, 12); m.yaw = 0; G.directorT = -999; m.state = 'search'; m.searchT = 100; m.target = { x: m.x, z: m.z };
  for (let k = 0; k < 60 * 2; k++) S.step(G, { 0: { yaw: -Math.PI / 2, f: 1, sprint: true } }, DT);
  ok(['investigate', 'chase'].includes(m.state), 'monster reacts to sprinting noise: ' + m.state);
}
{ // crouching is quiet
  const G = aiGame(5); const P = G.players[0], m = G.monster; place(G, P, 4, 12); place(G, m, 25, 12); m.yaw = 0; G.directorT = -999; P.crouch = true;
  m.path = null; let investigated = false;
  for (let k = 0; k < 60 * 2; k++) { S.step(G, { 0: { yaw: Math.PI / 2, f: 1 } }, DT); if (m.state === 'investigate') investigated = true; }
  ok(!investigated, 'crouch-walking far away is not heard');
}
{ // flashlight stall: monster slows and flees when lit
  const G = aiGame(9); const P = G.players[0], m = G.monster; place(G, P, 18, 31); place(G, m, 18, 22); m.yaw = Math.PI; P.flashOn = true;
  let fled = false, minD = 99;
  for (let k = 0; k < 60 * 8; k++) { const L = lookAt(P, m.x, m.y + 1.6, m.z); S.step(G, { 0: { yaw: L.yaw, pitch: L.pitch } }, DT); minD = Math.min(minD, Math.hypot(P.x - m.x, P.z - m.z)); if (m.state === 'flee' || m.state === 'vent') { fled = true; break; } }
  ok(fled, 'monster flees after being held in the flashlight beam'); ok(minD > 2, 'lit monster did not reach the player (min dist ' + minD.toFixed(1) + ')');
}
{ // breaks a locked door when chasing through it
  const G = aiGame(4); const P = G.players[0], m = G.monster; const d = G.doors.find(d => d.label === 'generator room door');
  place(G, P, 6, 4); place(G, m, 6, 11); m.state = 'chase'; m.seeT = 1e9; m.lastSeen = { x: P.x, z: P.z }; m.roarCD = 99;
  let broke = false; for (let k = 0; k < 60 * 10; k++) { G.t = Math.max(G.t, 0); m.seeT = G.t; S.step(G, { 0: { yaw: 0 } }, DT); if (d.broken) { broke = true; break; } }
  ok(broke, 'monster smashes a locked door');
}
{ // vents: a fleeing monster vanishes and reappears elsewhere
  const G = aiGame(2); const P = G.players[0], m = G.monster; place(G, P, 18, 26); place(G, m, 14, 22); m.state = 'patrol';
  m.cooldown = 3; m.afterVent = 'patrol'; m.state = 'flee'; m.path = null;
  let vanished = false, back = false; for (let k = 0; k < 60 * 40; k++) { S.step(G, { 0: { yaw: 0, f: 0 } }, DT); if (!m.visible) vanished = true; if (vanished && m.visible) { back = true; break; } }
  ok(vanished && back, 'monster travels through vents and comes back out');
}
{ // hiding in a locker breaks the chase if unseen
  const G = aiGame(12); const P = G.players[0], m = G.monster; const lk = G.M.props.find(p => p.type === 'locker' && p.x === 24 && p.z === 31);
  place(G, P, 23, 31); const r = interactWith(G, cc(24), 1.1, cc(31), 'Hide'); ok(r === true, 'locker focus ' + r); ok(P.hidden === lk.id, 'player hidden');
  place(G, m, 14, 22); m.state = 'search'; m.target = { x: cc(20), z: cc(26) }; m.searchT = 5;
  for (let k = 0; k < 60 * 6; k++) S.step(G, { 0: { yaw: 0 } }, DT);
  ok(m.state !== 'chase', 'hidden player is not chased');
  S.step(G, { 0: { interact: true } }, DT); ok(P.hidden === null, 'can leave locker');
}
{ // soak: random wandering player for a long time across difficulties - no exceptions, monster keeps moving
  for (const diff of ['easy', 'normal', 'hard']) {
    const G = S.createGame({ seed: 99, difficulty: diff }); const P = G.players[0]; P.inv.flashlight = true; P.hp = 1e9; G.wakeT = 1;
    let err = null, states = {}, maxStill = 0, still = 0, lx = 0, lz = 0;
    try {
      let yaw = 0; for (let k = 0; k < 60 * 600; k++) {
        if (k % 120 === 0) yaw = Math.random() * 6.28;
        S.step(G, { 0: { yaw, f: 1, sprint: k % 600 < 200, flash: k % 900 === 0 } }, DT); G.events.length = 0; states[G.monster.state] = (states[G.monster.state] || 0) + 1;
        const m = G.monster; if (m.visible && Math.hypot(m.x - lx, m.z - lz) < 1e-4 && m.state !== 'attack') still++; else still = 0; maxStill = Math.max(maxStill, still); lx = m.x; lz = m.z;
        if (!isFinite(m.x) || !isFinite(P.x)) throw new Error('NaN');
      }
    } catch (e) { err = e; }
    ok(!err, `${diff} soak: no error ${err && err.stack}`);
    ok(maxStill < 60 * 20, `${diff} soak: monster never frozen > 20s (max ${(maxStill / 60).toFixed(1)}s)`);
    console.log(diff, 'states(s):', Object.fromEntries(Object.entries(states).map(([k, v]) => [k, Math.round(v / 60)])), 'hits', G.stats.hits);
  }
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
