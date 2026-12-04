import { v2, v3, sub, scale, add, dot, norm, rotate2, rad, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const N = 96, SZ = 10; // height map resolution, tile size in world units
const PATTERNS = ['rivets', 'bricks', 'waves'];
const ALBEDO = { rivets: [150, 160, 175], bricks: [185, 95, 70], waves: [80, 170, 170] };
const HEIGHT = {
  rivets: (u, v) => { const x = (u * 4) % 1 - 0.5, y = (v * 4) % 1 - 0.5, d = Math.sqrt(x * x + y * y) / 0.32; return d < 1 ? Math.sqrt(1 - d * d) : 0; },
  bricks: (u, v) => {
    const row = Math.floor(v * 6), x = (u * 3 + (row % 2) * 0.5) % 1, y = (v * 6) % 1;
    const e = Math.min(x, 1 - x, (y) / 2, (1 - y) / 2); // distance to the mortar (brick is 2:1)
    return clamp(e / 0.06, 0, 1);
  },
  waves: (u, v) => 0.5 + 0.5 * Math.sin(u * Math.PI * 6 + Math.sin(v * Math.PI * 4) * 1.5),
};

export default {
  dim: '2d',
  hint: 'Drag the light and the probe. Run spins the tile.',
  description: `
<p>A <b>normal map</b> fakes surface detail: each pixel stores a normal direction, and lighting uses it instead of the flat face normal. Bricks, rivets and scratches cost one texture read instead of thousands of triangles. 2D games use the same trick for lit sprites.</p>
<h4>From height to normal</h4>
<pre>dh/du, dh/dv = slope of the height map (neighbour differences)
n = normalize(-dh/du · bump, -dh/dv · bump, 1)</pre>
<p>Flat areas give <code>(0, 0, 1)</code>: straight out of the surface. That's why normal maps look mostly blue (z → blue channel).</p>
<h4>Tangent space</h4>
<p>The stored normal is relative to the surface: x along the texture's u direction (<b>tangent T</b>), y along v (<b>bitangent B</b>), z out of the surface (<b>normal N</b>). Before lighting, rotate it into the world with the TBN basis:</p>
<pre>n_world = T·n.x + B·n.y + N·n.z</pre>
<p>Rotate the tile (Run) with <i>Apply TBN</i> off: the bumps stay lit from the wrong side because the normals didn't turn with the surface — the classic normal-mapping bug.</p>
<h4>Lighting</h4>
<pre>L = normalize(lightPos - pixelPos)
brightness = ambient + max(0, dot(n_world, L))</pre>
<p>The same Lambert dot product as the diffuse lighting demo, just per pixel with a borrowed normal.</p>`,
  params: [
    { key: 'pattern', label: 'Pattern', type: 'select', value: 'bricks', options: PATTERNS },
    { key: 'bump', label: 'Bump strength', type: 'number', value: 4, min: 0, max: 15, step: 0.1 },
    { key: 'light', label: 'Light pos', type: 'vec2', value: v2(-4, 3) },
    { key: 'lz', label: 'Light height', type: 'number', value: 2.5, min: 0.3, max: 10, step: 0.1 },
    { key: 'angle', label: 'Tile angle (°)', type: 'number', value: 0, min: -180, max: 180, step: 1 },
    { key: 'tbn', label: 'Apply TBN', type: 'bool', value: true },
    { key: 'mapped', label: 'Use normal map', type: 'bool', value: true },
    { key: 'probe', label: 'Probe', type: 'vec2', value: v2(1.2, -0.8) },
    { key: 'spin', label: 'Spin (°/s)', type: 'number', value: 30, min: -180, max: 180, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.light, (v) => api.setParam('light', v), C.b);
    view.handle(() => s.p.probe, (v) => api.setParam('probe', v), C.c);

    const build = (p) => { // height + tangent-space normal per texel, rebuilt only when pattern or bump change
      const key = p.pattern + p.bump;
      if (s.key === key) return;
      s.key = key;
      const H = HEIGHT[p.pattern], h = (i, j) => H(((i % N) + N) % N / N, ((j % N) + N) % N / N);
      s.h = new Float32Array(N * N); s.n = new Float32Array(N * N * 3);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const du = (h(i + 1, j) - h(i - 1, j)) / 2, dv = (h(i, j + 1) - h(i, j - 1)) / 2, n = norm(v3(-du * p.bump, -dv * p.bump, 1)), k = j * N + i;
        s.h[k] = h(i, j); s.n[k * 3] = n.x; s.n[k * 3 + 1] = n.y; s.n[k * 3 + 2] = n.z;
      }
    };
    // Everything about one world point on the tile, or null if off the tile.
    const shade = (p, q) => {
      const local = rotate2(q, -s.ang), u = local.x / SZ + 0.5, v = local.y / SZ + 0.5;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
      const k = Math.floor(v * N) * N + Math.floor(u * N), nt = p.mapped ? v3(s.n[k * 3], s.n[k * 3 + 1], s.n[k * 3 + 2]) : v3(0, 0, 1);
      const T = v3(Math.cos(s.ang), Math.sin(s.ang), 0), B = v3(-Math.sin(s.ang), Math.cos(s.ang), 0), Nn = v3(0, 0, 1);
      const nw = p.tbn ? add(add(scale(T, nt.x), scale(B, nt.y)), scale(Nn, nt.z)) : nt;
      const L = norm(sub(v3(p.light.x, p.light.y, p.lz), v3(q.x, q.y, 0))), ndl = Math.max(0, dot(nw, L));
      return { u, v, h: s.h[k], nt, T, B, nw, L, ndl, b: 0.12 + 0.88 * ndl };
    };

    return {
      reset(p) { s.p = p; s.ang = rad(p.angle); },
      step(p, dt) { s.ang += rad(p.spin) * dt; },
      draw(p) {
        s.p = p; build(p);
        const alb = ALBEDO[p.pattern];
        view.clear();
        view.field((q) => { const r = shade(p, q); return r && alb.map((c) => c * r.b); }, 3);
        const half = SZ / 2, cs = [v2(-half, -half), v2(half, -half), v2(half, half), v2(-half, half)].map((c) => rotate2(c, s.ang));
        view.poly(cs, { stroke: '#3a4155', width: 1 });
        const r = shade(p, p.probe);
        if (r) { view.arrow(p.probe, add(p.probe, v2(r.nw.x * 3, r.nw.y * 3)), C.c, 'n (xy)'); view.arrow(p.probe, add(p.probe, rotate2(v2(1.5, 0), s.ang)), C.x, 'T'); view.arrow(p.probe, add(p.probe, rotate2(v2(0, 1.5), s.ang)), C.y, 'B'); }
        view.point(p.light, '#ffe08a', `light (z=${f(p.lz, 1)})`, 8);
        view.point(p.probe, C.c, '', 4);
      },
      readout(p) {
        build(p);
        const r = shade(p, p.probe);
        if (!r) return 'probe is off the tile';
        return `probe uv = (${f(r.u, 3)}, ${f(r.v, 3)})   height = ${f(r.h, 3)}
tangent-space n = ${fv(r.nt, 3)}${p.mapped ? '' : '  (normal map off: flat)'}
T = ${fv(r.T, 3)}   B = ${fv(r.B, 3)}   N = (0, 0, 1)
world n = ${p.tbn ? 'T·n.x + B·n.y + N·n.z' : 'n unchanged <span class="warn">(TBN off: wrong once the tile rotates)</span>'} = <b>${fv(r.nw, 3)}</b>
L = ${fv(r.L, 3)}   max(0, n·L) = <b>${f(r.ndl, 3)}</b>   brightness = 0.12 + 0.88·${f(r.ndl, 3)} = ${f(r.b, 3)}`;
      },
    };
  },
};
