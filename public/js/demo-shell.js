// Mounts one demo: builds its param form, owns the frame loop and Run/Reset state.
// Synchronous on purpose: the caller resolves imports first so a stale load can't clobber the UI.
const AXES = ['x', 'y', 'z'];

export function mountDemo(demo, View, el) {
  const p = {};
  for (const d of demo.params) p[d.key] = typeof d.value === 'object' ? { ...d.value } : d.value;

  const view = new View(el.stage);

  const inputs = {}; // key -> [input elements] for write-back
  const api = {
    // Lets demos (drag handles) push values back into params + form.
    setParam(key, value) {
      p[key] = typeof value === 'object' ? { ...value } : value;
      syncInputs(key);
      onEdit();
    },
  };

  const sim = demo.create(view, api);
  let running = false;

  buildForm();
  sim.reset(p);
  el.description.innerHTML = demo.description;
  el.hint.textContent = demo.hint || (demo.dim === '3d' ? 'Drag to orbit, scroll to zoom.' : '');
  setRunning(false);

  el.run.onclick = () => setRunning(!running);
  el.reset.onclick = () => { setRunning(false); sim.reset(p); };

  // The readout only grows while a demo is open: if it shrank, the stage would grow back, move the scene
  // under the cursor and change the readout again — a resize loop (e.g. hovering the lighting sphere).
  let tallest = 0;
  el.readout.style.minHeight = '';
  const keepHeight = () => { const h = el.readout.offsetHeight; if (h > tallest) { tallest = h; el.readout.style.minHeight = `${h}px`; } };

  let last = performance.now(), lastReadout = '', raf;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); // clamp so a background tab doesn't teleport the sim
    last = now;
    if (running && sim.step(p, dt) === false) setRunning(false);
    sim.draw(p);
    view.render?.();
    const r = sim.readout(p);
    if (r !== lastReadout) { el.readout.innerHTML = r; lastReadout = r; keepHeight(); }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  function setRunning(on) {
    running = on;
    el.run.textContent = on ? '❚❚ Pause' : '▶ Run';
    el.run.classList.toggle('running', on);
  }

  // Edits while paused re-seed the scenario from params; while running they apply live.
  function onEdit() { if (!running) sim.reset(p); }

  function buildForm() {
    el.params.innerHTML = '<h4>Parameters <button type="button" id="defaults">Defaults</button></h4>';
    el.params.querySelector('#defaults').onclick = () => {
      for (const d of demo.params) { p[d.key] = typeof d.value === 'object' ? { ...d.value } : d.value; syncInputs(d.key); }
      setRunning(false);
      sim.reset(p);
    };
    for (const d of demo.params) {
      const row = document.createElement('label');
      row.className = 'param';
      row.innerHTML = `<span>${d.label}</span><span class="inputs"></span>`;
      const box = row.lastChild;
      inputs[d.key] = [];
      if (d.type === 'bool') {
        const i = Object.assign(document.createElement('input'), { type: 'checkbox', checked: p[d.key] });
        i.onchange = () => { p[d.key] = i.checked; onEdit(); };
        box.append(i); inputs[d.key].push(i);
      } else if (d.type === 'select') {
        const i = document.createElement('select');
        i.innerHTML = d.options.map((o) => `<option>${o}</option>`).join('');
        i.value = p[d.key];
        i.onchange = () => { p[d.key] = i.value; onEdit(); };
        box.append(i); inputs[d.key].push(i);
      } else if (d.type === 'number') {
        const r = Object.assign(document.createElement('input'), { type: 'range', min: d.min, max: d.max, step: d.step ?? 'any', value: p[d.key] });
        const n = Object.assign(document.createElement('input'), { type: 'number', min: d.min, max: d.max, step: d.step ?? 'any', value: p[d.key] });
        const set = (src) => { const v = parseFloat(src.value); if (Number.isFinite(v)) { p[d.key] = v; r.value = n.value = v; onEdit(); } };
        r.oninput = () => set(r); n.oninput = () => set(n);
        box.append(r, n); inputs[d.key].push(r, n);
      } else { // vec2 / vec3
        const axes = AXES.slice(0, d.type === 'vec3' ? 3 : 2);
        for (const a of axes) {
          const n = Object.assign(document.createElement('input'), { type: 'number', step: d.step ?? 0.1, value: p[d.key][a] });
          n.dataset.axis = a;
          n.oninput = () => { const v = parseFloat(n.value); if (Number.isFinite(v)) { p[d.key] = { ...p[d.key], [a]: v }; onEdit(); } };
          const s = document.createElement('span'); s.className = 'axis'; s.textContent = a;
          box.append(s, n); inputs[d.key].push(n);
        }
      }
      el.params.append(row);
    }
  }

  function syncInputs(key) {
    for (const i of inputs[key] || []) {
      if (i.type === 'checkbox') i.checked = p[key];
      else if (i.dataset.axis) i.value = +p[key][i.dataset.axis].toFixed(2);
      else i.value = p[key];
    }
  }

  return () => { cancelAnimationFrame(raf); view.dispose(); };
}
