// Unit quaternions {x, y, z, w} for 3D rotation, written out by hand like vec.js.
// q = (axis * sin(θ/2), cos(θ/2)) rotates by θ around a unit axis.
import { v3, add, scale, cross } from './vec.js';

export const q = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w });

export const qAxisAngle = (axis, r) => { const s = Math.sin(r / 2); return q(axis.x * s, axis.y * s, axis.z * s, Math.cos(r / 2)); };

// Hamilton product: applying b first, then a.
export const qMul = (a, b) => q(
  a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
);

export const qDot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
export const qNorm = (a) => { const l = Math.sqrt(qDot(a, a)) || 1; return q(a.x / l, a.y / l, a.z / l, a.w / l); };

// Euler angles in radians, applied yaw (Y), then pitch (X), then roll (Z) in the object's own frame.
export const qFromEuler = (yaw, pitch, roll) =>
  qMul(qMul(qAxisAngle(v3(0, 1, 0), yaw), qAxisAngle(v3(1, 0, 0), pitch)), qAxisAngle(v3(0, 0, 1), roll));

// v' = v + 2w(u × v) + 2u × (u × v), u = (x, y, z): cheaper than q v q⁻¹.
export const qRotate = (r, v) => {
  const u = v3(r.x, r.y, r.z), t = scale(cross(u, v), 2);
  return add(add(v, scale(t, r.w)), cross(u, t));
};

// Spherical interpolation: constant angular speed along the shortest arc.
export const qSlerp = (a, b, t) => {
  let d = qDot(a, b);
  if (d < 0) { b = q(-b.x, -b.y, -b.z, -b.w); d = -d; } // q and -q are the same rotation: take the short way
  if (d > 0.9995) return qNorm(q(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, a.w + (b.w - a.w) * t));
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return q(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb, a.w * wa + b.w * wb);
};
