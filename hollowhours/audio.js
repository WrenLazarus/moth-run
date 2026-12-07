// Procedural audio for Hollow Hours (WebAudio, no files).
export class Sound {
  constructor() { this.ok = false; this.vol = 0.8; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A();
    this.master = c.createGain(); this.master.gain.value = this.vol; const comp = c.createDynamicsCompressor(); this.master.connect(comp); comp.connect(c.destination);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nbuf = nb;
    // drone
    this.drone = c.createGain(); this.drone.gain.value = 0.0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; this.dlp = lp; lp.connect(this.drone); this.drone.connect(this.master);
    [55, 55.7, 82.4, 110.3].forEach((f, i) => { const o = c.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.18; o.connect(g); g.connect(lp); o.start(); if (i === 1) this.droneOsc = o; });
    // wind
    const w = c.createBufferSource(); w.buffer = nb; w.loop = true; const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 400; wf.Q.value = 0.6; this.wind = c.createGain(); this.wind.gain.value = 0.05; w.connect(wf); wf.connect(this.wind); this.wind.connect(this.master); w.start(); this.wf = wf;
    // generator hum
    this.hum = c.createGain(); this.hum.gain.value = 0; const ho = c.createOscillator(); ho.type = 'sawtooth'; ho.frequency.value = 49; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; ho.connect(hf); hf.connect(this.hum); this.hum.connect(this.master); ho.start();
    // chase tone (monster close)
    this.tense = c.createGain(); this.tense.gain.value = 0; const to = c.createOscillator(); to.type = 'sawtooth'; to.frequency.value = 311; const to2 = c.createOscillator(); to2.type = 'sawtooth'; to2.frequency.value = 329.6; const tf = c.createBiquadFilter(); tf.type = 'lowpass'; tf.frequency.value = 900; to.connect(tf); to2.connect(tf); tf.connect(this.tense); this.tense.connect(this.master); to.start(); to2.start();
    this.hb = 0; this.ok = true;
  }
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  noise(dur, f0, f1, gain, type = 'bandpass', q = 1, pan = 0) {
    if (!this.ok) return; const c = this.ctx, s = c.createBufferSource(); s.buffer = this.nbuf; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, c.currentTime); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), c.currentTime + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(gain, c.currentTime + Math.min(0.05, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    const p = c.createStereoPanner ? c.createStereoPanner() : null; if (p) { p.pan.value = pan; s.connect(f); f.connect(g); g.connect(p); p.connect(this.master); } else { s.connect(f); f.connect(g); g.connect(this.master); } s.start(c.currentTime, Math.random()); s.stop(c.currentTime + dur + 0.05);
  }
  tone(f0, f1, dur, gain, type = 'sine', pan = 0) {
    if (!this.ok) return; const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, c.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), c.currentTime + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(gain, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    const p = c.createStereoPanner ? c.createStereoPanner() : null; o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(this.master); } else g.connect(this.master); o.start(); o.stop(c.currentTime + dur + 0.05);
  }
  step(vol, heavy, pan = 0) { this.noise(heavy ? 0.22 : 0.14, heavy ? 260 : 600, heavy ? 90 : 220, vol * (heavy ? 1.2 : 0.7), 'lowpass', 0.8, pan); if (heavy) this.tone(70, 40, 0.18, vol * 0.8, 'sine', pan); }
  heart(v) { this.tone(62, 40, 0.14, 0.5 * v); setTimeout(() => this.tone(55, 38, 0.16, 0.38 * v), 160); }
  shriek() { this.tone(900, 180, 1.4, 0.35, 'sawtooth'); this.tone(1330, 260, 1.4, 0.2, 'square'); this.noise(1.4, 3000, 300, 0.5, 'bandpass', 3); }
  hit() { this.tone(110, 35, 0.5, 0.9, 'sine'); this.noise(0.4, 1500, 120, 0.8, 'lowpass'); }
  swing(pan = 0) { this.noise(0.25, 500, 1800, 0.3, 'bandpass', 2, pan); }
  fuse() { this.tone(660, 990, 0.2, 0.25, 'triangle'); setTimeout(() => this.tone(990, 1320, 0.25, 0.2, 'triangle'), 120); }
  bat() { this.tone(300, 600, 0.15, 0.25, 'square'); }
  click() { this.noise(0.04, 3000, 1500, 0.3, 'highpass'); }
  stunSnd() { this.tone(1500, 200, 0.9, 0.3, 'sawtooth'); this.noise(0.9, 4000, 400, 0.3, 'bandpass', 2); }
  siren() { for (let i = 0; i < 4; i++) setTimeout(() => this.tone(520, 820, 0.9, 0.22, 'sawtooth'), i * 950); }
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.6, 0.25, 'triangle'), i * 180)); }
  lose() { this.tone(180, 30, 2.5, 0.6, 'sawtooth'); this.noise(2.5, 800, 60, 0.6, 'lowpass'); }
  whisper(pan) { const f = 900 + Math.random() * 1800; this.noise(0.9 + Math.random(), f, f * (0.5 + Math.random()), 0.22, 'bandpass', 8, pan); }
  scare() { this.noise(0.6, 5000, 200, 0.7, 'bandpass', 1); this.tone(70, 70, 0.6, 0.7, 'sawtooth'); }
  update(dt, o) { // o: {danger 0..1, sanity 0..100, power, role}
    if (!this.ok) return; const t = this.ctx.currentTime;
    this.drone.gain.setTargetAtTime(0.18 + (1 - o.sanity / 100) * 0.12, t, 0.5); this.droneOsc.frequency.setTargetAtTime(55.7 - (1 - o.sanity / 100) * 3, t, 1);
    this.tense.gain.setTargetAtTime(Math.max(0, o.danger - 0.25) * 0.14, t, 0.3); this.hum.gain.setTargetAtTime(o.power ? 0.12 : 0.02, t, 0.5);
    this.wf.frequency.setTargetAtTime(300 + 200 * Math.sin(t * 0.3), t, 0.5);
    this.hb -= dt; const bpm = 55 + o.danger * 95 + (1 - o.sanity / 100) * 20;
    if (this.hb <= 0 && (o.danger > 0.15 || o.sanity < 50)) { this.heart(0.4 + o.danger * 0.8); this.hb = 60 / bpm; } else if (this.hb <= 0) this.hb = 0.4;
    this.wh = (this.wh || 0) - dt; if (o.sanity < 45 && this.wh <= 0) { this.whisper(Math.random() * 2 - 1); this.wh = 2 + Math.random() * (o.sanity / 8); }
  }
}
