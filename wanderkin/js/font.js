'use strict';
// Wanderkin - hand-made proportional bitmap font (cap height 7, descenders 2).
const Font = (() => {
  const G = {
    A: '.##.|#..#|#..#|####|#..#|#..#|#..#', B: '###.|#..#|#..#|###.|#..#|#..#|###.', C: '.##.|#..#|#...|#...|#...|#..#|.##.',
    D: '###.|#..#|#..#|#..#|#..#|#..#|###.', E: '####|#...|#...|###.|#...|#...|####', F: '####|#...|#...|###.|#...|#...|#...',
    G: '.##.|#..#|#...|#.##|#..#|#..#|.###', H: '#..#|#..#|#..#|####|#..#|#..#|#..#', I: '###|.#.|.#.|.#.|.#.|.#.|###',
    J: '..##|...#|...#|...#|#..#|#..#|.##.', K: '#..#|#..#|#.#.|##..|#.#.|#..#|#..#', L: '#...|#...|#...|#...|#...|#...|####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#..#|##.#|##.#|#.##|#.##|#..#|#..#', O: '.##.|#..#|#..#|#..#|#..#|#..#|.##.',
    P: '###.|#..#|#..#|###.|#...|#...|#...', Q: '.##.|#..#|#..#|#..#|#..#|#.#.|.#.#', R: '###.|#..#|#..#|###.|#.#.|#..#|#..#',
    S: '.###|#...|#...|.##.|...#|...#|###.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..', U: '#..#|#..#|#..#|#..#|#..#|#..#|.##.',
    V: '#...#|#...#|#...#|.#.#.|.#.#.|.#.#.|..#..', W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '####|...#|..#.|.#..|#...|#...|####',
    a: '||.##.|...#|.###|#..#|.###', b: '#...|#...|###.|#..#|#..#|#..#|###.', c: '||.##|#..|#..|#..|.##',
    d: '...#|...#|.###|#..#|#..#|#..#|.###', e: '||.##.|#..#|####|#...|.##.', f: '..#|.#.|###|.#.|.#.|.#.|.#.',
    g: '||.###|#..#|#..#|#..#|.###|...#|.##.', h: '#...|#...|###.|#..#|#..#|#..#|#..#', i: '#||#|#|#|#|#',
    j: '.#||##|.#|.#|.#|.#|.#|#.', k: '#...|#...|#..#|#.#.|##..|#.#.|#..#', l: '#.|#.|#.|#.|#.|#.|.#',
    m: '||####.|#.#.#|#.#.#|#.#.#|#.#.#', n: '||###.|#..#|#..#|#..#|#..#', o: '||.##.|#..#|#..#|#..#|.##.',
    p: '||###.|#..#|#..#|#..#|###.|#...|#...', q: '||.###|#..#|#..#|#..#|.###|...#|...#', r: '||#.##|##..|#...|#...|#...',
    s: '||.###|#...|.##.|...#|###.', t: '.#.|.#.|###|.#.|.#.|.#.|..#', u: '||#..#|#..#|#..#|#..#|.###',
    v: '||#...#|#...#|.#.#.|.#.#.|..#..', w: '||#...#|#...#|#.#.#|#.#.#|.#.#.', x: '||#..#|#..#|.##.|#..#|#..#',
    y: '||#..#|#..#|#..#|#..#|.###|...#|.##.', z: '||####|..#.|.#..|#...|####',
    0: '.##.|#..#|#.##|##.#|#..#|#..#|.##.', 1: '.#.|##.|.#.|.#.|.#.|.#.|###', 2: '.##.|#..#|...#|..#.|.#..|#...|####',
    3: '###.|...#|...#|.##.|...#|...#|###.', 4: '#..#|#..#|#..#|####|...#|...#|...#', 5: '####|#...|###.|...#|...#|#..#|.##.',
    6: '.##.|#...|#...|###.|#..#|#..#|.##.', 7: '####|...#|..#.|..#.|.#..|.#..|.#..', 8: '.##.|#..#|#..#|.##.|#..#|#..#|.##.',
    9: '.##.|#..#|#..#|.###|...#|...#|.##.',
    '.': '||||||#', ',': '||||||.#|#.', '!': '#|#|#|#|#||#', '?': '.##.|#..#|...#|..#.|.#..||.#..', "'": '#|#', '"': '#.#|#.#',
    '-': '|||###', ':': '||#||||#', ';': '||.#||||.#|#.', '(': '.#|#.|#.|#.|#.|#.|.#', ')': '#.|.#|.#|.#|.#|.#|#.',
    '/': '...#|...#|..#.|.#..|.#..|#...|#...', '+': '||.#.|###|.#.', '~': '|||.#.#|#.#.', '_': '||||||####',
    '<': '|..#|.#.|#..|.#.|..#', '>': '|#..|.#.|..#|.#.|#..', '%': '#..#|...#|..#.|.#..|#...|#..#', '&': '.#..|#.#.|.#..|#.#.|#..#|#.#.|.#.#',
    '♥': '|.#.#.|#####|#####|.###.|..#..', // heart
    '▶': '|#..|##.|###|##.|#..', // cursor
    '▼': '|||#####|.###.|..#..', // advance arrow
    '★': '|..#..|.###.|#####|.###.|.#.#.', // star
    '♪': '..##|..#.#|..#..|..#..|###..|###..', // note
  };
  const glyphs = {};
  for (const ch in G) {
    const rows = G[ch].split('|');
    let w = 0; rows.forEach(r => w = Math.max(w, r.length));
    const px = [];
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '#') px.push(x, y); });
    glyphs[ch] = { w, px };
  }
  glyphs[' '] = { w: 3, px: [] };
  const LH = 11; // line height
  // per-colour atlases
  const atlas = {};
  const order = Object.keys(glyphs);
  const pos = {}; let ax = 0;
  order.forEach(ch => { pos[ch] = ax; ax += glyphs[ch].w + 1; });
  function getAtlas(col) {
    if (atlas[col]) return atlas[col];
    const [c, g] = mkCanvas(ax, 10);
    g.fillStyle = col;
    order.forEach(ch => { const gl = glyphs[ch]; for (let i = 0; i < gl.px.length; i += 2) g.fillRect(pos[ch] + gl.px[i], gl.px[i + 1], 1, 1); });
    atlas[col] = c; return c;
  }
  function gw(ch) { const g = glyphs[ch] || glyphs['?']; return g.w; }
  function width(s) {
    let w = 0; s = String(s).replace(/\^/g, '');
    for (const ch of s) w += gw(ch) + 1;
    return Math.max(0, w - 1);
  }
  // draw text; '^' toggles highlight colour. Returns end x.
  function draw(g, s, x, y, col, shadow, hi) {
    s = String(s); x = Math.round(x); y = Math.round(y);
    let cx = x, on = false;
    const a = getAtlas(col), ah = hi ? getAtlas(hi) : a, sh = shadow ? getAtlas(shadow) : null;
    for (const ch of s) {
      if (ch === '^') { on = !on; continue; }
      const gl = glyphs[ch] || glyphs['?'], p = pos[glyphs[ch] ? ch : '?'];
      if (gl.px.length) {
        if (sh) g.drawImage(sh, p, 0, gl.w, 10, cx + 1, y + 1, gl.w, 10);
        g.drawImage(on ? ah : a, p, 0, gl.w, 10, cx, y, gl.w, 10);
      }
      cx += gl.w + 1;
    }
    return cx;
  }
  function center(g, s, cx, y, col, shadow, hi) { return draw(g, s, cx - Math.floor(width(s) / 2), y, col, shadow, hi); }
  // big text (2x) for logos, with outline
  function big(g, s, cx, y, col, outline, scale = 2) {
    const w = width(s) * scale;
    const [c, cg] = mkCanvas(width(s) + 2, 12);
    draw(cg, s, 1, 1, col);
    const [o, og] = mkCanvas(width(s) + 2, 12);
    draw(og, s, 1, 1, outline);
    const x0 = Math.round(cx - w / 2) - scale, y0 = y - scale;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [1, 2], [-1, 2]])
      g.drawImage(o, x0 + dx * scale / 2 * 2, y0 + dy * scale / 2 * 2, o.width * scale, o.height * scale);
    g.drawImage(c, x0, y0, c.width * scale, c.height * scale);
  }
  // word wrap to pixel width (respects \n)
  function wrap(s, maxW) {
    const out = [];
    String(s).split('\n').forEach(par => {
      let line = '';
      par.split(' ').forEach(word => {
        const t = line ? line + ' ' + word : word;
        if (width(t) > maxW && line) { out.push(line); line = word; } else line = t;
      });
      out.push(line);
    });
    // carry highlight state across lines
    let on = false;
    return out.map(l => {
      const pre = on ? '^' : '';
      const n = (l.match(/\^/g) || []).length;
      const res = pre + l + ((on ^ (n % 2 === 1)) ? '^' : '');
      if (n % 2 === 1) on = !on;
      return res;
    });
  }
  return { draw, center, width, wrap, big, LH };
})();
