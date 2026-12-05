import { test } from 'node:test';
import assert from 'node:assert/strict';
import { v2, v3, dot, cross, cross2, norm, len, rotate2, wrapAngle } from '../public/js/lib/vec.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('dot', () => {
  assert.equal(dot(v2(1, 0), v2(0, 1)), 0);
  assert.equal(dot(v2(2, 3), v2(4, -1)), 5);
  assert.equal(dot(v3(1, 2, 3), v3(4, 5, 6)), 32);
});

test('cross follows right-hand rule and is perpendicular', () => {
  assert.deepEqual(cross(v3(1, 0, 0), v3(0, 1, 0)), v3(0, 0, 1));
  assert.deepEqual(cross(v3(0, 1, 0), v3(1, 0, 0)), v3(0, 0, -1));
  const a = v3(1, 2, 3), b = v3(-2, 0.5, 4), c = cross(a, b);
  near(dot(a, c), 0); near(dot(b, c), 0);
});

test('cross2 sign = left/right', () => {
  assert.ok(cross2(v2(1, 0), v2(0, 1)) > 0); // left (CCW)
  assert.ok(cross2(v2(1, 0), v2(0, -1)) < 0); // right (CW)
});

test('norm', () => {
  near(len(norm(v3(3, 4, 12))), 1);
  assert.deepEqual(norm(v2(0, 0)), v2(0, 0));
});

test('rotate2', () => {
  const r = rotate2(v2(1, 0), Math.PI / 2);
  near(r.x, 0); near(r.y, 1);
});

test('wrapAngle gives the shortest turn in [-π, π)', () => {
  near(wrapAngle(0), 0);
  near(wrapAngle(3 * Math.PI / 2), -Math.PI / 2); // 270° left = 90° right
  near(wrapAngle(-3 * Math.PI / 2), Math.PI / 2);
  near(wrapAngle(2 * Math.PI + 0.1), 0.1);
  near(wrapAngle(Math.PI), -Math.PI);
});
