// node web/test/lights.test.mjs: the home grid light rays stay on the grid lines at every moment.
import assert from 'node:assert/strict';
import { route, rays, layers, round } from '../js/lights.js';

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const empty = ([, , w, h], i) => (i % 2 ? h : w) < 0.05;  // even layers lie across, odd ones up
const r1 = (ps) => ps.map((q) => q.map((v) => Math.round(v * 10) / 10));  // as round() writes them

for (let n = 0; n < 300; n++) {
  const meet = [-32 + 64 * (Math.floor(rnd() * 6) - 2), 64 * (1 + Math.floor(rnd() * 3))];
  const a = route(meet, -1, rnd), b = route(meet, 1, rnd);
  for (const [p, side] of [[a, -1], [b, 1]]) {
    assert.deepEqual(p.at(-1), meet);
    let len = 0;
    p.forEach(([x, y], i) => {
      assert.ok((x + 32) % 64 === 0 && y % 64 === 0 && y >= 64 && y <= 320, `off grid ${x},${y}`);
      if (!i) return;
      const [px, py] = p[i - 1];
      assert.ok((px === x) !== (py === y), 'one axis per step');
      if (i > 1) assert.notEqual(px === x, p[i - 2][0] === px, 'steps take turns');
      len += Math.abs(x - px) + Math.abs(y - py);
    });
    assert.equal(len, 704);
    assert.equal(Math.sign(p.at(-2)[0] - meet[0]), side, 'arrives head-on from its own side');
  }
  const rs = rays(a, b), keys = round(a, b).map((k) => k.offset);
  assert.equal(keys[0], 0); assert.equal(keys.at(-1), 1);
  assert.ok(layers(rs, 1).every(empty), 'gone by the end of the round');
  const segs = [...a.slice(1).map((q, i) => [a[i], q]), ...b.slice(1).map((q, i) => [b[i], q])];
  const within = (v, a, b, d) => Math.min(a, b) - 1e-6 <= v && v + d <= Math.max(a, b) + 1e-6;
  const onLine = ([x, y, w, h], j) => segs.some(([[x0, y0], [x1, y1]]) => (j % 2
    ? x0 === x1 && x === x0 && within(y, y0, y1, h)
    : y0 === y1 && y === y0 && within(x, x0, x1, w)));
  for (let i = 1; i < keys.length; i++) {
    const [t1, t2] = [keys[i - 1], keys[i]], A = r1(layers(rs, t1)), B = r1(layers(rs, t2));
    for (const f of [0.25, 0.5, 0.75]) {  // the browser blends keyframes linearly; that must match the truth
      const truth = layers(rs, t1 + (t2 - t1) * f);
      truth.forEach((q, j) => {
        const mix = q.map((_, d) => A[j][d] + (B[j][d] - A[j][d]) * f);
        if (empty(q, j)) assert.ok(empty(mix, j), `layer ${j} smears between keyframes`);
        else { mix.forEach((v, d) => assert.ok(Math.abs(v - q[d]) < 0.11, `layer ${j} drifts`)); assert.ok(onLine(q, j), `layer ${j} off the line`); }
      });
    }
  }
}
console.log('lights ok');
