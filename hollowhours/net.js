// Transport layer. All modes present the same interface to the game:  net.send(msg), net.onmsg = fn(msg)
// Modes: 'solo' (AI monster/survivor, local sim), 'p2p-host' / 'p2p-join' (WebRTC via PeerJS public broker; host browser runs the sim),
// 'ws' (dedicated Node server: node server.js).
import * as SIM from './sim.js';

export class HostRoom { // runs the authoritative sim inside the browser (solo + p2p host). Same protocol as server.js
  constructor(local, opts = {}) { this.conns = [{ send: m => setTimeout(() => local(m), 0) }, null]; this.solo = !!opts.solo; this.pref = opts.role === 'm' ? 1 : opts.role === 's' ? 0 : (Math.random() < .5 ? 0 : 1); this.code = opts.code || ''; this.W = null; this.loop = null; }
  setRemote(c) { this.conns[1] = c; this.lobby(); }
  lobby() { this.conns.forEach((c, i) => c && c.send({ t: 'lobby', code: this.code, you: i, n: this.conns.filter(Boolean).length, host: i === 0, pref: this.pref, solo: this.solo })); }
  start() {
    const seed = (Math.random() * 2 ** 31) | 0; this.W = SIM.newWorld(seed, this.solo ? (this.pref === 0 ? { aiM: true } : { aiS: true }) : {});
    this.conns.forEach((c, i) => c && c.send({ t: 'start', seed, role: i === this.pref ? 's' : 'm' }));
    let acc = 0, prev = performance.now(), n = 0; clearInterval(this.loop);
    this.loop = setInterval(() => {
      const now = performance.now(); acc += Math.min(250, now - prev); prev = now;
      while (acc >= 33.33 && this.W) { SIM.step(this.W, 1 / 30); acc -= 33.33; n++; if (n % 2 === 0) { const s = SIM.snap(this.W); this.conns.forEach(c => c && c.send({ t: 'snap', s })); } }
    }, 16);
  }
  handle(idx, m) {
    if (m.t === 'start' && idx === 0 && (this.solo || this.conns[1]) && !this.W) this.start();
    else if (m.t === 'role' && idx === 0 && !this.W) { this.pref = m.role === 'm' ? 1 : m.role === 's' ? 0 : (Math.random() < .5 ? 0 : 1); this.lobby(); }
    else if (m.t === 'again' && idx === 0 && this.W && this.W.over) { this.W = null; this.pref = 1 - this.pref; this.start(); }
    else if (m.t === 'in' && this.W) { const role = idx === this.pref ? 0 : 1, i = m.i || {}; this.W.inp[role] = { f: +i.f || 0, s: +i.s || 0, yaw: +i.yaw || 0, run: !!i.run, flash: i.flash === undefined ? undefined : !!i.flash, act: !!i.act, q: !!i.q, r: !!i.r, f2: !!i.f2, atk: !!i.atk }; }
  }
  stop() { clearInterval(this.loop); this.W = null; }
}

const loadPeer = () => new Promise((res, rej) => {
  if (window.Peer) return res(window.Peer);
  const s = document.createElement('script'); s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'; s.onload = () => res(window.Peer); s.onerror = () => rej(new Error('Could not load the peer-to-peer library (offline?)')); document.head.appendChild(s);
});
const mkCode = () => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };

export class Net {
  constructor() { this.onmsg = () => { }; this.onstatus = () => { }; this.mode = null; this.room = null; this.ws = null; this.conn = null; this.peer = null; }
  emit(m) { try { this.onmsg(m); } catch (e) { console.error(e); } }
  // ---- solo
  solo(role) { this.mode = 'solo'; const r = this.room = new HostRoom(m => this.emit(m), { solo: true, role, code: 'SOLO' }); r.lobby(); }
  // ---- p2p host
  async host(role) {
    this.mode = 'p2p-host'; this.onstatus('Contacting the signalling broker…'); const Peer = await loadPeer(); const code = mkCode();
    const r = this.room = new HostRoom(m => this.emit(m), { role, code });
    await new Promise((res, rej) => { const p = this.peer = new Peer('hollowhours-' + code, { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }, { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }] } }); p.on('open', res); p.on('error', e => rej(new Error('Broker error: ' + e.type))); setTimeout(() => rej(new Error('Broker timed out')), 12000); });
    this.peer.on('connection', c => {
      if (r.conns[1]) { c.on('open', () => { c.send({ t: 'err', m: 'Room is full' }); setTimeout(() => c.close(), 300); }); return; }
      c.on('open', () => { r.setRemote({ send: m => { try { c.send(m); } catch (e) { } } }); });
      c.on('data', m => r.handle(1, m)); c.on('close', () => { r.conns[1] = null; r.stop(); r.lobby(); this.emit({ t: 'left' }); });
    });
    r.lobby();
  }
  async join(code) {
    this.mode = 'p2p-join'; this.onstatus('Contacting the signalling broker…'); const Peer = await loadPeer();
    await new Promise((res, rej) => { const p = this.peer = new Peer(undefined, { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }, { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }] } }); p.on('open', res); p.on('error', e => rej(new Error(e.type === 'peer-unavailable' ? 'No such room' : 'Broker error: ' + e.type))); setTimeout(() => rej(new Error('Broker timed out')), 12000); });
    this.onstatus('Finding the room…');
    await new Promise((res, rej) => { const c = this.conn = this.peer.connect('hollowhours-' + code.trim().toUpperCase(), { reliable: true, serialization: 'json' }); c.on('open', res); c.on('data', m => this.emit(m)); c.on('close', () => this.emit({ t: 'left' })); this.peer.on('error', e => rej(new Error(e.type === 'peer-unavailable' ? 'No such room' : 'Connection error: ' + e.type))); setTimeout(() => rej(new Error('Could not reach that room')), 15000); });
  }
  // ---- dedicated server
  wsConnect(url, first) {
    this.mode = 'ws'; return new Promise((res, rej) => {
      let w; try { w = this.ws = new WebSocket(url); } catch (e) { return rej(new Error('Bad server address')); }
      const to = setTimeout(() => { rej(new Error('Server did not answer')); try { w.close(); } catch (e) { } }, 8000);
      w.onopen = () => { clearTimeout(to); w.send(JSON.stringify(first)); res(); }; w.onerror = () => { clearTimeout(to); rej(new Error('Could not connect to the server')); };
      w.onmessage = e => { try { this.emit(JSON.parse(e.data)); } catch (er) { } }; w.onclose = () => this.emit({ t: 'left', server: 1 });
    });
  }
  send(m) {
    if (this.mode === 'solo' || (this.mode === 'p2p-host')) { if (m.t === 'in' || m.t === 'start' || m.t === 'again' || m.t === 'role') this.room.handle(0, m); }
    else if (this.mode === 'p2p-join') { try { this.conn.send(m); } catch (e) { } }
    else if (this.mode === 'ws' && this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  close() { try { this.room && this.room.stop(); } catch (e) { } try { this.peer && this.peer.destroy(); } catch (e) { } try { this.ws && (this.ws.onclose = null, this.ws.close()); } catch (e) { } this.room = this.peer = this.ws = this.conn = null; this.mode = null; }
}
