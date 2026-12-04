// A virtual camera written out by hand: look-at basis, view transform, perspective projection
// (OpenGL conventions: camera looks down -z, NDC is -1..1 on every axis) and frustum planes.
import { v3, add, sub, scale, dot, cross, norm } from './vec.js';

// { pos, target, fov (rad, vertical), aspect, near, far } → camera with its basis.
export function makeCamera({ pos, target, fov, aspect, near, far, up = v3(0, 1, 0) }) {
  const fwd = norm(sub(target, pos)), right = norm(cross(fwd, up)), u = cross(right, fwd);
  return { pos, fwd, right, up: u, fov, aspect, near, far };
}

// World → view space: coordinates along the camera's own axes (z is negative in front).
export const toView = (c, p) => { const d = sub(p, c.pos); return v3(dot(d, c.right), dot(d, c.up), -dot(d, c.fwd)); };

// View → clip → NDC. w = -z is the perspective divide.
export function project(c, p) {
  const v = toView(c, p), f = 1 / Math.tan(c.fov / 2), n = c.near, fa = c.far;
  const clip = { x: v.x * f / c.aspect, y: v.y * f, z: (v.z * (fa + n) + 2 * fa * n) / (n - fa), w: -v.z };
  const ndc = v3(clip.x / clip.w, clip.y / clip.w, clip.z / clip.w);
  return { view: v, clip, ndc, inFront: clip.w > n };
}

// 8 frustum corners: near TL, TR, BR, BL, then far TL, TR, BR, BL.
export function corners(c) {
  const out = [];
  for (const d of [c.near, c.far]) {
    const h = d * Math.tan(c.fov / 2), w = h * c.aspect, ctr = add(c.pos, scale(c.fwd, d));
    for (const [sx, sy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) out.push(add(ctr, add(scale(c.right, sx * w), scale(c.up, sy * h))));
  }
  return out;
}

// 6 inward-facing planes { name, n, d }: a point p is inside a plane when dot(n, p) + d >= 0.
export function planes(c) {
  const k = corners(c), plane = (name, a, b, q) => { const n = norm(cross(sub(b, a), sub(q, a))); return { name, n, d: -dot(n, a) }; };
  return [
    plane('near', k[0], k[1], k[2]), plane('far', k[5], k[4], k[7]),
    plane('left', k[0], k[3], k[7]), plane('right', k[1], k[5], k[6]),
    plane('top', k[0], k[4], k[5]), plane('bottom', k[3], k[2], k[6]),
  ];
}

// 12 edges of the frustum as index pairs into corners().
export const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
