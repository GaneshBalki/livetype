// Two light rays walk the home grid lines to find each other, on a new random route every round.
// When they meet they flash, change colour, and set off again.
// Grid (.hero-top::before): 64px tiles centred, so vertical lines sit at centre - 32 + 64n and
// horizontal lines 64k from the top of the .hero-top::after box. Pieces are [left from centre, top, w, h].
// A ray is N solid bands, faint at the tail, bright at the tip (the band images are in style.css).
// A band is shorter than a tile, so it covers at most two neighbouring segments: one horizontal, one
// vertical. So each band needs only two layers per ray, and it bends round a corner with no seam.
const TILE = 64, TILES = 11, L = TILE * TILES, RAY = 132, N = 6, BAND = RAY / N, HUE = 130, MS = 6000;
const T0 = 0.02, T1 = 0.8;  // share of a round: tips leave, tips meet

// A route of TILES tiles that ends at meet, arriving from the left (side -1) or the right (side 1).
// Built from meet outwards: horizontal and vertical steps of 1-2 tiles take turns, rows stay 1-5.
export function route(meet, side, rnd = Math.random) {
  const pts = [meet];
  let [x, y] = meet, left = TILES, across = true;
  while (left > 0) {
    const n = Math.min(left, 1 + (rnd() < 0.5));
    if (across) x += side * n * TILE;
    else {
      let d = rnd() < 0.5 ? -1 : 1;
      if (y / TILE + d * n < 1 || y / TILE + d * n > 5) d = -d;
      y += d * n * TILE;
    }
    pts.push([x, y]);
    left -= n; across = !across;
  }
  return pts.reverse();
}

const segLen = (p, i) => Math.abs(p[i + 1][0] - p[i][0]) + Math.abs(p[i + 1][1] - p[i][1]);
const starts = (p) => p.reduce((c, _, i) => (i ? [...c, c[i - 1] + segLen(p, i - 1)] : [0]), []);

// Band k of a ray at time t, the part on a horizontal (vert = false) or vertical segment.
function piece(p, c, k, vert, t) {
  const s = L * (t - T0) / (T1 - T0);  // tip distance; past L the ray sinks into the meeting point
  const lo = Math.max(s - RAY + k * BAND, 0), hi = Math.min(s - RAY + (k + 1) * BAND, L);
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[i + 1];
    if ((x0 === x1) !== vert) continue;
    const a = Math.max(lo, c[i]), b = Math.min(hi, c[i + 1]);
    if (b <= a + 1e-9) continue;
    const u = a - c[i], v = b - c[i], fwd = x1 > x0 || y1 > y0;
    return vert ? [x0, fwd ? y0 + u : y0 - v, 1, v - u] : [fwd ? x0 + u : x0 - v, y0, v - u, 1];
  }
  // Empty: park it at the corner it just left, else the one it will enter next, so that between
  // keyframes a zero-size layer only ever slides while invisible.
  const mine = [...p.keys()].slice(0, -1).filter((i) => (p[i][0] === p[i + 1][0]) === vert);
  const left = mine.filter((i) => c[i + 1] <= lo + 0.05).pop(), next = mine.find((i) => c[i] >= hi - 0.05);
  const [x, y] = left !== undefined && (next === undefined || Math.abs(c[left + 1] - lo) < 0.05) ? p[left + 1] : p[next];
  return vert ? [x, y, 1, 0] : [x, y, 0, 1];
}

// Every layer's piece at time t (share of a round): ray A then B, band 0..N-1, across then up.
export const layers = (rays, t) => rays.flatMap(([p, c]) => Array.from({ length: N }, (_, k) => [piece(p, c, k, false, t), piece(p, c, k, true, t)]).flat());

// Keyframes for one round: one wherever a band edge crosses a corner, so the steps between are exact.
// Layer order matches the background-image list in style.css: ray A then B, band 0..N-1, across then up.
export const rays = (a, b) => [a, b].map((p) => [p, starts(p)]);
export function round(a, b) {
  const rs = rays(a, b);
  const times = new Set([0, T0, T1, 1]);
  for (const [, c] of rs) for (const at of c) for (let e = 0; e <= N; e++) {
    const t = T0 + (at + RAY - e * BAND) / L * (T1 - T0);
    if (t > 0 && t < 1) times.add(+t.toFixed(5));
  }
  const r1 = (n) => Math.round(n * 10) / 10;
  return [...times].sort((x, y) => x - y).map((t) => {
    const ps = layers(rs, t);
    return {
      offset: t,
      backgroundPositionX: ps.map(([x, , w]) => `calc(50% + ${r1(x + w / 2)}px)`).join(', '),
      backgroundPositionY: ps.map(([, y]) => `${r1(y)}px`).join(', '),
      backgroundSize: ps.map(([, , w, h]) => `${r1(w)}px ${r1(h)}px`).join(', '),
    };
  });
}

const glow = 'drop-shadow(0 0 3px var(--accent)) drop-shadow(0 0 9px var(--accent))';
const f = (h, br) => `${glow} hue-rotate(${h}deg) brightness(${br})`;

export function start(el) {
  const play = (hue) => {
    const meet = [-32 + TILE * (Math.floor(Math.random() * 6) - 2), TILE * (1 + Math.floor(Math.random() * 3))];
    const next = hue ? 0 : HUE;
    const opts = { duration: MS, pseudoElement: '::after', id: 'grid-seek' };
    el.animate(round(route(meet, -1), route(meet, 1)), opts).onfinish = () => play(next);
    el.animate([{ offset: 0, filter: f(hue, 1) }, { offset: T1 - 0.001, filter: f(hue, 1) },
      { offset: T1, filter: f(next, 2.2) }, { offset: T1 + 0.03, filter: f(next, 1) }, { offset: 1, filter: f(next, 1) }],
    { ...opts, id: 'grid-hue', fill: 'forwards' });
  };
  play(0);
}
