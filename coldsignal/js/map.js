// COLD SIGNAL - level data for Halvard Station. Pure data + queries, no rendering (shared by sim, renderer, tests, future server).
// Grid: 1 cell = CELL metres. x = column (east), z = row (south). Cell centre of (i,j) = ((i+.5)*CELL, (j+.5)*CELL).
export const CELL = 2, W = 60, H = 44;

// Cell kinds
export const SOLID = 0, FLOOR = 1, DOOR = 2, PROP = 3, RAMP = 4;

// Zones: label, ceiling height, floor/wall/ceiling material keys, outdoor flag
export const ZONES = {
  air: { name: 'Airlock', ceil: 2.8, floor: 'plates', wall: 'paintmetal', tint: 0x8a9196 },
  hall: { name: 'Main Hall', ceil: 3.6, floor: 'tiles', wall: 'plaster', tint: 0xb4b6ae },
  corr: { name: 'Corridor', ceil: 2.7, floor: 'tiles', wall: 'paintmetal', tint: 0x9aa39d },
  lab: { name: 'Research Labs', ceil: 3.0, floor: 'tiles', wall: 'plaster', tint: 0xc4c8c6 },
  cold: { name: 'Cold Storage', ceil: 2.6, floor: 'plates', wall: 'paintmetal', tint: 0x9fb4c0 },
  comms: { name: 'Comms Room', ceil: 2.8, floor: 'tiles', wall: 'plaster', tint: 0xa8ae9c },
  dorm: { name: 'Dormitories', ceil: 2.6, floor: 'tiles', wall: 'plaster', tint: 0xb8a990 },
  mess: { name: 'Mess Hall', ceil: 3.0, floor: 'tiles', wall: 'plaster', tint: 0xb0a48c },
  gen: { name: 'Generator Room', ceil: 4.2, floor: 'plates', wall: 'concrete', tint: 0x9a9a92 },
  tunnel: { name: 'Service Tunnel', ceil: 2.5, floor: 'concrete', wall: 'concrete', tint: 0x7e7c76 },
  hangar: { name: 'Hangar', ceil: 7.0, floor: 'concrete', wall: 'corrugated', tint: 0x8c8f90 },
  office: { name: 'Hangar Office', ceil: 2.7, floor: 'plates', wall: 'paintmetal', tint: 0x8f9a8a },
  yard: { name: 'Outside', ceil: 0, floor: 'snow', wall: 'snow', tint: 0xdde6ee, outdoor: true },
};

export function buildMap() {
  const kind = new Uint8Array(W * H), zone = new Array(W * H).fill(null), fh = new Float32Array(W * H);
  const idx = (i, j) => j * W + i;
  const rooms = [], doors = [], props = [], items = [], notes = [], vents = [], lamps = [], ramps = [], triggers = [], hides = [];
  const fill = (x0, z0, x1, z1, k, zn, h = 0) => { for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { kind[idx(i, j)] = k; zone[idx(i, j)] = zn; fh[idx(i, j)] = h; } };
  const room = (zn, x0, z0, x1, z1, h = 0, label) => { fill(x0, z0, x1, z1, FLOOR, zn, h); rooms.push({ zone: zn, x0, z0, x1, z1, h, label: label || ZONES[zn].name }); };
  const wall = (x0, z0, x1, z1) => fill(x0, z0, x1, z1, SOLID, null);
  // door: lock = null | 'key' | 'power' | 'oneway' | 'sealed'; open side for oneway given as [di,dj] direction from door to the side that can open it
  const door = (x, z, opt = {}) => { const id = doors.length; kind[idx(x, z)] = DOOR; doors.push({ id, x, z, lock: opt.lock || null, side: opt.side || null, open: !!opt.open, label: opt.label || 'door', zone: null, big: !!opt.big, axis: opt.axis || null }); return id; };
  const prop = (type, x, z, w = 1, d = 1, face = 's', opt = {}) => { const id = props.length; for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) kind[idx(i, j)] = PROP; props.push({ id, type, x, z, w, d, face, ...opt }); if (type === 'locker') hides.push(id); return id; };
  const item = (type, x, z, opt = {}) => { items.push({ id: items.length, type, x, z, ...opt }); };
  const note = (n, x, z) => item('note', x, z, { note: n });
  const lamp = (x, z, opt = {}) => lamps.push({ id: lamps.length, x, z, emergency: !!opt.emergency, broken: !!opt.broken, outdoor: !!opt.outdoor });
  const ramp = (x0, x1, z, h0, h1, zn) => { for (let i = x0; i <= x1; i++) { kind[idx(i, z)] = RAMP; zone[idx(i, z)] = zn; } ramps.push({ x0, x1, z, h0, h1 }); };

  // ---------------- GENERATOR ROOM (NW)
  room('gen', 2, 2, 11, 7);
  prop('generator', 4, 3, 4, 2, 's');
  prop('fusebox', 9, 1, 1, 1, 's', { wall: true });
  prop('barrel', 2, 7); prop('barrel', 2, 6); prop('shelf', 11, 7, 1, 1, 'w'); prop('crate', 10, 2);
  // ---------------- SERVICE TUNNEL (underground, gen -> hangar)
  ramp(13, 16, 3, 0, -3, 'tunnel');
  room('tunnel', 17, 3, 36, 3, -3);
  room('tunnel', 24, 2, 28, 5, -3, 'Pump Station');
  prop('pump', 25, 5, 2, 1, 'n'); prop('crate', 28, 2);
  ramp(37, 40, 3, -3, 0, 'tunnel');
  // ---------------- HANGAR (NE)
  room('hangar', 42, 2, 57, 11);
  wall(52, 2, 52, 5); wall(53, 5, 57, 5);
  room('office', 53, 2, 57, 4);
  prop('snowcat', 44, 5, 3, 4, 'e'); prop('crate', 56, 11); prop('crate', 57, 11); prop('crate', 57, 10); prop('barrel', 42, 11); prop('barrel', 43, 11);
  prop('shelf', 42, 2, 1, 1, 's'); prop('shelf', 47, 2, 2, 1, 's'); prop('desk', 54, 2, 2, 1, 's'); prop('locker', 57, 2, 1, 1, 'w'); prop('bench', 51, 9, 1, 2, 'w');
  // ---------------- YARD (outdoor, E)
  room('yard', 37, 13, 58, 25);
  wall(37, 13, 40, 15); wall(56, 23, 58, 25); wall(37, 24, 39, 25);
  prop('fueltank', 42, 15, 2, 1, 's'); prop('crate', 55, 14); prop('barrel', 38, 19); prop('mast', 45, 23, 1, 1, 's');
  // ---------------- MAIN BUILDING
  room('corr', 6, 9, 6, 11);
  room('corr', 3, 12, 33, 12, 0, 'North Corridor');
  room('corr', 13, 13, 13, 19, 0, 'West Passage');
  // labs (W)
  room('lab', 2, 14, 10, 20, 0, 'Lab A - Ice Core');
  room('lab', 2, 22, 10, 30, 0, 'Lab B - Biology');
  room('cold', 2, 32, 6, 36);
  prop('bench', 3, 16, 3, 1, 's'); prop('bench', 3, 18, 3, 1, 'n'); prop('drill', 9, 15, 1, 1, 'w'); prop('shelf', 2, 14, 1, 1, 'e'); prop('desk', 8, 20, 2, 1, 'n');
  prop('bench', 3, 24, 1, 4, 'e'); prop('bench', 7, 24, 1, 4, 'w'); prop('tank', 9, 29, 2, 2, 'w'); prop('shelf', 10, 22, 1, 1, 'w'); prop('locker', 2, 30, 1, 1, 'e');
  prop('freezer', 2, 35, 1, 2, 'e'); prop('freezer', 6, 33, 1, 2, 'w'); prop('shelf', 2, 32, 1, 1, 'e');
  // comms (N of hall)
  room('comms', 15, 14, 21, 18);
  prop('radio', 17, 14, 3, 1, 's'); prop('desk', 21, 16, 1, 2, 'w'); prop('shelf', 15, 14, 1, 1, 's'); prop('cabinet', 15, 18, 1, 1, 'e');
  // main hall
  room('hall', 12, 20, 24, 31);
  prop('table', 16, 23, 2, 2, 's'); prop('table', 20, 23, 2, 2, 's'); prop('table', 16, 27, 2, 2, 's'); prop('table', 20, 27, 2, 2, 's');
  prop('shelf', 12, 31, 1, 1, 'e'); prop('crate', 24, 20); prop('locker', 24, 31, 1, 1, 'w'); prop('sofa', 12, 21, 1, 2, 'e');
  // airlock (S)
  room('air', 16, 33, 22, 36, 0, 'Inner Airlock');
  room('air', 17, 38, 21, 40, 0, 'Outer Airlock');
  prop('bench', 17, 40, 1, 1, 'n'); prop('locker', 21, 38, 1, 1, 'w'); prop('locker', 16, 36, 1, 1, 'n'); prop('locker', 22, 36, 1, 1, 'n'); prop('rack', 22, 33, 1, 1, 'w');
  // dorms (E)
  room('corr', 31, 13, 31, 35, 0, 'Dorm Corridor');
  room('corr', 25, 26, 30, 26, 0, 'Dorm Link');
  room('corr', 32, 22, 35, 22, 0, 'East Exit');
  const dormRoom = (x0, z0, dx, label) => room('dorm', x0, z0, x0 + 2, z0 + 2, 0, label);
  dormRoom(27, 14, 30, 'Dorm 1'); dormRoom(27, 18, 30, 'Dorm 2'); dormRoom(27, 22, 30, 'Dorm 3'); dormRoom(27, 28, 30, 'Dorm 5'); dormRoom(27, 32, 30, 'Dorm 7');
  dormRoom(33, 14, 32, "Director's Quarters"); dormRoom(33, 18, 32, 'Dorm 4'); dormRoom(33, 24, 32, 'Dorm 6'); dormRoom(33, 28, 32, 'Dorm 8'); dormRoom(33, 32, 32, 'Washroom');
  room('mess', 27, 37, 35, 41);
  // dorm furniture
  for (const [x, z] of [[27, 14], [27, 18], [27, 22], [27, 28], [27, 32]]) { prop('bunk', x, z, 1, 2, 'e'); prop('locker', x + 2, z + 2, 1, 1, 'n'); }
  for (const [x, z] of [[33, 18], [33, 24], [33, 28]]) { prop('bunk', x + 2, z, 1, 2, 'w'); prop('locker', x, z + 2, 1, 1, 'n'); }
  prop('bed', 35, 14, 1, 2, 'w'); prop('desk', 33, 16, 2, 1, 'n'); prop('shelf', 33, 14, 1, 1, 'e');
  prop('stall', 33, 32, 1, 1, 'e'); prop('stall', 33, 34, 1, 1, 'e'); prop('sink', 35, 33, 1, 1, 'w');
  prop('table', 28, 38, 2, 2, 's'); prop('table', 32, 38, 2, 2, 's'); prop('counter', 35, 39, 1, 3, 'w'); prop('shelf', 27, 41, 1, 1, 'n');

  // ---------------- DOORS
  door(12, 3, { lock: 'oneway', side: [-1, 0], label: 'tunnel door' });
  door(6, 8, { lock: 'key', label: 'generator room door' });
  door(41, 3, { label: 'tunnel hatch' });
  door(55, 5, { label: 'office door' });
  door(49, 12, { label: 'hangar door', big: true });
  door(5, 13, { label: 'lab door' });
  door(6, 21, { label: 'lab door' });
  door(11, 26, { label: 'lab door' });
  door(4, 31, { label: 'cold storage door' });
  door(13, 19, { label: 'door', open: true });
  door(18, 19, { lock: 'power', label: 'comms door' });
  door(25, 26, { label: 'dorm door', open: true });
  door(31, 13, { label: 'dorm door' });
  door(19, 32, { label: 'airlock door' });
  door(19, 37, { label: 'airlock door' });
  door(19, 41, { lock: 'sealed', label: 'outer door', axis: 'z' });
  door(36, 22, { label: 'exit door' });
  for (const z of [15, 19, 23, 29, 33]) door(30, z, { label: 'dorm room door' });
  for (const z of [15, 19, 25, 29, 33]) door(32, z, { label: 'dorm room door' });
  door(31, 36, { label: 'mess door', open: true });

  // ---------------- ITEMS
  item('flashlight', 17, 40, { onProp: true });
  item('fuse', 2, 32);                            // cold storage shelf
  item('fuse', 28, 2, { onProp: true });          // pump station crate
  item('fuse', 34, 30);                           // dorm 8 floor
  item('keycard', 33, 16, { onProp: true });      // director's desk
  item('fuel', 43, 11, { onProp: true });         // hangar barrel
  item('radiopart', 54, 2, { onProp: true });     // office desk
  for (const [x, z] of [[22, 33], [10, 22], [21, 17], [29, 41], [58, 15], [40, 20]]) item('battery', x, z);
  // notes (story order 0..9)
  note(0, 17, 39); note(1, 3, 16); note(2, 7, 24); note(3, 27, 23); note(4, 34, 16); note(5, 32, 38); note(6, 47, 2); note(7, 26, 4); note(8, 11, 7); note(9, 19, 14);

  // ---------------- VENTS (monster-only shortcuts). Pairs connected through the ducts: any vent links to all others.
  for (const [x, z] of [[3, 7], [26, 3], [43, 3], [10, 20], [5, 36], [24, 21], [14, 16], [31, 30], [34, 41], [20, 34], [51, 4]]) vents.push({ id: vents.length, x, z });

  // ---------------- LAMPS
  const L = (x, z, o) => lamp(x, z, o);
  L(4, 2, {}); L(9, 5, {}); L(6, 7, { emergency: true });
  for (let x = 18; x <= 36; x += 6) L(x, 3, { broken: x === 24 }); L(26, 4, { emergency: true });
  L(45, 4, {}); L(50, 4, {}); L(55, 8, {}); L(46, 10, {}); L(55, 3, {});
  L(6, 10, {}); for (let x = 4; x <= 32; x += 5) L(x, 12, { emergency: x === 19, broken: x === 9 }); L(13, 16, {});
  L(4, 17, {}); L(8, 17, { broken: true }); L(5, 24, {}); L(8, 28, {}); L(4, 34, { emergency: true });
  L(18, 16, {}); L(15, 22, {}); L(21, 22, {}); L(15, 29, { broken: true }); L(21, 29, {}); L(18, 26, {});
  L(19, 34, { emergency: true }); L(19, 39, { emergency: true });
  L(31, 15, {}); L(31, 20, { emergency: true }); L(31, 25, {}); L(31, 31, { broken: true }); L(31, 35, {}); L(28, 26, {}); L(34, 22, {});
  L(28, 15, {}); L(34, 15, {}); L(28, 19, {}); L(34, 19, {}); L(28, 23, {}); L(34, 25, {}); L(28, 29, {}); L(34, 29, {}); L(28, 33, {}); L(34, 33, {});
  L(29, 39, {}); L(33, 39, { broken: true });
  L(41, 16, { outdoor: true }); L(50, 13, { outdoor: true }); L(51, 20, { outdoor: true }); L(37, 21, { outdoor: true });

  // ---------------- TRIGGERS (scripted scares / story beats). Fired once when the player enters the rect.
  triggers.push({ id: 'hallPhantom', x0: 14, z0: 20, x1: 22, z1: 22 });
  triggers.push({ id: 'tunnelSteps', x0: 22, z0: 3, x1: 23, z1: 3 });
  triggers.push({ id: 'dormKnock', x0: 31, z0: 26, x1: 31, z1: 28 });
  triggers.push({ id: 'outside', x0: 37, z0: 16, x1: 40, z1: 25 });
  triggers.push({ id: 'labWhisper', x0: 2, z0: 22, x1: 10, z1: 23 });
  triggers.push({ id: 'hangarEnter', x0: 42, z0: 10, x1: 57, z1: 11 });

  const helipad = { x: 51, z: 20 };
  const start = { x: 19, z: 39.6, yaw: 0 };
  // door zone = zone of a neighbouring floor cell (for rendering)
  function kindAt(i, j) { return i < 0 || j < 0 || i >= W || j >= H ? SOLID : kind[idx(i, j)]; }
  for (const d of doors) {
    const ew = isOpenCell(d.x - 1, d.z) && isOpenCell(d.x + 1, d.z);
    d.axis = d.axis || (ew ? 'x' : 'z'); // passage direction
    const nb = ew ? [[d.x - 1, d.z], [d.x + 1, d.z]] : [[d.x, d.z - 1], [d.x, d.z + 1]];
    for (const [i, j] of nb) if (zone[idx(i, j)] && !zone[idx(d.x, d.z)]) zone[idx(d.x, d.z)] = zone[idx(i, j)];
  }
  function isOpenCell(i, j) { const k = kindAt(i, j); return k === FLOOR || k === RAMP || k === DOOR || k === PROP; }
  // prop zones (for floor material)
  for (const p of props) for (let j = p.z; j < p.z + p.d; j++) for (let i = p.x; i < p.x + p.w; i++) if (!zone[idx(i, j)]) {
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const z2 = zone[idx(i + a, j + b)]; if (z2 && kindAt(i + a, j + b) !== SOLID) { zone[idx(i, j)] = z2; break; } }
  }
  // props that replaced floor keep zone; wall props (fusebox) stay solid for collision/nav
  for (const p of props) if (p.wall) for (let j = p.z; j < p.z + p.d; j++) for (let i = p.x; i < p.x + p.w; i++) kind[idx(i, j)] = SOLID;
  for (const it of items) { it.onProp = kindAt(it.x, it.z) === PROP || kindAt(it.x, it.z) === SOLID; }
  return { W, H, CELL, kind, zone, fh, rooms, doors, props, items, vents, lamps, ramps, triggers, hides, helipad, start, idx, kindAt, isOpenCell };
}

// Continuous floor height at world position (handles ramps).
export function floorAt(M, x, z) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  if (i < 0 || j < 0 || i >= W || j >= H) return 0;
  if (M.kind[M.idx(i, j)] === RAMP) {
    for (const r of M.ramps) if (j === r.z && i >= r.x0 && i <= r.x1) { const t = Math.min(1, Math.max(0, (x - r.x0 * CELL) / ((r.x1 + 1 - r.x0) * CELL))); return r.h0 + (r.h1 - r.h0) * t; }
  }
  return M.fh[M.idx(i, j)];
}

export function zoneAt(M, x, z) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); if (i < 0 || j < 0 || i >= W || j >= H) return null; return M.zone[M.idx(i, j)]; }
export function roomLabelAt(M, x, z) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  for (let k = M.rooms.length - 1; k >= 0; k--) { const r = M.rooms[k]; if (i >= r.x0 && i <= r.x1 && j >= r.z0 && j <= r.z1) return r.label; }
  const zn = zoneAt(M, x, z); return zn ? ZONES[zn].name : '';
}

// Debug: ASCII dump
export function dump(M) {
  const ch = { [SOLID]: ' ', [FLOOR]: '.', [DOOR]: 'D', [PROP]: 'p', [RAMP]: '/' };
  const rows = [];
  for (let j = 0; j < H; j++) { let s = ''; for (let i = 0; i < W; i++) { let c = ch[M.kind[M.idx(i, j)]]; if (M.zone[M.idx(i, j)] === 'yard' && c === '.') c = ','; if (M.kind[M.idx(i, j)] === SOLID && M.zone[M.idx(i, j)] === null) { const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => M.isOpenCell(i + a, j + b)); c = near ? '#' : ' '; } for (const it of M.items) if (it.x === i && it.z === j) c = it.type[0].toUpperCase(); s += c; } rows.push(s); }
  return rows.join('\n');
}

// Prop heights (m) and whether they block sight. Items resting on a prop sit at its height.
export const PROP_DEF = {
  generator: { h: 2.2, tall: true }, fusebox: { h: 1.4, tall: true }, barrel: { h: 0.9 }, shelf: { h: 1.9, tall: true, top: 1.05 }, crate: { h: 0.8 },
  pump: { h: 1.3 }, snowcat: { h: 2.6, tall: true }, desk: { h: 0.76 }, locker: { h: 1.95, tall: true, top: 1.95 }, bench: { h: 0.9 },
  fueltank: { h: 2.2, tall: true }, mast: { h: 6, tall: true }, drill: { h: 2.4, tall: true }, tank: { h: 1.6, tall: true }, freezer: { h: 1.8, tall: true, top: 1.0 },
  radio: { h: 1.0 }, cabinet: { h: 1.3 }, table: { h: 0.75 }, sofa: { h: 0.8 }, rack: { h: 1.8, tall: true, top: 1.0 }, bunk: { h: 1.7, tall: false, top: 0.55 },
  bed: { h: 0.55 }, stall: { h: 2.0, tall: true }, sink: { h: 0.9 }, counter: { h: 0.95 },
};
export function propAt(M, i, j) { for (const p of M.props) if (i >= p.x && i < p.x + p.w && j >= p.z && j < p.z + p.d) return p; return null; }
export function itemY(M, it) {
  const base = floorAt(M, (it.x + .5) * CELL, (it.z + .5) * CELL);
  if (!it.onProp) return base + 0.05;
  const p = propAt(M, it.x, it.z); if (!p) return base + 1.0;
  const d = PROP_DEF[p.type] || { h: 1 }; return base + (d.top !== undefined ? d.top : d.h) + 0.02;
}
