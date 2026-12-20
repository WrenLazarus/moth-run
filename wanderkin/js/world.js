'use strict';
// Wanderkin - overworld: maps, movement, entities, followers, rendering.
let G = null; // game state (saved)
function newState() {
  return { map: 'home', x: 2, y: 3, dir: 'left', friends: [], flags: {}, items: ['button'], time: 0 };
}
const WALK = 1.25, RUN = 2.4;
const World = {
  id: null, map: null, ground: null, ents: [], objs: [], followers: [], cam: { x: 0, y: 0 },
  t: 0, banner: 0, busy: 0, bumpT: 0, darkMsg: 0,
  player: { x: 0, y: 0, px: 0, py: 0, dir: 'down', moving: false, prog: 0, nx: 0, ny: 0, steps: 0, turn: 0, run: false },
  hasKin(id) { return G.friends.includes(id); },

  load(id, tx, ty, dir) {
    const def = MAPS[id];
    this.id = id;
    const rows = MAPROWS[id].map(r => r.replace(/[HW]/g, '.'));
    this.map = Object.assign({ w: rows[0].length, h: rows.length, rows }, def);
    this.ground = renderGround(this.map);
    // objects
    this.objs = def.objects.map(o => {
      const ob = Object.assign({ w: 1, h: 1 }, o);
      if (ob.t === 'house') { ob.h = 4; ob.img = makeHouse(ob.w, ob.roof, ob); }
      if (ob.t === 'ltree') ob.solid = true;
      return ob;
    });
    if (id === 'forest' && G.items.includes('mint') || G.flags.mintTaken) this.objs = this.objs.filter(o => o.t !== 'mint');
    // tall objects from tiles
    for (let y = 0; y < this.map.h; y++) for (let x = 0; x < this.map.w; x++) {
      const ch = rows[y][x];
      if (ch === 'T') this.objs.push({ t: 'tree', x, y, w: 1, h: 1, v: hash(x, y, 3) < 0.5 ? 0 : 1, tile: true });
      if (ch === 'L') this.objs.push({ t: 'lamp', x, y, w: 1, h: 1, tile: true, text: 'A lantern post. It hums faintly, like it knows something you don\'t.' });
    }
    // npcs
    this.ents = [];
    def.npcs.forEach(n => {
      if (n.when && !n.when()) return;
      this.ents.push(Object.assign({ kind: 'npc', px: n.x * T, py: n.y * T, moving: false, prog: 0, wt: 60 + Math.random() * 120, steps: 0 }, n));
    });
    // un-befriended wanderkin
    for (const k in KIN_SPOTS) {
      const s = KIN_SPOTS[k];
      if (s.map !== id || G.friends.includes(k)) continue;
      let x = s.x, y = s.y;
      if (s.spots) { const i = G.flags.mossSpot || 0; x = s.spots[i][0]; y = s.spots[i][1]; }
      this.ents.push({ kind: 'kin', id: k, x, y, px: x * T, py: y * T, dir: 'down', moving: false, prog: 0, bob: Math.random() * 60 });
    }
    // player + followers
    const p = this.player;
    p.x = tx; p.y = ty; p.px = tx * T; p.py = ty * T; p.dir = dir || p.dir; p.moving = false; p.prog = 0; p.turn = 0;
    this.followers = G.friends.map(f => ({ id: f, x: tx, y: ty, nx: tx, ny: ty, px: tx * T, py: ty * T, dir: p.dir, hop: 0 }));
    G.map = id; G.x = tx; G.y = ty; G.dir = p.dir;
    this.banner = def.indoor ? 0 : 150;
    Sound.play(def.music);
    this.updateCam();
  },

  tileAt(x, y) { const m = this.map; return (x < 0 || y < 0 || x >= m.w || y >= m.h) ? null : m.rows[y][x]; },
  objAt(x, y) {
    for (let i = this.objs.length - 1; i >= 0; i--) { const o = this.objs[i]; if (x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h) return o; }
    return null;
  },
  entAt(x, y, except) {
    for (const e of this.ents) {
      if (e === except) continue;
      if ((e.x === x && e.y === y) || (e.moving && e.nx === x && e.ny === y)) return e;
    }
    return null;
  },
  blocked(x, y, self) {
    const t = this.tileAt(x, y);
    if (t === null) return true;
    if (SOLID_TILES.has(t)) {
      if (t === '~' && this.id === 'shore' && false) return false;
      return true;
    }
    const o = this.objAt(x, y);
    if (o && !o.tile) {
      if (o.t === 'gate') { if (!G.flags.gateOpen) return true; }
      else if (o.t !== 'lily') return true;
    }
    if (this.entAt(x, y, self)) return true;
    const p = this.player;
    if (self !== p && ((p.x === x && p.y === y) || (p.moving && p.nx === x && p.ny === y))) return true;
    return false;
  },
  doorAt(x, y) {
    for (const o of this.objs) if (o.t === 'house' && x === o.x + o.door && y === o.y + 3) return o;
    return null;
  },

  // ---------- update ----------
  update() {
    this.t++;
    if (this.banner > 0) this.banner--;
    if (this.darkMsg > 0) this.darkMsg--;
    G.time++;
    const p = this.player;
    const free = !UI.active() && !this.busy && !Game.transition;
    if (free) {
      if (Input.hit('start')) { Sound.sfx.select(); runScript(() => UI.pauseMenu()); }
      else if (Input.hit('a') && !p.moving) this.interact();
    }
    // player movement
    p.run = !!Input.held.b;
    if (p.moving) this.advance(p, p.run ? RUN : WALK);
    if (!p.moving && free) {
      const d = Input.dir();
      if (d) {
        if (d !== p.dir && p.turn <= 0 && !this._held) { p.dir = d; p.turn = 5; }
        else if (p.turn > 0) p.turn--;
        else this.tryStep(d);
        this._held = true;
      } else { this._held = false; p.turn = 0; p.bumping = false; }
    } else if (!free && !p.moving) this._held = false;
    // followers follow player progress
    this.followers.forEach(f => {
      if (p.moving) { const k = p.prog / T; f.px = lerp(f.x * T, f.nx * T, k); f.py = lerp(f.y * T, f.ny * T, k); }
      else { f.px = f.x * T; f.py = f.y * T; }
      if (f.hop > 0) f.hop--;
    });
    // npcs
    for (const e of this.ents) {
      if (e.kind === 'npc' && e.wander) this.wander(e);
      if (e.moving) this.advance(e, 0.7);
      if (e.bubble > 0) e.bubble--;
    }
    this.mossbunCheck();
    this.updateCam();
  },
  tryStep(d) {
    const p = this.player, [dx, dy] = DIRS[d];
    p.dir = d;
    const nx = p.x + dx, ny = p.y + dy;
    // forest deep-dark limit
    if (this.map.dark && ny <= this.map.deepRow && p.y > this.map.deepRow && !this.hasKin('lumoth')) {
      if (this.darkMsg <= 0) { this.darkMsg = 30; runScript(() => say(null, 'It\'s too dark to go any further. You can\'t even see your own feet. (They\'re probably fine.)', 'Something that glows might help.')); }
      return;
    }
    if (this.blocked(nx, ny, p)) {
      const door = this.doorAt(nx, ny);
      if (door && d === 'up') { this.useDoor(door); return; }
      const o = this.objAt(nx, ny);
      if (o && o.t === 'gate' && !G.flags.gateOpen && this.bumpT <= 0) { /* bump */ }
      if (this.bumpT <= 0) { Sound.sfx.bump(); this.bumpT = 22; }
      this.bumpT--;
      p.bumping = true;
      return;
    }
    p.bumping = false; this.bumpT = 0;
    // shift followers along the trail
    for (let i = this.followers.length - 1; i >= 0; i--) {
      const f = this.followers[i], lead = i === 0 ? p : this.followers[i - 1];
      f.nx = lead.x; f.ny = lead.y;
      if (f.nx !== f.x || f.ny !== f.y) { f.dir = f.nx > f.x ? 'right' : f.nx < f.x ? 'left' : f.ny > f.y ? 'down' : 'up'; f.hop = 8; }
    }
    p.nx = nx; p.ny = ny; p.moving = true; p.prog = 0; p.steps++;
    if (this.tileAt(nx, ny) === ';') Sound.sfx.rustle();
  },
  advance(e, sp) {
    e.prog += sp;
    if (e.prog >= T) {
      e.x = e.nx; e.y = e.ny; e.prog = 0; e.moving = false;
      e.px = e.x * T; e.py = e.y * T;
      if (e === this.player) {
        this.followers.forEach(f => { f.x = f.nx; f.y = f.ny; f.px = f.x * T; f.py = f.y * T; });
        G.x = e.x; G.y = e.y; G.dir = e.dir;
        if (this.checkWarp()) return;
        // continue smoothly if still held
        const d = Input.dir();
        if (d && !UI.active() && !this.busy && !Game.transition) { this.tryStep(d); if (this.player.moving) this.advance(this.player, 0); }
      }
    } else {
      const [dx, dy] = [e.nx - e.x, e.ny - e.y];
      e.px = e.x * T + dx * e.prog; e.py = e.y * T + dy * e.prog;
    }
  },
  wander(e) {
    if (e.moving || this.busy || UI.active()) return;
    if (--e.wt > 0) return;
    e.wt = 70 + Math.random() * 150;
    const ds = ['up', 'down', 'left', 'right'], d = ds[Math.floor(Math.random() * 4)];
    e.dir = d;
    if (Math.random() < 0.35) return; // just turn
    const [dx, dy] = DIRS[d], nx = e.x + dx, ny = e.y + dy, [x0, y0, x1, y1] = e.wander;
    if (nx < x0 || nx > x1 || ny < y0 || ny > y1) return;
    if (this.blocked(nx, ny, e) || this.tileAt(nx, ny) === '=' && e.spr === 'hen' && Math.random() < .5) return;
    if (this.followers.some(f => (f.x === nx && f.y === ny) || (f.nx === nx && f.ny === ny))) return;
    e.nx = nx; e.ny = ny; e.moving = true; e.prog = 0; e.steps++;
  },
  checkWarp() {
    const p = this.player;
    for (const w of this.map.warps) {
      if (p.x >= w.x && p.x < w.x + w.w && p.y >= w.y && p.y < w.y + w.h) {
        const tx = w.tx + (p.x - w.x), ty = w.ty + (p.y - w.y);
        if (this.id === 'home') Sound.sfx.door();
        Game.goto(w.to, tx, ty, w.dir);
        return true;
      }
    }
    return false;
  },
  useDoor(o) {
    if (o.warp) { Sound.sfx.door(); Game.goto(o.warp.to, o.warp.tx, o.warp.ty, o.warp.dir); }
    else runScript(() => say(null, o.locked));
  },
  mossbunCheck() {
    if (this.id !== 'meadow' || this.hasKin('mossbun') || this.busy) return;
    const p = this.player, m = this.ents.find(e => e.id === 'mossbun');
    if (!m || !p.moving || !p.run) return;
    const d = Math.abs(p.x - m.x) + Math.abs(p.y - m.y);
    if (d > 4) return;
    const spots = KIN_SPOTS.mossbun.spots;
    let best = -1, bd = -1;
    spots.forEach((s, i) => {
      if (s[0] === m.x && s[1] === m.y) return;
      const dd = Math.abs(s[0] - p.nx) + Math.abs(s[1] - p.ny);
      if (dd > bd && !this.entAt(s[0], s[1], m) && !(p.nx === s[0] && p.ny === s[1])) { bd = dd; best = i; }
    });
    if (best < 0) return;
    G.flags.mossSpot = best;
    m.x = spots[best][0]; m.y = spots[best][1]; m.px = m.x * T; m.py = m.y * T;
    m.bubble = 50;
    Sound.sfx.rustle();
    this.rustle = { x: m.x, y: m.y, t: 30 };
    if (!G.flags.mossWarned) {
      G.flags.mossWarned = 1;
      runScript(async () => { await wait(20); await say(null, 'The tall grass rustled! Something small scurried away...', 'Maybe walk, don\'t run. (Let go of B.)'); });
    }
  },
  interact() {
    const p = this.player, [dx, dy] = DIRS[p.dir], fx = p.x + dx, fy = p.y + dy;
    const e = this.entAt(fx, fy);
    if (e) {
      if (e.kind === 'npc') {
        runScript(async () => {
          const od = e.dir;
          e.dir = { up: 'down', down: 'up', left: 'right', right: 'left' }[p.dir];
          await e.talk();
          if (!e.wander) e.dir = od;
        });
      } else if (e.kind === 'kin') runScript(() => approachKin(e));
      return;
    }
    const door = this.doorAt(fx, fy);
    if (door) { this.useDoor(door); return; }
    const o = this.objAt(fx, fy);
    if (o) {
      if (o.t === 'mint') return runScript(pickMint);
      if (o.t === 'gate') return runScript(() => G.friends.length >= 5 && !G.flags.gateOpen ? openGate() : say(null, G.flags.gateOpen ? 'The gate stands open. The path climbs up toward Bramble Hill.' : 'A heavy old gate. Five little round hollows are carved along the top. It won\'t budge.'));
      if (o.t === 'ltree') return runScript(() => say(null, G.flags.done ? 'The Lantern Tree glows, warm and steady. It hums along with the Wanderkin.' : 'The Lantern Tree. Its lanterns are dark, waiting for the Evening Song.'));
      if (o.t === 'lily') return;
      if (o.text) return runScript(() => say(null, o.text));
    }
    const t = this.tileAt(fx, fy);
    if (t === '~') runScript(() => say(null, this.id === 'shore' ? 'The sea goes on forever. Or at least until the next valley.' : 'Cool, clear water. A tiny fish looks at you, then decides you\'re boring.'));
  },
  updateCam() {
    const p = this.player, m = this.map;
    const mw = m.w * T, mh = m.h * T;
    this.cam.x = mw <= W ? (mw - W) / 2 : clamp(Math.round(p.px + 8 - W / 2), 0, mw - W);
    this.cam.y = mh <= H ? (mh - H) / 2 : clamp(Math.round(p.py + 8 - H / 2), 0, mh - H);
    this.cam.x = Math.round(this.cam.x); this.cam.y = Math.round(this.cam.y);
  },

  // ---------- draw ----------
  draw(g) {
    const m = this.map, cx = this.cam.x, cy = this.cam.y, t = this.t;
    g.fillStyle = m.indoor ? '#14121c' : '#000'; g.fillRect(0, 0, W, H);
    g.drawImage(this.ground, -cx, -cy);
    const x0 = Math.max(0, Math.floor(cx / T)), y0 = Math.max(0, Math.floor(cy / T));
    const x1 = Math.min(m.w - 1, Math.floor((cx + W) / T)), y1 = Math.min(m.h - 1, Math.floor((cy + H) / T));
    const at = (x, y) => this.tileAt(x, y), th = THEME[m.theme];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const ch = m.rows[y][x];
      if (ch === '~') drawWater(g, x * T - cx, y * T - cy, x, y, t, at);
      else if (ch === ';') drawTallGrass(g, x * T - cx, y * T - cy, x, y, t, th, false);
    }
    // drawables
    const list = [];
    for (const o of this.objs) {
      if (o.x + o.w < x0 - 2 || o.x > x1 + 2 || o.y > y1 + 2 || o.y + o.h < y0 - 1) continue;
      list.push({ y: (o.y + o.h) * T - 1, o });
    }
    const p = this.player;
    for (const e of this.ents) list.push({ y: e.py + 15, e });
    this.followers.forEach((f, i) => list.push({ y: f.py + 15 - 0.1 * (i + 1), f }));
    list.push({ y: p.py + 15, p: true });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) {
      if (it.o) this.drawObj(g, it.o, cx, cy);
      else if (it.e) this.drawEnt(g, it.e, cx, cy);
      else if (it.f) this.drawFollower(g, it.f, cx, cy);
      else this.drawPlayer(g, cx, cy);
    }
    // tall grass in front of feet
    const feet = [p, ...this.followers, ...this.ents];
    for (const e of feet) {
      const tx = Math.round(e.px / T), ty = Math.round(e.py / T);
      if (this.tileAt(tx, ty) === ';') drawTallGrass(g, tx * T - cx, ty * T - cy, tx, ty, t, th, true);
    }
    if (this.rustle && this.rustle.t > 0) {
      this.rustle.t--;
      const X = this.rustle.x * T - cx, Y = this.rustle.y * T - cy;
      g.fillStyle = THEME[m.theme].g[3];
      for (let i = 0; i < 5; i++) g.fillRect(X + 8 + Math.cos(i * 1.3) * (30 - this.rustle.t) / 2, Y + 8 - (30 - this.rustle.t) / 3 + i, 2, 2);
    }
    this.drawLight(g);
    if (this.banner > 0) this.drawBanner(g);
  },
  drawObj(g, o, cx, cy) {
    const X = o.x * T - cx, Y = o.y * T - cy, t = this.t;
    switch (o.t) {
      case 'tree': g.drawImage(TREES[THEME[this.map.theme].tree][o.v], X - 3, Y + 16 - 28); break;
      case 'lamp':
        g.fillStyle = '#0003'; g.fillRect(X + 4, Y + 13, 8, 2);
        g.drawImage(LAMP, X + 3, Y + 16 - 30); break;
      case 'house': g.drawImage(o.img, X - 2, Y - 10); break;
      case 'well': g.drawImage(WELL, X, Y + 32 - 36); break;
      case 'sign': g.fillStyle = '#0003'; g.fillRect(X + 4, Y + 13, 8, 2); g.drawImage(SIGN, X, Y); break;
      case 'mint': g.drawImage(MINT, X, Y + Math.round(Math.sin(t / 30))); if ((t >> 4) % 3 === 0) { g.fillStyle = '#c8f6d6'; g.fillRect(X + 3 + (t >> 6) % 9, Y + 2, 1, 1); } break;
      case 'stump': g.drawImage(STUMP, X, Y); break;
      case 'lily': g.drawImage(LILY, X, Y + 2); break;
      case 'gate': g.drawImage(GATE[G.flags.gateOpen ? 1 : 0], X, Y + 16 - 30); break;
      case 'easel':
        g.fillStyle = OUT; g.fillRect(X + 3, Y - 2, 11, 9); g.fillStyle = '#fff4d6'; g.fillRect(X + 4, Y - 1, 9, 7);
        g.fillStyle = '#7cb85a'; g.fillRect(X + 4, Y + 3, 9, 3); g.fillStyle = '#5fa8c8'; g.fillRect(X + 5, Y, 4, 2); g.fillStyle = '#e07a5a'; g.fillRect(X + 10, Y + 2, 2, 2);
        g.fillStyle = '#6e4028'; g.fillRect(X + 4, Y + 7, 1, 8); g.fillRect(X + 12, Y + 7, 1, 8); g.fillRect(X + 8, Y + 7, 1, 6); break;
      case 'bottle':
        g.fillStyle = OUT; g.fillRect(X + 4, Y + 8, 9, 5); g.fillRect(X + 12, Y + 9, 3, 3);
        g.fillStyle = '#74c2a8'; g.fillRect(X + 5, Y + 9, 7, 3); g.fillStyle = '#c8f6e6'; g.fillRect(X + 6, Y + 9, 3, 1);
        g.fillStyle = '#fff4d6'; g.fillRect(X + 7, Y + 10, 3, 1); g.fillStyle = '#a8703f'; g.fillRect(X + 13, Y + 10, 1, 1); break;
      case 'ltree': {
        const lit = G.flags.done || this.treeLit;
        const bx = X + 24 - 32, by = Y + 32 - 76;
        if (lit) {
          g.save(); g.globalAlpha = 0.18 + Math.sin(t / 40) * 0.04; g.fillStyle = '#ffd77a';
          g.beginPath(); g.arc(X + 24, Y - 10, 46, 0, Math.PI * 2); g.fill(); g.restore();
        }
        g.drawImage(LTREE[lit ? 1 : 0], bx, by);
        break;
      }
      case 'furn': {
        const img = FURN[o.k];
        g.drawImage(img, X, Y + (o.dy || 0) + o.h * 16 - img.height + (o.k === 'window' ? -1 : 0));
        if (o.fire) g.drawImage(FIRE[Math.floor(t / 8) % 3], X + 9, Y + 20);
        break;
      }
    }
  },
  drawShadow(g, X, Y, w = 10) { g.fillStyle = 'rgba(43,29,36,0.28)'; g.fillRect(X + 8 - w / 2, Y + 14, w, 2); g.fillRect(X + 9 - w / 2, Y + 13, w - 2, 1); },
  personFrame(e) {
    if (!e.moving && !e.bumping) return 0;
    const ph = e.bumping ? Math.floor(this.t / 8) % 2 : (e.prog < 8 ? 1 : 0);
    if (!ph) return 0;
    return (e.steps % 2) ? 1 : 2;
  },
  drawPerson(g, spr, e, X, Y) {
    const f = this.personFrame(e);
    const set = SPR[spr];
    if (spr === 'hen' || spr === 'snail') {
      const img = set[e.dir === 'right' ? 1 : 0];
      this.drawShadow(g, X, Y, 10);
      g.drawImage(img, X, Y - (e.moving && e.prog < 8 ? 1 : 0));
      return;
    }
    this.drawShadow(g, X, Y);
    g.drawImage(set[e.dir][f], X, Y - (f ? 1 : 0) - 1);
  },
  drawPlayer(g, cx, cy) {
    const p = this.player;
    this.drawPerson(g, 'pip', p, Math.round(p.px - cx), Math.round(p.py - cy));
  },
  drawEnt(g, e, cx, cy) {
    const X = Math.round(e.px - cx), Y = Math.round(e.py - cy);
    if (e.kind === 'npc') this.drawPerson(g, e.spr, e, X, Y);
    else this.drawKin(g, e.id, X, Y, this.t + e.bob, false);
    if (e.bubble > 0) {
      g.fillStyle = OUT; g.fillRect(X + 5, Y - 14, 7, 10); g.fillStyle = '#fff4d6'; g.fillRect(X + 6, Y - 13, 5, 8);
      g.fillStyle = '#c0504a'; g.fillRect(X + 8, Y - 12, 1, 4); g.fillRect(X + 8, Y - 7, 1, 1);
    }
  },
  drawKin(g, id, X, Y, t, walking, hop = 0) {
    const art = KINART[id].small;
    const blink = (Math.floor(t) % 200) > 192;
    const fr = blink ? 2 : (Math.floor(t / 24) % 2);
    const bob = walking ? -Math.round(Math.sin(hop / 8 * Math.PI) * 2) : (Math.floor(t / 24) % 2 ? -1 : 0);
    const fly = id === 'lumoth' ? -3 + Math.round(Math.sin(t / 20)) : 0;
    if (id === 'ploppet' && this.id === 'meadow' && !G.friends.includes('ploppet')) { /* sits on lily */ }
    this.drawShadow(g, X, Y, id === 'lumoth' ? 6 : 10);
    g.drawImage(art[fr], X, Y + bob + fly);
  },
  drawFollower(g, f, cx, cy) {
    const p = this.player;
    if (!p.moving && f.x === p.x && f.y === p.y) return; // tucked behind
    this.drawKin(g, f.id, Math.round(f.px - cx), Math.round(f.py - cy), this.t + f.id.length * 13, p.moving, f.hop);
  },
  drawLight(g) {
    const m = this.map;
    if (m.dusk) {
      g.save();
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = G.flags.done || this.treeLit ? '#f0c8b0' : '#c8a8c8';
      g.fillRect(0, 0, W, H);
      g.restore();
      if (G.flags.done || this.treeLit) this.fireflies(g);
      return;
    }
    if (!m.dark) return;
    if (!this.lc) { [this.lc, this.lg] = mkCanvas(W / 2, H / 2); }
    const lg = this.lg, cx = this.cam.x, cy = this.cam.y, lum = this.hasKin('lumoth');
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, W / 2, H / 2);
    lg.fillStyle = 'rgba(12,14,34,0.45)'; lg.fillRect(0, 0, W / 2, H / 2);
    const deepY = ((m.deepRow + 1) * T - cy) / 2;
    if (deepY > 0) {
      lg.fillStyle = lum ? 'rgba(12,14,34,0.4)' : 'rgba(6,6,20,0.85)';
      lg.fillRect(0, 0, W / 2, deepY - 3);
      lg.fillStyle = lum ? 'rgba(12,14,34,0.2)' : 'rgba(6,6,20,0.45)';
      lg.fillRect(0, deepY - 3, W / 2, 3);
    }
    lg.globalCompositeOperation = 'destination-out';
    const p = this.player;
    const light = (x, y, r) => {
      x = (x - cx) / 2; y = (y - cy) / 2; r /= 2;
      for (let i = 3; i >= 1; i--) { lg.fillStyle = `rgba(0,0,0,${0.34})`; lg.beginPath(); lg.arc(Math.round(x), Math.round(y), Math.round(r * i / 3), 0, 7); lg.fill(); }
    };
    const fl = Math.sin(this.t / 13) * 1.5;
    light(p.px + 8, p.py + 8, (lum ? 64 : 26) + fl);
    for (const e of this.ents) if (e.id === 'lumoth') light(e.px + 8, e.py + 6, 34 + fl);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.rows[y][x] === 'm') light(x * T + 8, y * T + 9, 12);
    for (const o of this.objs) if (o.t === 'mint') light(o.x * T + 8, o.y * T + 8, 14);
    g.drawImage(this.lc, 0, 0, W, H);
    // warm tint near Lumoth
    if (lum) { g.save(); g.globalAlpha = 0.08; g.fillStyle = '#ffd77a'; g.beginPath(); g.arc(p.px + 8 - cx, p.py + 8 - cy, 50, 0, 7); g.fill(); g.restore(); }
  },
  fireflies(g) {
    for (let i = 0; i < 14; i++) {
      const x = (hash(i, 1) * W + Math.sin(this.t / 70 + i) * 20 + W) % W;
      const y = (hash(i, 2) * H * 0.8 + Math.cos(this.t / 50 + i * 2) * 12);
      if ((this.t / 10 + i * 7) % 20 < 13) { g.fillStyle = '#fff4c0'; g.fillRect(Math.round(x), Math.round(y), 1, 1); g.fillStyle = 'rgba(255,215,122,0.35)'; g.fillRect(Math.round(x) - 1, Math.round(y), 3, 1); g.fillRect(Math.round(x), Math.round(y) - 1, 1, 3); }
    }
  },
  drawBanner(g) {
    const name = this.map.name;
    const a = this.banner;
    const slide = a > 135 ? (a - 135) * 2 : a < 15 ? (15 - a) * 2 : 0;
    const w = Font.width(name) + 16, X = 6, Y = 6 - slide;
    g.fillStyle = OUT; g.fillRect(X, Y, w, 17);
    g.fillStyle = '#8a5234'; g.fillRect(X + 1, Y + 1, w - 2, 15);
    g.fillStyle = '#a8703f'; g.fillRect(X + 1, Y + 1, w - 2, 1);
    g.fillStyle = '#6e4028'; g.fillRect(X + 1, Y + 15, w - 2, 1);
    Font.draw(g, name, X + 8, Y + 4, '#fff4d6', '#4a2a1e');
  },
};

// ---------- scripted bits ----------
function runScript(fn) {
  World.busy++;
  Promise.resolve().then(fn).catch(e => console.error(e)).finally(() => { World.busy = Math.max(0, World.busy - 1); });
}
async function pickMint() {
  if (G.items.includes('mint')) return;
  await say(null, 'A patch of wild mint, glowing faintly in the dark.', 'It smells exactly like Granny\'s kitchen.');
  G.items.push('mint'); G.flags.mintTaken = 1;
  World.objs = World.objs.filter(o => o.t !== 'mint');
  await getItem('Mint Sprig');
  if (!World.hasKin('kettlecrab')) await say(null, 'Somebody grumpy on Pebble Shore is going to love this.');
  Game.autosave();
}
async function approachKin(e) {
  const id = e.id;
  const p = World.player;
  e.dir = 'down';
  if (id === 'kettlecrab' && !G.items.includes('mint')) {
    Sound.sfx.squeak();
    G.flags.crab1 = (G.flags.crab1 || 0) + 1;
    if (G.flags.crab1 === 1) return say('Kettlecrab', 'Hmph. What.', 'No tea since the storm. No MINT. You know what a crab is without mint?', 'Grumpy. That\'s what. Go away.', '...Unless you have mint.');
    return say('Kettlecrab', 'Still no mint? Then still no talking. Whisperwood. Deep part. Shoo.');
  }
  if (id === 'ploppet' && p.y === 4 && p.x === 11 && p.dir === 'left') { /* fine */ }
  const ok = await meetKin(id);
  if (ok) {
    World.ents = World.ents.filter(x => x !== e);
    G.friends.push(id);
    if (id === 'kettlecrab') G.items = G.items.filter(i => i !== 'mint');
    World.followers.push({ id, x: e.x, y: e.y, nx: e.x, ny: e.y, px: e.x * T, py: e.y * T, dir: 'down', hop: 0 });
    // re-thread the trail: newest friend joins at the back, stepping in from where it was
    if (id === 'ploppet') { const f = World.followers[World.followers.length - 1]; f.x = f.nx = p.x; f.y = f.ny = p.y; f.px = p.x * T; f.py = p.y * T; }
    Game.autosave();
    const n = G.friends.length;
    if (n === 1) await say(null, 'Your new friend will follow you around. Press ^START^ (Enter) to see your Kin.');
    if (n === 5) await say(null, 'That\'s all five Wanderkin!', 'Time to head to the Bramble Hill gate, through Clover Meadow.');
  }
}
async function openGate() {
  const fen = World.ents.find(e => e.id === 'fen');
  await say('Warden Fen', 'Well, well. Five of them. Let\'s hear it, then.');
  // each friend sings a note
  const notes = ['C5', 'E5', 'G5', 'A5', 'C6'];
  for (let i = 0; i < World.followers.length; i++) {
    const f = World.followers[i], v = KIN[f.id].voice;
    f.hop = 8;
    Sound.tone(v.w === 'sine' ? 'sine' : v.w, Sound.freq(notes[i]) * (v.oct === 12 ? 1 : 1), Sound.now(), 0.35, v.w === 'tri' || v.w === 'sine' ? 0.25 : 0.1, Sound.sfxOut, { vib: 0.012 });
    await wait(16);
  }
  await wait(20);
  Sound.sfx.gate();
  G.flags.gateOpen = 1;
  Game.shake = 20;
  await wait(50);
  await say('Warden Fen', 'There. Up you go, Pip. Everyone\'s already waiting at the top.', 'They always are. I\'ll be right behind you.');
  World.ents = World.ents.filter(e => e.kind !== 'npc' || !e.when || e.when());
  Game.autosave();
}
