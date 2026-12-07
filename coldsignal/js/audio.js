// COLD SIGNAL - procedural audio. Everything is synthesised with WebAudio at runtime: no sound files.
// Ambience (wind through the structure, a low station drone, mains hum and the generator once power is back),
// surface-specific footsteps, a heartbeat that follows danger, positional monster cues and scripted scares.
export class Sound {
  constructor() { this.ctx = null; this.vol = 0.8; this.loops = {}; this.heartT = 0; this.creakT = 12; this.started = false; }

  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.25;
    this.master = ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(comp); comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.amb = ctx.createGain(); this.amb.gain.value = 0; this.amb.connect(this.master);
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(2.6, 2.2);
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.5; this.verbIn.connect(this.verb); this.verb.connect(this.master);
    // noise buffers
    const n = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate); { const d = this.white.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    this.brown = ctx.createBuffer(1, n, ctx.sampleRate); { const d = this.brown.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } }
    this.ambience();
  }
  impulse(sec, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 200 ? i / 200 : 1); }
    return b;
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  suspend(on) { if (!this.ctx) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }
  get now() { return this.ctx.currentTime; }

  // ---------------------------------------------------------------- building blocks
  noise(type = 'white', loop = false) { const s = this.ctx.createBufferSource(); s.buffer = type === 'brown' ? this.brown : this.white; s.loop = loop; return s; }
  osc(type, f) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
  filt(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  // percussive envelope on a gain param
  env(g, t, a, peak, d, hold = 0) { const p = g.gain; p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); if (hold) p.setValueAtTime(peak, t + a + hold); p.exponentialRampToValueAtTime(0.0001, t + a + hold + d); }
  play(src, t, dur) { src.start(t, src.buffer ? Math.random() * 1.5 : 0); src.stop(t + dur + 0.05); }
  // output for a sound: positional (x,y,z) or direct. opts: { occl, vol, verb }
  out(pos, o = {}) {
    const ctx = this.ctx, g = this.gain(o.vol === undefined ? 1 : o.vol); let head = g;
    if (pos) {
      const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 2; p.maxDistance = 80; p.rolloffFactor = o.roll || 1.15;
      if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; } else p.setPosition(pos[0], pos[1], pos[2]);
      if (o.occl) { const lp = this.filt('lowpass', 650, 0.7); g.connect(lp); lp.connect(p); g.gain.value *= 0.7; } else g.connect(p);
      p.connect(this.sfx); const s = this.gain(o.verb === undefined ? 0.35 : o.verb); p.connect(s); s.connect(this.verbIn);
    } else { g.connect(this.sfx); if (o.verb) { const s = this.gain(o.verb); g.connect(s); s.connect(this.verbIn); } }
    return head;
  }
  listener(x, y, z, fx, fy, fz) {
    if (!this.ctx) return; const L = this.ctx.listener, t = this.now;
    if (L.positionX) { L.positionX.setTargetAtTime(x, t, 0.02); L.positionY.setTargetAtTime(y, t, 0.02); L.positionZ.setTargetAtTime(z, t, 0.02); L.forwardX.setTargetAtTime(fx, t, 0.02); L.forwardY.setTargetAtTime(fy, t, 0.02); L.forwardZ.setTargetAtTime(fz, t, 0.02); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(x, y, z); L.setOrientation(fx, fy, fz, 0, 1, 0); }
  }

  // ---------------------------------------------------------------- ambience
  ambience() {
    const c = this.ctx, t = this.now;
    // wind: brown noise through a slowly wandering band-pass, plus a thin whistle
    const wn = this.noise('brown', true), bp = this.filt('bandpass', 420, 0.6), lfo = this.osc('sine', 0.07), lg = this.gain(220);
    lfo.connect(lg); lg.connect(bp.frequency); this.windLP = this.filt('lowpass', 600, 0.5); this.windG = this.gain(0.0);
    wn.connect(bp); bp.connect(this.windLP); this.windLP.connect(this.windG); this.windG.connect(this.amb);
    const wh = this.noise('white', true), wbp = this.filt('bandpass', 1500, 14), wlfo = this.osc('sine', 0.13), wlg = this.gain(500), whg = this.gain(0.0);
    wlfo.connect(wlg); wlg.connect(wbp.frequency); wh.connect(wbp); wbp.connect(whg); whg.connect(this.windLP); this.whistleG = whg;
    const gust = this.osc('sine', 0.045), gg = this.gain(0.35); gust.connect(gg); gg.connect(this.windG.gain);
    // station drone: detuned low sines (beating) - the building groaning in the cold
    this.droneG = this.gain(0.0); const dl = this.filt('lowpass', 220, 0.7); this.droneG.connect(dl); dl.connect(this.amb);
    for (const [f, v] of [[41.2, 0.5], [41.75, 0.5], [61.9, 0.25], [82.1, 0.1]]) { const o = this.osc('sine', f), g = this.gain(v); o.connect(g); g.connect(this.droneG); o.start(t); }
    // mains hum (only with power)
    this.humG = this.gain(0); const hl = this.filt('lowpass', 260, 1); this.humG.connect(hl); hl.connect(this.amb);
    for (const [f, v] of [[60, 0.5], [120, 0.35], [180, 0.12]]) { const o = this.osc(f === 60 ? 'sawtooth' : 'sine', f), g = this.gain(v); o.connect(g); g.connect(this.humG); o.start(t); }
    for (const s of [wn, wh]) s.start(t); for (const o of [lfo, wlfo, gust]) o.start(t);
    this.amb.gain.setTargetAtTime(1, t, 1.5);
  }
  // per-frame ambience state
  update(dt, st) {
    if (!this.ctx) return; const t = this.now;
    const out = st.outdoor, wind = out ? 0.42 : st.nearOut ? 0.2 : 0.07;
    this.windG.gain.setTargetAtTime(wind, t, 0.6); this.windLP.frequency.setTargetAtTime(out ? 2400 : st.nearOut ? 1100 : 480, t, 0.6);
    this.whistleG.gain.setTargetAtTime(out ? 0.05 : 0.025, t, 1);
    this.droneG.gain.setTargetAtTime(st.ended ? 0 : 0.05 + st.danger * 0.05, t, 1);
    this.humG.gain.setTargetAtTime(st.power && !out ? 0.012 : 0, t, 0.3);
    // generator loop (positional)
    if (st.power && !this.loops.gen) this.loops.gen = this.genLoop(st.genPos);
    if (!st.power && this.loops.gen) { this.stopLoop('gen'); }
    // helicopter
    if (st.heli && !this.loops.heli) this.loops.heli = this.heliLoop(st.heliPos);
    if (!st.heli && this.loops.heli) this.stopLoop('heli', 3);
    // overload alarm
    if (st.alarm && !this.loops.alarm) this.loops.alarm = this.alarmLoop();
    if (!st.alarm && this.loops.alarm) this.stopLoop('alarm');
    // heartbeat
    if (st.danger > 0.12 && !st.ended) {
      this.heartT -= dt;
      if (this.heartT <= 0) { this.heartT = 1.15 - st.danger * 0.62; this.heart(0.25 + st.danger * 0.55); }
    } else this.heartT = 0.3;
    // structural creaks / distant metal groans
    if (!st.ended) { this.creakT -= dt; if (this.creakT <= 0) { this.creakT = 14 + Math.random() * 26; const a = Math.random() * 6.28, r = 8 + Math.random() * 10; this.creak([st.x + Math.cos(a) * r, st.y + 2, st.z + Math.sin(a) * r]); } }
  }
  stopLoop(k, fade = 0.4) { const L = this.loops[k]; if (!L) return; delete this.loops[k]; L.g.gain.setTargetAtTime(0, this.now, fade / 3); setTimeout(() => { for (const s of L.src) try { s.stop(); } catch (e) { } }, fade * 1000 + 200); }
  stopAll() { for (const k of Object.keys(this.loops)) this.stopLoop(k, 0.3); }
  genLoop(pos) {
    const t = this.now, o = this.out(pos, { ref: 4, roll: 0.9, verb: 0.2 }), g = this.gain(0); g.connect(o);
    const n = this.noise('brown', true), lp = this.filt('lowpass', 140, 1); n.connect(lp); lp.connect(g);
    const s = this.osc('sawtooth', 29), sl = this.filt('lowpass', 180, 2), sg = this.gain(0.25); s.connect(sl); sl.connect(sg); sg.connect(g);
    const am = this.osc('sine', 14.5), amg = this.gain(0.12); am.connect(amg); amg.connect(sg.gain);
    const k = this.osc('square', 58), kl = this.filt('bandpass', 400, 3), kg = this.gain(0.03); k.connect(kl); kl.connect(kg); kg.connect(g);
    for (const x of [n, s, am, k]) x.start(t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 3);
    return { g, src: [n, s, am, k] };
  }
  heliLoop(pos) {
    const t = this.now, o = this.out(pos, { ref: 10, roll: 0.6, verb: 0.1 }), g = this.gain(0); g.connect(o);
    const n = this.noise('brown', true), lp = this.filt('lowpass', 420, 0.8), ch = this.gain(0.5); n.connect(lp); lp.connect(ch); ch.connect(g);
    const chop = this.osc('square', 17), cg = this.gain(0.5); chop.connect(cg); cg.connect(ch.gain);
    const w = this.osc('sawtooth', 380), wl = this.filt('bandpass', 2400, 4), wg = this.gain(0.025); w.connect(wl); wl.connect(wg); wg.connect(g);
    for (const x of [n, chop, w]) x.start(t); g.gain.linearRampToValueAtTime(1.6, t + 6);
    return { g, src: [n, chop, w] };
  }
  alarmLoop() {
    const t = this.now, g = this.gain(0.0); g.connect(this.out(null, { verb: 0.4 }));
    const o = this.osc('square', 660), lp = this.filt('lowpass', 1800, 1), og = this.gain(0.06); o.connect(lp); lp.connect(og); og.connect(g);
    const sw = this.osc('square', 1.1), swg = this.gain(220); sw.connect(swg); swg.connect(o.frequency);
    for (const x of [o, sw]) x.start(t); g.gain.linearRampToValueAtTime(1, t + 0.2);
    return { g, src: [o, sw] };
  }

  // ---------------------------------------------------------------- one-shots
  heart(v) {
    const t = this.now;
    for (const [dt, k] of [[0, 1], [0.24, 0.65]]) {
      const o = this.osc('sine', 62), g = this.gain(0); o.frequency.setValueAtTime(70, t + dt); o.frequency.exponentialRampToValueAtTime(38, t + dt + 0.14);
      o.connect(g); g.connect(this.sfx); this.env(g, t + dt, 0.012, v * k * 0.9, 0.16); o.start(t + dt); o.stop(t + dt + 0.25);
    }
  }
  step(surf, run, crouch, pos, o = {}) {
    const t = this.now, v = (run ? 0.5 : crouch ? 0.11 : 0.28) * (o.vol || 1) * (0.85 + Math.random() * 0.3), dest = this.out(pos, { ...o, vol: v, verb: pos ? 0.3 : 0.12 });
    const thump = (f, d, a = 1) => { const n = this.noise(), lp = this.filt('lowpass', f), g = this.gain(); n.connect(lp); lp.connect(g); g.connect(dest); this.env(g, t, 0.004, a, d); this.play(n, t, d + 0.05); };
    const band = (f, q, d, a, delay = 0) => { const n = this.noise(), bp = this.filt('bandpass', f * (0.9 + Math.random() * 0.2), q), g = this.gain(); n.connect(bp); bp.connect(g); g.connect(dest); this.env(g, t + delay, 0.003, a, d); this.play(n, t + delay, d + 0.05); };
    if (surf === 'snow') { // crunch: a cluster of tiny grains
      thump(500, 0.12, 0.5); for (let k = 0; k < 7; k++) band(1800 + Math.random() * 2500, 1.5, 0.025, 0.5, 0.01 + k * 0.018 + Math.random() * 0.01);
    } else if (surf === 'plates') { // steel deck: hollow ring
      thump(220, 0.1, 1.1); band(780, 9, 0.16, 0.7); band(1640, 12, 0.12, 0.35); band(3200, 2, 0.03, 0.3);
    } else if (surf === 'concrete') { thump(260, 0.09, 1); band(1300, 0.9, 0.05, 0.7); band(4200, 1.5, 0.02, 0.25, 0.01); }
    else { thump(240, 0.08, 0.9); band(2300, 1.2, 0.04, 0.8); band(5200, 2, 0.015, 0.3); } // vinyl tiles
  }
  // a heavy, uneven step for the creature
  mstep(pos, run, occl) {
    const t = this.now, d = this.out(pos, { occl, vol: run ? 0.9 : 0.55, ref: 2.5, verb: 0.4 });
    const n = this.noise(), lp = this.filt('lowpass', 170), g = this.gain(); n.connect(lp); lp.connect(g); g.connect(d); this.env(g, t, 0.006, 1.4, 0.16); this.play(n, t, 0.25);
    const c = this.noise(), bp = this.filt('bandpass', 2600, 3), cg = this.gain(); c.connect(bp); bp.connect(cg); cg.connect(d); this.env(cg, t + 0.03, 0.002, 0.35, 0.03); this.play(c, t + 0.03, 0.06); // claw click
    if (Math.random() < 0.35) { const c2 = this.noise(), b2 = this.filt('bandpass', 3400, 4), g2 = this.gain(); c2.connect(b2); b2.connect(g2); g2.connect(d); this.env(g2, t + 0.08, 0.002, 0.25, 0.025); this.play(c2, t + 0.08, 0.05); }
  }
  creak(pos) {
    const t = this.now, d = this.out(pos, { vol: 0.25 + Math.random() * 0.2, verb: 0.8, occl: true }), dur = 1.2 + Math.random() * 1.6;
    const o = this.osc('sawtooth', 70 + Math.random() * 60), bp = this.filt('bandpass', 380 + Math.random() * 300, 9), g = this.gain();
    o.frequency.setValueAtTime(o.frequency.value, t); o.frequency.linearRampToValueAtTime(o.frequency.value * (0.7 + Math.random() * 0.6), t + dur);
    const tr = this.osc('sine', 9 + Math.random() * 14), tg = this.gain(25); tr.connect(tg); tg.connect(o.frequency);
    o.connect(bp); bp.connect(g); g.connect(d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0, t + dur);
    o.start(t); tr.start(t); o.stop(t + dur + 0.1); tr.stop(t + dur + 0.1);
  }
  // monster vocal: layered detuned saws through moving formants
  vocal(pos, o) {
    const t = this.now + (o.delay || 0), dur = o.dur, d = this.out(pos, { occl: o.occl, vol: o.vol, ref: o.ref || 3, roll: o.roll || 0.9, verb: 0.6 });
    const g = this.gain(); g.connect(d);
    const f1 = this.filt('bandpass', o.form[0], 4), f2 = this.filt('bandpass', o.form[1], 6), mix = this.gain(1); f1.connect(mix); f2.connect(mix);
    const ws = this.ctx.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 3); } ws.curve = cv; mix.connect(ws); ws.connect(g);
    f1.frequency.setValueAtTime(o.form[0], t); f1.frequency.linearRampToValueAtTime(o.form[0] * (o.formEnd || 1.3), t + dur);
    const srcs = [];
    for (const k of [1, 1.012, 0.987, 2.003]) {
      const s = this.osc('sawtooth', o.f0 * k); s.frequency.setValueAtTime(o.f0 * k, t); s.frequency.exponentialRampToValueAtTime(o.f1 * k, t + dur);
      const jit = this.osc('sine', 23 + Math.random() * 20), jg = this.gain(o.f0 * 0.06); jit.connect(jg); jg.connect(s.frequency);
      s.connect(f1); s.connect(f2); srcs.push(s, jit);
    }
    const n = this.noise(), nb = this.filt('bandpass', o.form[1] * 1.4, 1), ng = this.gain(o.breath || 0.5); n.connect(nb); nb.connect(ng); ng.connect(f1); ng.connect(g);
    for (const s of srcs) { s.start(t); s.stop(t + dur + 0.1); } this.play(n, t, dur + 0.1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.peak || 0.5, t + (o.att || 0.08)); g.gain.setValueAtTime(o.peak || 0.5, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  metal(pos, o = {}) { // struck sheet metal / duct
    const t = this.now + (o.delay || 0), d = this.out(pos, { occl: o.occl, vol: o.vol || 0.5, verb: 0.6 }), base = o.f || 230;
    for (const r of [1, 1.47, 2.09, 2.76, 3.91]) { const s = this.osc('sine', base * r * (0.97 + Math.random() * 0.06)), g = this.gain(); s.connect(g); g.connect(d); this.env(g, t, 0.002, 0.25 / r, (o.dec || 0.6) / Math.sqrt(r)); s.start(t); s.stop(t + 1.5); }
    const n = this.noise(), bp = this.filt('bandpass', 1800, 0.8), g = this.gain(); n.connect(bp); bp.connect(g); g.connect(d); this.env(g, t, 0.001, 0.8, 0.05); this.play(n, t, 0.1);
  }
  thud(pos, o = {}) {
    const t = this.now + (o.delay || 0), d = this.out(pos, { occl: o.occl, vol: o.vol || 0.8, verb: 0.5 });
    const n = this.noise(), lp = this.filt('lowpass', o.f || 300), g = this.gain(); n.connect(lp); lp.connect(g); g.connect(d); this.env(g, t, 0.003, 1.3, o.dec || 0.25); this.play(n, t, 0.6);
    const s = this.osc('sine', 75), sg = this.gain(); s.frequency.exponentialRampToValueAtTime(40, t + 0.2); s.connect(sg); sg.connect(d); this.env(sg, t, 0.003, 0.9, 0.25); s.start(t); s.stop(t + 0.4);
  }
  hiss(pos, o = {}) { const t = this.now, d = this.out(pos, { occl: o.occl, vol: o.vol || 0.5 }), n = this.noise(), hp = this.filt('highpass', 2600), g = this.gain(); n.connect(hp); hp.connect(g); g.connect(d); this.env(g, t, 0.05, 0.8, 0.7, 0.25); this.play(n, t, 1.1); }
  creakDoor(pos, o = {}) {
    const t = this.now, dur = o.dur || 0.7, d = this.out(pos, { occl: o.occl, vol: o.vol || 0.35 });
    const s = this.osc('sawtooth', 95), bp = this.filt('bandpass', 900, 7), g = this.gain(); s.connect(bp); bp.connect(g); g.connect(d);
    s.frequency.setValueAtTime(80 + Math.random() * 40, t); s.frequency.linearRampToValueAtTime(140 + Math.random() * 60, t + dur * 0.6); s.frequency.linearRampToValueAtTime(90, t + dur);
    const tr = this.osc('square', 26 + Math.random() * 10), tg = this.gain(30); tr.connect(tg); tg.connect(s.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.08); g.gain.linearRampToValueAtTime(0, t + dur);
    s.start(t); tr.start(t); s.stop(t + dur + 0.05); tr.stop(t + dur + 0.05);
  }
  rattle(pos, o = {}) { // roll-up door / shutter
    const t = this.now, dur = 1.6, d = this.out(pos, { occl: o.occl, vol: 0.6 }); const n = this.noise(), bp = this.filt('bandpass', 700, 1.5), g = this.gain(); n.connect(bp); bp.connect(g); g.connect(d);
    const am = this.osc('square', 22), ag = this.gain(0.4); am.connect(ag); ag.connect(g.gain); g.gain.setValueAtTime(0.4, t); g.gain.linearRampToValueAtTime(0, t + dur); am.start(t); am.stop(t + dur); this.play(n, t, dur);
    this.thud(pos, { delay: dur - 0.1, vol: 0.6, occl: o.occl });
  }
  click(v = 0.3, f = 3000) { const t = this.now, d = this.out(null, { vol: v }), n = this.noise(), bp = this.filt('bandpass', f, 3), g = this.gain(); n.connect(bp); bp.connect(g); g.connect(d); this.env(g, t, 0.001, 1, 0.03); this.play(n, t, 0.06); }
  rustle() { const t = this.now, d = this.out(null, { vol: 0.25 }); for (let k = 0; k < 4; k++) { const n = this.noise(), bp = this.filt('bandpass', 3000 + Math.random() * 2000, 0.8), g = this.gain(); n.connect(bp); bp.connect(g); g.connect(d); this.env(g, t + k * 0.07, 0.02, 0.6, 0.08); this.play(n, t + k * 0.07, 0.15); } }
  breath(n = 4, v = 0.25) { const t = this.now; for (let k = 0; k < n; k++) { const d = this.out(null, { vol: v * (1 - k / n * 0.5) }), s = this.noise(), bp = this.filt('bandpass', k % 2 ? 700 : 1100, 1.2), g = this.gain(); s.connect(bp); bp.connect(g); g.connect(d); const tt = t + k * 0.55; g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.7, tt + 0.15); g.gain.linearRampToValueAtTime(0, tt + 0.45); this.play(s, tt, 0.5); } }
  sting(o = {}) { // dissonant orchestral-ish cluster swell
    const t = this.now, dur = o.dur || 2.4, d = this.out(null, { vol: o.vol || 0.35, verb: 0.9 }), g = this.gain(); g.connect(d);
    const base = o.f || 220; for (const r of [1, 1.06, 1.414, 1.5, 2.12, 2.83]) { const s = this.osc('sawtooth', base * r), lp = this.filt('lowpass', 1800, 1), sg = this.gain(0.12); s.connect(lp); lp.connect(sg); sg.connect(g); const v = this.osc('sine', 5 + Math.random() * 2), vg = this.gain(base * r * 0.008); v.connect(vg); vg.connect(s.frequency); s.start(t); v.start(t); s.stop(t + dur + 0.1); v.stop(t + dur + 0.1); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + (o.att || 0.03)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  whisper(pos) { const t = this.now, d = this.out(pos, { vol: 0.5, occl: true, verb: 0.9 }); for (let k = 0; k < 9; k++) { const n = this.noise(), b1 = this.filt('bandpass', 900 + Math.random() * 1600, 6), g = this.gain(); n.connect(b1); b1.connect(g); g.connect(d); const tt = t + k * 0.22 + Math.random() * 0.1; g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.9, tt + 0.07); g.gain.linearRampToValueAtTime(0, tt + 0.2 + Math.random() * 0.15); this.play(n, tt, 0.45); } }
  buzz(dur = 1.2, v = 0.15) { const t = this.now, d = this.out(null, { vol: v }), s = this.osc('sawtooth', 120), bp = this.filt('bandpass', 2400, 2), g = this.gain(); s.connect(bp); bp.connect(g); g.connect(d); for (let k = 0; k < 10; k++) g.gain.setValueAtTime(Math.random() < 0.5 ? 0 : 0.6, t + k * dur / 10); g.gain.setValueAtTime(0, t + dur); s.start(t); s.stop(t + dur + 0.05); }
  sweep(f0, f1, dur, type = 'sine', v = 0.3, pos) { const t = this.now, d = this.out(pos, { vol: v }), s = this.osc(type, f0), g = this.gain(); s.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(g); g.connect(d); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.start(t); s.stop(t + dur + 0.05); }
  staticBurst(dur = 3, v = 0.18) { const t = this.now, d = this.out(null, { vol: v }), n = this.noise(), bp = this.filt('bandpass', 1900, 0.7), g = this.gain(); n.connect(bp); bp.connect(g); g.connect(d); g.gain.setValueAtTime(0.8, t); g.gain.linearRampToValueAtTime(0.3, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur); this.play(n, t, dur); }
  pour(pos) { const t = this.now, d = this.out(pos, { vol: 0.4 }); for (let k = 0; k < 14; k++) { const n = this.noise(), bp = this.filt('bandpass', 300 + Math.random() * 500, 8), g = this.gain(); n.connect(bp); bp.connect(g); g.connect(d); this.env(g, t + k * 0.12, 0.02, 0.9, 0.1); this.play(n, t + k * 0.12, 0.15); } }
  genStart(pos) { const t = this.now, d = this.out(pos, { vol: 0.9, ref: 5 }); for (const [dt, f] of [[0, 20], [0.7, 26], [1.4, 34]]) { const s = this.osc('sawtooth', f), lp = this.filt('lowpass', 200), g = this.gain(); s.frequency.linearRampToValueAtTime(f * 1.4, t + dt + 0.5); s.connect(lp); lp.connect(g); g.connect(d); this.env(g, t + dt, 0.05, 0.8, 0.5, 0.1); s.start(t + dt); s.stop(t + dt + 0.8); } this.thud(pos, { delay: 1.5, vol: 0.7 }); }

  // ---------------------------------------------------------------- sim sound events
  event(e, ctx) {
    if (!this.ctx) return; const pos = e.x !== undefined ? [e.x, ctx.floor(e.x, e.z) + 1.2, e.z] : null, occl = pos ? !ctx.los(e.x, e.z) : false;
    switch (e.name) {
      case 'click': this.click(0.25, 2600); break;
      case 'battery': this.click(0.3, 1800); setTimeout(() => this.click(0.35, 3400), 180); break;
      case 'pickup': this.click(0.2, 1200); this.rustle(); break;
      case 'paper': this.rustle(); break;
      case 'locked': this.metal(pos, { f: 520, vol: 0.25, dec: 0.15, occl }); this.click(0.3, 1500); break;
      case 'doorOpen': if (e.big) this.rattle(pos, { occl }); else { this.click(0.2, 1600); this.creakDoor(pos, { occl }); } break;
      case 'doorClose': if (e.big) this.rattle(pos, { occl }); else this.thud(pos, { vol: 0.55, occl, f: 380, dec: 0.18 }); break;
      case 'slam': this.thud(pos, { vol: 1.3, occl, f: 600, dec: 0.4 }); this.metal(pos, { f: 180, vol: 0.4, occl }); break;
      case 'fuse': this.thud(pos, { vol: 0.3, f: 900, dec: 0.08 }); this.buzz(0.4, 0.08); break;
      case 'pour': this.pour(pos); break;
      case 'genStart': this.genStart(pos); break;
      case 'radio': this.staticBurst(4, 0.2); break;
      case 'alarm': break; // looped by update()
      case 'powerDown': this.sweep(240, 30, 2.2, 'sawtooth', 0.25); this.thud(null, { vol: 0.6 }); break;
      case 'locker': this.metal(pos, { f: 340, vol: 0.3, dec: 0.35, occl }); this.creakDoor(pos, { dur: 0.4, vol: 0.2, occl }); break;
      case 'pant': this.breath(6, 0.3); break;
      case 'roar': this.vocal(pos, { occl: occl || e.far, vol: e.far ? 0.8 : 1, dur: 2.1, f0: 95, f1: 62, form: [650, 1500], formEnd: 0.7, peak: 0.6, ref: e.far ? 8 : 3, roll: e.far ? 0.5 : 0.9 }); break;
      case 'shriek': this.vocal(pos, { occl, vol: 0.9, dur: 1.2, f0: 420, f1: 780, form: [1800, 3100], formEnd: 1.3, peak: 0.45, att: 0.03 }); break;
      case 'lunge': this.vocal(pos, { occl, vol: 1, dur: 0.5, f0: 140, f1: 90, form: [900, 2200], peak: 0.6, att: 0.02, breath: 1 }); break;
      case 'hiss': this.hiss(pos, { occl }); this.vocal(pos, { occl, vol: 0.4, dur: 0.9, f0: 60, f1: 55, form: [500, 1200], breath: 1.5, peak: 0.3 }); break;
      case 'bang': this.thud(pos, { vol: 1.2, occl, f: 450, dec: 0.3 }); this.metal(pos, { f: 150 + Math.random() * 40, vol: 0.5, occl }); break;
      case 'doorBreak': this.thud(pos, { vol: 1.6, occl, f: 900, dec: 0.6 }); this.metal(pos, { f: 120, vol: 0.9, occl, dec: 1.2 }); this.metal(pos, { f: 310, vol: 0.5, occl, delay: 0.12 }); break;
      case 'ventIn': case 'ventOut': this.metal(pos, { f: 280, vol: 0.55, occl, dec: 0.5 }); this.thud(pos, { vol: 0.5, occl, f: 250 }); break;
      case 'ventClank': this.metal(pos, { f: 200 + Math.random() * 160, vol: 0.4, occl: true, dec: 0.9 }); break;
    }
  }
  scare(kind, pos) {
    if (!this.ctx) return;
    switch (kind) {
      case 'flicker': this.buzz(1.4, 0.16); break;
      case 'steps': for (let k = 0; k < 4; k++) setTimeout(() => this.step('concrete', false, false, pos, { vol: 1.4 }), k * 520); break;
      case 'knock': for (const [k, dt] of [[0, 0], [1, 380], [2, 760], [3, 1700]]) setTimeout(() => this.thud(pos, { vol: 0.8, f: 700, dec: 0.12, occl: true }), dt + k * 0); break;
      case 'whisper': this.whisper(pos); break;
      case 'frost': this.sweep(4200, 1800, 1.4, 'triangle', 0.05); for (let k = 0; k < 8; k++) setTimeout(() => this.click(0.15, 2500 + Math.random() * 3000), k * 90 + Math.random() * 60); break;
      case 'stinger': this.sting({ f: 196, dur: 2.6, vol: 0.4 }); break;
      case 'jump': this.sting({ f: 233, dur: 1.6, vol: 0.7, att: 0.01 }); break;
      case 'spotted': this.sting({ f: 146, dur: 1.8, vol: 0.38, att: 0.02 }); break;
      case 'wake': this.sting({ f: 110, dur: 4, vol: 0.25, att: 1.2 }); break;
    }
  }
  hit() { this.thud(null, { vol: 1.4, f: 500, dec: 0.3 }); this.sting({ f: 277, dur: 1.2, vol: 0.5, att: 0.01 }); setTimeout(() => this.breath(5, 0.35), 500); }
}
