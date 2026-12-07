// HOLLOW HOURS dedicated server. Zero dependencies: node server.js [port]
// Serves the game files and speaks plain WebSocket on /ws. Rooms of two; server runs the authoritative sim at 30 Hz.
import http from 'node:http'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as SIM from './sim.js';
const PORT = +(process.argv[2] || process.env.PORT || 8787), DIR = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
const rooms = new Map();
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/health') { res.end(JSON.stringify({ ok: true, rooms: rooms.size })); return; }
  if (p === '/') p = '/index.html'; const f = path.join(DIR, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(DIR) || !['.html', '.js', '.css', '.svg'].includes(path.extname(f))) { res.writeHead(404); res.end('not found'); return; }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end('not found'); } else { res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); } });
});
function frame(str) { const b = Buffer.from(str), l = b.length; let h; if (l < 126) h = Buffer.from([0x81, l]); else if (l < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(l, 2); } else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(l), 2); } return Buffer.concat([h, b]); }
class Conn {
  constructor(sock, onmsg, onclose) { this.s = sock; this.buf = Buffer.alloc(0); this.onmsg = onmsg; this.onclose = onclose; this.dead = false;
    sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.parse(); }); sock.on('close', () => this.close()); sock.on('error', () => this.close()); }
  parse() {
    for (;;) {
      const b = this.buf; if (b.length < 2) return; const op = b[0] & 15; let l = b[1] & 127, o = 2; const masked = b[1] & 128;
      if (l === 126) { if (b.length < 4) return; l = b.readUInt16BE(2); o = 4; } else if (l === 127) { if (b.length < 10) return; l = Number(b.readBigUInt64BE(2)); o = 10; }
      if (l > 65536) { this.close(); return; }
      if (b.length < o + (masked ? 4 : 0) + l) return;
      let data = b.subarray(o + (masked ? 4 : 0), o + (masked ? 4 : 0) + l);
      if (masked) { const m = b.subarray(o, o + 4); data = Buffer.from(data); for (let i = 0; i < data.length; i++) data[i] ^= m[i & 3]; }
      this.buf = b.subarray(o + (masked ? 4 : 0) + l);
      if (op === 8) { this.close(); return; } if (op === 9) { this.s.write(Buffer.concat([Buffer.from([0x8A, data.length]), data])); continue; }
      if (op === 1) { try { this.onmsg(JSON.parse(data.toString())); } catch (e) { } }
    }
  }
  send(o) { if (!this.dead) try { this.s.write(frame(typeof o === 'string' ? o : JSON.stringify(o))); } catch (e) { } }
  close() { if (this.dead) return; this.dead = true; try { this.s.destroy(); } catch (e) { } this.onclose(); }
}
server.on('upgrade', (req, sock) => {
  if (!req.url.startsWith('/ws') || !req.headers['sec-websocket-key']) { sock.destroy(); return; }
  const acc = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
  let room = null, idx = -1;
  const c = new Conn(sock, m => {
    if (m.t === 'host' && !room) {
      if (rooms.size > 40) { c.send({ t: 'err', m: 'server full' }); return; }
      let code; do code = Math.random().toString(36).slice(2, 6).toUpperCase(); while (rooms.has(code));
      room = { code, conns: [c, null], pref: m.role === 'm' ? 1 : m.role === 's' ? 0 : (Math.random() < .5 ? 0 : 1), W: null, loop: null, last: Date.now() }; idx = 0; rooms.set(code, room); lobby(room);
    } else if (m.t === 'join' && !room) {
      const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) { c.send({ t: 'err', m: 'No such room' }); return; } if (r.conns[1]) { c.send({ t: 'err', m: 'Room is full' }); return; }
      room = r; idx = 1; r.conns[1] = c; lobby(r);
    } else if (m.t === 'start' && room && idx === 0 && room.conns[1] && !room.W) startGame(room);
    else if (m.t === 'role' && room && idx === 0 && !room.W) { room.pref = m.role === 'm' ? 1 : m.role === 's' ? 0 : (Math.random() < .5 ? 0 : 1); lobby(room); }
    else if (m.t === 'again' && room && idx === 0 && room.W && room.W.over && room.conns[1]) { clearInterval(room.loop); room.W = null; room.pref = 1 - room.pref; startGame(room); }
    else if (m.t === 'in' && room && room.W) { const role = (idx === room.pref) ? 0 : 1; const i = m.i || {}; room.W.inp[role] = { f: +i.f || 0, s: +i.s || 0, yaw: +i.yaw || 0, run: !!i.run, flash: i.flash === undefined ? undefined : !!i.flash, act: !!i.act, q: !!i.q, r: !!i.r, f2: !!i.f2, atk: !!i.atk }; }
    else if (m.t === 'ping') c.send({ t: 'pong', n: m.n });
  }, () => {
    if (!room) return; room.last = Date.now(); const o = room.conns[1 - idx]; if (o) o.send({ t: 'left' });
    if (idx === 0 || !room.conns[0] || room.conns[0].dead) { clearInterval(room.loop); rooms.delete(room.code); if (o) o.close(); } else { room.conns[1] = null; clearInterval(room.loop); room.W = null; lobby(room); }
  });
});
function lobby(r) { r.conns.forEach((c, i) => c && c.send({ t: 'lobby', code: r.code, you: i, n: r.conns.filter(Boolean).length, host: i === 0, pref: r.pref })); }
function startGame(r) {
  const seed = (Math.random() * 2 ** 31) | 0; r.W = SIM.newWorld(seed);
  r.conns.forEach((c, i) => c.send({ t: 'start', seed, role: i === r.pref ? 's' : 'm' }));
  let acc = 0, prev = Date.now(), n = 0;
  r.loop = setInterval(() => {
    const now = Date.now(); acc += Math.min(250, now - prev); prev = now;
    while (acc >= 33.33) { SIM.step(r.W, 1 / 30); acc -= 33.33; n++; if (n % 2 === 0) { const s = JSON.stringify({ t: 'snap', s: SIM.snap(r.W) }); r.conns.forEach(c => c && c.send(s)); } }
  }, 16);
}
setInterval(() => { for (const [k, r] of rooms) if (Date.now() - r.last > 3600e3) { clearInterval(r.loop); rooms.delete(k); } }, 60000);
server.listen(PORT, () => console.log('Hollow Hours server on :' + PORT));
