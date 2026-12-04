import { test } from 'node:test';
import assert from 'node:assert/strict';
import { v3 } from '../public/js/lib/vec.js';
import { q, qAxisAngle, qRotate, qSlerp, qMul, qFromEuler } from '../public/js/lib/quat.js';
import { makeNoise } from '../public/js/lib/noise.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const nearV = (a, b) => { near(a.x, b.x); near(a.y, b.y); near(a.z, b.z); };

test('qRotate: 90° about +Y turns +X into -Z (right-handed)', () => {
  nearV(qRotate(qAxisAngle(v3(0, 1, 0), Math.PI / 2), v3(1, 0, 0)), v3(0, 0, -1));
});

test('qMul composes rotations (b first, then a)', () => {
  const a = qAxisAngle(v3(0, 0, 1), Math.PI / 2), b = qAxisAngle(v3(0, 1, 0), Math.PI / 2);
  nearV(qRotate(qMul(a, b), v3(1, 0, 0)), qRotate(a, qRotate(b, v3(1, 0, 0))));
});

test('qFromEuler yaw only equals axis-angle about Y', () => {
  const e = qFromEuler(0.7, 0, 0), r = qAxisAngle(v3(0, 1, 0), 0.7);
  near(e.x, r.x); near(e.y, r.y); near(e.z, r.z); near(e.w, r.w);
});

test('qSlerp endpoints and midpoint', () => {
  const a = q(), b = qAxisAngle(v3(0, 1, 0), Math.PI / 2);
  nearV(qRotate(qSlerp(a, b, 0), v3(1, 0, 0)), v3(1, 0, 0));
  nearV(qRotate(qSlerp(a, b, 1), v3(1, 0, 0)), v3(0, 0, -1));
  nearV(qRotate(qSlerp(a, b, 0.5), v3(1, 0, 0)), v3(Math.SQRT1_2, 0, -Math.SQRT1_2));
});

test('qSlerp takes the short way when the dot is negative', () => {
  const a = q(), b = qAxisAngle(v3(0, 1, 0), Math.PI / 2), nb = q(-b.x, -b.y, -b.z, -b.w);
  nearV(qRotate(qSlerp(a, nb, 0.5), v3(1, 0, 0)), v3(Math.SQRT1_2, 0, -Math.SQRT1_2));
});

test('noise: deterministic per seed, zero on lattice, bounded', () => {
  const n1 = makeNoise(42), n2 = makeNoise(42), n3 = makeNoise(7);
  assert.equal(n1.perlin(1.3, 2.7), n2.perlin(1.3, 2.7));
  assert.notEqual(n1.perlin(1.3, 2.7), n3.perlin(1.3, 2.7));
  near(n1.perlin(3, 5), 0);
  for (let i = 0; i < 2000; i++) { const v = n1.fbm(i * 0.137, i * 0.071, 5); assert.ok(v >= -1 && v <= 1, `${v}`); }
});
