'use strict';
// Wanderkin - game flow: title, transitions, intro, ending, main loop.
const Game = {
  state: 'title', fadeA: 0, wipeP: 0, transition: false, shake: 0, anim: null,
  autosave() { if (G) { G.map = World.id; G.x = World.player.x; G.y = World.player.y; G.dir = World.player.dir; Save.write(G); } },
  tween(key, to, frames) {
    return new Promise(r => { this.anim = { key, from: this[key], to, n: 0, frames, r }; });
  },
  fade(out) { return this.tween('fadeA', out ? 1 : 0, 14); },
  wipe(on) { return this.tween('wipeP', on ? 1 : 0, 22); },
  async goto(map, tx, ty, dir) {
    if (this.transition) return;
    this.transition = true;
    await this.fade(true);
    World.load(map, tx, ty, dir);
    this.autosave();
    await this.fade(false);
    this.transition = false;
    if (map === 'hill' && !G.flags.done) runScript(ending);
  },
  tickAnim() {
    const a = this.anim; if (!a) return;
    a.n++;
    this[a.key] = lerp(a.from, a.to, Math.min(1, a.n / a.frames));
    if (a.n >= a.frames) { this.anim = null; a.r(); }
  },
};

// ---------- title ----------
const Title = {
  t: 0, i: 0, busy: false,
  opts() { return Save.has() ? ['Continue', 'New Game'] : ['New Game']; },
  update() {
    this.t++;
    if (this.busy || UI.active()) return;
    const o = this.opts();
    if (Input.hit('up') || Input.hit('down')) { this.i = (this.i + 1) % o.length; Sound.sfx.move(); }
    if (Input.hit('a') || Input.hit('start')) {
      Sound.unlock(); Sound.sfx.select();
      const k = o[this.i % o.length];
      this.busy = true;
      (k === 'Continue' ? continueGame() : newGame()).finally(() => { this.busy = false; });
    }
  },
  draw(g) {
    const t = this.t;
    // dusk sky
    const sky = ['#3d3050', '#5a4a7a', '#8a5a80', '#c0707a', '#e8a07a', '#f2c08a'];
    sky.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 16, W, 17); });
    sky.forEach((c, i) => { if (i) { g.fillStyle = c; for (let x = i % 2; x < W; x += 2) g.fillRect(x, i * 16 - 1, 1, 1); } });
    for (let i = 0; i < 20; i++) { if ((t / 20 + i * 3) % 9 < 7) { g.fillStyle = '#fff4d6'; g.fillRect(Math.floor(hash(i, 1) * W), Math.floor(hash(i, 2) * 40), 1, 1); } }
    // far hills
    g.fillStyle = '#6a4a6a';
    for (let x = 0; x < W; x++) { const y = 92 - Math.sin(x / 40 + 1) * 10 - Math.sin(x / 17) * 3; g.fillRect(x, y, 1, H - y); }
    g.fillStyle = '#4a3a5a';
    for (let x = 0; x < W; x++) { const y = 112 - Math.sin(x / 30 + 3) * 7; g.fillRect(x, y, 1, H - y); }
    // the lantern tree on its hill
    g.fillStyle = '#3a4a4a';
    for (let x = 0; x < W; x++) { const y = 92 + Math.pow(Math.abs(x - 180) / 50, 2) * 18; g.fillRect(x, y, 1, H - y); }
    g.save(); g.globalAlpha = 0.2 + Math.sin(t / 40) * 0.05; g.fillStyle = '#ffd77a'; g.beginPath(); g.arc(180, 70, 36, 0, 7); g.fill(); g.restore();
    g.drawImage(LTREE[1], 148, 22);
    // ground and the five kin walking in a row
    g.fillStyle = '#5a7e4e'; g.fillRect(0, 132, W, 28);
    g.fillStyle = '#6a8e58'; g.fillRect(0, 132, W, 2);
    for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#7a9e60' : '#4a6e44'; g.fillRect(Math.floor(hash(i, 5) * W), 139 + Math.floor(hash(i, 6) * 20), 2, 1); }
    KIN_ORDER.forEach((id, i) => {
      const x = ((t * 0.35 + i * 22) % (W + 140)) - 120;
      const hop = Math.abs(Math.sin((t + i * 9) / 9)) * 3;
      g.fillStyle = 'rgba(43,29,36,0.3)'; g.fillRect(Math.round(x) + 3, 144, 10, 2);
      g.drawImage(KINART[id].small[Math.floor(t / 24 + i) % 2], Math.round(x), Math.round(130 - hop));
    });
    const px = ((t * 0.35 + 5 * 22) % (W + 140)) - 120;
    const pip = SPR.pip.right[Math.floor(t / 10) % 2 ? 1 : 2];
    g.drawImage(pip, Math.round(px), 129);
    // logo
    Font.big(g, 'Wanderkin', 84, 16, '#ffd77a', OUT, 2);
    Font.center(g, 'a small adventure', 84, 42, '#fff4d6', '#3d3050');
    // menu
    if (!this.busy) {
      const o = this.opts();
      const w = 76, h = o.length * 13 + 10, x = 46, y = 62;
      frame(g, x, y, w, h);
      o.forEach((s, i) => {
        Font.draw(g, s, x + 16, y + 6 + i * 13, TXT, TXT_SH);
        if (i === this.i % o.length) Font.draw(g, '▶', x + 7 + (Math.floor(t / 20) % 2), y + 6 + i * 13, HI);
      });
    }
    Font.draw(g, 'by Wren', 4, H - 11, '#fff4d6', '#3a2830');
    const help = document.body.classList.contains('touch') ? 'A: ok  B: back/run' : 'Z: ok  X: back/run  Enter: menu';
    Font.draw(g, help, W - Font.width(help) - 4, H - 11, '#fff4d6', '#3a2830');
  },
};

async function newGame() {
  if (Save.has()) {
    const c = await ask(null, 'Start a new adventure? Your saved game will be replaced.', ['Start over', 'Never mind'], 1, 1);
    if (c !== 0) return;
  }
  Save.clear();
  G = newState();
  await Game.fade(true);
  Game.state = 'world';
  World.load('home', 2, 3, 'left');
  runScript(intro);
  await Game.fade(false);
}
async function continueGame() {
  const s = Save.load();
  if (!s || !MAPS[s.map]) return newGame();
  G = Object.assign(newState(), s);
  await Game.fade(true);
  Game.state = 'world';
  World.load(G.map, G.x, G.y, G.dir);
  if (!G.flags.intro && G.map === 'home') runScript(intro);
  else if (G.map === 'hill' && !G.flags.done) runScript(ending);
  await Game.fade(false);
}
async function intro() {
  await wait(40);
  const gr = World.ents.find(e => e.id === 'granny');
  await say(null, 'You wake up to the smell of toast, and Granny humming.');
  World.player.dir = 'right';
  await wait(10);
  if (gr) gr.dir = 'left';
  await say('Granny Oda', 'Morning, Pip! Big day today. The Evening Song is tonight!',
    'Every year the Wanderkin sing together on Bramble Hill, and the old Lantern Tree lights up for the whole valley.',
    'But last night\'s storm blew them every which way. Five little voices, scattered all over.');
  await say('Granny Oda', 'Go and find them for me, would you? Be gentle.', 'Wanderkin don\'t like being chased. They like being ^sung with^.',
    'There\'s one in my garden right now, pretending to be a rock. Start there.', 'Oh, and take this. It\'s lucky.');
  await getItem('Lucky Button');
  await say(null, 'It\'s a button.');
  await say('Granny Oda', 'Off you go. Press ^Enter^ (START) any time to see your Kin and save your game. Hold ^X^ (B) to run.');
  if (gr) gr.dir = 'down';
  G.flags.intro = 1;
  Game.autosave();
}

async function walk(dir, n) {
  const p = World.player;
  for (let i = 0; i < n; i++) {
    World.tryStep(dir);
    while (p.moving) await wait(1);
  }
}
async function ending() {
  const p = World.player;
  await wait(30);
  await walk('up', Math.max(0, p.y - 6));
  await wait(20);
  await say('Granny Oda', 'There you are! Told you I\'d beat you here.', 'And look who you\'ve brought.');
  await say('Tilly', 'PARADE!! You made a whole PARADE!');
  await say('Bram', 'Right on time. Kettlecrab, I\'m not going to mention the hat.');
  await say('Warden Fen', 'Five voices. Step under the tree, Pip, and lead them.');
  await walk('up', 1);
  await wait(20);
  await Game.fade(true);
  await finaleSong();
  World.treeLit = true;
  G.flags.done = 1;
  Sound.play('ending');
  await Game.fade(false);
  Game.shake = 10;
  await wait(60);
  await say(null, 'The Lantern Tree blazes up, one lantern for every voice.', 'Down in the valley, the windows of Hearthmoor glow back, one by one.');
  p.dir = 'down';
  await say('Granny Oda', 'Oh, Pip. Well done, love. Well done.');
  await credits();
  // a latecomer
  // he comes up the free lane beside the path (the parade fills the path itself) until he stands clear of the dialog box
  const sn = Object.assign({ kind: 'npc', moving: false, prog: 0, steps: 0 }, MAPS.hill.npcs.find(n => n.id === 'h_reggie'));
  const lane = p.x === 9 ? 10 : 9;
  sn.x = lane; sn.y = 12; sn.px = sn.x * T; sn.py = sn.y * T; sn.dir = 'up';
  World.ents.push(sn);
  while (sn.y > 6 && !World.blocked(sn.x, sn.y - 1, sn)) {
    sn.nx = sn.x; sn.ny = sn.y - 1; sn.moving = true; sn.prog = 0; sn.steps++;
    while (sn.moving) await wait(1);
    await wait(18);
  }
  await wait(30);
  await say('Sir Reginald', '...Did I miss it?');
  await say('Tilly', 'YES.');
  await say('Granny Oda', 'Not at all, dear. Same time next year?');
  await say('Sir Reginald', 'Splendid. I shall set off at once.');
  Game.autosave();
  await say(null, 'Thank you for playing! Your game is saved, and you can keep wandering as long as you like.');
}
class Credits {
  constructor() {
    this.y = H + 4; this.t = 0;
    this.lines = ['^WANDERKIN^', '', 'a small adventure', 'made by Wren', '', '', 'Pebbit', 'still not a rock', '', 'Mossbun', 'one tiny flower', '', 'Ploppet', 'four bows, minimum', '', 'Lumoth', 'five more minutes', '', 'Kettlecrab', 'don\'t touch the lid', '', '', 'Granny Oda  Bram  Tilly', 'Moll  Juni  Warden Fen', 'and Sir Reginald (eventually)', '', '', 'Thank you for playing!', '♥'];
    this.promise = new Promise(r => this.resolve = r);
  }
  update() {
    this.t++;
    this.y -= Input.held.a ? 1.2 : 0.35;
    const endY = this.y + this.lines.length * 12;
    if (endY < H / 2 + 20) { this.y += Input.held.a ? 1.2 : 0.35; this.done = true; }
    if (this.done && Input.hit('a')) { UI.pop(this); this.resolve(); }
  }
  draw(g) {
    g.fillStyle = 'rgba(30,20,36,0.55)'; g.fillRect(0, 0, W, H);
    this.lines.forEach((l, i) => {
      const y = Math.round(this.y + i * 12);
      if (y < -10 || y > H) return;
      const bold = KIN_ORDER.some(k => KIN[k].name === l);
      Font.center(g, l, W / 2, y, bold ? '#ffd77a' : '#fff4d6', OUT, '#f2b04a');
    });
    if (this.done) Font.draw(g, '▼', W - 14, H - 12 + Math.floor(this.t / 15) % 2, '#ffd77a');
  }
}
function credits() { const c = new Credits(); UI.push(c); return c.promise; }

// ---------- wipe / fade overlay ----------
function drawOverlay(g) {
  if (Game.wipeP > 0) {
    g.fillStyle = '#2b1d24';
    const p = Game.wipeP;
    for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) {
      const d = (x / W + y / H) / 2;
      const s = clamp((p * 1.6 - d * 0.6) * 12, 0, 12);
      if (s <= 0) continue;
      g.beginPath(); g.moveTo(x + 8, y + 8 - s); g.lineTo(x + 8 + s, y + 8); g.lineTo(x + 8, y + 8 + s); g.lineTo(x + 8 - s, y + 8); g.fill();
    }
  }
  if (Game.fadeA > 0) { g.fillStyle = `rgba(20,14,24,${Game.fadeA})`; g.fillRect(0, 0, W, H); }
}

// ---------- loop ----------
Sound.play('title');
let last = performance.now(), acc = 0;
function step() {
  tickWaits();
  Game.tickAnim();
  const uiWas = UI.active();
  if (UI.active()) UI.update();
  if (Game.state === 'title') Title.update();
  else {
    if (uiWas) { const s = Input.pressed; Input.pressed = {}; World.update(); Input.pressed = s; }
    else World.update();
  }
  Input.endFrame();
}
function render() {
  ctx.save();
  if (Game.shake > 0) { ctx.translate((Game.shake % 2 ? 1 : -1), 0); Game.shake--; }
  if (Game.state === 'title') Title.draw(ctx);
  else World.draw(ctx);
  // full-screen modals (encounter) draw over the world; dialogs over them
  UI.draw(ctx);
  drawOverlay(ctx);
  ctx.restore();
}
function frameLoop(now) {
  acc += Math.min(100, now - last); last = now;
  let n = 0;
  while (acc >= 1000 / 60 && n < 4) { step(); acc -= 1000 / 60; n++; }
  if (n === 4) acc = 0;
  render();
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
