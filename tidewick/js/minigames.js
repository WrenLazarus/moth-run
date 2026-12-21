'use strict';
// Tidewick - minigames: Fishing (in-world overlay), Sled Run (Frostmere), Crystal Echo (Glimmer Cavern).

// =====================================================================
// FISHING
// =====================================================================
function pickFish(zone, bait) {
  const night = Clock.isNight();
  const pool = FISH.filter(f => f.zone === zone && (!f.time || (f.time === 'night') === night));
  const wts = pool.map(f => f.w * (bait && f.w < 5 ? 2.2 : 1));
  let r = Math.random() * wts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= wts[i]; if (r <= 0) return pool[i]; }
  return pool[0];
}
async function goFish(zone, bx, by) {
  const p = G.player;
  const bait = (S.bag.bait || 0) > 0;
  if (bait) S.bag.bait--;
  const F = { bx: bx * T + 8, by: by * T + 8, state: 'cast', t: 0, dip: 0, bite: false, reel: null };
  G.fishing = F;
  Sound.sfx.shoot();
  for (F.t = 0; F.t < 22; F.t++) await wait(1);
  Sound.sfx.plop(); F.state = 'wait'; ripple(F.bx, F.by);
  const fish = pickFish(zone, bait);
  let waitT = Math.floor((bait ? 50 : 110) + Math.random() * (bait ? 120 : 260));
  let result = null;
  // waiting with fake nibbles
  while (waitT > 0) {
    await wait(1); waitT--;
    if (F.dip > 0) F.dip--;
    if (F.dip === 0 && Math.random() < 0.012) { F.dip = 10; Sound.sfx.blip(); }
    if (Input.hit('a') || Input.hit('b')) { Input.consume(); result = 'early'; break; }
  }
  if (!result) {
    F.state = 'bite'; F.bite = true; Sound.sfx.bite(); emote(p, '!', 30);
    const win = Math.round(34 - fish.diff * 14);
    let got = false;
    for (let i = 0; i < win; i++) { await wait(1); if (Input.hit('a')) { Input.consume(); got = true; break; } }
    F.bite = false;
    if (!got) result = 'missed';
    else result = await reelGame(F, fish);
  }
  G.fishing = null;
  if (result === 'early') { await say(Math.random() < 0.5 ? 'You reeled in... just seaweed. Wait for the "!" next time.' : 'Nothing was biting yet.'); return null; }
  if (result === 'missed') { Sound.sfx.sad(); await say('Too slow! It got away...'); return null; }
  if (result === 'escaped') { Sound.sfx.sad(); await say('The line went slack. The ' + fish.name + ' escaped!'); return null; }
  if (result === 'quit') return null;
  // caught!
  const size = Math.round(fish.min + (fish.max - fish.min) * Math.pow(Math.random(), 1.5));
  const j = S.journal.fish[fish.id] || { n: 0, best: 0 };
  const isNew = !j.n, rec = size > j.best;
  j.n++; j.best = Math.max(j.best, size); S.journal.fish[fish.id] = j;
  S.hi.fish = Math.max(S.hi.fish || 0, size);
  S.bag['fish_' + fish.id] = (S.bag['fish_' + fish.id] || 0) + 1;
  S.lastCatch = { id: fish.id, size };
  Sound.sfx.level(); Sound.duck(1.4);
  G.itemFlash = { id: 'fish_' + fish.id, t: 0 };
  await say(sub('{name}') + ' caught a ^' + fish.name + '^! It\'s ' + size + ' cm long.' + (isNew ? ' (New in the journal!)' : rec ? ' (A new personal best!)' : ''));
  G.itemFlash = null;
  if (window.onCatch) await onCatch(fish, size);
  return { fish, size };
}
function ripple(x, y) { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; G.parts.push({ x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 1.5, vx: Math.cos(a) * 0.4, vy: Math.sin(a) * 0.2, life: 20, col: '#e8faff', s: 1 }); } }

async function reelGame(F, fish) {
  const R = { fy: 0.5, fv: 0, ft: 0.5, zy: 0.4, zv: 0, zs: 0.3 - fish.diff * 0.1, prog: 0.3, tt: 0, retarget: 40, fish };
  F.reel = R; F.state = 'reel';
  Sound.duck(30);
  while (true) {
    await wait(1); R.tt++;
    if (--R.retarget <= 0) { R.ft = 0.08 + Math.random() * 0.84; R.retarget = Math.floor(30 + Math.random() * (90 - fish.diff * 50)); }
    R.fv += (R.ft - R.fy) * (0.003 + fish.diff * 0.006); R.fv *= 0.9;
    R.fy = clamp(R.fy + R.fv + (Math.random() - 0.5) * 0.004 * (1 + fish.diff * 3), 0.02, 0.98);
    if (Input.held.a) R.zv += 0.0019; else R.zv -= 0.0016;
    R.zv = clamp(R.zv, -0.03, 0.03); R.zy += R.zv;
    const half = R.zs / 2;
    if (R.zy < half) { R.zy = half; R.zv *= -0.3; } if (R.zy > 1 - half) { R.zy = 1 - half; R.zv *= -0.3; }
    const inside = Math.abs(R.fy - R.zy) < half;
    R.inside = inside;
    R.prog += inside ? 0.0065 : -(0.0035 + fish.diff * 0.0025);
    if (inside && R.tt % 4 === 0) Sound.sfx.reel();
    if (R.prog >= 1) { Sound.duck(0.1); return 'caught'; }
    if (R.prog <= 0) { Sound.duck(0.1); return 'escaped'; }
    if (Input.hit('b')) { Input.consume(); Sound.duck(0.1); return 'escaped'; }
  }
}
function drawFishing(g) {
  const F = G.fishing; if (!F) return;
  const p = G.player, cx = G.cam.x, cy = G.cam.y;
  const [dx, dy] = DIRS[p.dir];
  const hx = p.px - cx + 8 + dx * 6, hy = p.py - cy + 2 + dy * 2;
  const tipX = hx + dx * 10 + (dy ? 5 : 0), tipY = hy - 10 + (dy > 0 ? 6 : 0);
  // rod
  g.strokeStyle = '#8a5a34'; g.lineWidth = 1; g.beginPath(); g.moveTo(hx + 0.5, hy + 0.5); g.lineTo(tipX + 0.5, tipY + 0.5); g.stroke();
  let bx = F.bx - cx, by = F.by - cy;
  if (F.state === 'cast') { const k = F.t / 22; bx = lerp(tipX, bx, k); by = lerp(tipY, by, k) - Math.sin(k * Math.PI) * 18; }
  // line
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.moveTo(tipX + 0.5, tipY + 0.5);
  g.quadraticCurveTo((tipX + bx) / 2, Math.max(tipY, by) + 6, bx + 0.5, by + 0.5); g.stroke();
  // bobber
  const sink = F.bite ? 3 : F.dip > 0 ? 1 : 0;
  const bob = F.state === 'wait' ? Math.round(Math.sin(G.t * 0.08)) : 0;
  g.fillStyle = OUT; g.fillRect(bx - 2, by - 3 + sink + bob, 5, 5);
  g.fillStyle = '#e04040'; g.fillRect(bx - 1, by - 2 + sink + bob, 3, 2);
  g.fillStyle = '#ffffff'; g.fillRect(bx - 1, by + sink + bob, 3, 1);
  if (F.state !== 'cast') { g.fillStyle = 'rgba(232,250,255,0.6)'; g.fillRect(bx - 4, by + 2 + bob, 9, 1); }
  // reel panel
  const R = F.reel; if (!R) return;
  const X = 198, Y = 8, Hh = 104;
  frame(g, X - 6, Y - 6, 44, Hh + 12, 'wood');
  g.fillStyle = '#1e3a60'; g.fillRect(X, Y, 20, Hh);
  g.fillStyle = '#28507e'; for (let i = 0; i < Hh; i += 6) g.fillRect(X, Y + i + ((G.t >> 3) % 6), 20, 1);
  const zh = R.zs * Hh, zy = Y + (1 - R.zy) * Hh - zh / 2;
  g.fillStyle = R.inside ? '#80e070' : '#5ab050'; g.fillRect(X + 1, zy, 18, zh);
  g.fillStyle = R.inside ? '#c0ffb0' : '#90d080'; g.fillRect(X + 1, zy, 18, 2); g.fillRect(X + 1, zy + zh - 2, 18, 2);
  const fy = Y + (1 - R.fy) * Hh;
  g.drawImage(icon('fish', R.fish.col), X + 4 + Math.round(Math.sin(G.t * 0.3)), fy - 6);
  // progress
  g.fillStyle = '#3a2a2a'; g.fillRect(X + 24, Y, 6, Hh);
  const ph = R.prog * Hh;
  g.fillStyle = R.prog > 0.66 ? '#60d060' : R.prog > 0.33 ? '#e0c040' : '#e05040'; g.fillRect(X + 25, Y + Hh - ph, 4, ph);
  frame(g, 2, 128, 150, 30); txt(g, 'Hold A to raise the net!', 10, 137);
}

// =====================================================================
// SLED RUN
// =====================================================================
class SledRun {
  constructor() {
    this.x = 120; this.vx = 0; this.dist = 0; this.speed = 1.4; this.lives = 3; this.bonus = 0; this.combo = 0;
    this.objs = []; this.next = 160; this.state = 'ready'; this.t = 0; this.inv = 0; this.air = 0; this.ice = 0; this.trail = []; this.pops = [];
    this.flakes = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() < 0.4 ? 2 : 1 }));
    this.body = G.player.spr.down[0];
    this.promise = new Promise(r => this.res = r);
    Sound.play('arcade');
  }
  get score() { return Math.floor(this.dist / 8) + this.bonus; }
  spawn() {
    const y = this.next, r = Math.random(), lvl = Math.min(1, this.dist / 6000);
    const X = () => 30 + Math.random() * 180;
    if (r < 0.32) this.objs.push({ k: 'tree', x: X(), y, v: Math.floor(Math.random() * 4) });
    else if (r < 0.45) this.objs.push({ k: 'rock', x: X(), y });
    else if (r < 0.52) this.objs.push({ k: 'snowman', x: X(), y });
    else if (r < 0.7) { const gx = 50 + Math.random() * 140; this.objs.push({ k: 'gate', x: gx, y, w: 46 - lvl * 10 }); }
    else if (r < 0.82) { const cx = X(); for (let i = 0; i < 4; i++) this.objs.push({ k: 'coin', x: cx + Math.sin(i) * 10, y: y + i * 14 }); }
    else if (r < 0.9) this.objs.push({ k: 'ramp', x: X(), y });
    else this.objs.push({ k: 'ice', x: X(), y });
    if (Math.random() < 0.35 + lvl * 0.4) this.objs.push({ k: 'tree', x: X(), y: y + 20, v: Math.floor(Math.random() * 4) });
    this.next += 44 - lvl * 14 + Math.random() * 30;
  }
  update() {
    this.t++;
    if (this.state === 'ready') { if (this.t % 50 === 0 && this.t < 150) Sound.sfx.blip(); if (this.t >= 150) { this.state = 'run'; this.t = 0; Sound.sfx.select(); } return; }
    if (this.state === 'over') {
      if (this.t > 40 && Input.hit('a')) { Input.consume(); Sound.sfx.select(); this.res({ score: this.score, again: true }); }
      if (this.t > 40 && Input.hit('b')) { Input.consume(); Sound.sfx.back(); this.res({ score: this.score, again: false }); }
      return;
    }
    if (this.state === 'crash') { this.t2 = (this.t2 || 0) + 1; this.speed *= 0.9; this.dist += this.speed; if (this.t2 > 50) { this.t2 = 0; this.state = this.lives > 0 ? 'run' : 'over'; this.t = 0; this.inv = 90; this.speed = 1.2; if (this.state === 'over') { Sound.sfx.sad(); this.best = this.score > (S.hi.sled || 0); S.hi.sled = Math.max(S.hi.sled || 0, this.score); } } return; }
    if (Input.hit('b')) { Input.consume(); this.lives = 0; this.state = 'crash'; this.t2 = 40; return; }
    // speed
    const base = 1.5 + Math.min(2.4, this.dist / 2400);
    let target = base + (Input.held.down ? 0.9 : 0) - (Input.held.up ? 0.7 : 0);
    this.speed = lerp(this.speed, Math.max(0.8, target), 0.04);
    this.dist += this.speed;
    // steering
    const acc = this.ice > 0 ? 0.05 : 0.2, damp = this.ice > 0 ? 0.99 : 0.86;
    if (this.air <= 0) { if (Input.held.left) this.vx -= acc; if (Input.held.right) this.vx += acc; }
    this.vx = clamp(this.vx * damp, -2.8, 2.8);
    this.x += this.vx;
    if (this.ice > 0) this.ice--;
    if (this.inv > 0) this.inv--;
    if (this.air > 0) this.air--;
    // banks of trees at the edges
    if (this.x < 22 || this.x > 218) { this.x = clamp(this.x, 22, 218); this.crash(); }
    while (this.next < this.dist + 220) this.spawn();
    const py = this.dist + 44;
    for (const o of this.objs) {
      if (o.gone) continue;
      const dy = o.y - py, dx = o.x - this.x;
      if (o.k === 'gate') { if (!o.passed && dy < 0) { o.passed = true; if (Math.abs(dx) < o.w / 2) { this.combo++; const pts = 30 * this.combo; this.bonus += pts; Sound.sfx.coin(); this.pop('+' + pts, this.x, 30); } else { this.combo = 0; this.pop('miss', o.x, 30, '#a0a8c0'); } } continue; }
      if (Math.abs(dy) > 8) continue;
      if (o.k === 'coin' && Math.abs(dx) < 9) { o.gone = true; this.bonus += 10; Sound.sfx.good(); continue; }
      if (o.k === 'ramp' && Math.abs(dx) < 12 && this.air <= 0) { this.air = 40; this.bonus += 20; Sound.sfx.jump(); this.pop('+20', this.x, 30); continue; }
      if (o.k === 'ice' && Math.abs(dx) < 16) { this.ice = 70; continue; }
      if (this.air > 0 || this.inv > 0) continue;
      const rad = o.k === 'tree' ? 7 : o.k === 'rock' ? 8 : 7;
      if ((o.k === 'tree' || o.k === 'rock' || o.k === 'snowman') && Math.abs(dx) < rad && Math.abs(dy) < 6) { if (o.k === 'snowman') { o.gone = true; } this.crash(); break; }
    }
    this.objs = this.objs.filter(o => o.y > this.dist - 60);
    if (this.t % 2 === 0) this.trail.push({ x: this.x, y: py, air: this.air > 0 });
    if (this.trail.length > 90) this.trail.shift();
  }
  crash() {
    if (this.inv > 0 || this.state !== 'run') return;
    this.lives--; this.combo = 0; this.state = 'crash'; this.t2 = 0; this.vx = 0;
    Sound.sfx.thud(); Shake.add(3, 14);
    for (let i = 0; i < 16; i++) this.pops.push({ x: this.x, y: 44, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.5, life: 30, flake: true });
  }
  pop(s, x, y, col = '#e05040') { this.pops.push({ s, x, y, life: 40, col }); }
  draw(g) {
    const off = this.dist;
    g.fillStyle = '#f0f4fc'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e2eaf6';
    for (let i = 0; i < 30; i++) { const y = ((i * 37 - off) % 200 + 200) % 200 - 20, x = (i * 71) % 240; g.fillRect(x, y, 6, 1); g.fillRect(x + 2, y + 1, 3, 1); }
    // trail
    g.fillStyle = '#c4d0e4';
    for (const t of this.trail) { if (t.air) continue; const y = t.y - off; g.fillRect(Math.round(t.x) - 4, Math.round(y), 1, 2); g.fillRect(Math.round(t.x) + 3, Math.round(y), 1, 2); }
    // edge pines
    for (let i = -1; i < 8; i++) {
      const y = i * 24 - (off % 24);
      for (const ex of [-6, 222]) { const tr = treeFor('snow', (i + Math.floor(off / 24)) & 3); g.drawImage(tr.img, ex + (i % 2) * 4, y - 16); }
    }
    const items = this.objs.map(o => ({ o, y: o.y - off }));
    items.push({ me: true, y: 44 });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.me) { this.drawMe(g); continue; }
      const o = it.o; if (o.gone) continue;
      const X = Math.round(o.x), Y = Math.round(it.y);
      if (Y < -40 || Y > H + 30) continue;
      if (o.k === 'tree') { drawShadow(g, X, Y + 1, 14); const tr = treeFor('snow', o.v); g.drawImage(tr.img, X - 10, Y - 30); }
      else if (o.k === 'rock') { const a = propArt('rock', 'snow'); g.drawImage(a.img, X - 8, Y - 12); }
      else if (o.k === 'snowman') { drawShadow(g, X, Y + 1, 12); const a = propArt('snowman', 'snow'); g.drawImage(a.img, X - 8, Y - 24); }
      else if (o.k === 'gate') { for (const s of [-1, 1]) { const fx = X + s * o.w / 2; g.fillStyle = '#5a5a6a'; g.fillRect(fx, Y - 14, 1, 15); g.fillStyle = o.passed ? '#a0a8c0' : s < 0 ? '#e04040' : '#3a78d0'; g.fillRect(fx + (s < 0 ? 1 : -6), Y - 14, 6, 5); } }
      else if (o.k === 'coin') { const s = Math.abs(Math.sin(G.t * 0.1 + o.y)); g.fillStyle = OUT; g.fillRect(X - 3 * s - 1, Y - 5, 6 * s + 2, 8); g.fillStyle = '#ffd040'; g.fillRect(X - 3 * s, Y - 4, 6 * s, 6); g.fillStyle = '#fff4b0'; g.fillRect(X - 3 * s, Y - 4, Math.max(1, 2 * s), 2); }
      else if (o.k === 'ramp') { g.fillStyle = OUT; g.fillRect(X - 13, Y - 7, 26, 9); g.fillStyle = '#a06a40'; g.fillRect(X - 12, Y - 6, 24, 7); g.fillStyle = '#c48c58'; g.fillRect(X - 12, Y - 6, 24, 2); g.fillStyle = '#ffffff'; g.fillRect(X - 12, Y - 7, 24, 1); }
      else if (o.k === 'ice') { g.fillStyle = '#acd6f0'; g.beginPath(); g.ellipse(X, Y, 18, 7, 0, 0, 6.29); g.fill(); g.fillStyle = '#dff2ff'; g.fillRect(X - 8, Y - 3, 6, 1); g.fillRect(X + 2, Y + 1, 8, 1); }
    }
    // flakes
    for (const f of this.flakes) { f.y += 0.3 * f.z - this.speed * 0.15 * f.z; f.x += Math.sin(G.t * 0.02 + f.y * 0.05) * 0.3; if (f.y < -2) f.y = H + 2; if (f.y > H + 2) f.y = -2; g.fillStyle = f.z === 2 ? '#ffffff' : '#d8e4f4'; g.fillRect(Math.round(f.x) % W, Math.round(f.y), f.z, f.z); }
    // pops
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.life--;
      if (p.life <= 0) { this.pops.splice(i, 1); continue; }
      if (p.flake) { p.x += p.vx; p.y += p.vy; p.vy += 0.12; g.fillStyle = '#ffffff'; g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); g.fillStyle = '#c4d0e4'; g.fillRect(Math.round(p.x) + 1, Math.round(p.y) + 1, 1, 1); }
      else { p.y -= 0.4; Font.center(g, p.s, p.x, p.y, p.col, '#ffffff'); }
    }
    // HUD
    g.fillStyle = 'rgba(22,19,29,0.75)'; g.fillRect(0, 0, W, 14);
    Font.draw(g, 'SCORE ' + this.score, 4, 3, '#ffffff', '#000');
    Font.draw(g, Math.floor(this.dist / 16) + 'm', 96, 3, '#a8c8f0', '#000');
    if (this.combo > 1) Font.draw(g, 'GATES x' + this.combo, 136, 3, '#ffd040', '#000');
    for (let i = 0; i < 3; i++) Font.draw(g, '♥', 204 + i * 11, 3, i < this.lives ? '#e04858' : '#4a4058', '#000');
    if (this.state === 'ready') {
      const n = 3 - Math.floor(this.t / 50);
      frame(g, 70, 56, 100, 40);
      Font.center(g, n > 0 ? String(n) : 'GO!', 120, 64, HI, TSH);
      Font.center(g, '←→ steer  ↓ tuck  ↑ brake', 120, 80, TXT, TSH);
    }
    if (this.state === 'over') {
      frame(g, 40, 40, 160, 76);
      Font.center(g, 'RUN OVER!', 120, 48, HI, TSH);
      Font.center(g, 'Score: ' + this.score, 120, 64, TXT, TSH);
      Font.center(g, (this.best ? 'NEW BEST! ' : 'Best: ') + (S.hi.sled || 0), 120, 78, this.best ? '#d08020' : '#808890', TSH);
      if (this.t > 40) Font.center(g, 'A: again    B: done', 120, 98, TXT, TSH);
    }
  }
  drawMe(g) {
    const X = Math.round(this.x), lift = this.air > 0 ? Math.round(Math.sin((40 - this.air) / 40 * Math.PI) * 12) : 0;
    if (this.inv > 0 && Math.floor(this.inv / 4) % 2) return;
    drawShadow(g, X, 52, 14);
    if (this.state === 'crash') {
      const a = this.t2 * 0.4;
      g.save(); g.translate(X, 40); g.rotate(a); g.drawImage(propArt('sled', 'snow').img, -8, -4); g.restore();
      g.drawImage(this.body, 0, 0, 16, 22, X - 8, 26 + Math.sin(this.t2 * 0.3) * 3, 16, 22); return;
    }
    const lean = this.vx > 0.8 ? 1 : this.vx < -0.8 ? -1 : 0;
    g.drawImage(this.body, 0, 2, 16, 14, X - 8 + lean, 32 - lift, 16, 14);
    g.drawImage(propArt('sled', 'snow').img, X - 8, 40 - lift);
  }
}

// =====================================================================
// CRYSTAL ECHO
// =====================================================================
const ECHO_NOTES = { up: ['E5', 'E4'], right: ['G5', 'G4'], down: ['A5', 'A4'], left: ['C6', 'C5'] };
const ECHO_POS = { up: [120, 40], left: [72, 80], right: [168, 80], down: [120, 118] };
const ECHO_COL = { up: 'cyan', right: 'pink', down: 'violet', left: 'gold' };
const ECHO_ART = {};
function echoCrystal(k, lit) {
  const key = k + lit; if (ECHO_ART[key]) return ECHO_ART[key];
  const C = CRYSTAL[ECHO_COL[k]].map(c => lit ? shade(c, 0.35) : shade(c, -0.15));
  const pb = new PB(32, 36);
  const shards = [[16, 34, 30, 0], [9, 34, 20, -1], [23, 34, 22, 1], [12, 34, 12, 0], [20, 34, 14, 0]];
  shards.forEach(([x, by, h, lean]) => {
    for (let i = 0; i < h; i++) {
      const w = i < 3 ? Math.floor(i / 2) : 2, sx = Math.round(x + lean * (h - i) * 0.3);
      for (let xx = -w; xx <= w; xx++) pb.set(sx + xx, by - h + i, xx < 0 ? C[3] : xx > 0 ? C[1] : C[2]);
    }
  });
  pb.rect(6, 33, 20, 3, '#2e2842');
  pb.outline();
  return ECHO_ART[key] = pb.canvas();
}
class CrystalEcho {
  constructor() {
    this.seq = []; this.round = 0; this.prevBest = S.hi.echo || 0; this.state = 'intro'; this.t = 0; this.lit = {}; this.idx = 0; this.parts = [];
    this.promise = new Promise(r => this.res = r);
    Sound.play(null);
  }
  light(k, dur = 16) {
    this.lit[k] = dur;
    const t = Sound.now();
    Sound.tone('sine', ECHO_NOTES[k][0], t, 0.35, 0.12, null, { decay: 0.12, sustain: 0.3 });
    Sound.tone('tri', ECHO_NOTES[k][1], t, 0.3, 0.12, null, { decay: 0.1, sustain: 0.3 });
    const [x, y] = ECHO_POS[k];
    for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28; this.parts.push({ x, y: y - 8, vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 1.2 - 0.5, life: 30, c: CRYSTAL_LIGHT[ECHO_COL[k]] }); }
  }
  nextRound() { this.seq.push(pick(['up', 'right', 'down', 'left'])); this.round = this.seq.length; this.state = 'show'; this.idx = 0; this.t = -30; }
  update() {
    this.t++;
    for (const k in this.lit) if (this.lit[k] > 0) this.lit[k]--;
    if (this.state === 'intro') { if (this.t > 60 || Input.hit('a')) { Input.consume(); this.nextRound(); } return; }
    if (this.state === 'show') {
      const gap = Math.max(16, 34 - this.round * 2);
      if (this.t >= 0 && this.t % gap === 0) {
        if (this.idx < this.seq.length) { this.light(this.seq[this.idx], Math.floor(gap * 0.7)); this.idx++; }
        else { this.state = 'input'; this.idx = 0; this.t = 0; }
      }
      return;
    }
    if (this.state === 'input') {
      if (Input.hit('b')) { Input.consume(); this.fail(); return; }
      for (const k of ['up', 'right', 'down', 'left']) {
        if (Input.hit(k)) {
          Input.consume(); this.t = 0;
          if (k === this.seq[this.idx]) {
            this.light(k, 12); this.idx++;
            if (this.idx >= this.seq.length) { this.state = 'good'; this.t = 0; S.hi.echo = Math.max(S.hi.echo || 0, this.round); }
          } else { this.fail(); }
          return;
        }
      }
      if (this.t > 360) this.fail();
      return;
    }
    if (this.state === 'good') { if (this.t === 14) Sound.sfx.crystal(); if (this.t > 50) this.nextRound(); return; }
    if (this.state === 'over') { if (this.t > 40 && (Input.hit('a') || Input.hit('b'))) { const again = Input.hit('a'); Input.consume(); this.res({ score: this.round - 1, again }); } }
  }
  fail() { this.state = 'over'; this.t = 0; Sound.sfx.hurt(); Shake.add(2, 10); this.best = this.round - 1 > this.prevBest; }
  draw(g) {
    g.fillStyle = '#0e0a16'; g.fillRect(0, 0, W, H);
    // cave backdrop
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#1a1428' : '#16111f'; const x = i * 18; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 9, 14 + (i * 7) % 12); g.lineTo(x + 18, 0); g.fill(); }
    g.fillStyle = '#1e1a2c'; g.beginPath(); g.ellipse(120, 82, 78, 56, 0, 0, 6.29); g.fill();
    g.fillStyle = '#2a2440'; g.beginPath(); g.ellipse(120, 84, 64, 44, 0, 0, 6.29); g.fill();
    // echo stone in the middle
    const s = propArt('drum', 'cave'); g.drawImage(s.img, 112, 72);
    for (const k of ['up', 'left', 'right', 'down']) {
      const [x, y] = ECHO_POS[k], lit = this.lit[k] > 0;
      if (lit) { const gr = g.createRadialGradient(x, y - 10, 0, x, y - 10, 34); gr.addColorStop(0, lightColor(CRYSTAL_LIGHT[ECHO_COL[k]], 0.6)); gr.addColorStop(1, lightColor(CRYSTAL_LIGHT[ECHO_COL[k]], 0)); g.fillStyle = gr; g.fillRect(x - 34, y - 44, 68, 68); }
      g.drawImage(echoCrystal(k, lit), x - 16, y - 30 - (lit ? 1 : 0));
      Font.center(g, { up: '↑', left: '←', right: '→', down: '↓' }[k], x + (k === 'left' ? -24 : k === 'right' || k === 'up' ? 24 : 0), y - (k === 'up' ? 20 : k === 'down' ? -4 : 14), '#8070a8'); // (up sits beside its crystal: above it would hide under the HUD bar)
    }
    for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.life--; if (p.life <= 0) { this.parts.splice(i, 1); continue; } g.globalAlpha = p.life / 30; g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); g.globalAlpha = 1; }
    g.fillStyle = 'rgba(14,10,22,0.8)'; g.fillRect(0, 0, W, 14);
    Font.draw(g, 'CRYSTAL ECHO', 4, 3, '#c0b0f0', '#000');
    Font.draw(g, 'ROUND ' + this.round, 120, 3, '#ffffff', '#000');
    Font.draw(g, 'BEST ' + (S.hi.echo || 0), 190, 3, '#ffe080', '#000');
    const msg = this.state === 'intro' ? 'Listen, then repeat!' : this.state === 'show' ? 'Listen...' : this.state === 'input' ? 'Your turn! (' + this.idx + '/' + this.seq.length + ')' : this.state === 'good' ? 'Perfect!' : '';
    if (msg) Font.center(g, msg, 120, 146, this.state === 'good' ? '#80ffb0' : '#d0c8e8', '#000');
    if (this.state === 'over') {
      frame(g, 46, 46, 148, 70, 'dark');
      Font.center(g, 'The echo fades...', 120, 54, '#f0a0ff', '#000');
      Font.center(g, 'Rounds cleared: ' + (this.round - 1), 120, 70, '#ffffff', '#000');
      Font.center(g, (this.best ? 'NEW BEST!' : 'Best: ' + (S.hi.echo || 0)), 120, 84, this.best ? '#ffe080' : '#a098b8', '#000');
      if (this.t > 40) Font.center(g, 'A: again    B: done', 120, 100, '#d0c8e8', '#000');
    }
  }
}

// run a full-screen minigame; returns its result
async function playMinigame(Make) {
  await fadeOut(12);
  const mg = new Make();
  G.minigame = mg;
  await fadeIn(12);
  const r = await mg.promise;
  await fadeOut(12);
  G.minigame = null;
  Sound.play(Clock.isNight() && G.map.def.nightMusic ? G.map.def.nightMusic : G.map.def.music);
  await fadeIn(12);
  return r;
}
