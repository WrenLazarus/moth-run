// All sound is synthesised.
export class Sound {
  constructor() { this.muted = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : .8; this.lp.connect(this.master); this.master.connect(c.destination);
    const n = this.nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.sea = this.loop('lowpass', 420, .5, .05); this.lap = this.loop('bandpass', 900, 1.4, 0);
    const lfo = c.createOscillator(), g = c.createGain(); lfo.frequency.value = .09; g.gain.value = .025; lfo.connect(g); g.connect(this.sea.gain); lfo.start();
  }
  loop(type, f, q, v) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = v; s.connect(b); b.connect(g); g.connect(this.lp); s.start(); return g; }
  mute() { this.muted = !this.muted; if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : .8, this.ctx.currentTime, .03); return this.muted; }
  burst(type, f0, f1, q, vol, dur, att = .004) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0004, t + dur); s.connect(b); b.connect(g); g.connect(this.lp); s.start(t, Math.random() * 2); s.stop(t + dur + .02); }
  tone(f0, f1, vol, dur, type = 'sine', delay = 0) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(g); g.connect(this.lp); o.start(t); o.stop(t + dur + .02); }
  splash(a) { this.burst('bandpass', 1800, 500, .7, .12 + .5 * a, .25 + .7 * a); if (a > .3) this.burst('lowpass', 500, 90, .5, a * .9, .5); for (let i = 0; i < 2 + a * 7; i++) { const f = 350 + Math.random() * 900; this.tone(f, f * 1.9, .035, .07, 'sine', .03 + Math.random() * (.2 + a * .6)); } }
  drip() { const f = 500 + Math.random() * 700; this.tone(f, f * 2, .05, .07); this.burst('bandpass', 2200, 1200, 1, .05, .12); }
  door(open) { this.burst('bandpass', open ? 1500 : 900, 500, 3, .22, .07); this.burst('lowpass', 260, 140, 1, .12, .55, .2); }
  thud() { this.burst('lowpass', 240, 70, 1, .6, .16); this.burst('bandpass', 1300, 800, 4, .15, .05); }
  bell() { for (const [f, v] of [[2093, .13], [4215, .06], [6330, .03]]) this.tone(f, f * .998, v, 1.8); }
  bounce(v) { this.tone(210, 120, Math.min(.25, v * .07), .12); }
  step(kind) { if (kind === 'wade') { this.burst('bandpass', 1100, 420, .8, .13, .35, .05); return; } this.burst('lowpass', kind === 'grass' ? 1600 : 520, kind === 'grass' ? 700 : 130, .7, kind === 'grass' ? .05 : .13, .09); }
  update(poolDist, under) { if (!this.ctx) return; const t = this.ctx.currentTime; this.lap.gain.setTargetAtTime(.02 / (1 + poolDist * .5), t, .3); this.lp.frequency.setTargetAtTime(under ? 420 : 18000, t, .06); }
}
