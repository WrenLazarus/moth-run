'use strict';
// Wanderkin - WebAudio chiptune: pulse/triangle/noise voices, sfx, looping music sequencer.
const Sound = (() => {
  let ac = null, master, musicG, sfxG, noiseBuf, waves = {};
  let muted = Save.opt('muted') === '1';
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
  function init() {
    if (ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (_) { ac = null; return; }
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ac.destination);
    musicG = ac.createGain(); musicG.gain.value = 0.5; musicG.connect(master);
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
  function now() { return ac ? ac.currentTime : performance.now() / 1000; }
  function running() { return !!ac && ac.state === 'running'; }

  // one voice. wave: p12 p25 p50 tri sine noise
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
    blip() { tone('p50', 'A5', now(), 0.012, 0.05, null, { release: 0.01 }); },
    select() { const t = now(); tone('p25', 'E6', t, 0.04, 0.12); tone('p25', 'B6', t + 0.05, 0.05, 0.1); },
    move() { tone('p25', 'C6', now(), 0.025, 0.08, null, { release: 0.02 }); },
    back() { const t = now(); tone('p25', 'B5', t, 0.04, 0.1); tone('p25', 'E5', t + 0.05, 0.05, 0.08); },
    bump() { tone('tri', 'C3', now(), 0.06, 0.25, null, { slide: 'G2' }); },
    door() { const t = now(); tone('noise', 0, t, 0.05, 0.12, null, { ftype: 'lowpass', fq: 900 }); tone('tri', 'E3', t, 0.08, 0.2, null, { slide: 'C3' }); },
    step() { tone('noise', 0, now(), 0.015, 0.03, null, { ftype: 'lowpass', fq: 1500, release: 0.02 }); },
    rustle() { const t = now(); for (let i = 0; i < 4; i++) tone('noise', 0, t + i * 0.05, 0.03, 0.08, null, { fq: 4000 + i * 600 }); },
    item() { const t = now(); ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => tone('p25', n, t + i * 0.09, 0.08, 0.13)); tone('p25', 'G5', t + 0.4, 0.06, 0.1); tone('p25', 'C6', t + 0.48, 0.3, 0.13, null, { vib: 0.01 }); },
    friend() {
      const t = now();
      [['C5', 0], ['E5', .12], ['G5', .24], ['E5', .36], ['G5', .48], ['C6', .6]].forEach(([n, d]) => tone('p25', n, t + d, d === .6 ? 0.5 : 0.1, 0.13, null, { vib: d === .6 ? 0.012 : 0 }));
      [['C4', 0], ['G3', .24], ['C4', .48], ['E4', .6]].forEach(([n, d]) => tone('tri', n, t + d, 0.2, 0.3));
    },
    sad() { const t = now(); tone('p50', 'E5', t, 0.15, 0.08, null, { slide: 'D5' }); tone('p50', 'C5', t + 0.2, 0.3, 0.08, null, { slide: 'A4' }); },
    perfect() { const t = now(); tone('p12', 'E6', t, 0.03, 0.06); tone('p12', 'A6', t + 0.04, 0.05, 0.05); },
    miss() { tone('noise', 0, now(), 0.05, 0.06, null, { ftype: 'lowpass', fq: 600 }); },
    swirl() { const t = now(); for (let i = 0; i < 10; i++) tone('p25', 400 + i * 120, t + i * 0.035, 0.03, 0.08); },
    gate() { const t = now(); ['G3', 'C4', 'E4', 'G4', 'C5'].forEach((n, i) => tone('tri', n, t + i * 0.14, 0.4, 0.3)); tone('noise', 0, t, 0.6, 0.05, null, { ftype: 'lowpass', fq: 400 }); },
    chime() { const t = now(); tone('sine', 'E6', t, 0.6, 0.12, null, { decay: 0.2, sustain: 0.2 }); tone('sine', 'B6', t + 0.08, 0.6, 0.08, null, { decay: 0.2, sustain: 0.2 }); },
    save() { const t = now(); tone('p25', 'G5', t, 0.06, 0.1); tone('p25', 'D6', t + 0.08, 0.12, 0.1); },
    splash() { const t = now(); tone('noise', 0, t, 0.18, 0.1, null, { ftype: 'bandpass', fq: 1200 }); tone('sine', 'A5', t, 0.1, 0.1, null, { slide: 'A6' }); },
    squeak() { const t = now(); tone('p12', 'A6', t, 0.05, 0.06, null, { slide: 'E7' }); },
  };

  // ---------- music sequencer ----------
  // tracks: { bpm, step: subdivisions per beat, ch: [{w, v, n:'notes', o:{...}}], drums:'k.h.s.h.' }
  let cur = null, curName = null, nextT = 0, stepI = 0, timer = null, trackGain = null;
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
    while (nextT < ac.currentTime + 0.15) {
      const i = stepI % cur.len;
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
    cur = name ? prep(MUSIC[name]) : null;
    if (!cur) { trackGain = null; return; }
    trackGain = ac.createGain(); trackGain.gain.value = 0; trackGain.connect(musicG);
    trackGain.gain.setTargetAtTime(1, ac.currentTime + 0.1, 0.2);
    nextT = ac.currentTime + 0.15; stepI = 0;
  }
  function stopMusic() { play(null); }
  setInterval(() => {
    if (ac && curName && !cur && MUSIC[curName]) { const n = curName; curName = null; play(n); }
    schedule();
  }, 30);
  function setMuted(m) {
    muted = m; Save.opt('muted', m ? '1' : '0');
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ac.currentTime, 0.05);
  }
  return {
    unlock, now, running, tone, freq, play, stopMusic, setMuted,
    get muted() { return muted; }, get ac() { return ac; }, get sfxOut() { return sfxG; }, get musicOut() { return musicG; },
    sfx: new Proxy(S, { get: (o, k) => () => { if (ac && !muted) try { o[k](); } catch (_) {} } }),
    get current() { return curName; }
  };
})();

// ---------- music ----------
const MUSIC = {
  village: { bpm: 96, step: 2, drums: '- h - h - h - h', ch: [
    { w: 'p25', v: 0.09, n: 'A4 . C5 . F5 . E5 D5 | C5 . . . A4 . G4 . | F4 . G4 A4 Bb4 . A4 G4 | A4 . . . - - - - | A4 . C5 . F5 . G5 A5 | G5 . F5 . D5 . C5 . | Bb4 . A4 . G4 . E4 . | F4 . . . - - - -', o: { vib: 0.006, vibDelay: 0.15 } },
    { w: 'tri', v: 0.22, n: 'F2 . C3 . F2 . C3 . | F2 . C3 . F2 . C3 . | Bb2 . F3 . Bb2 . F3 . | C3 . G3 . C3 . E3 . | F2 . C3 . F2 . A2 . | Bb2 . F3 . Bb2 . D3 . | G2 . D3 . C3 . E3 . | F2 . C3 . F2 . - .' },
    { w: 'p12', v: 0.035, n: '- F4 A4 C5 - F4 A4 C5 | - F4 A4 C5 - F4 A4 C5 | - D4 F4 Bb4 - D4 F4 Bb4 | - E4 G4 C5 - E4 G4 C5 | - F4 A4 C5 - F4 A4 C5 | - D4 F4 Bb4 - D4 F4 Bb4 | - D4 G4 Bb4 - E4 G4 C5 | - F4 A4 C5 - - - -' },
  ] },
  meadow: { bpm: 120, step: 2, drums: 'k h h h s h h h', ch: [
    { w: 'p25', v: 0.085, n: 'D5 . B4 . G4 . B4 . | C5 . E5 . D5 . . . | B4 . G4 . A4 . B4 . | A4 . . . - - - - | D5 . B4 . G4 . B4 . | C5 . E5 . G5 . F#5 . | E5 . D5 . C5 . A4 . | G4 . . . - - - -' },
    { w: 'tri', v: 0.22, n: 'G2 . D3 . G2 . D3 . | C3 . G3 . C3 . G3 . | G2 . D3 . G2 . D3 . | D3 . A3 . D3 . F#3 . | G2 . D3 . G2 . D3 . | C3 . G3 . E3 . G3 . | C3 . G3 . D3 . F#3 . | G2 . D3 . G2 . - .' },
    { w: 'p12', v: 0.03, n: 'G4 B4 D5 B4 G4 B4 D5 B4 | E4 G4 C5 G4 E4 G4 C5 G4 | G4 B4 D5 B4 G4 B4 D5 B4 | F#4 A4 D5 A4 F#4 A4 D5 A4 | G4 B4 D5 B4 G4 B4 D5 B4 | E4 G4 C5 G4 E4 G4 C5 G4 | E4 G4 C5 G4 F#4 A4 D5 A4 | G4 B4 D5 B4 G4 - - -' },
  ] },
  forest: { bpm: 76, step: 2, drums: 'k - - - - - h -', ch: [
    { w: 'tri', v: 0.2, n: 'E5 . . . A4 . C5 . | B4 . . . G4 . . . | A4 . . . E4 . G4 . | F4 . . . E4 . . . | E5 . . . A4 . C5 . | D5 . . . B4 . . . | C5 . B4 . A4 . G#4 . | A4 . . . - - - -' },
    { w: 'p12', v: 0.03, n: '- - E5 . . . A4 . | C5 . . . B4 . G4 . | . . A4 . . . E4 . | G4 . F4 . . . E4 . | - - E5 . . . A4 . | C5 . D5 . . . B4 . | . . C5 . B4 . A4 . | G#4 . A4 . - - - -' },
    { w: 'tri', v: 0.2, n: 'A2 . . . E3 . . . | G2 . . . D3 . . . | F2 . . . C3 . . . | E2 . . . B2 . . . | A2 . . . E3 . . . | G2 . . . D3 . . . | F2 . . . E2 . . . | A2 . . . E2 . . .' },
  ] },
  shore: { bpm: 100, step: 2, drums: 'k - h k s - h -', ch: [
    { w: 'p25', v: 0.085, n: 'F#5 . E5 . D5 . A4 . | B4 . D5 . . . A4 . | G4 . A4 . B4 . D5 . | E5 . . . - - - - | F#5 . E5 . D5 . A4 . | B4 . D5 . . . F#5 . | E5 . D5 . C#5 . E5 . | D5 . . . - - - -', o: { vib: 0.008, vibDelay: 0.12 } },
    { w: 'tri', v: 0.22, n: 'D3 . A3 . D3 . A3 . | B2 . F#3 . B2 . F#3 . | G2 . D3 . G2 . D3 . | A2 . E3 . A2 . C#3 . | D3 . A3 . D3 . A3 . | B2 . F#3 . B2 . F#3 . | G2 . D3 . A2 . E3 . | D3 . A3 . D3 . - .' },
  ] },
  hill: { bpm: 84, step: 2, drums: 'k - - h - - h -', ch: [
    { w: 'p25', v: 0.08, n: 'C5 . . . A4 . F4 . | G4 . . . A4 . C5 . | D5 . . . C5 . A4 . | G4 . . . - . . . | C5 . . . A4 . F4 . | G4 . . . A4 . Bb4 . | A4 . . . G4 . E4 . | F4 . . . - . . .', o: { vib: 0.01, vibDelay: 0.2 } },
    { w: 'tri', v: 0.22, n: 'F2 . . . C3 . . . | C3 . . . E3 . . . | Bb2 . . . F3 . . . | C3 . . . G2 . . . | F2 . . . A2 . . . | Bb2 . . . G2 . . . | C3 . . . C3 . . . | F2 . . . C3 . . .' },
    { w: 'p12', v: 0.03, n: 'F4 A4 C5 A4 F4 A4 C5 A4 | E4 G4 C5 G4 E4 G4 C5 G4 | D4 F4 Bb4 F4 D4 F4 Bb4 F4 | E4 G4 C5 G4 E4 G4 Bb4 G4 | F4 A4 C5 A4 F4 A4 C5 A4 | D4 F4 Bb4 F4 D4 G4 Bb4 G4 | E4 G4 C5 G4 E4 G4 Bb4 G4 | F4 A4 C5 A4 F4 - - -' },
  ] },
  title: { bpm: 80, step: 2, ch: [
    { w: 'p25', v: 0.075, n: 'C5 . . . A4 . F4 . | G4 . . . A4 . C5 . | D5 . . . C5 . A4 . | G4 . . . - . . . | C5 . . . A4 . F4 . | G4 . . . A4 . Bb4 . | A4 . . . G4 . E4 . | F4 . . . . . . .', o: { vib: 0.012, vibDelay: 0.2 } },
    { w: 'tri', v: 0.2, n: 'F2 . . . . . . . | C3 . . . . . . . | Bb2 . . . . . . . | C3 . . . . . . . | F2 . . . . . . . | Bb2 . . . . . . . | C3 . . . . . . . | F2 . . . . . . .' },
    { w: 'p12', v: 0.025, n: 'F4 A4 C5 A4 F4 A4 C5 A4 | E4 G4 C5 G4 E4 G4 C5 G4 | D4 F4 Bb4 F4 D4 F4 Bb4 F4 | E4 G4 C5 G4 E4 G4 Bb4 G4 | F4 A4 C5 A4 F4 A4 C5 A4 | D4 F4 Bb4 F4 D4 G4 Bb4 G4 | E4 G4 C5 G4 E4 G4 Bb4 G4 | F4 A4 C5 A4 F4 A4 C5 F5' },
  ] },
  ending: { bpm: 72, step: 2, ch: [
    { w: 'p25', v: 0.08, n: 'A4 . C5 . F5 . . . | E5 . D5 . C5 . . . | Bb4 . C5 . D5 . F5 . | E5 . . . . . . . | D5 . C5 . A4 . . . | Bb4 . A4 . G4 . . . | A4 . G4 . E4 . C5 . | F5 . . . . . . .', o: { vib: 0.012, vibDelay: 0.2 } },
    { w: 'tri', v: 0.2, n: 'F2 . C3 . F3 . C3 . | C3 . G3 . C4 . G3 . | Bb2 . F3 . Bb3 . F3 . | C3 . G3 . C4 . G3 . | D3 . A3 . D4 . A3 . | G2 . D3 . G3 . D3 . | C3 . G3 . C4 . G3 . | F2 . C3 . F3 . . .' },
    { w: 'p12', v: 0.03, n: 'F4 A4 C5 A4 F4 A4 C5 A4 | E4 G4 C5 G4 E4 G4 C5 G4 | D4 F4 Bb4 F4 D4 F4 Bb4 F4 | E4 G4 C5 G4 E4 G4 C5 G4 | D4 F4 A4 F4 D4 F4 A4 F4 | D4 G4 Bb4 G4 D4 G4 Bb4 G4 | E4 G4 C5 G4 E4 G4 Bb4 G4 | F4 A4 C5 A4 F4 A4 C5 F5' },
  ] },
};
