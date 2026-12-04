import { demos } from './demos/index.js';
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

// Narrow screens: the demo list folds behind a button (CSS hides #nav unless .open)
const sidebar = $('sidebar'), menu = $('menu');
const setMenu = (open) => { sidebar.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
menu.onclick = () => setMenu(!sidebar.classList.contains('open'));
nav.onclick = (e) => { if (e.target.closest('a') && sidebar.classList.contains('open')) { setMenu(false); scrollTo(0, 0); } };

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
