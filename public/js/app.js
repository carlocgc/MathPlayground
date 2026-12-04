import { demos, comingSoon } from './demos/index.js';
import { mountDemo } from './demo-shell.js';

const $ = (id) => document.getElementById(id);
const el = { stage: $('stage'), run: $('run'), reset: $('reset'), hint: $('hint'), readout: $('readout'), description: $('description'), params: $('params') };

// Sidebar
const nav = $('nav');
let cat = '';
for (const d of demos) {
  if (d.category !== cat) { cat = d.category; nav.insertAdjacentHTML('beforeend', `<h3>${cat}</h3>`); }
  nav.insertAdjacentHTML('beforeend', `<a href="#${d.id}" data-id="${d.id}">${d.title}<small>${d.dim.toUpperCase()}</small></a>`);
}
nav.insertAdjacentHTML('beforeend', `<h3>Coming soon</h3>` + comingSoon.map((s) => `<div class="soon">${s}</div>`).join(''));

let dispose = null, token = 0;
async function route() {
  const entry = demos.find((d) => d.id === location.hash.slice(1)) || demos[0];
  const my = ++token; // ignore stale loads if the user clicks quickly
  dispose?.(); dispose = null;
  for (const a of nav.querySelectorAll('a')) a.classList.toggle('active', a.dataset.id === entry.id);
  $('title').textContent = `${entry.category}: ${entry.title}`;
  $('dim').textContent = entry.dim.toUpperCase();
  try {
    const mod = (await import(`./demos/${entry.id}.js`)).default;
    const View = mod.dim === '3d' ? (await import('./lib/view3d.js')).View3D : (await import('./lib/view2d.js')).View2D;
    if (my !== token) return;
    dispose = mountDemo(mod, View, el);
  } catch (e) {
    console.error(e);
    el.readout.innerHTML = `<span class="bad">Failed to load demo: ${e.message}</span>`;
  }
}
addEventListener('hashchange', route);
route();
