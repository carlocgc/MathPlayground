import { v2, add, sub, scale, len, norm, fromAngle, angle2, clamp, deg, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const MODES = ['two-bone (analytic)', 'FABRIK chain'];

export default {
  dim: '2d',
  hint: 'Drag the root and the target. Run makes the target wander.',
  description: `
<p><b>Inverse kinematics</b> answers "how should the joints bend so the hand reaches <i>there</i>?" — feet planted on stairs, hands on ledges, heads that look at things, tentacles.</p>
<h4>Two-bone IK: the law of cosines</h4>
<pre>d = |target - root|   (clamped to |L1-L2| .. L1+L2)
cos(α) = (L1² + d² - L2²) / (2·L1·d)   // shoulder offset
cos(β) = (L1² + L2² - d²) / (2·L1·L2)  // elbow angle
shoulder = atan2(target - root) ± α</pre>
<p>Exact and cheap, with two mirror solutions: <i>Flip bend</i> picks the other (knees bend forward, elbows back). Most games use this for arms and legs.</p>
<h4>FABRIK (Forward And Backward Reaching IK)</h4>
<pre>backward: put the end on the target, then walk to the root,
          keeping each bone's length
forward:  pin the root back in place, walk to the end
repeat until the end is close enough</pre>
<p>Only lerps along bone directions — no angles, no matrices. Handles any number of bones and converges in a few iterations. The readout shows the remaining error.</p>
<h4>Out of reach</h4>
<p>When the target is beyond the total length, both methods straighten the chain toward it. The circles show the reachable ring for two bones.</p>`,
  params: [
    { key: 'mode', label: 'Solver', type: 'select', value: MODES[0], options: MODES },
    { key: 'root', label: 'Root', type: 'vec2', value: v2(-3, -3) },
    { key: 'target', label: 'Target', type: 'vec2', value: v2(3, 2) },
    { key: 'L1', label: 'Upper length', type: 'number', value: 4.5, min: 0.5, max: 8, step: 0.1 },
    { key: 'L2', label: 'Lower length', type: 'number', value: 3.5, min: 0.5, max: 8, step: 0.1 },
    { key: 'flip', label: 'Flip bend', type: 'bool', value: false },
    { key: 'segs', label: 'FABRIK bones', type: 'number', value: 7, min: 2, max: 20, step: 1 },
    { key: 'iters', label: 'FABRIK iterations', type: 'number', value: 4, min: 1, max: 30, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.root, (v) => api.setParam('root', v), C.a);
    view.handle(() => s.T, (v) => api.setParam('target', v), C.b);

    function twoBone(p) {
      const R = p.root, d0 = sub(s.T, R), dist = len(d0);
      const d = clamp(dist, Math.abs(p.L1 - p.L2) + 1e-4, p.L1 + p.L2 - 1e-4);
      const cosA = (p.L1 ** 2 + d * d - p.L2 ** 2) / (2 * p.L1 * d), cosB = (p.L1 ** 2 + p.L2 ** 2 - d * d) / (2 * p.L1 * p.L2);
      const a = Math.acos(clamp(cosA, -1, 1)), base = angle2(d0), sh = base + (p.flip ? -a : a);
      const elbow = add(R, scale(fromAngle(sh), p.L1)), end = add(elbow, scale(norm(sub(add(R, scale(fromAngle(base), d)), elbow)), p.L2));
      return { joints: [R, elbow, end], dist, d, cosA, cosB, a, base, b: Math.acos(clamp(cosB, -1, 1)) };
    }

    function fabrik(p) {
      const n = Math.round(p.segs), L = (p.L1 + p.L2) / n;
      if (!s.j || s.j.length !== n + 1) s.j = Array.from({ length: n + 1 }, (_, i) => add(p.root, v2(0, i * L))); // start straight up
      const j = s.j;
      if (len(sub(s.T, p.root)) >= n * L) { // out of reach: straighten
        const dir = norm(sub(s.T, p.root));
        for (let i = 0; i <= n; i++) j[i] = add(p.root, scale(dir, i * L));
        return { joints: j, iters: 0, L };
      }
      let it = 0;
      for (; it < Math.round(p.iters) && len(sub(j[n], s.T)) > 1e-3; it++) {
        j[n] = s.T; for (let i = n - 1; i >= 0; i--) j[i] = add(j[i + 1], scale(norm(sub(j[i], j[i + 1])), L));
        j[0] = p.root; for (let i = 1; i <= n; i++) j[i] = add(j[i - 1], scale(norm(sub(j[i], j[i - 1])), L));
      }
      return { joints: j, iters: it, L };
    }
    const solve = (p) => (p.mode === MODES[0] ? twoBone(p) : fabrik(p));

    return {
      reset(p) { s.p = p; s.T = { ...p.target }; s.t = 0; s.j = null; },
      step(p, dt) { s.t += dt; s.T = add(p.target, v2(Math.cos(s.t * 0.9) * 3 - 3, Math.sin(s.t * 1.8) * 2)); },
      draw(p) {
        s.p = p;
        const r = solve(p), J = r.joints;
        view.clear();
        if (p.mode === MODES[0]) {
          view.circle(p.root, p.L1 + p.L2, { stroke: '#2c3140', width: 1 });
          view.circle(p.root, Math.abs(p.L1 - p.L2), { stroke: '#2c3140', width: 1 });
          view.line(p.root, s.T, C.muted, 1, [3, 4]);
        }
        for (let i = 1; i < J.length; i++) view.line(J[i - 1], J[i], i % 2 ? C.a : C.c, 7);
        J.forEach((q, i) => view.circle(q, i === 0 ? 7 : 5, { fill: i === J.length - 1 ? C.good : C.text, px: true }));
        view.point(s.T, C.b, 'target', 6);
      },
      readout(p) {
        const r = solve(p), end = r.joints[r.joints.length - 1], err = len(sub(end, s.T));
        if (p.mode === MODES[0]) return `|target - root| = ${f(r.dist)}  → d = ${f(r.d)}${r.dist > p.L1 + p.L2 ? ' <span class="warn">(out of reach, clamped)</span>' : ''}
cos α = (L1² + d² - L2²) / (2·L1·d) = (${f(p.L1 ** 2)} + ${f(r.d * r.d)} - ${f(p.L2 ** 2)}) / ${f(2 * p.L1 * r.d)} = ${f(r.cosA, 3)}  → α = ${f(deg(r.a), 1)}°
shoulder = atan2(target - root) ${p.flip ? '-' : '+'} α = ${f(deg(r.base), 1)}° ${p.flip ? '-' : '+'} ${f(deg(r.a), 1)}°
elbow angle β = acos(${f(r.cosB, 3)}) = ${f(deg(r.b), 1)}°    elbow at ${fv(r.joints[1])}   end error ${f(err, 3)}`;
        return `${Math.round(p.segs)} bones of length ${f(r.L)}   total reach ${f(r.L * Math.round(p.segs))}
iterations used this frame: ${r.iters} (max ${Math.round(p.iters)})
end effector ${fv(end)}   error to target = <b>${f(err, 4)}</b>${err > 0.01 && r.iters ? '  <span class="warn">more iterations needed</span>' : ''}`;
      },
    };
  },
};
