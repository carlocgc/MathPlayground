import { v2, add, sub, scale, dot, norm, len, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const MODES = ['stop on contact', 'slide', 'slide, keep speed'];
const WALLS = [[v2(-9, -1), v2(6, -6.5)], [v2(6, -6.5), v2(6, 4)], [v2(-9.5, 8), v2(9.5, 8)], [v2(-9.5, -9), v2(-9.5, 8)], [v2(-3, 3), v2(1, 5)]];
const DT = 1 / 60, T = 5, R = 0.6;

const closest = (p, [a, b]) => { const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / dot(ab, ab), 0, 1); return add(a, scale(ab, t)); };
function deepest(p) { // the wall the circle sinks into most, with its push-out normal
  let best = null;
  for (const w of WALLS) { const q = closest(p, w), d = len(sub(p, q)); if (d < R - 1e-6 && (!best || d < best.d)) best = { d, n: norm(sub(p, q)), q }; }
  return best;
}

export default {
  dim: '2d',
  hint: 'Drag the player and its input direction. The path shows the next 5 seconds; Run plays it.',
  description: `
<p>Characters shouldn't stop dead when they brush a wall at an angle: they should <b>slide</b> along it. The trick is to remove only the part of the movement that points into the wall.</p>
<h4>Project the movement onto the wall</h4>
<pre>n     = wall normal (unit, pointing out)
into  = dot(move, n)              // negative: heading into the wall
slide = move - n · into           // what's left runs along the wall</pre>
<p>This is the projection from <i>Projection on a rail</i>, used to subtract. Hitting a wall head-on gives <code>slide ≈ 0</code>; grazing it keeps almost all the speed.</p>
<h4>Iterate for corners</h4>
<pre>repeat up to N times:
  if pos + move hits a wall: move = slide(move, n)
  else: pos += move; done
// still blocked after N: don't move</pre>
<p>Sliding along one wall can push you into another. Each pass removes one more blocked direction; in a concave corner the move shrinks to zero and the character stops cleanly instead of jittering. Three or four passes is typical (Quake and most engines' character controllers).</p>
<h4>Keep speed?</h4>
<p>Projecting loses speed in proportion to the angle (|slide| = |move|·sin θ). Rescaling the slide back to full length makes walls feel slippery; many games keep the loss on walls but rescale on walkable slopes.</p>`,
  params: [
    { key: 'start', label: 'Player', type: 'vec2', value: v2(-6, 4.5) },
    { key: 'aim', label: 'Input towards', type: 'vec2', value: v2(-2, -5) },
    { key: 'speed', label: 'Speed', type: 'number', value: 5, min: 1, max: 15, step: 0.5 },
    { key: 'mode', label: 'On contact', type: 'select', value: MODES[1], options: MODES },
    { key: 'iters', label: 'Slide iterations', type: 'number', value: 3, min: 1, max: 5, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.start, (v) => api.setParam('start', v), C.a);
    view.handle(() => s.p.aim, (v) => api.setParam('aim', v), C.b);

    function simulate(p) {
      let pos = { ...p.start }; const path = [pos]; let first = null, stuck = null;
      const dir = norm(sub(p.aim, p.start));
      for (let i = 0; i < T / DT; i++) {
        const want = scale(dir, p.speed * DT); let move = want, moved = false;
        for (let k = 0; ; k++) {
          const c = deepest(add(pos, move));
          if (!c) { pos = add(pos, move); moved = true; break; }
          if (p.mode === MODES[0] || k === p.iters) break; // out of slides: still blocked, so don't move
          const into = dot(move, c.n);
          if (into >= 0) { pos = add(pos, move); moved = true; break; } // moving away: depenetration below handles it
          const slide = sub(move, scale(c.n, into));
          if (!first) first = { at: pos, n: c.n, q: c.q, move: want, into: dot(want, c.n), slide: sub(want, scale(c.n, dot(want, c.n))) };
          move = p.mode === MODES[2] && len(slide) > 1e-9 ? scale(norm(slide), len(want)) : slide;
          if (len(move) < 1e-6) break;
        }
        const c = deepest(pos); if (c) pos = add(pos, scale(c.n, R - c.d)); // never end a step inside a wall
        if (!moved && !stuck) stuck = i * DT;
        path.push(pos);
      }
      return { path, first, stuck, dir };
    }

    return {
      reset(p) { s.p = p; s.t = 0; },
      step(p, dt) { s.t += dt; if (s.t > T + 0.8) s.t = 0; },
      draw(p) {
        s.p = p;
        const r = s.r = simulate(p);
        view.clear();
        for (const [a, b] of WALLS) view.line(a, b, C.muted, 5);
        for (let i = 1; i < r.path.length; i++) view.line(r.path[i - 1], r.path[i], 'rgba(95,179,255,.6)', 2);
        if (r.first) {
          const at = r.first.at;
          view.arrow(at, add(at, scale(r.first.move, 1 / (DT * p.speed) * 2)), C.b, 'input', 2);
          view.arrow(r.first.q, add(r.first.q, scale(r.first.n, 2)), C.c, 'n', 2);
          view.arrow(at, add(at, scale(r.first.slide, 1 / (DT * p.speed) * 2)), C.good, 'slide', 3);
        }
        const k = Math.min(r.path.length - 1, Math.floor(s.t / DT));
        view.circle(s.t > 0 ? r.path[k] : p.start, R, { fill: 'rgba(95,179,255,.85)', stroke: C.a });
        view.arrow(p.start, p.aim, 'rgba(255,200,87,.5)', null, 1);
      },
      readout(p) {
        const r = s.r, c = r.first;
        if (!c) return `input = ${fv(r.dir)} · ${f(p.speed)}: no wall in the next ${T} s`;
        const keep = len(c.slide) / len(c.move);
        return `first contact: n = ${fv(c.n)}   move = ${fv(scale(c.move, 1 / DT))}/s
into = dot(move, n) = ${f(c.into / DT)}   slide = move - n·into = <b>${fv(scale(c.slide, 1 / DT))}</b>/s   keeps ${f(keep * 100, 0)}% of the speed${p.mode === MODES[2] ? ' (rescaled to 100%)' : ''}
${p.mode === MODES[0] ? '<span class="bad">stop: blocked at the first wall touch</span>' : r.stuck !== null ? `<span class="warn">stopped at t = ${f(r.stuck)} s: no free direction left${p.iters === 1 ? ' (1 iteration: a second wall blocks the slide)' : ' (corner)'}</span>` : '<span class="good">sliding freely</span>'}`;
      },
    };
  },
};
