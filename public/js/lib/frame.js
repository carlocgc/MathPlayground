// Canvas size for the stage, whose height changes as the readout below it gains or loses lines.
// While the window keeps its size the canvas height only grows: a shorter stage clips the bottom of the
// canvas (#stage has overflow: hidden) instead of rescaling the scene, so nothing moves under the cursor.
// A window resize (or a width change) starts over from the stage's current size.
export function frameSize(host, prev) {
  const w = host.clientWidth, h = host.clientHeight, win = `${innerWidth}x${innerHeight}`;
  const keep = prev && prev.win === win && prev.w === w;
  return { w, h: keep ? Math.max(prev.h, h) : h, win };
}
