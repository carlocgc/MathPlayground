// Demo registry. Add a demo: create js/demos/<id>.js and list it here.
export const demos = [
  { id: 'dot-fov', category: 'Dot product', title: 'Vision cone', dim: '2d' },
  { id: 'dot-projection', category: 'Dot product', title: 'Projection on a rail', dim: '2d' },
  { id: 'dot-lighting', category: 'Dot product', title: 'Diffuse lighting', dim: '3d' },
  { id: 'cross-turn', category: 'Cross product', title: 'Turn left or right', dim: '2d' },
  { id: 'cross-normal', category: 'Cross product', title: 'Triangle normal & culling', dim: '3d' },
  { id: 'cross-basis', category: 'Cross product', title: 'Look-at basis', dim: '3d' },
];

export const comingSoon = [
  'Length & normalize', 'Lerp & easing', 'Reflection / bounce', '2D rotation matrices',
  'Local vs world space', 'Quaternions & slerp', 'Ray intersections', 'AABB & SAT collision',
  'Circular motion (trig)', 'Bezier & Catmull-Rom', 'Euler vs Verlet', 'Noise terrain',
];
