/* ============================================================
   SHELL — sidebar navigation, topbar, command palette (Ctrl/⌘ K),
   notifications drawer, quick-create menu, user menu.
   ============================================================ */
import { icon, toast, openModal, openDrawer, confirmDialog, menu, esc } from './components.js';
import { navigate, currentPath, hasRoute, refresh } from './router.js';
import { db, clearSession, setSession, getDemoUsers } from './state.js';
import { applyPermissions } from './permissions.js';
import { fmtCurrencyINR, initials } from './format.js';

/* ---------- Navigation model ---------- */
export const NAV = [
  { id: 'home', top: true, label: 'Dashboard', icon: 'home', path: 'dashboard' },
  { id: 'crm', label: 'CRM', icon: 'target', items: [
    { label: 'Lead dashboard', path: 'crm/overview' },
    { label: 'Leads', path: 'crm/leads' },
    { label: 'Sales pipeline', path: 'crm/pipeline' },
    { label: 'Opportunities', path: 'crm/opportunities' },
    { label: 'Follow-ups', path: 'crm/followups', badge: 'overdue' },
    { label: 'Contacts', path: 'crm/contacts' },
    { label: 'Campaigns', path: 'crm/campaigns' },
    { label: 'Lead capture form', path: 'crm/capture' },
    { label: 'Conversion insights', path: 'crm/insights' },
  ]},
  { id: 'sales', label: 'Sales', icon: 'tag', items: [
    { label: 'Customers', path: 'sales/customers' },
    { label: 'Products & services', path: 'sales/products' },
    { label: 'Quotations', path: 'sales/quotations' },
    { label: 'Sales orders', path: 'sales/orders' },
    { label: 'Invoices', path: 'sales/invoices' },
    { label: 'Sales returns', path: 'sales/returns' },
    { label: 'Customer 360°', path: 'views/customer-360' },
  ]},
  { id: 'purchasing', label: 'Purchasing', icon: 'truck', items: [
    { label: 'Requisitions', path: 'purchasing/prs' },
    { label: 'RFQ comparison', path: 'purchasing/rfq' },
    { label: 'Purchase orders', path: 'purchasing/po' },
    { label: 'Goods receipt', path: 'purchasing/grn' },
    { label: 'Vendor invoices', path: 'purchasing/vi' },
    { label: '3-way match', path: 'purchasing/match' },
    { label: 'Match queue', path: 'finance/three-way-live' },
    { label: 'Vendor 360°', path: 'views/vendor-360' },
  ]},
  { id: 'inventory', label: 'Inventory', icon: 'package', items: [
    { label: 'Products', path: 'inventory/products' },
    { label: 'Categories', path: 'inventory/categories' },
    { label: 'Stock levels', path: 'inventory/stock', badge: 'lowstock' },
    { label: 'Warehouses', path: 'inventory/warehouses' },
    { label: 'Stock movements', path: 'inventory/movements' },
    { label: 'Suppliers', path: 'inventory/suppliers' },
    { label: 'Inventory valuation', path: 'inventory/valuation' },
    { label: 'Batch & serial', path: 'inventory/batch-serial' },
    { label: 'Cycle count', path: 'inventory/cycle-count' },
    { label: 'Barcode scanner', path: 'inventory/barcode-scan' },
    { label: 'Item 360°', path: 'views/item-360' },
  ]},
  { id: 'mfg', label: 'Manufacturing', icon: 'factory', items: [
    { label: 'Bill of materials', path: 'manufacturing/bom' },
    { label: 'Production orders', path: 'manufacturing/production' },
    { label: 'Work centers', path: 'manufacturing/wc' },
    { label: 'Capacity', path: 'manufacturing/capacity' },
    { label: 'Routing', path: 'manufacturing/routing' },
    { label: 'Machines', path: 'manufacturing/machines' },
    { label: 'Quality control', path: 'manufacturing/qc' },
    { label: 'OEE monitor', path: 'manufacturing/oee' },
    { label: 'Machine 360°', path: 'views/machine-360' },
  ]},
  { id: 'scm', label: 'Supply chain', icon: 'git-branch', items: [
    { label: 'Demand forecast', path: 'supply-chain/forecast' },
    { label: 'MRP', path: 'supply-chain/mrp' },
    { label: 'Replenishment', path: 'supply-chain/replenishment' },
    { label: 'Supplier lead time', path: 'supply-chain/lead-time' },
  ]},
  { id: 'finance', label: 'Finance', icon: 'wallet', items: [
    { label: 'Finance overview', path: 'finance/overview' },
    { label: 'Income', path: 'finance/income' },
    { label: 'Expenses', path: 'finance/expenses' },
    { label: 'Payments', path: 'finance/payments' },
    { label: 'Receivables', path: 'finance/ar' },
    { label: 'Payables', path: 'finance/ap' },
    { label: 'General ledger', path: 'finance/gl' },
    { label: 'Bank reconciliation', path: 'finance/bank-recon-live' },
    { label: 'Cash flow', path: 'finance/cash-flow-chart' },
    { label: 'Fixed assets', path: 'finance/assets' },
    { label: 'Tax & GST', path: 'finance/tax' },
  ]},
  { id: 'hr', label: 'HR', icon: 'users', items: [
    { label: 'Employees', path: 'hrms/employees' },
    { label: 'Departments', path: 'hrms/departments' },
    { label: 'Attendance', path: 'hrms/attendance' },
    { label: 'Leave', path: 'hrms/leave' },
    { label: 'Payroll', path: 'hrms/payroll' },
    { label: 'Performance', path: 'hrms/performance' },
    { label: 'Recruitment', path: 'hrms/recruitment' },
    { label: 'Training', path: 'hrms/training' },
    { label: 'Employee 360°', path: 'views/employee-360' },
  ]},
  { id: 'reports', top: true, label: 'Reports', icon: 'bar-chart', path: 'reports' },
  { id: 'ai', label: 'Intelligence', icon: 'sparkles', items: [
    { label: 'AI copilot', path: 'ai/copilot' },
    { label: 'Alerts', path: 'ai/alerts' },
    { label: 'Automation rules', path: 'ai/automation' },
    { label: 'Insights', path: 'ai/insights' },
  ]},
  { id: 'admin', label: 'Administration', icon: 'shield', items: [
    { label: 'Settings', path: 'settings' },
    { label: 'Users', path: 'admin/users' },
    { label: 'Roles & permissions', path: 'admin/roles-matrix' },
    { label: 'Audit trail', path: 'admin/audit' },
    { label: 'Integrations', path: 'admin/integrations' },
    { label: 'System settings', path: 'admin/settings' },
  ]},
];

export function allNavItems() {
  const out = [];
  NAV.forEach(g => g.top ? out.push({ ...g, group: '' }) : g.items.forEach(it => out.push({ ...it, group: g.label, groupId: g.id, icon: g.icon })));
  return out;
}
function findNav(path) {
  const items = allNavItems();
  let best = null;
  items.forEach(it => { if (path === it.path || path.startsWith(it.path + '/')) { if (!best || it.path.length > best.path.length) best = it; } });
  return best;
}

/* ---------- Quick-create registry (modules register their own forms) ---------- */
const QUICK = [];
export function registerQuickAction(a) { if (!QUICK.find(q => q.id === a.id)) QUICK.push(a); }

/* ---------- Page crumb (detail pages set their record name) ---------- */
let extraCrumb = '';
export function setCrumb(label) { extraCrumb = label; updateCrumb(); }

/* ---------- Badges ---------- */
function badgeCount(kind) {
  if (kind === 'overdue') {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    return (db.followUps || []).filter(f => !f.done && new Date(f.due) < t0).length;
  }
  if (kind === 'lowstock') return (db.items || []).filter(i => i.stock != null && i.stock < (i.safety || 0)).length;
  return 0;
}

/* ---------- Render ---------- */
const NAV_KEY = 'erp-nav-open';
const getOpen = () => { try { return new Set(JSON.parse(localStorage.getItem(NAV_KEY) || '["crm"]')); } catch { return new Set(['crm']); } };
const saveOpen = s => localStorage.setItem(NAV_KEY, JSON.stringify([...s]));
let globalBound = false;

export function renderShell() {
  const s = window.__session || {};
  const app = document.getElementById('app');
  app.className = 'app' + (localStorage.getItem('erp-sidebar') === 'collapsed' ? ' sidebar-collapsed' : '');
  const company = db.settings?.company?.name || 'Acme Industries';
  app.innerHTML = `
    <aside class="sidebar" id="sidebar" aria-label="Main navigation">
      <div class="sidebar-brand">
        <div class="sidebar-brand-logo">${icon('layers', 17)}</div>
        <div class="sidebar-brand-name"><b>ERP Platform</b><span class="truncate">${esc(company)}</span></div>
      </div>
      <nav class="sidebar-nav" id="sidebarNav"></nav>
      <div class="sidebar-footer" title="All data is demo data stored in this browser"><span class="dot"></span><span>Demo data · saved in this browser</span></div>
    </aside>
    <div class="mobile-backdrop" id="mobileBackdrop"></div>
    <header class="topbar">
      <div class="topbar-left">
        <button class="icon-btn" id="sidebarToggle" aria-label="Toggle navigation">${icon('sidebar', 18)}</button>
        <nav class="breadcrumb" id="breadcrumb" aria-label="Breadcrumb"></nav>
      </div>
      <button class="search-trigger" id="globalSearch" aria-label="Search (Ctrl K)">${icon('search', 15)} <span class="label">Search records, pages, actions…</span> <kbd>Ctrl K</kbd></button>
      <div class="topbar-right">
        <button class="btn btn-primary btn-sm hide-sm" id="quickCreate" aria-haspopup="menu">${icon('plus', 14)} New</button>
        <span class="topbar-divider"></span>
        <button class="icon-btn" id="themeToggleTop" aria-label="Toggle dark mode"></button>
        <button class="icon-btn" id="notifBtn" aria-label="Notifications"></button>
        <button class="user-chip" id="userChip" aria-haspopup="menu">
          <div class="avatar">${esc(initials(s.name || 'U'))}</div>
          <div class="user-meta"><span class="name">${esc(s.name || 'User')}</span><span class="role">${esc(s.role || '')}</span></div>
          ${icon('chevron-down', 14)}
        </button>
      </div>
    </header>
    <main class="content" id="content-area" tabindex="-1"></main>`;

  renderNav();
  updateBell();
  setTheme(localStorage.getItem('erp-theme') === 'dark', false);

  document.getElementById('sidebarToggle').onclick = () => {
    if (matchMedia('(max-width: 768px)').matches) {
      document.getElementById('sidebar').classList.toggle('open');
      document.getElementById('mobileBackdrop').classList.toggle('open');
    } else {
      app.classList.toggle('sidebar-collapsed');
      localStorage.setItem('erp-sidebar', app.classList.contains('sidebar-collapsed') ? 'collapsed' : 'open');
    }
  };
  document.getElementById('mobileBackdrop').onclick = closeMobileNav;
  document.getElementById('themeToggleTop').onclick = () => {
    const dark = document.documentElement.getAttribute('data-theme') !== 'dark';
    setTheme(dark, true);
  };
  document.getElementById('notifBtn').onclick = openNotifications;
  document.getElementById('globalSearch').onclick = openSearch;
  document.getElementById('quickCreate').onclick = e => menu(e.currentTarget, [{ header: 'Create new' }, ...QUICK.map(q => ({ label: q.label, icon: q.icon, onClick: q.run }))]);
  document.getElementById('userChip').onclick = e => openUserMenu(e.currentTarget);

  if (!globalBound) {
    globalBound = true;
    document.addEventListener('route-rendered', () => { closeMobileNav(); markActive(); updateCrumb(); applyPermissions(); updateBadges(); updateBell(); });
    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
      else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector('.modal-backdrop')) { e.preventDefault(); openSearch(); }
    });
    window.addEventListener('hashchange', () => { extraCrumb = ''; });
  }
}

function closeMobileNav() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('mobileBackdrop')?.classList.remove('open');
}

function renderNav() {
  const open = getOpen();
  const cur = findNav(currentPath());
  if (cur?.groupId) open.add(cur.groupId);
  const el = document.getElementById('sidebarNav');
  el.innerHTML = NAV.map(g => g.top ? `
    <a class="nav-item top" href="#/${g.path}" data-path="${g.path}" title="${g.label}">
      <span class="nav-icon">${icon(g.icon, 18)}</span><span class="nav-label">${g.label}</span>
    </a>` : `
    <div class="nav-group ${open.has(g.id) ? 'open' : ''}" data-group="${g.id}">
      <button class="nav-group-title" data-toggle="${g.id}" aria-expanded="${open.has(g.id)}" title="${g.label}">
        <span class="nav-icon">${icon(g.icon, 18)}</span><span class="label">${g.label}</span><span class="chev">${icon('chevron-right', 14)}</span>
      </button>
      <div class="nav-group-items">
        ${g.items.map(it => `<a class="nav-item" href="#/${it.path}" data-path="${it.path}"><span class="nav-label">${it.label}</span>${it.badge ? `<span class="count-badge alert hidden" data-badge="${it.badge}"></span>` : ''}</a>`).join('')}
      </div>
    </div>`).join('');

  el.onclick = e => {
    const t = e.target.closest('[data-toggle]');
    if (!t) return;
    const app = document.getElementById('app');
    const railMode = (app.classList.contains('sidebar-collapsed') || matchMedia('(max-width: 1024px) and (min-width: 769px)').matches);
    if (railMode) { showFlyout(t, NAV.find(g => g.id === t.dataset.toggle)); return; }
    const grp = t.parentElement; grp.classList.toggle('open');
    t.setAttribute('aria-expanded', grp.classList.contains('open'));
    const s = getOpen(); grp.classList.contains('open') ? s.add(t.dataset.toggle) : s.delete(t.dataset.toggle); saveOpen(s);
  };
  markActive(); updateBadges();
}

function showFlyout(anchor, group) {
  document.querySelector('.nav-flyout')?.remove();
  const f = document.createElement('div');
  f.className = 'nav-flyout';
  const cur = currentPath();
  f.innerHTML = `<div class="flyout-title">${group.label}</div>${group.items.map(it => `<a class="nav-item ${cur === it.path ? 'active' : ''}" href="#/${it.path}">${it.label}</a>`).join('')}`;
  document.body.appendChild(f);
  const r = anchor.getBoundingClientRect();
  f.style.left = (r.right + 6) + 'px';
  f.style.top = Math.min(r.top, innerHeight - f.offsetHeight - 8) + 'px';
  const close = e => { if (!f.contains(e.target) && !anchor.contains(e.target)) { f.remove(); document.removeEventListener('mousedown', close); } };
  setTimeout(() => document.addEventListener('mousedown', close), 0);
  f.addEventListener('click', e => { if (e.target.closest('a')) f.remove(); });
}

function markActive() {
  const cur = findNav(currentPath());
  document.querySelectorAll('.sidebar .nav-item[data-path]').forEach(a => {
    const on = !!cur && a.dataset.path === cur.path;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('.nav-group').forEach(g => {
    const has = !!g.querySelector('.nav-item.active');
    g.classList.toggle('has-active', has);
    // accordion: on navigation, the group holding the current page is the open one
    g.classList.toggle('open', has);
    g.querySelector('.nav-group-title')?.setAttribute('aria-expanded', String(has));
  });
  document.querySelector('.sidebar .nav-item.active')?.scrollIntoView({ block: 'nearest' });
}

function updateBadges() {
  document.querySelectorAll('[data-badge]').forEach(b => {
    const n = badgeCount(b.dataset.badge);
    b.textContent = n; b.classList.toggle('hidden', !n);
    b.title = b.dataset.badge === 'overdue' ? `${n} overdue follow-ups` : `${n} items below safety stock`;
  });
}

function updateCrumb() {
  const el = document.getElementById('breadcrumb'); if (!el) return;
  const path = currentPath();
  const it = findNav(path);
  const parts = [];
  if (it?.group) parts.push(`<span>${it.group}</span>`);
  if (it) parts.push(extraCrumb && path !== it.path ? `<a href="#/${it.path}">${it.label}</a>` : `<span class="breadcrumb-current">${it.label}</span>`);
  if (extraCrumb && (!it || path !== it.path)) parts.push(`<span class="breadcrumb-current">${esc(extraCrumb)}</span>`);
  el.innerHTML = parts.join(`<span class="breadcrumb-sep">${icon('chevron-right', 13)}</span>`);
  document.title = `${extraCrumb || it?.label || 'ERP'} · ERP Platform`;
}

function setTheme(dark, announce) {
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  localStorage.setItem('erp-theme', dark ? 'dark' : 'light');
  const b = document.getElementById('themeToggleTop');
  if (b) { b.innerHTML = icon(dark ? 'sun' : 'moon', 18); b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); b.title = b.getAttribute('aria-label'); }
  if (announce) refresh(); // re-draw charts with the new theme colours
}

/* ---------- Notifications ---------- */
function liveAlerts() {
  const out = [];
  const od = badgeCount('overdue');
  if (od) out.push({ level: 'critical', title: `${od} overdue follow-up${od > 1 ? 's' : ''}`, msg: 'Leads are waiting for a call or reply.', link: 'crm/followups' });
  const ls = badgeCount('lowstock');
  if (ls) out.push({ level: 'warning', title: `${ls} item${ls > 1 ? 's' : ''} below safety stock`, msg: 'Review stock levels and raise requisitions.', link: 'inventory/stock' });
  const overdueInv = (db.customerInvoices || []).filter(i => i.status === 'Overdue');
  if (overdueInv.length) out.push({ level: 'attention', title: `${overdueInv.length} customer invoices overdue`, msg: `${fmtCurrencyINR(overdueInv.reduce((s, i) => s + i.amount - (i.paid || 0), 0))} to collect.`, link: 'finance/ar' });
  const pendExp = (db.expenses || []).filter(e => e.status === 'Pending').length;
  if (pendExp) out.push({ level: 'info', title: `${pendExp} expense claims to approve`, msg: 'Submitted by your team this week.', link: 'finance/expenses' });
  return out;
}
function updateBell() {
  const b = document.getElementById('notifBtn'); if (!b) return;
  const n = db.notifications.filter(x => !x.read).length + liveAlerts().filter(a => a.level === 'critical').length;
  b.innerHTML = icon('bell', 18) + (n ? `<span class="badge-dot">${n > 9 ? '9+' : n}</span>` : '');
  b.setAttribute('aria-label', `Notifications${n ? `, ${n} unread` : ''}`);
}
function timeAgo(iso) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24); return d === 1 ? 'yesterday' : `${d} days ago`;
}
const LVL_ICON = { critical: 'alert-circle', warning: 'alert-triangle', attention: 'clock', info: 'info', success: 'check-circle' };

function openNotifications() {
  let tab = 'all';
  const d = openDrawer({ title: 'Notifications', width: '420px', footer: `<button class="btn btn-ghost btn-sm" data-markall>${icon('check', 14)} Mark all as read</button><button class="btn btn-secondary btn-sm" data-prefs>Notification settings</button>` });
  const draw = () => {
    const live = liveAlerts();
    const list = db.notifications.filter(n => tab === 'all' || !n.read).sort((a, b) => b.ts.localeCompare(a.ts));
    d.body.innerHTML = `
      ${live.length ? `<div class="menu-label" style="padding-left:0">Needs attention</div>
        <div class="list mb-4">${live.map(a => `<div class="list-row clickable" data-link="${a.link}" style="padding:10px 8px"><span class="icon-tile ${a.level}">${icon(LVL_ICON[a.level], 16)}</span><div class="grow"><div class="title">${esc(a.title)}</div><div class="sub">${esc(a.msg)}</div></div>${icon('chevron-right', 15)}</div>`).join('')}</div>` : ''}
      <div class="segmented mb-3"><button class="${tab === 'all' ? 'active' : ''}" data-tab="all">All</button><button class="${tab === 'unread' ? 'active' : ''}" data-tab="unread">Unread (${db.notifications.filter(n => !n.read).length})</button></div>
      <div class="list">${list.length ? list.map(n => `
        <div class="list-row clickable" data-nid="${n.id}" data-link="${n.link || ''}" style="padding:10px 8px;${n.read ? '' : 'background:var(--surface-alt)'}">
          <span class="icon-tile ${n.level}">${icon(LVL_ICON[n.level] || 'info', 16)}</span>
          <div class="grow"><div class="title">${esc(n.title)} ${n.read ? '' : '<span class="chip chip-info" style="height:18px;margin-left:4px">New</span>'}</div><div class="sub">${esc(n.msg)}</div><div class="sub" style="color:var(--text-faint)">${timeAgo(n.ts)}</div></div>
        </div>`).join('') : `<div class="empty" style="padding:24px"><div class="empty-title">You're all caught up</div><div class="empty-desc">New alerts about leads, stock and approvals appear here.</div></div>`}</div>`;
  };
  draw();
  d.el.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; draw(); return; }
    const row = e.target.closest('[data-link]');
    if (row) {
      const n = db.notifications.find(x => x.id === row.dataset.nid); if (n) n.read = true;
      updateBell();
      if (row.dataset.link) { d.close(); navigate(row.dataset.link); } else draw();
    }
  });
  d.el.querySelector('[data-markall]').onclick = () => { db.notifications.forEach(n => n.read = true); updateBell(); draw(); toast('Marked as read', 'All notifications are marked as read', 'success', 1800); };
  d.el.querySelector('[data-prefs]').onclick = () => { d.close(); navigate('settings/notifications'); };
}

/* ---------- User menu ---------- */
function openUserMenu(anchor) {
  const s = window.__session || {};
  menu(anchor, [
    { header: `${s.name} · ${s.email}` },
    { label: 'My profile', icon: 'user', onClick: () => navigate('settings/profile') },
    { label: 'Settings', icon: 'settings', onClick: () => navigate('settings') },
    { label: 'Keyboard shortcuts', icon: 'grid', hint: '?', onClick: showShortcuts },
    'sep',
    { label: 'Switch demo role…', icon: 'refresh-cw', onClick: switchRole },
    'sep',
    { label: 'Sign out', icon: 'log-out', danger: true, onClick: signOut },
  ]);
}
function showShortcuts() {
  openModal({ title: 'Keyboard shortcuts', size: '420px', body: `<dl class="dl">
    <dt><kbd>Ctrl</kbd> <kbd>K</kbd> or <kbd>/</kbd></dt><dd>Search records, pages and actions</dd>
    <dt><kbd>Esc</kbd></dt><dd>Close dialog, drawer or menu</dd>
    <dt><kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd></dt><dd>Move and choose in search and dropdowns</dd>
    <dt><kbd>Tab</kbd></dt><dd>Move between fields; sortable column headers respond to Enter</dd></dl>` });
}
function switchRole() {
  const users = getDemoUsers(); const s = window.__session || {};
  const m = openModal({ title: 'Switch demo role', size: '460px', body: `
    <p class="text-muted text-sm">Roles change which actions are enabled (for example, only the CFO can post financial entries). This is a demo switch — real sign-in would use your company's identity provider.</p>
    <div class="list">${users.map(u => `<button class="list-row clickable" data-email="${u.email}" style="width:100%;text-align:left;padding:10px 8px"><span class="avatar-md">${esc(initials(u.name))}</span><div class="grow"><div class="title">${esc(u.role)}</div><div class="sub">${esc(u.name)} · ${esc(u.email)}</div></div>${u.email === s.email ? '<span class="chip chip-brand">Current</span>' : ''}</button>`).join('')}</div>` });
  m.el.addEventListener('click', e => {
    const b = e.target.closest('[data-email]'); if (!b) return;
    const u = users.find(x => x.email === b.dataset.email);
    setSession(u); localStorage.setItem('erp-session', JSON.stringify(u));
    m.close(); renderShell(); refresh();
    toast('Role switched', `You're now viewing as ${u.role}`, 'success', 2000);
  });
}
async function signOut() {
  const ok = await confirmDialog({ title: 'Sign out?', message: 'Your demo data stays saved in this browser.', confirmText: 'Sign out', variant: 'primary' });
  if (!ok) return;
  clearSession(); localStorage.removeItem('erp-session'); location.hash = ''; location.reload();
}

/* ---------- Command palette ---------- */
function searchIndex(q) {
  const ql = q.toLowerCase();
  const has = (...v) => v.some(x => String(x || '').toLowerCase().includes(ql));
  const groups = [];
  const pages = allNavItems().filter(it => has(it.label, it.group)).slice(0, 6).map(it => ({ icon: it.icon || 'file-text', label: it.label, meta: it.group || 'Page', go: () => navigate(it.path) }));
  if (pages.length) groups.push(['Pages', pages]);
  const actions = QUICK.filter(a => has(a.label, 'new create add')).slice(0, 4).map(a => ({ icon: a.icon, label: a.label, meta: 'Action', go: a.run }));
  if (actions.length) groups.push(['Actions', actions]);
  if (q.length >= 2) {
    const rec = [];
    (db.leads || []).forEach(l => { if (has(l.name, l.company, l.id, l.email, l.phone)) rec.push({ icon: 'target', label: `${l.company || l.name}`, meta: `Lead · ${l.name} · ${l.stage}`, go: () => navigate(`crm/leads/${l.id}`) }); });
    db.customers.forEach(c => { if (has(c.name, c.id, c.contact, c.gst)) rec.push({ icon: 'building', label: c.name, meta: `Customer · ${c.id}`, go: () => navigate(`sales/customers/${c.id}`) }); });
    (db.contacts || []).forEach(c => { if (has(c.name, c.email)) rec.push({ icon: 'user', label: c.name, meta: `Contact · ${c.company}`, go: () => navigate('crm/contacts') }); });
    db.items.forEach(i => { if (has(i.name, i.code)) rec.push({ icon: 'package', label: i.name, meta: `Product · ${i.code}`, go: () => navigate(`inventory/products/${i.code}`) }); });
    db.vendors.forEach(v => { if (has(v.name, v.id, v.contact)) rec.push({ icon: 'truck', label: v.name, meta: `Supplier · ${v.id}`, go: () => navigate('inventory/suppliers') }); });
    db.employees.forEach(e => { if (has(e.name, e.id, e.email, e.designation)) rec.push({ icon: 'users', label: e.name, meta: `Employee · ${e.designation}`, go: () => navigate(`hrms/employees/${e.id}`) }); });
    db.customerInvoices.forEach(i => { if (has(i.id, i.customer)) rec.push({ icon: 'receipt', label: i.id, meta: `Invoice · ${i.customer} · ${fmtCurrencyINR(i.amount)}`, go: () => navigate(`sales/invoices/${i.id}`) }); });
    db.quotations.forEach(i => { if (has(i.id)) rec.push({ icon: 'file-text', label: i.id, meta: `Quotation · ${i.customer}`, go: () => navigate(`sales/quotations/${i.id}`) }); });
    db.salesOrders.forEach(i => { if (has(i.id)) rec.push({ icon: 'clipboard', label: i.id, meta: `Sales order · ${i.customer}`, go: () => navigate(`sales/orders/${i.id}`) }); });
    db.purchaseOrders.forEach(p => { if (has(p.id, p.vendor)) rec.push({ icon: 'clipboard', label: p.id, meta: `Purchase order · ${p.vendor}`, go: () => navigate('purchasing/po') }); });
    (db.expenses || []).forEach(x => { if (has(x.id, x.payee)) rec.push({ icon: 'receipt', label: `${x.payee}`, meta: `Expense · ${x.id} · ${fmtCurrencyINR(x.amount)}`, go: () => navigate('finance/expenses') }); });
    if (rec.length) groups.push(['Records', rec.slice(0, 12)]);
  }
  return groups;
}

function openSearch() {
  if (document.querySelector('.cmdk')) return;
  const m = openModal({
    className: 'cmdk', size: '620px', header: false,
    body: `<div class="cmdk-input">${icon('search', 18)}<input id="cmdkInput" placeholder="Search leads, customers, invoices, products, pages…" aria-label="Search" autocomplete="off" autofocus><kbd>Esc</kbd></div>
      <div class="cmdk-results" id="cmdkResults" role="listbox"></div>
      <div class="cmdk-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></div>`,
  });
  const input = m.el.querySelector('#cmdkInput'), res = m.el.querySelector('#cmdkResults');
  let flat = [], active = 0;
  const draw = () => {
    const q = input.value.trim();
    const groups = q ? searchIndex(q) : [['Jump to', ['crm/leads', 'crm/pipeline', 'crm/followups', 'sales/invoices', 'inventory/stock', 'finance/expenses', 'reports'].map(p => { const it = allNavItems().find(x => x.path === p); return { icon: it.icon, label: it.label, meta: it.group || 'Page', go: () => navigate(p) }; })], ['Create', QUICK.slice(0, 5).map(a => ({ icon: a.icon, label: a.label, meta: 'Action', go: a.run }))]];
    flat = groups.flatMap(g => g[1]);
    if (active >= flat.length) active = 0;
    let i = -1;
    res.innerHTML = flat.length ? groups.map(([g, items]) => `<div class="cmdk-group">${g}</div>${items.map(it => { i++; return `<div class="cmdk-item ${i === active ? 'active' : ''}" data-i="${i}" role="option">${icon(it.icon, 16)}<span class="truncate">${esc(it.label)}</span><span class="meta">${esc(it.meta)}</span></div>`; }).join('')}`).join('')
      : `<div class="empty" style="padding:28px"><div class="empty-title">No results for “${esc(q)}”</div><div class="empty-desc">Try a customer name, lead company, invoice number (INV-…) or product code.</div></div>`;
    res.querySelector('.cmdk-item.active')?.scrollIntoView({ block: 'nearest' });
  };
  const go = i => { const it = flat[i]; if (!it) return; m.close(); it.go(); };
  input.addEventListener('input', () => { active = 0; draw(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, flat.length - 1); draw(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); draw(); }
    if (e.key === 'Enter') { e.preventDefault(); go(active); }
  });
  res.addEventListener('click', e => { const it = e.target.closest('[data-i]'); if (it) go(Number(it.dataset.i)); });
  res.addEventListener('mousemove', e => { const it = e.target.closest('[data-i]'); if (it && Number(it.dataset.i) !== active) { active = Number(it.dataset.i); res.querySelectorAll('.cmdk-item').forEach(x => x.classList.toggle('active', Number(x.dataset.i) === active)); } });
  draw();
}

export { openSearch, updateBadges, updateBell };
