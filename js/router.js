/* ============================================================
   ROUTER — hash-based SPA routing
   - route(path, handler): handler(path, ...segments) → HTML string
   - Unknown deeper paths fall back to the nearest registered parent,
     so 'crm/leads/L-1001' resolves to the 'crm/leads' handler.
   - onMount(fn): queue code that must run after the HTML is in the DOM
     (pages written for v1 still use setTimeout, which also works).
   ============================================================ */
import { destroyAllCharts } from './charts.js';
import { enhanceSelects } from './components.js';

const routes = new Map();
let notFoundHandler = (path) => `
  <div class="empty" style="padding-top:12vh">
    <div class="empty-title">This page doesn't exist</div>
    <div class="empty-desc">No screen is registered at “${String(path).replace(/[<>&"]/g, '')}”. Use the sidebar or press Ctrl K to search.</div>
    <a class="btn btn-primary" href="#/dashboard">Go to dashboard</a>
  </div>`;
let mountQueue = [];

export function route(path, handler) { routes.set(path, handler); }
export function hasRoute(path) { return routes.has(path); }
export function registeredRoutes() { return [...routes.keys()]; }
export function setNotFound(fn) { notFoundHandler = fn; }
export function onMount(fn) { mountQueue.push(fn); }

export function navigate(path) {
  if (location.hash === '#/' + path) { renderRoute(); return; }
  location.hash = '#/' + path;
}
/* Re-render the current page in place (after a mutation) without scrolling to top */
export function refresh() { return renderRoute({ keepScroll: true }); }

export function currentPath() {
  return decodeURIComponent(location.hash.slice(2)) || 'dashboard';
}

let rendering = 0;
export async function renderRoute(opts = {}) {
  const path = currentPath();
  const container = document.getElementById('content-area');
  if (!container) return;

  const parts = path.split('/');
  let handler = routes.get(path);
  if (!handler) {
    for (let i = parts.length - 1; i > 0; i--) {
      const parent = parts.slice(0, i).join('/');
      if (routes.has(parent)) { handler = routes.get(parent); break; }
    }
  }
  const scroller = document.querySelector('.content');
  const prevScroll = scroller ? scroller.scrollTop : 0;
  const ticket = ++rendering;
  destroyAllCharts();
  mountQueue = [];
  if (!handler) {
    container.innerHTML = `<div class="content-inner">${notFoundHandler(path)}</div>`;
    document.dispatchEvent(new CustomEvent('route-rendered', { detail: { path, notFound: true } }));
    return;
  }
  try {
    const html = await handler(path, ...parts.slice(1));
    if (ticket !== rendering) return; // a newer navigation won
    container.innerHTML = `<div class="content-inner">${html || ''}</div>`;
    if (scroller) scroller.scrollTop = opts.keepScroll ? prevScroll : 0;
    const q = mountQueue; mountQueue = [];
    for (const fn of q) { try { fn(container); } catch (e) { console.error('[mount]', path, e); } }
    // v1 pages bind with setTimeout(0); enhance long dropdowns after they have rendered
    setTimeout(() => enhanceSelects(container), 0);
    document.dispatchEvent(new CustomEvent('route-rendered', { detail: { path } }));
  } catch (e) {
    console.error('Route error:', e);
    container.innerHTML = `<div class="content-inner"><div class="empty"><div class="empty-title">This page failed to load</div><div class="empty-desc">${String(e.message).replace(/[<>&]/g, '')}</div><button class="btn btn-secondary" onclick="location.reload()">Reload</button></div></div>`;
  }
}

export function initRouter() {
  if (!location.hash) location.hash = '#/dashboard';
  window.addEventListener('hashchange', () => renderRoute());
}
