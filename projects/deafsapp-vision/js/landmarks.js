// What the signing camera keeps: 21 points per hand, drawn as an SVG skeleton.
// The motion is illustrative, not real BISINDO.

// One open right hand, palm toward the camera, wrist at (0, 0), fingers pointing up (-y).
const TEMPLATE = [
  [0, 0],
  [-0.32, -0.12], [-0.52, -0.3], [-0.66, -0.48], [-0.78, -0.62],
  [-0.22, -0.62], [-0.26, -0.92], [-0.28, -1.1], [-0.3, -1.26],
  [0, -0.66], [0, -0.98], [0, -1.18], [0, -1.34],
  [0.2, -0.62], [0.22, -0.9], [0.23, -1.07], [0.24, -1.22],
  [0.38, -0.52], [0.44, -0.74], [0.48, -0.88], [0.5, -1.0],
];
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const LINKS = [[0, 1], [0, 5], [0, 17], [5, 9], [9, 13], [13, 17]].concat(FINGERS.flatMap((f) => [[f[0], f[1]], [f[1], f[2]], [f[2], f[3]]]));

// Hand targets per gloss, in the camera's 320 x 220 view: x, y, size, turn, curl per finger.
const H = (x, y, sz, rot, curl) => ({ x, y, sz, rot, curl });
const OPEN = [0, 0, 0, 0, 0];
const SHAPES = {
  rest: { R: H(234, 252, 80, 0.15, [0.4, 0.5, 0.5, 0.5, 0.5]), L: H(86, 252, 80, -0.15, [0.4, 0.5, 0.5, 0.5, 0.5]) },
  SAYA: { R: H(172, 206, 92, -0.25, [0.9, 0, 1, 1, 1]), L: H(80, 262, 78, -0.1, [0.4, 0.5, 0.5, 0.5, 0.5]) },
  MAU: { R: H(182, 172, 96, 0.1, [0.5, 0.55, 0.55, 0.55, 0.55]), L: H(90, 252, 78, -0.1, [0.4, 0.5, 0.5, 0.5, 0.5]) },
  'KOPI-SUSU': { R: H(198, 150, 90, 0.5, [1, 1, 1, 1, 1]), L: H(124, 178, 90, -0.5, [0.7, 0.6, 0.6, 0.6, 0.6]) },
  DUA: { R: H(196, 134, 100, 0.05, [1, 0, 0, 1, 1]), L: H(88, 254, 78, -0.1, [0.4, 0.5, 0.5, 0.5, 0.5]) },
  'BAWA-PULANG': { R: H(220, 122, 88, 0.25, OPEN), L: H(102, 124, 88, -0.25, OPEN) },
};

export function createLandmarks(svg) {
  const NS = 'http://www.w3.org/2000/svg';
  const hands = ['R', 'L'].map((side) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'lm-hand');
    svg.append(g);
    const lines = LINKS.map(() => { const l = document.createElementNS(NS, 'line'); g.append(l); return l; });
    const dots = TEMPLATE.map((_, i) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', i === 0 ? 3.4 : 2.4); g.append(c); return c; });
    return { side, lines, dots, cur: { ...SHAPES.rest[side], curl: SHAPES.rest[side].curl.slice() } };
  });
  const state = { queue: [], seqT: 0, hold: 0.7, playing: false, t: 0 };

  function points(h, wob) {
    const mirror = h.side === 'L' ? -1 : 1;
    const c = Math.cos(h.cur.rot + wob);
    const s = Math.sin(h.cur.rot + wob);
    const pts = TEMPLATE.map(([x, y]) => [x * mirror, y]);
    FINGERS.forEach((f, fi) => {
      const k = h.cur.curl[fi];
      const [bx, by] = pts[f[0]];
      for (let j = 1; j < 4; j++) {
        const p = pts[f[j]];
        p[0] = bx + (p[0] - bx) * (1 - 0.6 * k);
        p[1] = by + (p[1] - by) * (1 - 0.75 * k) + 0.22 * k * j;
      }
    });
    return pts.map(([x, y]) => [h.cur.x + (x * c - y * s) * h.cur.sz, h.cur.y + (x * s + y * c) * h.cur.sz]);
  }

  function draw(dt) {
    state.t += dt;
    let target = SHAPES.rest;
    if (state.playing) {
      state.seqT += dt;
      const idx = Math.floor(state.seqT / state.hold);
      if (idx < state.queue.length) target = state.queue[idx];
      else state.playing = false;
    }
    const k = 1 - Math.exp(-10 * dt);
    hands.forEach((h) => {
      const tg = target[h.side];
      ['x', 'y', 'sz', 'rot'].forEach((key) => { h.cur[key] += (tg[key] - h.cur[key]) * k; });
      h.cur.curl = h.cur.curl.map((v, i) => v + (tg.curl[i] - v) * k);
      const pts = points(h, Math.sin(state.t * 2.1 + (h.side === 'L' ? 1 : 0)) * 0.03);
      LINKS.forEach(([a, b], i) => {
        const l = h.lines[i];
        l.setAttribute('x1', pts[a][0].toFixed(1)); l.setAttribute('y1', pts[a][1].toFixed(1));
        l.setAttribute('x2', pts[b][0].toFixed(1)); l.setAttribute('y2', pts[b][1].toFixed(1));
      });
      pts.forEach((p, i) => { h.dots[i].setAttribute('cx', p[0].toFixed(1)); h.dots[i].setAttribute('cy', p[1].toFixed(1)); });
    });
  }

  return {
    play(glosses, hold = 0.7) { state.queue = glosses.map((g) => SHAPES[g] || SHAPES.rest); state.hold = hold; state.seqT = 0; state.playing = true; },
    stop() { state.playing = false; },
    draw,
  };
}
