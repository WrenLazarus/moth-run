'use strict';
// Wanderkin - befriending scene + the little rhythm "sing-along".
const LANES = { 2: ['left', 'right'], 4: ['left', 'down', 'up', 'right'] };
const LANE_Y = 124, TARGET_X = 34, SPEED = 96, PERFECT = 0.065, GOOD = 0.14;

function buildChart(song) {
  const toks = song.mel.replace(/\|/g, ' ').trim().split(/\s+/);
  const beat = 60 / song.bpm, e8 = beat / 2, lead = beat * 8;
  const pitches = [...new Set(toks.filter(t => t !== '.' && t !== '-'))].sort((a, b) => Sound.freq(a) - Sound.freq(b));
  const L = LANES[song.lanes];
  const notes = [];
  toks.forEach((tk, i) => {
    if (tk === '.' || tk === '-') return;
    let len = 1; while (toks[i + len] === '.') len++;
    const lane = L[Math.min(L.length - 1, Math.floor(pitches.indexOf(tk) * L.length / pitches.length))];
    notes.push({ t: lead + i * e8, pitch: tk, lane, len: len * e8, state: 0 });
  });
  return { notes, lead, beat, end: lead + toks.length * e8 + beat * 2, bars: toks.length / 8 };
}

class Encounter {
  constructor(id, finale) {
    this.id = id; this.finale = finale; this.t = 0; this.mode = 'intro';
    this.trust = 0; this.shown = 0; this.bounce = 0; this.parts = []; this.judge = null; this.happyT = 0;
    this.theme = finale ? 'hill' : (World.map ? World.map.theme : 'meadow');
  }
  update() {
    this.t++;
    if (this.mode === 'song') this.songUpdate();
  }
  idle() { this.t++; }
  // ---------- song ----------
  playSong(song, voice) {
    this.chart = buildChart(song);
    this.song = song; this.voice = voice;
    this.mode = 'song'; this.hits = 0; this.perfects = 0; this.misses = 0;
    this.useAC = Sound.running();
    this.t0 = (this.useAC ? Sound.now() : performance.now() / 1000) + 0.25;
    this.scheduleBacking();
    return new Promise(r => this.songDone = r);
  }
  now() { return (this.useAC ? Sound.now() : performance.now() / 1000) - this.t0; }
  scheduleBacking() {
    if (!this.useAC) return;
    const c = this.chart, b = c.beat, out = Sound.musicOut, T0 = this.t0;
    const bars = Math.ceil(c.bars) + 2;
    for (let bar = 0; bar < bars + 1; bar++) {
      const bt = T0 + bar * 4 * b;
      for (let q = 0; q < 4; q++) {
        const t = bt + q * b;
        if (bar < 2) { // count-in
          Sound.tone('p12', q === 0 ? 'A5' : 'E5', t, 0.03, 0.06, out);
          continue;
        }
        const root = this.song.bass[(bar - 2) % this.song.bass.length];
        if (bar - 2 >= this.chart.bars) break;
        const f = Sound.freq(root);
        Sound.tone('tri', q % 2 ? f * 1.5 : f, t, b * 0.8, 0.22, out);
        if (q % 2 === 0) Sound.tone('tri', 'C3', t, 0.05, 0.3, out, { slide: 'C2', slideT: 0.05 });
        else Sound.tone('noise', 0, t, 0.04, 0.06, out, { fq: 2000 });
        Sound.tone('noise', 0, t + b / 2, 0.012, 0.03, out, { fq: 7000 });
      }
    }
  }
  sing(pitch, len, lane) {
    if (!Sound.running()) return;
    let v = this.voice;
    if (this.finale) v = KIN[KIN_ORDER[['left', 'down', 'up', 'right'].indexOf(lane) + (lane === 'right' && Math.random() < .5 ? 1 : 0)]].voice;
    const f = Sound.freq(pitch) * (v.oct ? Math.pow(2, v.oct / 12) : 1);
    const loud = v.w === 'tri' || v.w === 'sine' ? 0.28 : 0.1;
    Sound.tone(v.w, f, Sound.now(), Math.min(0.5, len * 0.9), loud, Sound.sfxOut, { vib: v.vib || 0.008, vibDelay: 0.1 });
  }
  songUpdate() {
    const now = this.now(), c = this.chart, per = 100 / c.notes.length;
    for (const d of ['left', 'down', 'up', 'right']) {
      if (!Input.hit(d)) continue;
      let best = null, bd = 9;
      for (const n of c.notes) {
        if (n.state || n.lane !== d) continue;
        const dt = Math.abs(n.t - now);
        if (dt < bd) { bd = dt; best = n; }
      }
      if (best && bd <= GOOD) {
        best.state = bd <= PERFECT ? 2 : 1;
        this.hits++;
        if (best.state === 2) { this.perfects++; this.addTrust(per); this.judge = { s: 'Lovely!', t: 30, c: '#f2b04a' }; this.note(); }
        else { this.addTrust(per * 0.7); this.judge = { s: 'Nice', t: 30, c: '#9fd6e0' }; }
        this.sing(best.pitch, best.len, best.lane);
        this.bounce = 8;
        this.flash = { lane: d, t: 8 };
      }
    }
    for (const n of c.notes) {
      if (!n.state && now > n.t + GOOD) {
        n.state = -1; this.misses++; this.addTrust(-per * 0.25);
        this.judge = { s: 'oops', t: 24, c: '#b4b0b8' }; Sound.sfx.miss();
      }
    }
    if (now > c.end) { this.mode = 'idle'; this.songDone({ perfects: this.perfects, hits: this.hits, misses: this.misses }); }
  }
  addTrust(v) {
    const was = this.trust;
    this.trust = clamp(this.trust + v, 0, 100);
    if (was < 100 && this.trust >= 100 && !this.finale) { Sound.sfx.chime(); this.hearts(6); }
  }
  note() { this.parts.push({ x: 160 + Math.random() * 16, y: 40, vx: (Math.random() - .5) * .5, vy: -0.6, t: 50, ch: '♪', c: ['#f2b04a', '#f09aa0', '#9fd6e0'][Math.floor(Math.random() * 3)] }); }
  hearts(n) { for (let i = 0; i < n; i++) this.parts.push({ x: 150 + Math.random() * 30, y: 50 + Math.random() * 10, vx: (Math.random() - .5), vy: -0.5 - Math.random() * .6, t: 70, ch: '♥', c: '#f09aa0' }); }
  react(bonus) { this.bounce = bonus >= 30 ? 10 : bonus > 0 ? 5 : 0; if (bonus >= 30) this.hearts(2); if (bonus === 0) this.shake = 14; }
  happy() { this.mode = 'happy'; this.hearts(10); this.happyT = 1; }

  // ---------- draw ----------
  drawBg(g) {
    const th = this.theme;
    const P = {
      village: ['#a8d8e8', '#c8e8e8', '#e8f0d8', '#7cb85a', '#5e9e4a', '#8cc45e'],
      meadow: ['#9cd0f0', '#bfe2f0', '#e2f2e0', '#7cb85a', '#5e9e4a', '#a3d06b'],
      forest: ['#1e2a40', '#2a3a50', '#34485a', '#3a6a4e', '#2f5a44', '#447a54'],
      shore: ['#9cd0f0', '#c0e4f2', '#5fa8c8', '#efd8a4', '#d9bc84', '#fff1c8'],
      hill: ['#5a4a7a', '#a86a8a', '#e8a07a', '#6a8e58', '#5a7e4e', '#7a9e60'],
      home: ['#a8d8e8', '#c8e8e8', '#e8f0d8', '#7cb85a', '#5e9e4a', '#8cc45e'],
    }[th];
    const hz = 70;
    const bands = [P[0], P[1], P[2]];
    for (let i = 0; i < 3; i++) { g.fillStyle = bands[i]; g.fillRect(0, i * hz / 3, W, hz / 3 + 1); }
    for (let i = 0; i < 2; i++) { g.fillStyle = bands[i + 1]; for (let x = (i % 2); x < W; x += 2) g.fillRect(x, (i + 1) * hz / 3 - 1, 1, 1); }
    if (th === 'forest') {
      for (let i = 0; i < 9; i++) { const x = i * 30 - 10; g.fillStyle = '#16202e'; g.beginPath(); g.moveTo(x, hz); g.lineTo(x + 14, 6 + (i % 3) * 8); g.lineTo(x + 28, hz); g.fill(); }
      for (let i = 0; i < 12; i++) { const fx = (hash(i, 7) * W + this.t * 0.1 * (i % 3 + 1)) % W, fy = hash(i, 8) * 60; if ((this.t / 8 + i) % 12 < 8) { g.fillStyle = '#ffd77a'; g.fillRect(fx | 0, fy | 0, 1, 1); } }
    } else if (th === 'shore') {
      g.fillStyle = '#3e6f98'; g.fillRect(0, hz - 16, W, 16);
      g.fillStyle = '#9fd6e0'; for (let x = 0; x < W; x += 12) g.fillRect((x + this.t / 6) % W, hz - 12 + (x % 3) * 3, 5, 1);
    } else {
      // soft hills on horizon
      g.fillStyle = th === 'hill' ? '#7a6a8a' : '#a8c890';
      for (let x = 0; x < W; x++) { const y = hz - 10 - Math.sin(x / 30) * 6 - Math.sin(x / 13) * 2; g.fillRect(x, y, 1, hz - y); }
      if (th !== 'hill') { g.fillStyle = '#fff'; [[30, 14], [150, 22], [200, 10]].forEach(([x, y], i) => { const cx = (x + this.t * 0.05 * (i + 1)) % (W + 40) - 20; g.fillRect(cx, y, 20, 4); g.fillRect(cx + 4, y - 3, 10, 3); }); }
      else { g.fillStyle = '#fff4c0'; g.beginPath(); g.arc(196, 24, 9, 0, 7); g.fill(); }
    }
    g.fillStyle = P[3]; g.fillRect(0, hz, W, H - hz);
    for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? P[4] : P[5]; g.fillRect(Math.floor(hash(i, 3) * W), hz + 2 + Math.floor(hash(i, 4) * 38), 2, 1); }
  }
  draw(g) {
    const t = this.t;
    this.drawBg(g);
    // creature(s) on a mound
    if (this.finale) {
      g.drawImage(LTREE[this.treeLit ? 1 : 0], 88, -6);
      KIN_ORDER.forEach((id, i) => {
        const x = 30 + i * 40, y = 64;
        g.fillStyle = 'rgba(43,29,36,0.25)'; g.beginPath(); g.ellipse(x + 16, y + 30, 13, 3, 0, 0, 7); g.fill();
        const b = this.bounce && (this.flashIdx === i) ? -Math.round(Math.sin(this.bounce / 8 * Math.PI) * 4) : 0;
        g.drawImage(KINART[id].big[Math.floor(t / 30 + i) % 2], x, y + b - (Math.floor(t / 30 + i) % 2));
      });
    } else {
      const mx = 168, my = 84;
      g.fillStyle = 'rgba(43,29,36,0.25)'; g.beginPath(); g.ellipse(mx, my + 2, 28, 7, 0, 0, 7); g.fill();
      g.fillStyle = THEME[this.theme === 'home' ? 'village' : this.theme].g[3]; g.beginPath(); g.ellipse(mx, my, 26, 6, 0, 0, 7); g.fill();
      const art = KINART[this.id].big;
      const intro = this.mode === 'intro' ? Math.max(0, 40 - t) * 3 : 0;
      let b = this.bounce > 0 ? -Math.round(Math.sin(this.bounce / 10 * Math.PI) * 5) : 0;
      if (this.mode === 'happy') b = -Math.abs(Math.round(Math.sin(t / 6) * 4));
      const sx = this.shake > 0 ? (this.shake-- % 2 ? 1 : -1) : 0;
      const fr = (t % 200) > 190 ? 2 : Math.floor(t / 30) % 2;
      g.drawImage(art[fr], mx - 16 + intro + sx, my - 32 + b + 2);
      if (this.mode === 'intro' && t > 40) this.mode = 'idle';
    }
    if (this.bounce > 0) this.bounce--;
    // particles
    for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.t--; Font.draw(g, p.ch, p.x, p.y, p.c, OUT); }
    this.parts = this.parts.filter(p => p.t > 0);
    // trust meter
    if (!this.finale) {
      this.shown += (this.trust - this.shown) * 0.15;
      darkFrame(g, 4, 4, 102, 20);
      Font.draw(g, 'Trust', 9, 8, '#fff4d6');
      g.fillStyle = OUT; g.fillRect(38, 9, 58, 9);
      g.fillStyle = '#5e3a44'; g.fillRect(39, 10, 56, 7);
      const w = Math.round(56 * this.shown / 100);
      g.fillStyle = this.shown >= 99.5 ? '#f2b04a' : '#f09aa0'; g.fillRect(39, 10, w, 7);
      g.fillStyle = this.shown >= 99.5 ? '#fff4c0' : '#ffd0d0'; g.fillRect(39, 10, w, 2);
      g.drawImage(this.shown >= 99.5 ? HEART : HEART_E, 97, 10);
      darkFrame(g, 134, 4, 102, 20);
      Font.center(g, KIN[this.id].name, 185, 8, '#fff4d6');
    }
    if (this.mode === 'song') this.drawTrack(g);
  }
  drawTrack(g) {
    const now = this.now(), c = this.chart;
    // band
    g.fillStyle = OUT; g.fillRect(0, LANE_Y - 15, W, 30);
    g.fillStyle = '#3a2830'; g.fillRect(0, LANE_Y - 14, W, 28);
    g.fillStyle = '#4a3440'; g.fillRect(0, LANE_Y - 1, W, 2);
    // beat ticks
    const bt = now / c.beat;
    for (let i = Math.floor(bt); i < bt + 8; i++) {
      const x = TARGET_X + (i * c.beat - now) * SPEED;
      if (x < 0 || x > W) continue;
      g.fillStyle = i % 4 === 0 ? '#6a4a58' : '#4f3846'; g.fillRect(Math.round(x), LANE_Y - 13, 1, 26);
    }
    // target heart
    const pulse = (bt % 1) < 0.15 && now > 0 ? 1 : 0;
    g.fillStyle = '#f09aa0'; g.globalAlpha = 0.25 + pulse * 0.2; g.fillRect(TARGET_X - 9, LANE_Y - 12, 18, 24); g.globalAlpha = 1;
    g.fillStyle = '#fff4d6'; g.fillRect(TARGET_X - 9, LANE_Y - 12, 1, 24); g.fillRect(TARGET_X + 8, LANE_Y - 12, 1, 24);
    if (this.flash && this.flash.t-- > 0) { g.globalAlpha = this.flash.t / 8; g.drawImage(ARROWS[this.flash.lane], TARGET_X - 7, LANE_Y - 7); g.globalAlpha = 1; }
    // notes
    for (let i = c.notes.length - 1; i >= 0; i--) {
      const n = c.notes[i];
      if (n.state > 0) continue;
      const x = TARGET_X + (n.t - now) * SPEED;
      if (x < -16 || x > W + 8) continue;
      if (n.state < 0) g.globalAlpha = 0.35;
      g.drawImage(ARROWS[n.lane], Math.round(x - 7), LANE_Y - 7);
      g.globalAlpha = 1;
    }
    // count-in / judgement
    if (now < c.lead) {
      const left = Math.ceil((c.lead - now) / c.beat);
      if (left <= 4 && left > 0) Font.big(g, String(left), 120, 92, '#fff4d6', OUT);
      else if (now < c.lead - 4 * c.beat) Font.center(g, 'Get ready...', 120, 96, '#fff4d6', OUT);
    }
    if (this.judge && this.judge.t > 0) { this.judge.t--; Font.center(g, this.judge.s, TARGET_X, LANE_Y - 28 - (30 - this.judge.t) / 6, this.judge.c, OUT); }
    // key help
    Font.draw(g, this.song.lanes === 2 ? 'Left / Right' : 'Arrows / D-pad', 4, H - 12, '#fff4d6', OUT);
  }
}

async function meetKin(id) {
  const k = KIN[id];
  Sound.sfx.swirl();
  await Game.wipe(true);
  const sc = new Encounter(id);
  UI.push(sc);
  Sound.play(null);
  await Game.wipe(false);
  await wait(30);
  await say(null, ...k.intro);
  let result = false;
  let attempts = G.flags['att_' + id] || 0;
  for (;;) {
    const c = await ask(null, attempts ? `${k.name} is still here. What do you do?` : 'What do you do?', [...k.choices.map(c => c[0]), 'Leave quietly']);
    if (c === 3) { await say(null, `You back away slowly. ${k.name} watches you go.`); break; }
    const [, bonus, text] = k.choices[c];
    sc.react(bonus);
    await say(null, text);
    await say(null, k.songLine);
    if (!G.flags.tut) {
      await say(null, 'Arrows slide toward the heart on the left. When one reaches it, press that direction!', 'Every note you hit fills the ^Trust^ meter. Fill it all the way to make a friend.');
      G.flags.tut = 1;
    }
    sc.trust = sc.shown = clamp(bonus + Math.min(30, attempts * 10), 0, 100);
    await sc.playSong(k.song, k.voice);
    attempts++; G.flags['att_' + id] = attempts;
    await wait(20);
    if (sc.trust >= 100) {
      sc.happy(); Sound.sfx.friend();
      await wait(40);
      await say(null, ...k.win);
      result = true; break;
    }
    Sound.sfx.sad();
    await say(null, k.lose, attempts === 1 ? '(Each try makes it a little easier. Wanderkin remember kindness.)' : '');
  }
  await Game.fade(true);
  UI.pop(sc);
  Sound.play(World.map.music);
  await Game.fade(false);
  return result;
}

async function finaleSong() {
  const sc = new Encounter('pebbit', true);
  UI.push(sc);
  sc.mode = 'idle';
  Sound.play(null);
  await Game.fade(false);
  await say(null, 'Five Wanderkin. One song. Lead them, Pip!');
  const voiceIdx = { left: 0, down: 1, up: 2, right: 3 };
  const origHit = sc.songUpdate.bind(sc);
  sc.songUpdate = function () {
    const before = this.hits;
    origHit();
    if (this.hits !== before && this.flash) this.flashIdx = voiceIdx[this.flash.lane] + (this.flash.lane === 'right' && this.hits % 2 ? 1 : 0);
  };
  const r = await sc.playSong(FINALE, KIN.pebbit.voice);
  sc.treeLit = true; Sound.sfx.chime(); sc.hearts(12);
  await wait(80);
  await Game.fade(true);
  UI.pop(sc);
  return r;
}
