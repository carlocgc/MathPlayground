import { v2, add, sub, scale, len, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const SCENES = ['rope', 'cloth', 'soft box'];
const FLOOR = -9, DT = 1 / 60; // fixed step: Verlet's implied velocity assumes the same dt every frame

export default {
  dim: '2d',
  hint: 'Drag the pin (also while running) and the ball. Run starts gravity.',
  description: `
<p><b>Verlet physics</b> builds ropes, cloth, soft bodies and ragdolls from two ideas: particles that remember where they were, and sticks that pull them back to a fixed distance. It's simple, stable and very forgiving, which is why so many games use it for anything floppy.</p>
<h4>Particles without velocity</h4>
<pre>velocity = pos - prevPos          // implied, never stored
prevPos  = pos
pos      = pos + velocity·damping + gravity·dt²</pre>
<p>Collision becomes trivial: just move the particle out of the wall. Next frame the implied velocity already accounts for it — no impulses to compute.</p>
<h4>Stick constraints</h4>
<pre>d    = b - a
diff = (|d| - rest) / |d|
a   += d · 0.5·diff
b   -= d · 0.5·diff</pre>
<p>Each stick fixes itself but disturbs its neighbours, so the solver loops over all sticks several times per frame (<b>relaxation</b>). Few iterations: stretchy, elastic. Many: stiff. That one slider is the whole speed/quality trade-off.</p>
<h4>Pins and tearing</h4>
<p>A pinned particle is reset to its anchor every iteration: infinite mass. Delete a stick when it stretches past a limit and the cloth tears.</p>
<h4>Bracing</h4>
<p>A square of four sticks can fold flat — it only stores lengths, not angles. Cross braces (diagonals) make it rigid. Turn them off on the soft box to watch it collapse.</p>`,
  params: [
    { key: 'scene', label: 'Scene', type: 'select', value: 'cloth', options: SCENES },
    { key: 'iters', label: 'Iterations', type: 'number', value: 8, min: 1, max: 40, step: 1 },
    { key: 'gravity', label: 'Gravity', type: 'number', value: 12, min: 0, max: 40, step: 0.5 },
    { key: 'damping', label: 'Damping', type: 'number', value: 0.99, min: 0.9, max: 1, step: 0.001 },
    { key: 'wind', label: 'Wind', type: 'number', value: 0, min: 0, max: 30, step: 0.5 },
    { key: 'tear', label: 'Tear at stretch ×', type: 'number', value: 2.5, min: 1.1, max: 6, step: 0.1 },
    { key: 'tearOn', label: 'Allow tearing', type: 'bool', value: true },
    { key: 'braces', label: 'Cross braces', type: 'bool', value: true },
    { key: 'pin', label: 'Pin', type: 'vec2', value: v2(0, 7) },
    { key: 'ball', label: 'Ball', type: 'vec2', value: v2(1.5, -2) },
    { key: 'ballR', label: 'Ball radius', type: 'number', value: 2, min: 0.5, max: 5, step: 0.1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.pin, (v) => api.setParam('pin', v), C.b);
    view.handle(() => s.p.ball, (v) => api.setParam('ball', v), C.c);

    const particle = (pos, pinOffset) => ({ pos, prev: pos, pinOffset }); // pinOffset: pinned, relative to the pin handle
    const stick = (a, b) => ({ a, b, rest: len(sub(s.pts[a].pos, s.pts[b].pos)) });

    function build(p) {
      s.pts = []; s.sticks = [];
      if (p.scene === 'rope') {
        for (let i = 0; i < 24; i++) s.pts.push(particle(add(p.pin, v2(i * 0.5, 0)), i === 0 ? v2() : null));
        for (let i = 1; i < 24; i++) s.sticks.push(stick(i - 1, i));
      } else if (p.scene === 'cloth') {
        const W = 17, H = 13, sp = 0.6, x0 = -(W - 1) * sp / 2;
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
          const off = v2(x0 + i * sp, -j * sp);
          s.pts.push(particle(add(p.pin, off), j === 0 && i % 4 === 0 ? off : null));
        }
        const id = (i, j) => j * W + i;
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
          if (i < W - 1) s.sticks.push(stick(id(i, j), id(i + 1, j)));
          if (j < H - 1) s.sticks.push(stick(id(i, j), id(i, j + 1)));
        }
      } else { // soft box: 4×4 particles, structural edges, optional diagonals
        const N = 4, sp = 1.2;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) s.pts.push(particle(add(p.pin, v2((i - 1.5) * sp, -j * sp - 1)), null));
        const id = (i, j) => j * N + i;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          if (i < N - 1) s.sticks.push(stick(id(i, j), id(i + 1, j)));
          if (j < N - 1) s.sticks.push(stick(id(i, j), id(i, j + 1)));
          if (p.braces && i < N - 1 && j < N - 1) { s.sticks.push(stick(id(i, j), id(i + 1, j + 1))); s.sticks.push(stick(id(i + 1, j), id(i, j + 1))); }
        }
      }
    }

    function solve(p) {
      let torn = 0;
      for (let it = 0; it < p.iters; it++) {
        for (const st of s.sticks) {
          const a = s.pts[st.a], b = s.pts[st.b], d = sub(b.pos, a.pos), l = len(d) || 1e-9;
          if (p.tearOn && p.scene !== 'soft box' && l > st.rest * p.tear) { st.dead = true; torn++; continue; }
          const diff = (l - st.rest) / l, wa = a.pinOffset ? 0 : 1, wb = b.pinOffset ? 0 : 1; // pinned = infinite mass
          if (!wa && !wb) continue;
          const corr = scale(d, diff / (wa + wb));
          if (wa) a.pos = add(a.pos, scale(corr, wa));
          if (wb) b.pos = sub(b.pos, scale(corr, wb));
        }
        if (torn) { s.sticks = s.sticks.filter((st) => !st.dead); s.torn += torn; torn = 0; }
        for (const q of s.pts) {
          if (q.pinOffset) { q.pos = add(p.pin, q.pinOffset); continue; }
          const d = sub(q.pos, p.ball), l = len(d);
          if (l < p.ballR) q.pos = add(p.ball, scale(d, p.ballR / (l || 1e-9))); // push out of the ball
          if (q.pos.y < FLOOR) { q.pos = v2(q.pos.x, FLOOR); q.prev = v2(q.pos.x + (q.prev.x - q.pos.x) * 0.5, q.prev.y); } // floor with friction
        }
      }
    }

    const stretch = (st) => len(sub(s.pts[st.b].pos, s.pts[st.a].pos)) / st.rest - 1;

    return {
      reset(p) { s.p = p; build(p); s.t = 0; s.acc = 0; s.torn = 0; },
      step(p, dt) {
        s.p = p;
        for (s.acc += dt; s.acc >= DT; s.acc -= DT) {
          s.t += DT;
          for (const q of s.pts) {
            if (q.pinOffset) continue;
            const vel = sub(q.pos, q.prev), wind = p.wind * (0.6 + 0.4 * Math.sin(s.t * 1.7 + q.pos.y * 0.4));
            q.prev = q.pos;
            q.pos = add(add(q.pos, scale(vel, p.damping)), scale(v2(wind, -p.gravity), DT * DT));
          }
          solve(p);
        }
      },
      draw(p) {
        s.p = p;
        view.clear();
        view.poly([v2(-30, FLOOR), v2(30, FLOOR), v2(30, FLOOR - 5), v2(-30, FLOOR - 5)], { fill: '#1b1e27', stroke: '#3a4155', width: 1 });
        view.circle(p.ball, p.ballR, { fill: 'rgba(199,146,234,.18)', stroke: C.c });
        for (const st of s.sticks) { // colour by strain: green relaxed → red stretched
          const k = Math.min(1, Math.abs(stretch(st)) * 8);
          view.line(s.pts[st.a].pos, s.pts[st.b].pos, `rgb(${95 + 160 * k}, ${211 - 104 * k}, ${138 - 31 * k})`, p.scene === 'cloth' ? 1.2 : 2);
        }
        for (const q of s.pts) if (q.pinOffset) view.circle(q.pos, 4, { fill: C.b, px: true }); else if (p.scene !== 'cloth') view.circle(q.pos, 2.5, { fill: C.text, px: true });
      },
      readout(p) {
        const st = s.sticks[Math.min(s.sticks.length - 1, Math.floor(s.sticks.length / 2))];
        const worst = s.sticks.reduce((m, x) => Math.max(m, Math.abs(stretch(x))), 0);
        const q = s.pts.find((x) => !x.pinOffset), vel = q ? scale(sub(q.pos, q.prev), 1 / DT) : v2();
        let line = 'no sticks left';
        if (st) { const a = s.pts[st.a].pos, b = s.pts[st.b].pos, l = len(sub(b, a)); line = `sample stick: |d| = ${f(l, 3)}  rest = ${f(st.rest, 3)}  diff = (|d| - rest)/|d| = ${f((l - st.rest) / l, 4)}`; }
        return `${s.pts.length} particles, ${s.sticks.length} sticks, ${p.iters} iterations/frame → ${s.sticks.length * p.iters} stick corrections per frame
${line}
worst stretch after solving: <b>${f(worst * 100, 1)}%</b>${worst > 0.05 ? '  <span class="warn">stretchy: add iterations</span>' : ''}${s.torn ? `   torn sticks: <span class="bad">${s.torn}</span>` : ''}
implied velocity of particle ${s.pts.indexOf(q)}: (pos - prev)/dt = ${fv(vel)}`;
      },
    };
  },
};
