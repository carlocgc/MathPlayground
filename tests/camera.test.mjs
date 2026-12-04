import { test } from 'node:test';
import assert from 'node:assert/strict';
import { v3 } from '../public/js/lib/vec.js';
import { makeCamera, project, planes, corners } from '../public/js/lib/camera.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const cam = makeCamera({ pos: v3(0, 0, 0), target: v3(0, 0, -1), fov: Math.PI / 2, aspect: 2, near: 1, far: 10 });
const inside = (p) => planes(cam).every((pl) => pl.n.x * p.x + pl.n.y * p.y + pl.n.z * p.z + pl.d >= -1e-9);

test('projection maps near/far to NDC z -1/+1 and the frustum edge to ±1', () => {
  near(project(cam, v3(0, 0, -1)).ndc.z, -1);
  near(project(cam, v3(0, 0, -10)).ndc.z, 1);
  near(project(cam, v3(0, 5, -5)).ndc.y, 1); // fov 90°: y = |z| is the top edge
  near(project(cam, v3(10, 0, -5)).ndc.x, 1); // aspect 2 doubles the width
});

test('frustum planes face inward', () => {
  assert.ok(inside(v3(0, 0, -5)));
  assert.ok(!inside(v3(0, 0, 0.5))); // behind the near plane
  assert.ok(!inside(v3(0, 0, -11))); // past far
  assert.ok(!inside(v3(0, 6, -5)) && !inside(v3(0, -6, -5)) && !inside(v3(11, 0, -5)) && !inside(v3(-11, 0, -5)));
  for (const k of corners(cam)) assert.ok(inside(k)); // corners lie on the boundary
});
