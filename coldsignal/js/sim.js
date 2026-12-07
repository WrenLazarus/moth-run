// COLD SIGNAL - game simulation. Pure logic: no DOM, no three.js. Runs in the browser (solo) or in Node (tests, future server).
// Coordinates: metres. x east, z south, y up. yaw 0 looks toward -z; forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw).
// Renderer/audio consume G.events (drained each frame) and read state; they never mutate it.
import { buildMap, CELL, W, H, SOLID, FLOOR, DOOR, PROP, RAMP, floorAt, zoneAt, ZONES, PROP_DEF, propAt, itemY } from './map.js';
import { NOTES } from './story.js';

export const DIFF = {
  easy: { label: 'Easy', run: 4.1, walk: 1.5, vision: 13, hear: 0.75, stall: 3.2, hp: 3, holdout: 100, heliWait: 240, wake: 120, drain: 1 / 260, recover: [40, 55], searchT: 12, lockerPeek: 0.15, director: 75, overload: 90 },
  normal: { label: 'Normal', run: 4.6, walk: 1.7, vision: 17, hear: 1.0, stall: 2.4, hp: 2, holdout: 140, heliWait: 180, wake: 90, drain: 1 / 200, recover: [28, 40], searchT: 16, lockerPeek: 0.3, director: 55, overload: 75 },
  hard: { label: 'Hard', run: 5.1, walk: 1.9, vision: 21, hear: 1.3, stall: 1.6, hp: 1, holdout: 170, heliWait: 150, wake: 60, drain: 1 / 160, recover: [18, 28], searchT: 22, lockerPeek: 0.5, director: 40, overload: 65 },
};
export const PLAYER = { r: 0.3, eye: 1.62, crouchEye: 1.05, walk: 2.7, sprint: 5.0, crouch: 1.35, reach: 2.6 };
const ITEM_NAMES = { flashlight: 'Flashlight', fuse: 'Fuse', keycard: 'Security Keycard', fuel: 'Fuel Can', radiopart: 'Radio Transceiver', battery: 'Battery', note: 'Research Log' };
export { ITEM_NAMES };

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const cc = i => (i + 0.5) * CELL;
const cellOf = v => Math.floor(v / CELL);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// ------------------------------------------------------------------ creation
export function createGame(opts = {}) {
  const M = buildMap();
  const diff = DIFF[opts.difficulty] || DIFF.normal;
  const G = {
    M, diff, diffKey: opts.difficulty || 'normal', rand: rng(opts.seed || (Date.now() & 0xffffffff)), t: 0, events: [],
    doors: M.doors.map(d => ({ ...d, t: d.open ? 1 : 0, broken: false, opened: false })),
    items: M.items.map(it => ({ ...it, taken: false, y: itemY(M, it) })),
    players: [], monster: null, phantom: null,
    fusesIn: 0, fuelIn: false, power: false, radioFixed: false, called: false, powerCut: 0,
    phase: 'explore', // explore -> power -> holdout -> evac -> ended
    holdT: 0, heliT: 0, heli: { state: 'away', t: 0 }, overload: null, ending: null, endT: 0,
    fired: {}, msgQ: [], scareCD: 0, directorT: 0, wakeT: diff.wake, active: false,
    stats: { hits: 0, notes: 0, stalls: 0 },
  };
  G.players.push(makePlayer(G, 0, opts.name || 'You'));
  G.monster = makeMonster(G);
  say(G, 'The snowcat died a kilometre out. You walked the rest.', 5);
  say(G, 'It is pitch black in here. Find a light.', 5);
  return G;
}

function makePlayer(G, id, name) {
  const s = G.M.start;
  return {
    id, name, x: cc(s.x), z: s.z * CELL, y: 0, yaw: s.yaw, pitch: 0, hp: G.diff.hp, stamina: 1, exhausted: false, battery: 1, flashOn: false,
    crouch: false, sprinting: false, moving: 0, speed: 0, hidden: null, hideT: 0, dead: false, hurtT: 0, adren: 0, stepD: 0, noise: 0, zone: 'air',
    inv: { flashlight: false, fuses: 0, keycard: false, fuel: false, radiopart: false, batteries: 0, notes: [] },
    focus: null, dialog: null, reading: null, boarded: false,
  };
}

function makeMonster(G) {
  const v = G.M.vents[0];
  return {
    x: cc(v.x), z: cc(v.z), y: 0, yaw: 0, state: 'dormant', visible: false, speed: 0, anim: 'idle', path: null, pathI: 0, repath: 0,
    target: null, alert: 0, lastSeen: null, seeT: -99, lit: 0, stallMul: 1, stateT: 0, door: null, doorT: 0, bangT: 0, vent: null, ventT: 0,
    attackT: 0, cooldown: 0, searchT: 0, lockerTarget: null, sawHide: false, controller: 'ai', near: 99, hurtCD: 0, roarCD: 0,
  };
}

// ------------------------------------------------------------------ events / messages
export function emit(G, e) { G.events.push(e); }
export function say(G, text, dur = 4) { G.events.push({ t: 'msg', text, dur }); }
function snd(G, name, x, z, extra) { G.events.push({ t: 'snd', name, x, z, ...(extra || {}) }); }

// ------------------------------------------------------------------ grid queries
function kindAt(G, i, j) { return G.M.kindAt(i, j); }
function doorAt(G, i, j) { if (kindAt(G, i, j) !== DOOR) return null; for (const d of G.doors) if (d.x === i && d.z === j) return d; return null; }
export function doorBlocks(d) { return d.t < 0.9; }

// Axis-aligned boxes that block movement around (x,z)
function boxesNear(G, x, z, out) {
  out.length = 0; const ci = cellOf(x), cj = cellOf(z);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const k = kindAt(G, i, j), x0 = i * CELL, z0 = j * CELL;
    if (k === SOLID) out.push([x0, z0, x0 + CELL, z0 + CELL]);
    else if (k === PROP) out.push([x0 + 0.08, z0 + 0.08, x0 + CELL - 0.08, z0 + CELL - 0.08]);
    else if (k === DOOR) {
      const d = doorAt(G, i, j);
      if (d.axis === 'x') { out.push([x0, z0, x0 + CELL, z0 + 0.3]); out.push([x0, z0 + CELL - 0.3, x0 + CELL, z0 + CELL]); if (doorBlocks(d)) out.push([x0 + 0.85, z0, x0 + 1.15, z0 + CELL]); }
      else { out.push([x0, z0, x0 + 0.3, z0 + CELL]); out.push([x0 + CELL - 0.3, z0, x0 + CELL, z0 + CELL]); if (doorBlocks(d)) out.push([x0, z0 + 0.85, x0 + CELL, z0 + 1.15]); }
    }
  }
  return out;
}
const _bx = [];
export function collide(G, x, z, r) {
  for (let it = 0; it < 3; it++) {
    const bs = boxesNear(G, x, z, _bx); let moved = false;
    for (const b of bs) {
      const px = clamp(x, b[0], b[2]), pz = clamp(z, b[1], b[3]), dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; x += dx * k; z += dz * k; }
        else { // centre inside the box: push out along the shortest axis
          const l = x - b[0], rr = b[2] - x, t = z - b[1], bt = b[3] - z, m = Math.min(l, rr, t, bt);
          if (m === l) x = b[0] - r; else if (m === rr) x = b[2] + r; else if (m === t) z = b[1] - r; else z = b[3] + r;
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
  return [x, z];
}

// Grid ray: true if nothing blocks the straight line. props: tall props block too.
export function los(G, x0, z0, x1, z1, props = true) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz); if (len < 1e-4) return true;
  const steps = Math.ceil(len / 0.35);
  let li = -1, lj = -1;
  for (let s = 1; s < steps; s++) {
    const x = x0 + dx * s / steps, z = z0 + dz * s / steps, i = cellOf(x), j = cellOf(z);
    if (i === li && j === lj) continue; li = i; lj = j;
    const k = kindAt(G, i, j);
    if (k === SOLID) return false;
    if (k === DOOR) { const d = doorAt(G, i, j); if (d.t < 0.5) return false; }
    if (k === PROP && props) { const p = propAt(G.M, i, j); if (p && (PROP_DEF[p.type] || {}).tall) return false; }
  }
  return true;
}

// ------------------------------------------------------------------ pathfinding (A* on cells; monster may open and break doors)
function passable(G, i, j, blocked) { const k = kindAt(G, i, j); if (k === FLOOR || k === RAMP) return 1; if (k === DOOR) { const d = doorAt(G, i, j); if (d.lock === 'sealed' && !d.broken) return 0; if (blocked && blocked(d)) return 0; if (d.t > 0.9) return 1; return d.lock && !d.broken ? 6 : 2.5; } return 0; }
// blocked(door) -> true to treat a door as impassable (e.g. bots that cannot open locked doors)
export function findPath(G, sx, sz, tx, tz, blocked) {
  const si = cellOf(sx), sj = cellOf(sz); let ti = cellOf(tx), tj = cellOf(tz);
  if (!passable(G, ti, tj)) { // nearest passable cell to the target
    let best = null, bd = 1e9; for (let j = tj - 2; j <= tj + 2; j++) for (let i = ti - 2; i <= ti + 2; i++) if (passable(G, i, j)) { const d = Math.hypot(i - ti, j - tj); if (d < bd) { bd = d; best = [i, j]; } }
    if (!best) return null; [ti, tj] = best;
  }
  const N = W * H, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const open = [], s = sj * W + si, goal = tj * W + ti; g[s] = 0; open.push([Math.hypot(ti - si, tj - sj), s]);
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, c] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (closed[c]) continue; closed[c] = 1; if (c === goal) break;
    const ci = c % W, cj = (c / W) | 0;
    for (const [a, b, w] of DIRS) {
      const ni = ci + a, nj = cj + b, cost = passable(G, ni, nj, blocked); if (!cost) continue;
      if (a && b && (passable(G, ci + a, cj) !== 1 || passable(G, ci, cj + b) !== 1 || cost !== 1)) continue; // no diagonal corner-cutting or diagonal door entry
      const n = nj * W + ni, ng = g[c] + w * cost; if (ng < g[n]) { g[n] = ng; from[n] = c; open.push([ng + Math.hypot(ti - ni, tj - nj), n]); }
    }
  }
  if (from[goal] < 0 && goal !== s) return null;
  const path = []; for (let c = goal; c !== s && c >= 0; c = from[c]) path.push([cc(c % W), cc((c / W) | 0)]);
  path.reverse(); if (!path.length) return [[tx, tz]]; if (path.length) path[path.length - 1] = passable(G, cellOf(tx), cellOf(tz)) ? [tx, tz] : path[path.length - 1];
  return path;
}
function pathLen(p, x, z) { let L = 0, px = x, pz = z; for (const [a, b] of p) { L += Math.hypot(a - px, b - pz); px = a; pz = b; } return L; }

// ------------------------------------------------------------------ noise
function noise(G, x, z, radius, kind) {
  const m = G.monster; if (!G.active || m.state === 'dormant') return;
  const d = Math.hypot(m.x - x, m.z - z), r = radius * G.diff.hear;
  const eff = (m.state === 'vent' ? d * 0.8 : los(G, m.x, m.z, x, z, false) ? d : d * 1.6);
  if (eff > r) return;
  if (m.state === 'chase' || m.state === 'attack' || m.state === 'flee' || m.state === 'vent') return;
  m.alert = Math.min(1, m.alert + 0.35);
  if (m.state !== 'investigate' || G.rand() < 0.6 || kind === 'loud') setState(G, m, 'investigate', { x, z });
}

// ------------------------------------------------------------------ step
// inputs: { [playerId]: { f, s, yaw, pitch, sprint, crouch(edge), interact(edge), flash(edge), battery(edge), choice } }
export function step(G, inputs, dt) {
  if (G.ending) { G.endT += dt; return; }
  G.t += dt;
  for (const P of G.players) stepPlayer(G, P, inputs[P.id] || {}, dt);
  stepDoors(G, dt);
  if (G.monster.controller === 'ai') stepMonster(G, dt);
  stepPhase(G, dt);
  if (G.phantom) { G.phantom.t -= dt; if (G.phantom.t <= 0) G.phantom = null; }
}

function stepPlayer(G, P, I, dt) {
  if (P.dead || P.boarded) return;
  if (I.yaw !== undefined) { P.yaw = I.yaw; P.pitch = clamp(I.pitch || 0, -1.45, 1.45); }
  P.hurtT = Math.max(0, P.hurtT - dt); P.adren = Math.max(0, P.adren - dt);
  if (P.dialog) { if (I.choice !== undefined && I.choice !== null) choose(G, P, I.choice); return; }
  if (I.crouch) P.crouch = !P.crouch;
  if (I.flash && P.inv.flashlight) { P.flashOn = !P.flashOn; snd(G, 'click', P.x, P.z); }
  if (I.battery) useBattery(G, P);
  if (P.flashOn) { P.battery = Math.max(0, P.battery - G.diff.drain * dt); if (P.battery <= 0) { P.flashOn = false; say(G, 'The flashlight dies. Find a battery.', 3); } }
  if (P.hidden !== null) { P.hideT += dt; P.moving = 0; P.sprinting = false; P.noise = 0; P.stamina = Math.min(1, P.stamina + dt / 6); if (I.interact) unhide(G, P); P.focus = { kind: 'hide', label: 'Leave the locker', ok: true }; return; }

  // movement
  let f = clamp(I.f || 0, -1, 1), s = clamp(I.s || 0, -1, 1); const mag = Math.hypot(f, s); if (mag > 1) { f /= mag; s /= mag; }
  const wantSprint = I.sprint && f > 0.1 && !P.exhausted && !P.crouch;
  let sp = P.crouch ? PLAYER.crouch : wantSprint ? PLAYER.sprint : PLAYER.walk; if (P.adren > 0) sp *= 1.18;
  if (G.M.zone[G.M.idx(cellOf(P.x), cellOf(P.z))] === 'yard') sp *= 0.88; // deep snow
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const tvx = (fx * f + rx * s) * sp, tvz = (fz * f + rz * s) * sp;
  const a = 1 - Math.exp(-dt * 12); P.vx = (P.vx || 0) + (tvx - (P.vx || 0)) * a; P.vz = (P.vz || 0) + (tvz - (P.vz || 0)) * a;
  const ox = P.x, oz = P.z; [P.x, P.z] = collide(G, P.x + P.vx * dt, P.z + P.vz * dt, PLAYER.r);
  const moved = Math.hypot(P.x - ox, P.z - oz); P.speed = moved / dt; P.moving = clamp(P.speed / PLAYER.walk, 0, 2);
  P.sprinting = wantSprint && P.speed > 3;
  if (P.sprinting) { P.stamina -= dt / 6.5; if (P.stamina <= 0) { P.stamina = 0; P.exhausted = true; snd(G, 'pant', P.x, P.z); } }
  else { P.stamina = Math.min(1, P.stamina + dt / (P.moving > 0.1 ? 10 : 6)); if (P.exhausted && P.stamina > 0.35) P.exhausted = false; }
  P.y = floorAt(G.M, P.x, P.z);
  P.zone = zoneAt(G.M, P.x, P.z) || P.zone;
  // footsteps + noise
  P.noise = P.speed < 0.3 ? 0 : P.sprinting ? 13 : P.crouch ? 1.2 : 4.5;
  P.stepD += moved; const stride = P.sprinting ? 2.0 : P.crouch ? 1.0 : 1.55;
  if (P.stepD > stride) { P.stepD = 0; G.events.push({ t: 'step', x: P.x, z: P.z, surf: ZONES[P.zone] ? ZONES[P.zone].floor : 'tiles', run: P.sprinting, crouch: P.crouch, pid: P.id }); noise(G, P.x, P.z, P.noise); }
  // triggers
  const ci = cellOf(P.x), cj = cellOf(P.z);
  for (const tr of G.M.triggers) if (!G.fired[tr.id] && ci >= tr.x0 && ci <= tr.x1 && cj >= tr.z0 && cj <= tr.z1) { G.fired[tr.id] = true; trigger(G, P, tr.id); }
  // interaction
  P.focus = findFocus(G, P);
  if (I.interact && P.focus && P.focus.act) P.focus.act();
}

function useBattery(G, P) {
  if (!P.inv.batteries) { say(G, 'No spare batteries.', 2); return; }
  if (P.battery > 0.9) { say(G, 'The flashlight battery is still full.', 2); return; }
  P.inv.batteries--; P.battery = 1; snd(G, 'battery', P.x, P.z); say(G, 'Battery replaced.', 2);
}

// ------------------------------------------------------------------ interaction
function eyeY(G, P) { return P.y + (P.crouch ? PLAYER.crouchEye : PLAYER.eye); }
function lookScore(P, tx, ty, tz, eye) {
  const dx = tx - P.x, dy = ty - eye, dz = tz - P.z, d = Math.hypot(dx, dy, dz) || 1e-6;
  const lx = -Math.sin(P.yaw) * Math.cos(P.pitch), ly = Math.sin(P.pitch), lz = -Math.cos(P.yaw) * Math.cos(P.pitch);
  return { d, cos: (dx * lx + dy * ly + dz * lz) / d };
}
function findFocus(G, P) {
  const eye = eyeY(G, P); let best = null, bs = -1e9;
  const consider = (tx, ty, tz, reach, minCos, make, dOver) => {
    let { d, cos } = lookScore(P, tx, ty, tz, eye); if (dOver !== undefined) d = dOver; if (d > reach || cos < minCos) return;
    const hx = tx - P.x, hz = tz - P.z, hd = Math.hypot(hx, hz) || 1, k = Math.max(0, hd - 1.05) / hd; // stop short of the target cell (doors block their own cell)
    if (hd > 1.1 && !los(G, P.x, P.z, P.x + hx * k, P.z + hz * k, false)) return;
    const sc = cos * 2 - d * 0.25; if (sc > bs) { bs = sc; best = make; }
  };
  for (const it of G.items) if (!it.taken) consider(cc(it.x), it.y, cc(it.z), PLAYER.reach, 0.8, () => itemFocus(G, P, it));
  for (const d of G.doors) consider(cc(d.x), P.y + 1.2, cc(d.z), 2.4, 0.55, () => doorFocus(G, P, d));
  for (const p of G.M.props) {
    if (!['fusebox', 'generator', 'radio', 'locker'].includes(p.type)) continue;
    const px = (p.x + p.w / 2) * CELL, pz = (p.z + p.d / 2) * CELL, py = floorAt(G.M, px, pz) + (p.type === 'radio' ? 1.0 : 1.2);
    // aim point: centre of the face the player can reach
    const nx = clamp(P.x, p.x * CELL, (p.x + p.w) * CELL), nz = clamp(P.z, p.z * CELL, (p.z + p.d) * CELL);
    const ax = (nx + px) / 2, az = (nz + pz) / 2;
    consider(ax, py, az, 1.7, 0.5, () => propFocus(G, P, p), Math.hypot(nx - P.x, nz - P.z));
  }
  if (G.heli.state === 'landed') { const hx = cc(G.M.helipad.x), hz = cc(G.M.helipad.z); consider(hx, P.y + 1.3, hz, 6, 0.3, () => ({ kind: 'heli', label: 'Board the helicopter', ok: true, act: () => openDialog(G, P, 'heli') })); }
  return best ? best() : null;
}

function itemFocus(G, P, it) {
  const name = it.type === 'note' ? (NOTES[it.note] ? 'Read: ' + NOTES[it.note].title : 'Read note') : 'Pick up ' + ITEM_NAMES[it.type];
  return { kind: 'item', id: it.id, label: name, ok: true, x: cc(it.x), y: it.y, z: cc(it.z), act: () => takeItem(G, P, it) };
}
export function takeItem(G, P, it) {
  if (it.taken) return; it.taken = true; const I = P.inv;
  snd(G, it.type === 'note' ? 'paper' : 'pickup', cc(it.x), cc(it.z)); noise(G, P.x, P.z, 3);
  G.events.push({ t: 'take', item: it.id, type: it.type, pid: P.id });
  switch (it.type) {
    case 'flashlight': I.flashlight = true; P.flashOn = true; say(G, 'Flashlight. [F] toggles it. Batteries drain - keep it off when you can.', 6); G.wakeT = G.diff.wake; break;
    case 'fuse': I.fuses++; say(G, `Fuse (${I.fuses + G.fusesIn}/3)`, 3); if (!G.active) G.wakeT = Math.min(G.wakeT, 3); if (it.x === 2 && it.z === 32) coldRoomSlam(G); break;
    case 'keycard': I.keycard = true; say(G, 'Security keycard - "GENERATOR / RESTRICTED".', 4); break;
    case 'fuel': I.fuel = true; say(G, 'Fuel can. Heavy, nearly full.', 3); break;
    case 'radiopart': I.radiopart = true; say(G, 'Radio transceiver module. The comms room radio needs this.', 4); break;
    case 'battery': I.batteries++; say(G, `Battery (${I.batteries}) - [R] to swap when the light dims.`, 3); break;
    case 'note': if (!I.notes.includes(it.note)) I.notes.push(it.note); G.stats.notes = I.notes.length; P.reading = it.note; G.events.push({ t: 'note', note: it.note, pid: P.id }); break;
  }
}

function doorFocus(G, P, d) {
  const open = d.t > 0.5 && !d.closing;
  if (d.broken) return { kind: 'door', label: 'The door is wrecked', ok: false };
  const act = () => toggleDoor(G, P, d);
  if (!d.open) {
    if (d.lock === 'sealed') return { kind: 'door', label: 'Frozen shut', ok: false, act: () => { snd(G, 'locked', cc(d.x), cc(d.z)); say(G, 'Ice has welded the outer door shut. No way back.', 3); } };
    if (d.lock === 'key' && !P.inv.keycard) return { kind: 'door', label: 'Locked - needs Security Keycard', ok: false, act: () => snd(G, 'locked', cc(d.x), cc(d.z)) };
    if (d.lock === 'power' && !G.power) return { kind: 'door', label: 'No power - door will not open', ok: false, act: () => snd(G, 'locked', cc(d.x), cc(d.z)) };
    if (d.lock === 'oneway') { const sx = cc(d.x) + d.side[0] * CELL, sz = cc(d.z) + d.side[1] * CELL; if (Math.hypot(P.x - sx, P.z - sz) > Math.hypot(P.x - (cc(d.x) - d.side[0] * CELL), P.z - (cc(d.z) - d.side[1] * CELL))) return { kind: 'door', label: 'Barred from the other side', ok: false, act: () => snd(G, 'locked', cc(d.x), cc(d.z)) }; }
    const lbl = d.lock === 'key' ? 'Swipe keycard' : 'Open ' + d.label;
    return { kind: 'door', label: lbl, ok: true, act };
  }
  return { kind: 'door', label: open ? 'Close ' + d.label : 'Close ' + d.label, ok: true, act };
}
function cellOccupied(G, d) {
  const x0 = d.x * CELL, z0 = d.z * CELL, inside = (x, z, r) => x + r > x0 && x - r < x0 + CELL && z + r > z0 && z - r < z0 + CELL;
  for (const P of G.players) if (!P.dead && inside(P.x, P.z, PLAYER.r)) return true;
  const m = G.monster; return m.visible && inside(m.x, m.z, 0.35);
}
export function toggleDoor(G, who, d, byMonster) {
  if (d.broken) return false;
  if (d.open) { if (cellOccupied(G, d)) { if (!byMonster) say(G, 'Something is in the way.', 1.5); return false; } d.open = false; snd(G, 'doorClose', cc(d.x), cc(d.z), { big: d.big }); }
  else {
    if (d.lock === 'key' || d.lock === 'oneway') d.lock = null; // stays unlocked once opened
    d.open = true; d.opened = true; snd(G, 'doorOpen', cc(d.x), cc(d.z), { big: d.big });
    if (!byMonster) scriptedDoor(G, d);
  }
  if (!byMonster) noise(G, cc(d.x), cc(d.z), 7);
  return true;
}
function stepDoors(G, dt) { for (const d of G.doors) { const tgt = d.open || d.broken ? 1 : 0; if (d.t !== tgt) d.t = tgt > d.t ? Math.min(1, d.t + dt * 1.8) : Math.max(0, d.t - dt * 2.2); } }

function propFocus(G, P, p) {
  const I = P.inv;
  if (p.type === 'locker') return { kind: 'locker', label: 'Hide in locker', ok: true, act: () => hide(G, P, p) };
  if (p.type === 'fusebox') {
    if (G.fusesIn >= 3) return { kind: 'fusebox', label: 'Fuse panel - all fuses in place', ok: false };
    if (!I.fuses) return { kind: 'fusebox', label: `Fuse panel - ${3 - G.fusesIn} fuses missing`, ok: false };
    return { kind: 'fusebox', label: `Insert fuses (${I.fuses})`, ok: true, act: () => { G.fusesIn += I.fuses; I.fuses = 0; snd(G, 'fuse', P.x, P.z); noise(G, P.x, P.z, 4); say(G, G.fusesIn >= 3 ? 'Fuse panel complete.' : `Fuse panel: ${G.fusesIn}/3.`, 3); } };
  }
  if (p.type === 'generator') {
    if (G.overload) return { kind: 'gen', label: 'Hold the breaker yourself', ok: true, act: () => openDialog(G, P, 'sacrifice') };
    if (G.power) {
      if (G.phase === 'holdout' || G.phase === 'evac') return { kind: 'gen', label: 'Overload the generator', ok: true, act: () => openDialog(G, P, 'overload') };
      return { kind: 'gen', label: 'Generator running', ok: false };
    }
    if (!G.fuelIn) { if (!I.fuel) return { kind: 'gen', label: 'Generator - tank is empty', ok: false }; return { kind: 'gen', label: 'Pour fuel into generator', ok: true, act: () => { G.fuelIn = true; I.fuel = false; snd(G, 'pour', P.x, P.z); noise(G, P.x, P.z, 5); say(G, 'Tank full.', 2); } }; }
    if (G.fusesIn < 3) return { kind: 'gen', label: `Generator - fuse panel incomplete (${G.fusesIn}/3)`, ok: false };
    return { kind: 'gen', label: 'Start the generator', ok: true, act: () => startPower(G, P) };
  }
  if (p.type === 'radio') {
    if (!G.power) return { kind: 'radio', label: 'Radio - no power', ok: false };
    if (!G.radioFixed) { if (!I.radiopart) return { kind: 'radio', label: 'Radio - transceiver module missing', ok: false }; return { kind: 'radio', label: 'Install transceiver', ok: true, act: () => { G.radioFixed = true; I.radiopart = false; snd(G, 'fuse', P.x, P.z); say(G, 'The radio hums to life.', 3); } }; }
    if (!G.called) return { kind: 'radio', label: 'Call for rescue', ok: true, act: () => callRescue(G, P) };
    return { kind: 'radio', label: 'Only static now', ok: false };
  }
  return null;
}

function hide(G, P, p) {
  P.hidden = p.id; P.hideT = 0; P.flashOn = false; P.crouch = false; P.vx = P.vz = 0;
  P.hideFrom = [P.x, P.z]; P.x = (p.x + 0.5) * CELL; P.z = (p.z + 0.5) * CELL; snd(G, 'locker', P.x, P.z); noise(G, P.x, P.z, 3.5);
  const m = G.monster; m.sawHide = (m.state === 'chase' || m.state === 'attack') && G.t - m.seeT < 1.2 && Math.hypot(m.x - P.x, m.z - P.z) < 12;
}
function unhide(G, P) {
  const p = G.M.props[P.hidden]; P.hidden = null; snd(G, 'locker', P.x, P.z); noise(G, P.x, P.z, 3.5);
  // step out of the locker's open face
  const f = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[p.face] || [0, 1];
  P.x = (p.x + 0.5 + f[0] * 0.9) * CELL; P.z = (p.z + 0.5 + f[1] * 0.9) * CELL; [P.x, P.z] = collide(G, P.x, P.z, PLAYER.r);
  P.yaw = Math.atan2(-f[0], -f[1]);
}

function startPower(G, P) {
  G.power = true; G.phase = 'power';
  G.events.push({ t: 'power', on: true }); snd(G, 'genStart', P.x, P.z);
  say(G, 'The generator coughs, catches, and roars. Lights stutter on across the station.', 5);
  say(G, 'That was loud. The comms room door should open now.', 5);
  for (const d of G.doors) if (d.lock === 'power') d.lock = null;
  if (!G.active) wake(G);
  noise(G, P.x, P.z, 200, 'loud');
}
function callRescue(G, P) {
  G.called = true; G.phase = 'holdout'; G.holdT = G.diff.holdout; G.cutAt = G.diff.holdout * 0.5;
  G.events.push({ t: 'radio' }); snd(G, 'radio', P.x, P.z); noise(G, P.x, P.z, 60, 'loud');
  G.directorT = 5;
}

// ------------------------------------------------------------------ dialogs / choices
const DIALOGS = {
  overload: { title: 'Overload the generator?', text: 'Jam the governor and the turbine will tear itself apart. Nothing in the station will survive.', options: ['Jam the breaker and run', 'Not yet'] },
  sacrifice: { title: 'Hold the breaker?', text: 'If you hold it closed yourself, it blows now. You will not get out.', options: ['Hold it. End this.', 'No - run'] },
  heli: { title: 'Skua Two-One', text: 'The side door is open. The pilot is waving you in.', options: ['Board the helicopter', 'Not yet'] },
};
export function dialogInfo(id) { return DIALOGS[id]; }
function openDialog(G, P, id) { P.dialog = id; G.events.push({ t: 'dialog', id, pid: P.id }); }
export function choose(G, P, n) {
  const id = P.dialog; P.dialog = null; G.events.push({ t: 'dialog', id: null, pid: P.id });
  if (id === 'overload' && n === 0) {
    G.overload = { t: G.diff.overload }; snd(G, 'alarm', P.x, P.z); noise(G, P.x, P.z, 200, 'loud');
    say(G, `Overload in ${G.diff.overload} seconds. RUN.`, 4); G.events.push({ t: 'overload' });
  } else if (id === 'sacrifice' && n === 0) end(G, 'sacrifice');
  else if (id === 'heli' && n === 0) { P.boarded = true; end(G, G.overload ? 'destroy' : 'escape'); }
}

// ------------------------------------------------------------------ phases / timers
function stepPhase(G, dt) {
  if (!G.active && G.players.some(P => P.inv.flashlight)) { G.wakeT -= dt; if (G.wakeT <= 0) wake(G); }
  if (G.powerCut > 0) { G.powerCut -= dt; if (G.powerCut <= 0) { G.events.push({ t: 'power', on: true }); say(G, 'The lights shudder back on.', 3); } }
  if (G.phase === 'holdout') {
    G.holdT -= dt;
    if (G.cutAt && G.holdT < G.cutAt) { G.cutAt = 0; G.powerCut = 18; G.events.push({ t: 'power', on: false }); snd(G, 'powerDown', 0, 0); say(G, 'Everything goes dark. Something cut the power.', 4); }
    if (G.holdT <= 0) {
      G.phase = 'evac'; G.heliT = G.diff.heliWait; G.heli.state = 'landed'; G.events.push({ t: 'heli' });
      say(G, 'Rotors overhead! The helicopter is landing on the pad in the yard - east exit of the dorms.', 6);
      if (G.diff.heliWait) say(G, `"We can't hold on the ground for long. ${Math.round(G.diff.heliWait / 60 * 10) / 10} minutes, then we go."`, 6);
    }
  }
  if (G.phase === 'evac') { G.heliT -= dt; if (G.heliT <= 0 && !G.ending) { G.heli.state = 'gone'; end(G, 'stranded'); } }
  if (G.overload) { G.overload.t -= dt; if (G.overload.t <= 0 && !G.ending) end(G, 'consumed'); }
}
function end(G, kind) { if (G.ending) return; G.ending = kind; G.phase = 'ended'; G.endT = 0; G.events.push({ t: 'end', ending: kind }); }

// Objective text for the HUD
export function objective(G, P) {
  const I = P.inv;
  if (!I.flashlight) return ['Find a light'];
  if (!G.power) {
    const fz = G.fusesIn + I.fuses, L = [];
    L.push(`Restore power at the generator`);
    L.push(`${fz >= 3 ? '✓' : '·'} Fuses ${fz}/3` + (G.fusesIn ? ` (${G.fusesIn} in panel)` : ''));
    L.push(`${G.fuelIn || I.fuel ? '✓' : '·'} Fuel for the generator`);
    L.push(`${I.keycard || G.doors.find(d => d.label === 'generator room door').lock === null ? '✓' : '·'} A way into the generator room`);
    return L;
  }
  if (!G.called) return ['Call for rescue from the comms room', `${G.radioFixed || I.radiopart ? '✓' : '·'} Radio transceiver module`];
  if (G.phase === 'holdout') return [`Survive until the helicopter arrives  ${fmt(G.holdT)}`];
  if (G.phase === 'evac') { const L = [`Get to the helipad - yard, east of the dorms  ${fmt(G.heliT)}`]; L.push(G.overload ? `Overload in ${fmt(G.overload.t)}` : 'Optional: overload the generator to destroy the station'); return L; }
  return [];
}
export const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

// ------------------------------------------------------------------ scripted moments
function trigger(G, P, id) {
  const m = G.monster;
  if (id === 'hallPhantom' && !G.active) { G.phantom = { x: cc(24), z: cc(26), yaw: -Math.PI / 2, t: 1.4 }; G.events.push({ t: 'scare', kind: 'flicker', x: cc(18), z: cc(26) }); }
  if (id === 'tunnelSteps') G.events.push({ t: 'scare', kind: 'steps', x: P.x + Math.sin(P.yaw) * 6, z: P.z + Math.cos(P.yaw) * 6 });
  if (id === 'dormKnock') G.events.push({ t: 'scare', kind: 'knock', x: cc(29), z: cc(24) });
  if (id === 'labWhisper') G.events.push({ t: 'scare', kind: 'whisper', x: cc(4), z: cc(28) });
  if (id === 'outside') { say(G, 'The wind goes straight through your jacket. The hangar should be north-east.', 4); }
  if (id === 'hangarEnter') G.events.push({ t: 'scare', kind: 'frost' });
}
function coldRoomSlam(G) {
  const d = G.doors.find(d => d.x === 4 && d.z === 31); if (!d || !d.open || cellOccupied(G, d)) return;
  if (G.monster.state === 'chase') return; d.open = false; snd(G, 'slam', cc(d.x), cc(d.z)); G.events.push({ t: 'scare', kind: 'stinger' });
}
function scriptedDoor(G, d) {
  if (d.x === 30 && d.z === 33 && !G.fired.jumper && G.monster.state !== 'chase') { // Dorm 7
    G.fired.jumper = true; const P = G.players[0];
    G.phantom = { x: cc(28), z: cc(33), yaw: Math.atan2(cc(28) - P.x, cc(33) - P.z), t: 0.9, lunge: true };
    G.events.push({ t: 'scare', kind: 'jump', x: cc(28), z: cc(33) });
  }
}

// ------------------------------------------------------------------ monster AI
function wake(G) {
  if (G.active) return; G.active = true; const m = G.monster, P = G.players[0];
  const v = farVent(G, P.x, P.z, 30); m.x = cc(v.x); m.z = cc(v.z); m.visible = true; setState(G, m, 'patrol');
  snd(G, 'roar', m.x, m.z, { far: true }); G.events.push({ t: 'scare', kind: 'wake' });
  say(G, 'Somewhere in the station, something screams.', 4);
}
function farVent(G, x, z, minD, maxD = 1e9) {
  const vs = G.M.vents.map(v => ({ v, d: Math.hypot(cc(v.x) - x, cc(v.z) - z) })).filter(o => o.d >= minD && o.d <= maxD);
  if (!vs.length) return G.M.vents[0];
  return vs[Math.floor(G.rand() * vs.length)].v;
}
function nearestVent(G, x, z) { let b = null, bd = 1e9; for (const v of G.M.vents) { const d = Math.hypot(cc(v.x) - x, cc(v.z) - z); if (d < bd) { bd = d; b = v; } } return [b, bd]; }

function setState(G, m, s, target) {
  m.state = s; m.stateT = 0; m.path = null; m.repath = 0; m.door = null;
  if (target) m.target = { x: target.x, z: target.z };
  if (s === 'search') m.searchT = G.diff.searchT;
  if (s === 'chase' && m.roarCD <= 0) { snd(G, 'roar', m.x, m.z); m.roarCD = 12; G.events.push({ t: 'scare', kind: 'spotted' }); }
}

function playerVisible(G, m, P) {
  if (P.dead || P.boarded || P.hidden !== null) return 0;
  const dx = P.x - m.x, dz = P.z - m.z, d = Math.hypot(dx, dz); if (d > 40) return 0;
  if (Math.abs(P.y - m.y) > 2.2) return 0;
  let range = G.diff.vision; if (P.flashOn) range *= 1.45; if (P.crouch) range *= 0.6; if (G.power && G.powerCut <= 0) range *= 1.2;
  if (P.zone === 'yard') range *= 0.55; // blizzard
  if (d > range) return 0;
  const ang = Math.abs(angDiff(Math.atan2(-dx, -dz), m.yaw));
  if (d > 2.5 && ang > 1.1) return 0;
  if (!los(G, m.x, m.z, P.x, P.z, true)) return 0;
  return 1 - d / range * 0.7;
}
function litByPlayer(G, m, P) {
  if (!P.flashOn || P.battery <= 0 || P.hidden !== null) return false;
  const dx = m.x - P.x, dz = m.z - P.z, d = Math.hypot(dx, dz); if (d > 15 || d < 0.3) return false;
  const dy = (m.y + 1.6) - (P.y + PLAYER.eye), dd = Math.hypot(dx, dy, dz);
  const lx = -Math.sin(P.yaw) * Math.cos(P.pitch), ly = Math.sin(P.pitch), lz = -Math.cos(P.yaw) * Math.cos(P.pitch);
  if ((dx * lx + dy * ly + dz * lz) / dd < 0.95) return false;
  return los(G, P.x, P.z, m.x, m.z, true);
}

function moveAlong(G, m, speed, dt) {
  if (!m.path || m.pathI >= m.path.length) return true;
  // door handling: is the next waypoint inside a closed door cell?
  const [tx, tz] = m.path[m.pathI], d = doorAt(G, cellOf(tx), cellOf(tz));
  if (d && d.t < 0.9 && Math.hypot(tx - m.x, tz - m.z) < 1.9) {
    m.speed = 0; m.anim = 'idle'; m.yaw = Math.atan2(-(tx - m.x), -(tz - m.z));
    if (m.door !== d) { m.door = d; m.doorT = 0; m.bangT = 0; }
    m.doorT += dt;
    if (d.lock && !d.broken) { // locked: smash it
      m.anim = 'attack'; m.bangT -= dt;
      if (m.bangT <= 0) { m.bangT = 0.7; snd(G, 'bang', d.x * CELL + 1, d.z * CELL + 1); G.events.push({ t: 'doorHit', door: d.id }); }
      if (m.doorT > 2.6) { d.broken = true; d.lock = null; d.open = true; snd(G, 'doorBreak', cc(d.x), cc(d.z)); G.events.push({ t: 'doorBreak', door: d.id }); m.door = null; }
    } else if (!d.open && m.doorT > (m.state === 'chase' ? 0.35 : 0.9)) { toggleDoor(G, m, d, true); }
    return false;
  }
  m.door = null;
  // string-pulling: skip to the furthest directly reachable waypoint (max 4 ahead)
  for (let k = Math.min(m.path.length - 1, m.pathI + 4); k > m.pathI; k--) { const [ax, az] = m.path[k]; if (los(G, m.x, m.z, ax, az, true) && !doorBetween(G, m.pathI, k, m)) { m.pathI = k; break; } }
  const [px, pz] = m.path[m.pathI], dx = px - m.x, dz = pz - m.z, dist = Math.hypot(dx, dz);
  const stepL = speed * dt;
  if (dist <= stepL) { m.x = px; m.z = pz; m.pathI++; }
  else { m.x += dx / dist * stepL; m.z += dz / dist * stepL; }
  const want = Math.atan2(-dx, -dz); m.yaw += angDiff(want, m.yaw) * Math.min(1, dt * 10);
  m.speed = speed; m.y = floorAt(G.M, m.x, m.z);
  return m.pathI >= m.path.length;
}
function doorBetween(G, i0, i1, m) { for (let k = i0; k <= i1; k++) { const d = doorAt(G, cellOf(m.path[k][0]), cellOf(m.path[k][1])); if (d && d.t < 0.9) return true; } return false; }
function goTo(G, m, x, z, force) {
  if (!force && m.path && m.goal && Math.hypot(m.goal[0] - x, m.goal[1] - z) < 1) return;
  m.path = findPath(G, m.x, m.z, x, z); m.pathI = 0; m.goal = [x, z];
}

function randomRoomPoint(G, near) {
  const rooms = G.M.rooms.filter(r => r.zone !== 'yard' || G.rand() < 0.3);
  let pick = rooms[Math.floor(G.rand() * rooms.length)];
  if (near) { // bias toward the player's surroundings
    const cand = rooms.map(r => ({ r, d: Math.hypot(cc((r.x0 + r.x1) / 2) - near.x, cc((r.z0 + r.z1) / 2) - near.z) })).sort((a, b) => a.d - b.d).slice(0, 5);
    pick = cand[Math.floor(G.rand() * cand.length)].r;
  }
  for (let k = 0; k < 20; k++) { const i = pick.x0 + Math.floor(G.rand() * (pick.x1 - pick.x0 + 1)), j = pick.z0 + Math.floor(G.rand() * (pick.z1 - pick.z0 + 1)); if (passable(G, i, j) === 1) return { x: cc(i), z: cc(j) }; }
  return { x: cc(pick.x0), z: cc(pick.z0) };
}

function enterVent(G, m, exitNear, minD) {
  const [v] = nearestVent(G, m.x, m.z); let ex = exitNear ? null : farVent(G, m.x, m.z, minD || 20);
  if (exitNear) { let bd = 1e9; for (const w of G.M.vents) { if (w === v) continue; const d = Math.hypot(cc(w.x) - exitNear.x, cc(w.z) - exitNear.z); const dp = Math.min(...G.players.map(P => Math.hypot(cc(w.x) - P.x, cc(w.z) - P.z))); if (dp < (minD || 0)) continue; if (d < bd) { bd = d; ex = w; } } }
  if (!ex) ex = farVent(G, m.x, m.z, 10);
  m.vent = { from: v, to: ex, t: 0, dur: Math.hypot(cc(ex.x) - cc(v.x), cc(ex.z) - cc(v.z)) / 7 + 2.5, clank: 0 };
  snd(G, 'ventIn', cc(v.x), cc(v.z)); m.visible = false; m.state = 'vent'; m.stateT = 0; m.path = null;
}

function stepMonster(G, dt) {
  const m = G.monster; m.stateT += dt; m.roarCD -= dt; m.cooldown -= dt;
  if (!G.active) { m.visible = false; return; }
  const P = G.players.find(p => !p.dead && !p.boarded) || G.players[0]; // solo: one target; co-op will pick nearest
  m.near = Math.hypot(P.x - m.x, P.z - m.z);
  if (m.state === 'vent') {
    const v = m.vent; v.t += dt; v.clank -= dt;
    const k = Math.min(1, v.t / v.dur); m.x = cc(v.from.x) + (cc(v.to.x) - cc(v.from.x)) * k; m.z = cc(v.from.z) + (cc(v.to.z) - cc(v.from.z)) * k; m.y = floorAt(G.M, m.x, m.z) + 2.2;
    if (v.clank <= 0) { v.clank = 1.2 + G.rand() * 1.5; snd(G, 'ventClank', m.x, m.z); }
    if (v.t >= v.dur && m.cooldown <= 0) {
      m.x = cc(v.to.x); m.z = cc(v.to.z); m.y = floorAt(G.M, m.x, m.z); m.visible = true; snd(G, 'ventOut', m.x, m.z);
      setState(G, m, m.afterVent || 'patrol', m.afterTarget); m.afterVent = null; m.afterTarget = null; m.lit = 0;
    }
    return;
  }
  m.visible = true;
  // perception
  const vis = playerVisible(G, m, P);
  if (vis > 0) {
    m.alert = Math.min(1.5, m.alert + dt * vis * (m.near < 6 ? 4 : 1.6) * (G.phase === 'holdout' ? 1.6 : 1));
    if (m.alert >= 1 || m.state === 'chase') { m.lastSeen = { x: P.x, z: P.z }; m.seeT = G.t; if (m.state !== 'chase' && m.state !== 'attack' && m.state !== 'flee') setState(G, m, 'chase'); }
    else if (m.state === 'patrol' || m.state === 'search') { m.target = { x: P.x, z: P.z }; if (m.state !== 'investigate') setState(G, m, 'investigate', { x: P.x, z: P.z }); }
  } else m.alert = Math.max(0, m.alert - dt * 0.12);
  // flashlight stall (Nell's rule: it hesitates when the light is on it)
  const lit = m.state !== 'flee' && m.state !== 'attack' && litByPlayer(G, m, P);
  if (lit) {
    if (m.lit === 0) { snd(G, 'hiss', m.x, m.z); G.events.push({ t: 'lit' }); }
    m.lit += dt; P.battery = Math.max(0, P.battery - dt * 0.02);
    if (m.lit > G.diff.stall * m.stallMul) { m.stallMul *= 1.35; G.stats.stalls++; snd(G, 'shriek', m.x, m.z); flee(G, m, P); return; }
  } else m.lit = Math.max(0, m.lit - dt * 0.5);
  const slow = lit ? 0.22 : 1;
  m.hurtCD -= dt;

  switch (m.state) {
    case 'dormant': m.visible = false; break;
    case 'patrol': {
      m.anim = 'walk';
      if (!m.path || m.pathI >= m.path.length || m.stateT > 40) {
        G.directorT -= m.stateT; m.stateT = 0;
        const t = randomRoomPoint(G, G.rand() < 0.55 ? P : null); goTo(G, m, t.x, t.z, true);
        if (m.path && pathLen(m.path, m.x, m.z) > 45 && G.rand() < 0.5) { m.afterVent = 'patrol'; enterVent(G, m, t, 12); return; }
        if (!m.path) { m.stateT = 39; }
      }
      if (moveAlong(G, m, G.diff.walk * slow, dt)) m.path = null;
      break;
    }
    case 'investigate': {
      m.anim = 'walk'; if (!m.target) { setState(G, m, 'patrol'); break; }
      if (!m.path || m.repath <= 0) { goTo(G, m, m.target.x, m.target.z); m.repath = 2; }
      m.repath -= dt;
      if (!m.path) { setState(G, m, 'search'); break; }
      if (pathLen(m.path.slice(m.pathI), m.x, m.z) > 55 && G.rand() < 0.02) { m.afterVent = 'investigate'; m.afterTarget = m.target; enterVent(G, m, m.target, 8); return; }
      if (moveAlong(G, m, G.diff.walk * 1.6 * slow, dt)) setState(G, m, 'search', m.target);
      break;
    }
    case 'search': {
      m.anim = 'walk'; m.searchT -= dt;
      if (m.searchT <= 0) { setState(G, m, 'patrol'); break; }
      if (!m.path || m.pathI >= m.path.length) {
        // maybe check a nearby locker the player could be in
        const lk = G.M.hides.map(id => G.M.props[id]).filter(p => Math.hypot(cc(p.x) - m.x, cc(p.z) - m.z) < 9);
        if (lk.length && G.rand() < 0.35) { const p = lk[Math.floor(G.rand() * lk.length)]; m.lockerTarget = p; setState(G, m, 'checkLocker'); break; }
        const c = m.target || { x: m.x, z: m.z };
        for (let k = 0; k < 6; k++) { const x = c.x + (G.rand() - 0.5) * 14, z = c.z + (G.rand() - 0.5) * 14; if (passable(G, cellOf(x), cellOf(z)) === 1) { goTo(G, m, x, z, true); break; } }
        m.pause = 0.6 + G.rand() * 1.4;
      }
      if (m.pause > 0) { m.pause -= dt; m.anim = 'idle'; m.speed = 0; if (m.pause < 0.3) m.yaw += dt * 2; }
      else if (moveAlong(G, m, G.diff.walk * slow, dt)) m.path = null;
      break;
    }
    case 'checkLocker': {
      const p = m.lockerTarget, f = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[p.face] || [0, 1];
      const fx = (p.x + 0.5 + f[0] * 0.75) * CELL, fz = (p.z + 0.5 + f[1] * 0.75) * CELL;
      if (!m.path) goTo(G, m, fx, fz, true);
      if (!m.path) { setState(G, m, 'search'); break; }
      m.anim = 'walk';
      if (moveAlong(G, m, G.diff.walk * slow, dt) || Math.hypot(fx - m.x, fz - m.z) < 0.4) {
        m.anim = 'idle'; m.speed = 0; m.yaw = Math.atan2(f[0], f[1]); m.peek = (m.peek || 0) + dt;
        if (m.peek > 2.2) {
          m.peek = 0; const inside = G.players.find(Q => Q.hidden === p.id);
          const sure = m.sure; m.sure = false;
          if (inside && (sure || G.rand() < G.diff.lockerPeek)) { snd(G, 'locker', m.x, m.z); setState(G, m, 'attack'); m.attackT = 0.35; m.grab = inside.id; break; }
          setState(G, m, 'search', m.target); m.searchT = G.diff.searchT * 0.5;
        }
      }
      break;
    }
    case 'chase': {
      m.anim = 'run';
      if (P.hidden !== null) {
        if (m.sawHide) { const p = G.M.props[P.hidden]; m.lockerTarget = p; m.sawHide = false; setState(G, m, 'checkLocker'); m.peek = 1.8; m.sure = true; break; }
        setState(G, m, 'search', m.lastSeen); break;
      }
      const seenAgo = G.t - m.seeT;
      const tgt = seenAgo < 0.6 ? { x: P.x, z: P.z } : m.lastSeen;
      if (seenAgo > (G.phase === 'holdout' ? 7 : 4.5)) { setState(G, m, 'search', m.lastSeen); break; }
      if (m.stateT > 28 && seenAgo > 1) { flee(G, m, P); break; } // it toys with you
      m.repath -= dt; if (!m.path || m.repath <= 0) { goTo(G, m, tgt.x, tgt.z, true); m.repath = 0.35; }
      if (vis > 0 && m.near < 3 && Math.abs(P.y - m.y) < 1.5) { m.path = [[P.x, P.z]]; m.pathI = 0; }
      moveAlong(G, m, G.diff.run * slow * (m.near > 18 ? 1.15 : 1), dt);
      if (m.near < 1.35 && vis > 0 && !lit) { setState(G, m, 'attack'); m.attackT = 0.42; m.grab = null; snd(G, 'lunge', m.x, m.z); }
      break;
    }
    case 'attack': {
      m.anim = 'attack'; m.speed = 0; m.attackT -= dt;
      const tgtP = m.grab !== null && m.grab !== undefined ? G.players.find(Q => Q.id === m.grab) : P;
      m.yaw = Math.atan2(-(tgtP.x - m.x), -(tgtP.z - m.z));
      if (m.attackT <= 0) {
        const d = Math.hypot(tgtP.x - m.x, tgtP.z - m.z);
        if ((d < 2.0 || tgtP.hidden !== null) && !tgtP.dead) hitPlayer(G, m, tgtP);
        else setState(G, m, 'chase');
      }
      break;
    }
    case 'flee': {
      m.anim = 'run';
      if (!m.path) { const [v] = nearestVent(G, m.x, m.z); goTo(G, m, cc(v.x), cc(v.z), true); if (!m.path) { enterVent(G, m, null, 25); break; } }
      if (moveAlong(G, m, 5.2, dt) || m.stateT > 8) { m.afterVent = 'patrol'; enterVent(G, m, null, 25); }
      break;
    }
  }
  // director: keep the pressure on - send it toward the player when it has been away too long
  if (m.state === 'patrol') {
    G.directorT += dt;
    const lim = G.phase === 'holdout' ? 14 : G.diff.director;
    if (m.near < 14) G.directorT = 0;
    if (G.directorT > lim) {
      G.directorT = 0; const off = { x: P.x + (G.rand() - 0.5) * 10, z: P.z + (G.rand() - 0.5) * 10 };
      if (m.near > 40) { m.afterVent = 'investigate'; m.afterTarget = off; enterVent(G, m, off, 14); }
      else setState(G, m, 'investigate', off);
    }
  }
}

function flee(G, m, P) { setState(G, m, 'flee'); m.cooldown = G.diff.recover[0] + G.rand() * (G.diff.recover[1] - G.diff.recover[0]); }

function hitPlayer(G, m, P) {
  if (P.hidden !== null) { const p = G.M.props[P.hidden]; P.hidden = null; const f = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[p.face] || [0, 1]; P.x = (p.x + 0.5 + f[0] * 0.9) * CELL; P.z = (p.z + 0.5 + f[1] * 0.9) * CELL; }
  P.hp--; P.hurtT = 1; G.stats.hits++;
  G.events.push({ t: 'hit', pid: P.id, hp: P.hp, x: m.x, z: m.z });
  if (P.hp <= 0) { P.dead = true; G.events.push({ t: 'death', pid: P.id }); if (G.players.every(Q => Q.dead)) end(G, 'dead'); m.state = 'idle'; m.anim = 'attack'; return; }
  // knock the player away and give them a burst of adrenaline
  const dx = P.x - m.x, dz = P.z - m.z, d = Math.hypot(dx, dz) || 1; P.vx = dx / d * 6; P.vz = dz / d * 6; P.adren = 6; P.stamina = 1; P.exhausted = false;
  say(G, P.hp === 1 ? 'You are badly hurt. One more and it is over.' : 'It tore into you. Run.', 3);
  flee(G, m, P);
}

// ------------------------------------------------------------------ snapshot helpers (for a future network layer)
export function snapshot(G) {
  const m = G.monster;
  return {
    t: G.t, phase: G.phase, power: G.power && G.powerCut <= 0, ending: G.ending,
    players: G.players.map(P => ({ id: P.id, x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch, flash: P.flashOn, crouch: P.crouch, hidden: P.hidden, dead: P.dead })),
    monster: { x: m.x, y: m.y, z: m.z, yaw: m.yaw, anim: m.anim, visible: m.visible, speed: m.speed },
    doors: G.doors.map(d => d.t), items: G.items.map(i => i.taken ? 1 : 0),
  };
}
