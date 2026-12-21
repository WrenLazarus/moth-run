'use strict';
// Tidewick - WebAudio chiptune: pulse/triangle/noise voices, sfx, looping music sequencer (based on Wanderkin's engine).
const Sound = (() => {
  let ac = null, master, musicG, sfxG, noiseBuf, waves = {};
  const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  function freq(n) {
    if (typeof n === 'number') return n;
    const m = /^([A-G][#b]?)(-?\d)$/.exec(n);
    if (!m) return 0;
    const midi = NOTE[m[1]] + (+m[2] + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function pulse(duty) {
    const n = 32, re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) { re[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * duty); im[i] = 0; }
    return ac.createPeriodicWave(re, im);
  }
  const masterVol = () => (Opts.vol / 10) * 0.6;
  function init() {
    if (ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (_) { ac = null; return; }
    master = ac.createGain(); master.gain.value = masterVol(); master.connect(ac.destination);
    musicG = ac.createGain(); musicG.gain.value = Opts.music ? 0.5 : 0; musicG.connect(master);
    sfxG = ac.createGain(); sfxG.gain.value = 0.7; sfxG.connect(master);
    waves.p12 = pulse(0.125); waves.p25 = pulse(0.25); waves.p50 = pulse(0.5);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function unlock() {
    init();
    if (ac && ac.state === 'suspended') ac.resume();
  }
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('touchend', unlock); // iOS Safari only resumes audio from touchend / click
  window.addEventListener('click', unlock);
  function now() { return ac ? ac.currentTime : performance.now() / 1000; }

  function tone(wave, f, t, dur, vol, dest, o = {}) {
    if (!ac) return;
    f = freq(f); if (!f && wave !== 'noise') return;
    const g = ac.createGain();
    const a = o.attack ?? 0.005, rel = o.release ?? 0.06;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (o.decay) g.gain.setTargetAtTime(vol * (o.sustain ?? 0.5), t + a, o.decay);
    g.gain.setValueAtTime(o.decay ? vol * (o.sustain ?? 0.5) : vol, Math.max(t + a, t + dur - 0.001));
    g.gain.linearRampToValueAtTime(0, t + dur + rel);
    g.connect(dest || sfxG);
    let src;
    if (wave === 'noise') {
      src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const fl = ac.createBiquadFilter(); fl.type = o.ftype || 'highpass'; fl.frequency.value = o.fq || 3000;
      src.connect(fl); fl.connect(g);
    } else {
      src = ac.createOscillator();
      if (wave === 'tri') src.type = 'triangle'; else if (wave === 'sine') src.type = 'sine';
      else src.setPeriodicWave(waves[wave] || waves.p50);
      src.frequency.setValueAtTime(f, t);
      if (o.slide) src.frequency.exponentialRampToValueAtTime(freq(o.slide), t + (o.slideT || dur));
      if (o.vib) {
        const l = ac.createOscillator(), lg = ac.createGain();
        l.frequency.value = o.vibRate || 6; lg.gain.value = f * o.vib;
        l.connect(lg); lg.connect(src.frequency); l.start(t + (o.vibDelay || 0.08)); l.stop(t + dur + rel + 0.05);
      }
      src.connect(g);
    }
    src.start(t); src.stop(t + dur + rel + 0.05);
  }

  // ---------- sfx ----------
  const S = {
    blip() { tone('p50', 'A5', now(), 0.012, 0.04, null, { release: 0.01 }); },
    select() { const t = now(); tone('p25', 'E6', t, 0.035, 0.11); tone('p25', 'B6', t + 0.045, 0.05, 0.09); },
    move() { tone('p25', 'C6', now(), 0.022, 0.07, null, { release: 0.02 }); },
    back() { const t = now(); tone('p25', 'B5', t, 0.04, 0.09); tone('p25', 'E5', t + 0.05, 0.05, 0.07); },
    bump() { tone('tri', 'C3', now(), 0.06, 0.25, null, { slide: 'G2' }); },
    door() { const t = now(); tone('noise', 0, t, 0.06, 0.12, null, { ftype: 'lowpass', fq: 900 }); tone('tri', 'E3', t, 0.08, 0.2, null, { slide: 'C3' }); tone('tri', 'G3', t + 0.1, 0.08, 0.15, null, { slide: 'E3' }); },
    step() { tone('noise', 0, now(), 0.014, 0.025, null, { ftype: 'lowpass', fq: 1400, release: 0.02 }); },
    stepSnow() { tone('noise', 0, now(), 0.03, 0.04, null, { ftype: 'bandpass', fq: 2500, release: 0.03 }); },
    rustle() { const t = now(); for (let i = 0; i < 3; i++) tone('noise', 0, t + i * 0.04, 0.025, 0.06, null, { fq: 4000 + i * 700 }); },
    jump() { tone('p25', 'C5', now(), 0.12, 0.09, null, { slide: 'C6', slideT: 0.12 }); },
    land() { tone('noise', 0, now(), 0.06, 0.1, null, { ftype: 'lowpass', fq: 500 }); },
    push() { const t = now(); tone('noise', 0, t, 0.18, 0.08, null, { ftype: 'lowpass', fq: 300 }); tone('tri', 'A2', t, 0.15, 0.2, null, { slide: 'E2' }); },
    thud() { const t = now(); tone('tri', 'E2', t, 0.2, 0.35, null, { slide: 'A1' }); tone('noise', 0, t, 0.2, 0.15, null, { ftype: 'lowpass', fq: 400 }); },
    slide() { tone('noise', 0, now(), 0.12, 0.05, null, { ftype: 'bandpass', fq: 5000 }); },
    item() { const t = now(); ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => tone('p25', n, t + i * 0.07, 0.06, 0.12)); },
    bigItem() { const t = now(); [['G5', 0], ['G5', .12], ['G5', .24], ['C6', .36]].forEach(([n, d], i) => tone('p25', n, t + d, i === 3 ? 0.5 : 0.08, 0.12, null, { vib: i === 3 ? 0.012 : 0 })); [['C4', 0], ['E4', .36]].forEach(([n, d]) => tone('tri', n, t + d, 0.4, 0.25)); },
    quest() {
      const t = now();
      [['C5', 0], ['E5', .1], ['G5', .2], ['C6', .3], ['B5', .45], ['C6', .55], ['E6', .7]].forEach(([n, d], i) => tone('p25', n, t + d, i === 6 ? 0.6 : 0.09, 0.12, null, { vib: i === 6 ? 0.012 : 0 }));
      [['C3', 0], ['G3', .3], ['C4', .7]].forEach(([n, d]) => tone('tri', n, t + d, 0.3, 0.3));
    },
    level() {
      const t = now();
      ['C5', 'D5', 'E5', 'G5', 'E5', 'G5', 'C6'].forEach((n, i) => tone('p50', n, t + i * 0.08, i === 6 ? 0.5 : 0.07, 0.09, null, { vib: i === 6 ? 0.015 : 0 }));
      ['C4', 'G4', 'C5'].forEach((n, i) => tone('tri', n, t + i * 0.2, 0.25, 0.25));
    },
    sad() { const t = now(); tone('p50', 'E5', t, 0.15, 0.08, null, { slide: 'D5' }); tone('p50', 'C5', t + 0.2, 0.3, 0.08, null, { slide: 'A4' }); },
    good() { const t = now(); tone('p12', 'E6', t, 0.03, 0.06); tone('p12', 'A6', t + 0.04, 0.05, 0.05); },
    coin() { const t = now(); tone('p25', 'B5', t, 0.05, 0.09); tone('p25', 'E6', t + 0.05, 0.12, 0.09); },
    miss() { tone('noise', 0, now(), 0.06, 0.07, null, { ftype: 'lowpass', fq: 600 }); },
    hurt() { const t = now(); tone('p50', 'A3', t, 0.12, 0.12, null, { slide: 'D3' }); tone('noise', 0, t, 0.1, 0.1, null, { ftype: 'lowpass', fq: 1000 }); },
    splash() { const t = now(); tone('noise', 0, t, 0.2, 0.1, null, { ftype: 'bandpass', fq: 1200 }); tone('sine', 'A5', t, 0.1, 0.08, null, { slide: 'A6' }); },
    plop() { tone('sine', 'C6', now(), 0.06, 0.12, null, { slide: 'C5' }); },
    bite() { const t = now(); tone('p25', 'A5', t, 0.05, 0.12); tone('p25', 'A6', t + 0.06, 0.08, 0.12); },
    reel() { tone('p12', 900 + Math.random() * 200, now(), 0.012, 0.03, null, { release: 0.01 }); },
    chime() { const t = now(); tone('sine', 'E6', t, 0.6, 0.12, null, { decay: 0.2, sustain: 0.2 }); tone('sine', 'B6', t + 0.08, 0.6, 0.08, null, { decay: 0.2, sustain: 0.2 }); },
    crystal() { const t = now(); ['E6', 'G#6', 'B6', 'E7'].forEach((n, i) => tone('sine', n, t + i * 0.06, 0.4, 0.07, null, { decay: 0.15, sustain: 0.2 })); },
    hum() { tone('sine', 'E4', now(), 0.3, 0.06, null, { vib: 0.02, vibRate: 9 }); },
    save() { const t = now(); tone('p25', 'G5', t, 0.06, 0.1); tone('p25', 'D6', t + 0.08, 0.12, 0.1); },
    open() { const t = now(); ['G4', 'B4', 'D5', 'G5'].forEach((n, i) => tone('tri', n, t + i * 0.09, 0.3, 0.25)); tone('noise', 0, t, 0.4, 0.04, null, { ftype: 'lowpass', fq: 500 }); },
    squeak() { tone('p12', 'A6', now(), 0.05, 0.05, null, { slide: 'E7' }); },
    ribbit() { const t = now(); tone('p50', 'D3', t, 0.05, 0.1, null, { slide: 'G3' }); tone('p50', 'D3', t + 0.09, 0.05, 0.1, null, { slide: 'A3' }); },
    shoot() { tone('p25', 'C7', now(), 0.3, 0.05, null, { slide: 'C5' }); },
    puff() { tone('noise', 0, now(), 0.08, 0.02, null, { ftype: 'lowpass', fq: 1800 }); },
  };

  // ---------- music sequencer ----------
  let cur = null, curName = null, nextT = 0, stepI = 0, trackGain = null;
  function parse(str) { return str.replace(/\|/g, ' ').trim().split(/\s+/); }
  function prep(tr) {
    if (tr._p) return tr;
    tr._p = true;
    tr.ch.forEach(c => { c.tok = parse(c.n); });
    if (tr.drums) tr.dtok = parse(tr.drums);
    tr.len = Math.max(...tr.ch.map(c => c.tok.length), tr.dtok ? tr.dtok.length : 0);
    return tr;
  }
  function schedule() {
    if (!ac || !cur) return;
    const spb = 60 / cur.bpm / cur.step;
    if (nextT < ac.currentTime - 0.5) nextT = ac.currentTime + 0.05; // tab was asleep
    while (nextT < ac.currentTime + 0.15) {
      const i = stepI;
      cur.ch.forEach(c => {
        const tk = c.tok[i % c.tok.length];
        if (!tk || tk === '.' || tk === '-') return;
        let len = 1;
        while (c.tok[(i + len) % c.tok.length] === '.' && len < c.tok.length) len++;
        tone(c.w, tk, nextT, len * spb * (c.gate || 0.85), c.v, trackGain, c.o || {});
      });
      if (cur.dtok) {
        const d = cur.dtok[i % cur.dtok.length];
        if (d === 'k') tone('tri', 'C3', nextT, 0.06, 0.35, trackGain, { slide: 'C2', slideT: 0.06 });
        else if (d === 's') tone('noise', 0, nextT, 0.05, 0.09, trackGain, { fq: 1800 });
        else if (d === 'h') tone('noise', 0, nextT, 0.015, 0.04, trackGain, { fq: 7000 });
      }
      nextT += spb; stepI++;
    }
  }
  function play(name) {
    if (name === curName) return;
    curName = name;
    if (!ac) { cur = null; return; }
    if (trackGain) { const g = trackGain; g.gain.setTargetAtTime(0, ac.currentTime, 0.15); setTimeout(() => g.disconnect(), 1200); }
    cur = name && MUSIC[name] ? prep(MUSIC[name]) : null;
    if (!cur) { trackGain = null; return; }
    trackGain = ac.createGain(); trackGain.gain.value = 0; trackGain.connect(musicG);
    trackGain.gain.setTargetAtTime(1, ac.currentTime + 0.1, 0.2);
    nextT = ac.currentTime + 0.15; stepI = 0;
  }
  setInterval(() => {
    if (ac && curName && !cur && MUSIC[curName]) { const n = curName; curName = null; play(n); }
    schedule();
  }, 30);
  function applyOpts() {
    if (!ac) return;
    master.gain.setTargetAtTime(masterVol(), ac.currentTime, 0.05);
    musicG.gain.setTargetAtTime(Opts.music ? 0.5 : 0, ac.currentTime, 0.05);
  }
  // duck music for jingles
  function duck(sec) {
    if (!ac || !trackGain) return;
    const g = trackGain.gain; g.cancelScheduledValues(ac.currentTime);
    g.setTargetAtTime(0.15, ac.currentTime, 0.05); g.setTargetAtTime(1, ac.currentTime + sec, 0.3);
  }
  return {
    unlock, now, tone, freq, play, applyOpts, duck,
    get ac() { return ac; }, get sfxOut() { return sfxG; },
    sfx: new Proxy(S, { get: (o, k) => () => { if (ac && Opts.vol > 0) try { o[k](); } catch (_) {} } }),
    get current() { return curName; }
  };
})();

// ---------- music (all original) ----------
const MUSIC = {
  title: { bpm: 96, step: 2, ch: [
    { w: 'p25', v: 0.08, n: 'G4 . C5 . E5 . . . | D5 . C5 . G4 . . . | A4 . C5 . F5 . E5 . | D5 . . . . . . . | G4 . C5 . E5 . G5 . | A5 . G5 . E5 . C5 . | D5 . E5 . F5 . D5 . | C5 . . . . . . .', o: { vib: 0.01, vibDelay: 0.18 } },
    { w: 'tri', v: 0.22, n: 'C3 . G3 . C4 . G3 . | E3 . B3 . E4 . B3 . | F2 . C3 . F3 . C3 . | G2 . D3 . G3 . D3 . | C3 . G3 . C4 . G3 . | F2 . C3 . A3 . C3 . | G2 . D3 . G3 . B2 . | C3 . G3 . C4 . . .' },
    { w: 'p12', v: 0.028, n: 'E4 G4 C5 G4 E4 G4 C5 G4 | E4 G4 B4 G4 E4 G4 B4 G4 | F4 A4 C5 A4 F4 A4 C5 A4 | D4 G4 B4 G4 D4 G4 B4 G4 | E4 G4 C5 G4 E4 G4 C5 G4 | F4 A4 C5 A4 F4 A4 C5 A4 | D4 G4 B4 G4 F4 G4 B4 G4 | E4 G4 C5 G4 E4 G4 C5 E5' },
  ] },
  town: { bpm: 112, step: 2, drums: 'k - h - s - h h', ch: [
    { w: 'p25', v: 0.08, o: { vib: 0.006, vibDelay: 0.14 }, n: 'G4 . B4 . D5 . B4 C5 | D5 . . . G5 . . . | E5 . C5 . A4 . C5 . | D5 . . . - - - - | G4 . B4 . D5 . E5 F#5 | G5 . F#5 . E5 . D5 . | C5 . E5 . D5 . A4 . | G4 . . . - - - - | E5 . D5 . B4 . G4 . | A4 . B4 . C5 . . . | D5 . C5 . A4 . F#4 . | G4 . A4 . B4 . . . | E5 . D5 . B4 . G4 . | A4 . B4 . C5 . E5 . | D5 . . . C5 . A4 . | B4 . . . D5 . . .' },
    { w: 'tri', v: 0.22, n: 'G2 . D3 . G2 . D3 . | G2 . D3 . B2 . D3 . | C3 . G3 . A2 . E3 . | D3 . A3 . D3 . F#3 . | G2 . D3 . E3 . B2 . | C3 . G3 . E3 . G3 . | A2 . E3 . D3 . F#3 . | G2 . D3 . G2 . - . | C3 . G3 . E3 . G3 . | D3 . A3 . F#3 . A3 . | B2 . F#3 . D3 . F#3 . | E3 . B3 . G3 . B3 . | C3 . G3 . E3 . G3 . | D3 . A3 . F#3 . A3 . | G2 . D3 . E3 . C3 . | D3 . A3 . D3 . . .' },
    { w: 'p12', v: 0.026, n: '- B4 D5 - - B4 D5 - | - B4 D5 - - B4 D5 - | - C5 E5 - - C5 E5 - | - A4 D5 - - A4 F#5 - | - B4 D5 - - B4 E5 - | - C5 E5 - - C5 G5 - | - C5 E5 - - A4 D5 - | - B4 D5 - - - - - | - C5 E5 - - C5 G5 - | - A4 D5 - - A4 F#5 - | - B4 D5 - - B4 F#5 - | - B4 E5 - - B4 G5 - | - C5 E5 - - C5 G5 - | - A4 D5 - - A4 F#5 - | - B4 D5 - - C5 E5 - | - A4 D5 - - A4 F#5 -' },
  ] },
  townNight: { bpm: 76, step: 2, ch: [
    { w: 'tri', v: 0.2, n: 'B4 . . . D5 . . . | G5 . . . F#5 . D5 . | E5 . . . C5 . . . | D5 . . . . . . . | B4 . . . D5 . . . | E5 . . . G5 . F#5 . | E5 . . . D5 . A4 . | G4 . . . . . . .' },
    { w: 'tri', v: 0.17, n: 'G2 . . . D3 . . . | G2 . . . B2 . . . | C3 . . . A2 . . . | D3 . . . F#3 . . . | G2 . . . E3 . . . | C3 . . . E3 . . . | A2 . . . D3 . . . | G2 . . . D3 . . .' },
    { w: 'p12', v: 0.02, n: 'G4 B4 D5 B4 G4 B4 D5 B4 | G4 B4 D5 B4 G4 B4 D5 B4 | E4 G4 C5 G4 E4 G4 C5 G4 | F#4 A4 D5 A4 F#4 A4 D5 A4 | G4 B4 E5 B4 G4 B4 E5 B4 | E4 G4 C5 G4 E4 G4 C5 G4 | F#4 A4 D5 A4 F#4 A4 C5 A4 | G4 B4 D5 B4 G4 . . .' },
  ] },
  snow: { bpm: 150, step: 2, ch: [
    { w: 'p25', v: 0.075, o: { vib: 0.008, vibDelay: 0.12 }, n: 'A4 . . . D5 . | F5 . E5 . D5 . | C5 . . . A4 . | D5 . . . . . | Bb4 . . . D5 . | G5 . F5 . E5 . | F5 . E5 . C#5 . | D5 . . . . . | F5 . . . A5 . | G5 . F5 . E5 . | D5 . . . Bb4 . | C5 . . . . . | Bb4 . A4 . G4 . | A4 . D5 . E5 . | F5 . E5 . C#5 . | D5 . . . . .' },
    { w: 'tri', v: 0.21, n: 'D3 . A3 . A3 . | D3 . A3 . A3 . | F2 . C3 . C3 . | D3 . A3 . A3 . | Bb2 . F3 . F3 . | G2 . D3 . D3 . | A2 . E3 . E3 . | D3 . A3 . A3 . | D3 . A3 . A3 . | C3 . G3 . G3 . | Bb2 . F3 . F3 . | F2 . C3 . C3 . | G2 . D3 . D3 . | D3 . A3 . A3 . | A2 . E3 . C#3 . | D3 . A3 . D3 .' },
    { w: 'sine', v: 0.05, n: 'D6 . . . . . | . . A5 . . . | . . . . F6 . | . . . . . . | D6 . . . . . | . . G5 . . . | . . . . E6 . | . . . . . .' },
  ] },
  snowNight: { bpm: 108, step: 2, ch: [
    { w: 'tri', v: 0.19, n: 'A4 . . . D5 . | F5 . . . E5 . | C5 . . . A4 . | D5 . . . . . | Bb4 . . . D5 . | G5 . . . E5 . | F5 . E5 . C#5 . | D5 . . . . .' },
    { w: 'tri', v: 0.15, n: 'D3 . . . A3 . | D3 . . . A3 . | F2 . . . C3 . | D3 . . . A3 . | Bb2 . . . F3 . | G2 . . . D3 . | A2 . . . E3 . | D3 . . . A3 .' },
    { w: 'sine', v: 0.045, n: 'D6 . . . . . | . . . . A5 . | . . . . . . | F6 . . . . . | . . . . . . | . . E6 . . . | . . . . . . | . . . . . .' },
  ] },
  cave: { bpm: 66, step: 4, ch: [
    { w: 'p12', v: 0.03, n: 'A3 C4 E4 A4 C5 A4 E4 C4 A3 C4 E4 A4 C5 A4 E4 C4 | F3 A3 C4 F4 A4 F4 C4 A3 F3 A3 C4 F4 A4 F4 C4 A3 | G3 B3 D4 G4 B4 G4 D4 B3 G3 B3 D4 G4 B4 G4 D4 B3 | E3 G#3 B3 E4 G#4 E4 B3 G#3 E3 G#3 B3 E4 G#4 E4 B3 G#3' },
    { w: 'tri', v: 0.17, n: 'E5 . . . . . . . D5 . . . C5 . . . | A4 . . . . . . . C5 . . . . . . . | B4 . . . . . . . G4 . . . D5 . . . | E5 . . . . . . . . . . . . . . . | E5 . . . . . . . G5 . . . E5 . . . | F5 . . . . . . . E5 . . . C5 . . . | D5 . . . . . . . B4 . . . G4 . . . | G#4 . . . . . . . B4 . . . . . . .' },
    { w: 'tri', v: 0.2, n: 'A2 . . . . . . . . . . . . . . . | F2 . . . . . . . . . . . . . . . | G2 . . . . . . . . . . . . . . . | E2 . . . . . . . . . . . . . . .' },
    { w: 'sine', v: 0.035, n: '. . . . . . . . . . . . E6 . . . | . . . . . . . . . . . . . . . . | . . . . . . . . B6 . . . . . . . | . . . . . . . . . . . . . . . .' },
  ] },
  home: { bpm: 100, step: 2, ch: [
    { w: 'p25', v: 0.07, o: { vib: 0.008, vibDelay: 0.15 }, n: 'F4 . A4 . C5 . A4 . | Bb4 . D5 . . . C5 . | A4 . F4 . G4 . A4 . | G4 . . . - - - - | F4 . A4 . C5 . F5 . | E5 . D5 . C5 . Bb4 . | A4 . G4 . E4 . G4 . | F4 . . . - - - -' },
    { w: 'tri', v: 0.2, n: 'F2 . C3 . F2 . C3 . | Bb2 . F3 . Bb2 . F3 . | F2 . C3 . C3 . G2 . | C3 . G3 . C3 . E3 . | F2 . C3 . A2 . C3 . | C3 . G3 . G2 . D3 . | C3 . G3 . C3 . E3 . | F2 . C3 . F2 . - .' },
  ] },
  calm: { bpm: 84, step: 2, ch: [
    { w: 'p25', v: 0.065, o: { vib: 0.01, vibDelay: 0.2 }, n: 'D5 . . . B4 . . . | A4 . G4 . . . E4 . | G4 . . . A4 . B4 . | D5 . . . . . . . | E5 . . . D5 . B4 . | A4 . . . G4 . A4 . | B4 . A4 . G4 . E4 . | G4 . . . . . . .' },
    { w: 'tri', v: 0.2, n: 'G2 . D3 . G3 . D3 . | C3 . G3 . C4 . G3 . | E2 . B2 . E3 . B2 . | D3 . A3 . D4 . A3 . | C3 . G3 . C4 . G3 . | D3 . A3 . D4 . A3 . | E3 . B3 . C3 . G3 . | G2 . D3 . G3 . D3 .' },
  ] },
  arcade: { bpm: 150, step: 2, drums: 'k h s h k k s h', ch: [
    { w: 'p25', v: 0.075, n: 'C5 . E5 G5 . E5 C5 . | D5 . F5 A5 . F5 D5 . | E5 . G5 C6 . G5 E5 . | D5 E5 F5 G5 A5 G5 F5 D5 | C5 . E5 G5 . E5 C5 . | A4 . C5 F5 . C5 A4 . | B4 . D5 G5 . F5 D5 B4 | C5 . . . G4 . C5 .' },
    { w: 'tri', v: 0.22, n: 'C3 C3 G3 C3 C3 C3 G3 C3 | D3 D3 A3 D3 D3 D3 A3 D3 | E3 E3 B3 E3 C3 C3 G3 C3 | G2 G2 D3 G2 G2 G2 B2 G2 | C3 C3 G3 C3 C3 C3 G3 C3 | F2 F2 C3 F2 F2 F2 C3 F2 | G2 G2 D3 G2 G2 G2 D3 G2 | C3 C3 G3 C3 C3 . . .' },
  ] },
};
