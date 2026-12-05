/* ============================================================
   APP — bootstrap: data → session → shell → routes → first render
   ============================================================ */
import { db, login, getDemoUsers, setSession } from './state.js';
import { seed } from './seed.js';
import { loadPersisted, initAutoPersist } from './store.js';
import { renderShell } from './shell.js';
import { initRouter, route, renderRoute, navigate } from './router.js';
import { initDevConsole, setDevConsoleVisible } from './api-contract.js';
import { toast, icon, esc } from './components.js';
import { fmtCurrencyINR, fmtNumber, fmtDate, initials } from './format.js';

/* Re-export for any page still importing from '../app.js' */
export { fmtCurrencyINR, fmtNumber, fmtDate, initials };

/* ---------- Data: v1 defaults → v2 seed → saved browser data ---------- */
seed(db);
loadPersisted(db);
initAutoPersist(db);

document.documentElement.setAttribute('data-theme', localStorage.getItem('erp-theme') === 'dark' ? 'dark' : 'light');
document.documentElement.setAttribute('data-density', db.settings?.prefs?.density || 'comfortable');

/* ---------- Session ---------- */
function getSavedSession() { try { return JSON.parse(localStorage.getItem('erp-session') || 'null'); } catch { return null; } }
function saveSession(s) { localStorage.setItem('erp-session', JSON.stringify(s)); }

/* ---------- Login ---------- */
function renderLogin() {
  const users = getDemoUsers();
  const app = document.getElementById('app');
  app.className = '';
  const open = (db.leads || []).filter(l => !['Won', 'Lost'].includes(l.stage));
  const receivable = (db.customerInvoices || []).filter(i => i.status !== 'Paid').reduce((s, i) => s + i.amount - (i.paid || 0), 0);
  app.innerHTML = `
    <div class="login">
      <div class="login-form-side">
        <div class="login-form">
          <div class="flex items-center gap-3" style="margin-bottom:36px">
            <div class="sidebar-brand-logo" style="background:var(--nav-bg);color:#fff">${icon('layers', 17)}</div>
            <div><div class="fw-600">ERP Platform</div><div class="text-xs text-muted">${esc(db.settings?.company?.name || 'Acme Industries')}</div></div>
          </div>
          <h1 style="font-size:24px;margin-bottom:6px">Sign in</h1>
          <p class="text-muted text-sm" style="margin-bottom:24px">Use any demo account below. The password is <b>demo</b>.</p>
          <form id="loginForm" novalidate>
            <div class="field" id="fEmail"><label for="email">Work email</label><input class="input" id="email" type="email" placeholder="you@company.com" autocomplete="username"><span class="error-msg">Enter a valid email address</span></div>
            <div class="field" id="fPassword"><label for="password">Password</label><input class="input" id="password" type="password" placeholder="demo" autocomplete="current-password"><span class="error-msg">Enter your password</span></div>
            <button type="submit" class="btn btn-primary btn-lg w-full">Sign in</button>
          </form>
          <div style="margin-top:28px">
            <div class="text-xs text-muted" style="margin-bottom:6px">Active accounts — each role sees different actions (manage them in Administration › Users)</div>
            <div id="demoList" style="border:1px solid var(--border);border-radius:var(--radius-md);padding:4px;max-height:260px;overflow:auto"></div>
          </div>
        </div>
      </div>
      <div class="login-art">
        <div class="text-sm" style="color:var(--nav-faint)">Sales, inventory, finance and people — one ledger.</div>
        <div>
          <h2>Know which leads to call today, what stock to reorder, and who owes you money.</h2>
          <p style="margin-top:14px">A demo workspace with realistic data for an Indian manufacturing business. Everything you add is saved in this browser.</p>
          <div class="login-ledger" style="margin-top:28px">
            <div><div class="k">Open leads</div><div class="v">${fmtNumber(open.length)}</div></div>
            <div><div class="k">Pipeline value</div><div class="v">${fmtCurrencyINR(open.reduce((s, l) => s + (l.value || 0), 0))}</div></div>
            <div><div class="k">To collect</div><div class="v">${fmtCurrencyINR(receivable)}</div></div>
          </div>
        </div>
        <div class="text-xs" style="color:var(--nav-faint)">Demo build · no backend connected · v2.0</div>
      </div>
    </div>`;

  document.getElementById('demoList').innerHTML = users.map(u => `
    <button type="button" class="demo-user" data-email="${u.email}"><span>${u.email}</span><span class="r">${u.role}</span></button>`).join('');
  document.querySelectorAll('.demo-user').forEach(el => {
    el.onclick = () => { document.getElementById('email').value = el.dataset.email; document.getElementById('password').value = 'demo'; document.getElementById('loginForm').requestSubmit(); };
  });
  document.getElementById('loginForm').onsubmit = e => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const fe = document.getElementById('fEmail'), fp = document.getElementById('fPassword');
    fe.classList.remove('has-error'); fp.classList.remove('has-error');
    if (!/^\S+@\S+\.\S+$/.test(email)) { fe.classList.add('has-error'); document.getElementById('email').focus(); return; }
    if (!password) { fp.classList.add('has-error'); document.getElementById('password').focus(); return; }
    try {
      const u = login(email, password);
      saveSession(u); setSession(u);
      boot().then(() => toast('Signed in', `Welcome, ${u.name.split(' ')[0]} (${u.role})`, 'success', 2200));
    } catch (err) {
      fp.classList.add('has-error'); fp.querySelector('.error-msg').textContent = err.message || 'Email or password is incorrect. Demo password is “demo”.';
    }
  };
}

/* ---------- Routes ---------- */
let routesRegistered = false;
async function registerRoutes() {
  if (routesRegistered) return; routesRegistered = true;
  const v1 = await Promise.all([
    import('./pages/dashboard.js'), import('./pages/finance.js'), import('./pages/purchasing.js'), import('./pages/sales.js'),
    import('./pages/inventory.js'), import('./pages/manufacturing.js'), import('./pages/hrms.js'), import('./pages/ai.js'),
    import('./pages/admin.js'), import('./pages/supply-chain.js'), import('./pages/manufacturing-extras.js'), import('./pages/hrms-extras.js'),
    import('./pages/finance-extras.js'), import('./pages/admin-extras.js'), import('./pages/admin-roles-extras.js'), import('./pages/360.js'),
    import('./pages/360-extended.js'), import('./pages/finance-bank-recon.js'), import('./pages/inventory-batch2.js'),
  ]);
  v1.forEach(m => m.register?.(route));
  /* v2 modules register after v1 so upgraded screens replace the originals */
  const v2 = await Promise.all([
    import('./pages/v2/dashboard.js'), import('./pages/v2/crm.js'), import('./pages/v2/crm-insights.js'), import('./pages/v2/sales.js'),
    import('./pages/v2/inventory.js'), import('./pages/v2/finance.js'), import('./pages/v2/hr.js'), import('./pages/v2/reports.js'),
    import('./pages/v2/settings.js'), import('./pages/v2/admin.js'),
    import('./pages/v2/hr-extra.js'), import('./pages/v2/admin-users.js'), import('./pages/v2/ops.js'),
  ]);
  v2.forEach(m => m.register?.(route));
  /* Old paths that were superseded → redirect so bookmarks keep working */
  const alias = (from, to) => route(from, () => { location.replace('#/' + to); return ''; });
  alias('finance/bank-recon', 'finance/bank-recon-live');
  alias('finance/cash-flow', 'finance/cash-flow-chart');
  alias('inventory/barcode', 'inventory/barcode-scan');
  alias('inventory/items', 'inventory/products');
  alias('sales/pipeline', 'crm/pipeline');
}

/* ---------- Boot ---------- */
async function boot() {
  const saved = getSavedSession();
  if (!saved) { renderLogin(); return; }
  /* an administrator may have deactivated this user or changed their role */
  const rec = (db.users || []).find(u => u.email === saved.email);
  if (rec && rec.status !== 'Active') { localStorage.removeItem('erp-session'); renderLogin(); toast('Signed out', 'Your account is no longer active.', 'warning', 5000); return; }
  if (rec) { saved.role = rec.role; saved.name = rec.name; }
  setSession(saved);
  await registerRoutes();
  renderShell();
  initDevConsole();
  setDevConsoleVisible(!!db.settings?.prefs?.devLog);
  if (!location.hash || location.hash === '#/' || location.hash === '#') location.hash = '#/' + (db.settings?.prefs?.landing || 'dashboard');
  initRouter();
  await renderRoute();
}

boot();

window.__db = db;
window.__navigate = navigate;
window.__clearSession = () => { localStorage.removeItem('erp-session'); location.reload(); };
