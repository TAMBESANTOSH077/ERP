/* ============================================================
   ADMINISTRATION — Users, Roles & permissions (editable matrix),
   Permission check, System settings.
   ============================================================ */
import { icon, esc, toast, formModal, confirmDialog, pageHeader, statusChip, autoChip, avatar, smartTable, kpiCard, demoNotice } from '../../components.js';
import { refresh, navigate, onMount } from '../../router.js';
import { db, audit, nextId, setSession } from '../../state.js';
import { logContract } from '../../api-contract.js';
import { fmtCurrencyINR, isoDate } from '../../format.js';
import { registerQuickAction, renderShell } from '../../shell.js';
import { crudPage, MODULES, ACTIONS, allowed, denyReason, statusCol } from './crud.js';

const role = () => window.__session?.role;
const roleNames = () => (db.roles || []).map(r => r.name);
const adminRoles = () => (db.roles || []).filter(r => r.perms?.admin?.includes('edit')).map(r => r.name);
const activeAdmins = (except) => db.users.filter(u => u !== except && u.status === 'Active' && adminRoles().includes(u.role));

/* ============================ USERS ============================ */
const users = crudPage({
  module: 'admin', coll: 'users', idPrefix: 'USR', entity: 'User', api: '/api/admin/users', title: 'Users', noun: ['user', 'users'], icon: 'users',
  label: r => r.name,
  subtitle: rows => `${rows.filter(u => u.status === 'Active').length} active · ${rows.filter(u => u.status === 'Invited').length} invited · ${rows.filter(u => u.status === 'Inactive').length} deactivated`,
  formIntro: 'New users sign in with their email and the temporary password below. In this demo every account can also use the password “demo”.',
  defaults: () => ({ status: 'Active', role: 'Sales Manager', mfa: false, password: 'demo' }),
  fields: [
    { name: 'name', label: 'Full name', required: true },
    { name: 'email', label: 'Work email', type: 'email', required: true, validateUnique: true },
    { name: 'phone', label: 'Mobile', type: 'tel' },
    { name: 'dept', label: 'Department', type: 'select', options: () => (db.departments || []).map(d => d.name) },
    { name: 'role', label: 'Role', type: 'select', required: true, options: roleNames, hint: 'Controls what the user can view, create, edit, delete, approve and export' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['Active', 'Invited', 'Inactive'] },
    { name: 'password', label: 'Temporary password', createOnly: true, hideInView: true, required: true, validate: v => v.length < 4 ? 'Use at least 4 characters' : '' },
    { name: 'mfa', label: 'Require two-factor sign-in', type: 'checkbox' },
  ],
  validateRecord: (d, old) => {
    if (old && old.email === window.__session?.email && d.status !== 'Active') return 'You cannot deactivate your own account.';
    if (old && adminRoles().includes(old.role) && (!adminRoles().includes(d.role) || d.status !== 'Active') && !activeAdmins(old).length) return 'At least one active user must keep administrator rights.';
    return '';
  },
  transform: (o, old) => { if (old) delete o.password; return { ...o, lastLogin: old?.lastLogin || '—' }; },
  afterSave: (u) => { if (u.email === window.__session?.email) { const s = { ...window.__session, name: u.name, role: u.role }; setSession(s); localStorage.setItem('erp-session', JSON.stringify(s)); renderShell(); } },
  canDelete: u => u.email === window.__session?.email ? 'You cannot delete your own account.' : adminRoles().includes(u.role) && !activeAdmins(u).length ? 'This is the last administrator. Give someone else administrator rights first.' : true,
  deleteMessage: u => `${esc(u.name)} will no longer be able to sign in. Their past activity stays in the audit trail. Consider deactivating instead.`,
  columns: [
    { label: 'User', key: 'name', render: u => `<span class="person">${avatar(u.name)}<span><div class="cell-title">${esc(u.name)}${u.email === window.__session?.email ? ' <span class="tag">You</span>' : ''}</div><div class="cell-sub">${esc(u.email)}</div></span></span>` },
    { label: 'Role', key: 'role', render: u => `<a href="#/admin/roles-matrix" onclick="window.__pickRole='${esc(u.role)}'">${esc(u.role)}</a>` },
    { label: 'Department', key: 'dept' },
    { label: '2FA', key: 'mfa', render: u => u.mfa ? statusChip('success', 'On') : '<span class="text-faint">Off</span>', csv: u => u.mfa ? 'On' : 'Off' },
    { label: 'Last sign-in', key: 'lastLogin' },
    statusCol(),
  ],
  filters: [{ key: 'role', label: 'Role', options: roleNames }, { key: 'status', label: 'Status', options: ['Active', 'Invited', 'Inactive'] }],
  initialSort: { key: 'name', dir: 'asc' },
  kpis: rows => [
    { label: 'Active users', value: rows.filter(u => u.status === 'Active').length, icon: 'user-check' },
    { label: 'Pending invitations', value: rows.filter(u => u.status === 'Invited').length, icon: 'mail' },
    { label: 'Roles in use', value: new Set(rows.map(u => u.role)).size, icon: 'shield', href: 'admin/roles-matrix' },
    { label: 'Two-factor enabled', display: `${Math.round(rows.filter(u => u.mfa).length / Math.max(1, rows.length) * 100)}%`, icon: 'lock' },
  ],
  rowActions: (u, api) => [
    u.status !== 'Active' ? { label: u.status === 'Invited' ? 'Activate (accept invite)' : 'Reactivate', icon: 'user-check', onClick: () => api.setStatus(u, 'Active') } : { label: 'Deactivate', icon: 'lock', onClick: () => { if (u.email === window.__session?.email) { toast('Not allowed', 'You cannot deactivate your own account.', 'warning'); return; } if (adminRoles().includes(u.role) && !activeAdmins(u).length) { toast('Not allowed', 'At least one active administrator is required.', 'warning'); return; } api.setStatus(u, 'Inactive'); } },
    { label: 'Change role…', icon: 'shield', onClick: () => api.openForm(u) },
    { label: 'Reset password', icon: 'refresh-cw', onClick: async () => { if (!api.guard('edit')) return; if (!await confirmDialog({ title: `Reset password for ${esc(u.name)}?`, message: 'A temporary password (“demo”) is set. In production a reset link would be emailed.', confirmText: 'Reset password' })) return; u.password = 'demo'; audit({ action: 'RESET_PASSWORD', entity: 'User', entityId: u.id }); logContract({ method: 'POST', path: `/api/admin/users/${u.id}/reset-password`, role: role() }); toast('Password reset', `${u.name} can sign in with “demo”`, 'success'); } },
    u.status === 'Invited' ? { label: 'Resend invitation', icon: 'mail', onClick: () => { logContract({ method: 'POST', path: `/api/admin/users/${u.id}/invite`, role: role() }); toast('Invitation noted', 'Email sending needs the email integration — logged in the API log.', 'info', 4000); } } : null,
    u.status === 'Active' && u.email !== window.__session?.email ? { label: 'Sign in as this user (demo)', icon: 'log-out', onClick: () => { const s = { id: u.id, name: u.name, email: u.email, role: u.role }; setSession(s); localStorage.setItem('erp-session', JSON.stringify(s)); renderShell(); navigate('dashboard'); toast('Viewing as ' + u.name, `${u.role} permissions now apply`, 'info', 3500); } } : null,
  ],
});

/* ============================ ROLES & PERMISSIONS ============================ */
let selRole = null;
function roleForm(r = null, base = null) {
  formModal({
    title: r ? `Edit role — ${esc(r.name)}` : 'New role', submitLabel: r ? 'Save' : 'Create role',
    fields: [
      { name: 'name', label: 'Role name', required: true, value: r?.name, readonly: r?.system, hint: r?.system ? 'Built-in role names cannot be changed' : '', validate: v => (db.roles.some(x => x !== r && x.name.toLowerCase() === v.toLowerCase()) ? 'A role with this name already exists' : '') },
      { name: 'desc', label: 'Description', value: r?.desc, placeholder: 'What this role is for' },
      ...(r ? [] : [{ name: 'basedOn', label: 'Start with permissions of', type: 'select', required: true, value: base || 'Sales Manager', options: roleNames() }]),
    ],
    onSubmit: d => {
      if (r) {
        const old = r.name; r.desc = d.desc;
        if (!r.system && d.name !== old) { r.name = d.name; db.users.forEach(u => { if (u.role === old) u.role = d.name; }); }
        audit({ action: 'UPDATE', entity: 'Role', entityId: r.id, prev: old, next: d.name });
        logContract({ method: 'PATCH', path: `/api/admin/roles/${r.id}`, body: d, role: role() });
        toast('Role saved', r.name, 'success');
      } else {
        const src = db.roles.find(x => x.name === d.basedOn);
        const nr = { id: nextId('ROLE'), name: d.name, desc: d.desc, system: false, basedOn: src?.basedOn || (src?.system ? src.name : 'Sales Manager'), perms: JSON.parse(JSON.stringify(src?.perms || {})) };
        db.roles.push(nr); selRole = nr.id;
        audit({ action: 'CREATE', entity: 'Role', entityId: nr.id, next: { name: nr.name, basedOn: d.basedOn } });
        logContract({ method: 'POST', path: '/api/admin/roles', body: { ...d, perms: nr.perms }, response: { id: nr.id }, role: role() });
        toast('Role created', `${nr.name} — adjust its permissions below`, 'success');
      }
      refresh();
    },
  });
}
function renderRoles() {
  const canEdit = allowed('admin', 'edit');
  if (window.__pickRole) { selRole = db.roles.find(r => r.name === window.__pickRole)?.id || selRole; window.__pickRole = null; }
  const r = db.roles.find(x => x.id === selRole) || db.roles[0]; selRole = r.id;
  const locked = r.name === 'Administrator' || !canEdit;
  const userCount = n => db.users.filter(u => u.role === n).length;
  onMount(root => {
    root.querySelector('#btnNewRole').onclick = () => { if (!canEdit) { toast('Not allowed', denyReason('admin', 'edit'), 'warning'); return; } roleForm(); };
    root.querySelectorAll('[data-role]').forEach(b => b.onclick = () => { selRole = b.dataset.role; refresh(); });
    root.querySelector('#bEditRole')?.addEventListener('click', () => roleForm(r));
    root.querySelector('#bDupRole')?.addEventListener('click', () => roleForm(null, r.name));
    root.querySelector('#bDelRole')?.addEventListener('click', async () => {
      if (r.system) { toast('Built-in role', 'Built-in roles cannot be deleted. You can change their permissions.', 'warning'); return; }
      if (userCount(r.name)) { toast('Role in use', `${userCount(r.name)} user(s) have this role. Move them to another role first.`, 'warning', 5000); return; }
      if (!await confirmDialog({ title: `Delete role ${esc(r.name)}?`, message: 'This cannot be undone.', confirmText: 'Delete role', variant: 'danger' })) return;
      db.roles.splice(db.roles.indexOf(r), 1); selRole = null;
      audit({ action: 'DELETE', entity: 'Role', entityId: r.id, prev: r.name }); logContract({ method: 'DELETE', path: `/api/admin/roles/${r.id}`, role: role() });
      toast('Role deleted', r.name, 'success'); refresh();
    });
    const grid = root.querySelector('#permGrid');
    grid.addEventListener('change', e => {
      const cb = e.target; if (!cb.dataset.m) return;
      const set = new Set(r.perms[cb.dataset.m] || []);
      if (cb.checked) { set.add(cb.dataset.a); if (cb.dataset.a !== 'view') set.add('view'); }
      else { set.delete(cb.dataset.a); if (cb.dataset.a === 'view') set.clear(); }
      r.perms[cb.dataset.m] = ACTIONS.map(a => a[0]).filter(a => set.has(a));
      grid.querySelectorAll(`[data-m="${cb.dataset.m}"]`).forEach(x => x.checked = set.has(x.dataset.a));
      root.querySelector('#unsaved').classList.remove('hidden');
    });
    root.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { if (locked) return; const a = b.dataset.col; const on = !MODULES.every(([m]) => r.perms[m]?.includes(a)); MODULES.forEach(([m]) => { const s = new Set(r.perms[m] || []); on ? (s.add(a), s.add('view')) : (s.delete(a), a === 'view' && s.clear()); r.perms[m] = ACTIONS.map(x => x[0]).filter(x => s.has(x)); }); refresh(); root.querySelector('#unsaved')?.classList.remove('hidden'); });
    root.querySelector('#bSavePerms')?.addEventListener('click', () => {
      audit({ action: 'PERMISSIONS', entity: 'Role', entityId: r.id, next: r.perms });
      logContract({ method: 'PUT', path: `/api/admin/roles/${r.id}/permissions`, body: r.perms, role: role() });
      root.querySelector('#unsaved').classList.add('hidden');
      if (r.name === role()) renderShell();
      toast('Permissions saved', `${r.name}: applies to ${userCount(r.name)} user(s) immediately`, 'success');
    });
  });
  return `
    ${pageHeader({ title: 'Roles & permissions', subtitle: 'Decide what each role can view, create, edit, delete, approve and export in every module.', actions: `<button class="btn btn-primary" id="btnNewRole" ${canEdit ? '' : 'disabled'}>${icon('plus', 15)} New role</button>` })}
    ${(db.settings.system.permissionMode || 'simple') !== 'roles' ? `<div class="notice">${icon('info', 16)}<div><b>Simple mode is on — everyone currently has full access.</b> The ticks below are saved but not applied. To limit people by role, switch to <a href="#/admin/settings">Role-based</a> in System settings.</div></div>` : demoNotice('Permissions apply immediately to buttons in the app. In production the server must enforce the same rules on every request.')}
    <div class="grid grid-side-main">
      <div class="card"><div class="card-header"><div class="card-title">Roles</div><span class="text-xs text-muted">${db.roles.length}</span></div><div class="card-body" style="padding:6px">
        ${db.roles.map(x => `<button class="list-row clickable" data-role="${x.id}" style="width:100%;text-align:left;padding:9px 10px;border:0;${x.id === r.id ? 'background:var(--brand-primary-soft);' : ''}"><span class="icon-tile ${x.id === r.id ? 'brand' : ''}">${icon('shield', 15)}</span><div class="grow"><div class="title">${esc(x.name)}</div><div class="sub">${userCount(x.name)} user${userCount(x.name) === 1 ? '' : 's'}${x.system ? ' · built-in' : ' · custom'}</div></div></button>`).join('')}
      </div></div>
      <div class="card">
        <div class="card-header"><div><div class="card-title">${esc(r.name)}</div><div class="card-subtitle">${esc(r.desc || '')}</div></div>
          <div class="flex gap-2"><span class="chip chip-warning hidden" id="unsaved">Unsaved changes</span>
            ${canEdit ? `<button class="btn btn-ghost btn-sm" id="bDupRole">${icon('copy', 13)} Duplicate</button><button class="btn btn-ghost btn-sm" id="bEditRole">${icon('edit', 13)} Rename</button>${r.system ? '' : `<button class="btn btn-danger-ghost btn-sm" id="bDelRole">${icon('trash', 13)} Delete</button>`}` : ''}
            ${locked ? '' : `<button class="btn btn-primary btn-sm" id="bSavePerms">${icon('check', 13)} Save permissions</button>`}</div></div>
        <div class="card-body flush">
          ${r.name === 'Administrator' ? `<div class="notice" style="margin:12px">${icon('lock', 16)}<div>The Administrator role always has full access so nobody can be locked out.</div></div>` : !canEdit ? `<div class="notice" style="margin:12px">${icon('lock', 16)}<div>${esc(denyReason('admin', 'edit'))}</div></div>` : ''}
          <table class="data-table perm-grid" id="permGrid"><thead><tr><th>Module</th>${ACTIONS.map(([a, l]) => `<th><button class="link-btn" style="color:var(--text-muted);font-weight:600" data-col="${a}" ${locked ? 'disabled' : ''} title="Toggle ${l} for all modules">${l}</button></th>`).join('')}</tr></thead>
            <tbody>${MODULES.map(([m, l]) => `<tr><td class="fw-600">${l}</td>${ACTIONS.map(([a]) => `<td><input type="checkbox" data-m="${m}" data-a="${a}" ${r.perms?.[m]?.includes(a) ? 'checked' : ''} ${locked ? 'disabled' : ''} aria-label="${l}: ${a}"></td>`).join('')}</tr>`).join('')}</tbody></table>
          <div class="text-xs text-faint" style="padding:10px 14px">Turning on any action also turns on View. Turning off View removes all actions for that module. Users with this role: ${db.users.filter(u => u.role === r.name).map(u => esc(u.name)).join(', ') || 'none'}.</div>
        </div>
      </div>
    </div>
    <h2 class="section-title">All roles at a glance</h2>
    <div class="table-wrap"><table class="data-table perm-grid"><thead><tr><th>Role</th>${MODULES.map(([, l]) => `<th style="font-size:11px">${l}</th>`).join('')}</tr></thead><tbody>
      ${db.roles.map(x => `<tr><td class="fw-600">${esc(x.name)}</td>${MODULES.map(([m]) => { const p = x.perms?.[m] || []; return `<td title="${p.join(', ') || 'No access'}">${p.length === ACTIONS.length ? '<span class="pill-yes">Full</span>' : p.length ? `<span class="text-sm">${p.length === 1 ? 'View' : p.length + ' of 6'}</span>` : '<span class="pill-no">—</span>'}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>`;
}

/* ============================ PERMISSION CHECK ============================ */
let pc = { user: '', module: 'hr', action: 'create' };
function renderPermCheck() {
  const u = db.users.find(x => x.id === pc.user) || db.users[0]; pc.user = u.id;
  const r = db.roles.find(x => x.name === u.role);
  const ok = u.status === 'Active' && !!r?.perms?.[pc.module]?.includes(pc.action);
  const why = u.status !== 'Active' ? `The account is ${u.status.toLowerCase()}, so the user cannot sign in at all.` : !r ? `The role “${u.role}” no longer exists.` : ok ? `The ${r.name} role includes “${pc.action}” for ${MODULES.find(m => m[0] === pc.module)[1]}.` : `The ${r.name} role does not include “${pc.action}” for ${MODULES.find(m => m[0] === pc.module)[1]}.`;
  onMount(root => {
    ['user', 'module', 'action'].forEach(k => root.querySelector(`#pc_${k}`).onchange = e => { pc[k] = e.target.value; refresh(); });
    root.querySelector('#pcEdit')?.addEventListener('click', () => { window.__pickRole = u.role; navigate('admin/roles-matrix'); });
  });
  return `
    ${pageHeader({ title: 'Permission check', subtitle: 'Answer “can this person do this?” and see every permission a user has.' })}
    <div class="card mb-4"><div class="card-body">
      <div class="form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="field"><label for="pc_user">User</label><select class="select" id="pc_user" data-searchable>${db.users.map(x => `<option value="${x.id}" ${x.id === u.id ? 'selected' : ''}>${esc(x.name)} — ${esc(x.role)}</option>`).join('')}</select></div>
        <div class="field"><label for="pc_module">Module</label><select class="select" id="pc_module" data-native>${MODULES.map(([m, l]) => `<option value="${m}" ${m === pc.module ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label for="pc_action">Action</label><select class="select" id="pc_action" data-native>${ACTIONS.map(([a, l]) => `<option value="${a}" ${a === pc.action ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      </div>
      <div class="notice ${ok ? '' : 'warning'}" style="margin:0">${icon(ok ? 'check-circle' : 'lock', 18)}<div><b>${ok ? 'Allowed.' : 'Not allowed.'}</b> ${esc(why)} ${allowed('admin', 'edit') ? `<button class="link-btn" id="pcEdit">Change ${esc(u.role)} permissions</button>` : ''}</div></div>
    </div></div>
    <div class="card"><div class="card-header"><div class="card-title">Everything ${esc(u.name)} can do</div>${autoChip(u.status)}</div>
      <div class="card-body flush"><table class="data-table perm-grid"><thead><tr><th>Module</th>${ACTIONS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>
        ${MODULES.map(([m, l]) => `<tr><td class="fw-600">${l}</td>${ACTIONS.map(([a]) => `<td>${r?.perms?.[m]?.includes(a) ? `<span class="pill-yes">${icon('check', 14)}</span>` : '<span class="pill-no">—</span>'}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div></div>`;
}

/* ============================ SYSTEM SETTINGS ============================ */
function renderSystem() {
  const sys = db.settings.system; const th = db.approvalThresholds; const canEdit = allowed('admin', 'edit'); const simple = (sys.permissionMode || 'simple') !== 'roles';
  const f = (id, label, val, type = 'text', hint = '', extra = '') => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" type="${type}" value="${esc(val)}" ${extra} ${canEdit ? '' : 'disabled'}>${hint ? `<span class="hint">${hint}</span>` : ''}<span class="error-msg"></span></div>`;
  onMount(root => {
    root.querySelectorAll('[data-pm]').forEach(b => b.addEventListener('click', () => {
      const mode = b.dataset.pm; if (mode === (sys.permissionMode || 'simple')) return;
      if (mode === 'roles') {
        const mine = db.roles.find(x => x.name === role());
        if (!mine?.perms?.admin?.includes('edit')) { toast('Change your role first', `Your role (${role()}) would lose access to Administration. Give yourself the Administrator role in Users, then switch.`, 'warning', 6000); return; }
      }
      sys.permissionMode = mode;
      audit({ action: 'UPDATE', entity: 'Settings', entityId: 'permissionMode', next: mode });
      logContract({ method: 'PUT', path: '/api/admin/system-settings', body: { permissionMode: mode }, role: role() });
      toast(mode === 'simple' ? 'Simple mode on' : 'Role-based control on', mode === 'simple' ? 'Everyone can now add, edit, delete and approve.' : 'Actions now follow Roles & permissions.', 'success');
      renderShell(); refresh();
    }));
    root.querySelector('#sysSave')?.addEventListener('click', () => {
      const num = id => Number(root.querySelector('#' + id).value);
      const bad = [];
      const mark = (id, msg) => { const w = root.querySelector('#' + id).closest('.field'); w.classList.add('has-error'); w.querySelector('.error-msg').textContent = msg; bad.push(id); };
      root.querySelectorAll('.field.has-error').forEach(w => w.classList.remove('has-error'));
      ['t_po_cfo', 't_po_ceo', 't_stock'].forEach(id => { if (!(num(id) > 0)) mark(id, 'Enter an amount above zero'); });
      if (num('t_po_ceo') <= num('t_po_cfo')) mark('t_po_ceo', 'CEO limit must be higher than the CFO limit');
      ['t_disc_mgr', 't_disc_cfo'].forEach(id => { const v = num(id); if (!(v >= 0 && v <= 100)) mark(id, 'Enter a percentage between 0 and 100'); });
      if (num('t_disc_cfo') < num('t_disc_mgr')) mark('t_disc_cfo', 'CFO discount limit should be at least the manager limit');
      if (!(num('s_timeout') >= 5 && num('s_timeout') <= 480)) mark('s_timeout', 'Between 5 and 480 minutes');
      if (!(num('s_pw') >= 6 && num('s_pw') <= 32)) mark('s_pw', 'Between 6 and 32 characters');
      ['n_quotation', 'n_order', 'n_invoice', 'n_po', 'n_employee'].forEach(id => { if (!/^[A-Z0-9/-]{1,8}$/i.test(root.querySelector('#' + id).value)) mark(id, 'Letters, numbers, / or - (max 8)'); });
      if (bad.length) { root.querySelector('#' + bad[0]).focus(); toast('Check the highlighted fields', `${bad.length} field(s) need attention`, 'warning'); return; }
      Object.assign(th, { po_cfo: num('t_po_cfo'), po_ceo: num('t_po_ceo'), stock_adjust: num('t_stock'), discount_manager: num('t_disc_mgr') / 100, discount_cfo: num('t_disc_cfo') / 100 });
      Object.assign(sys, { sessionTimeoutMin: num('s_timeout'), passwordMinLength: num('s_pw'), requireMfaForAdmins: root.querySelector('#s_mfa').checked, defaultGst: num('s_gst'), dateFormat: root.querySelector('#s_date').value, weekStart: root.querySelector('#s_week').value });
      ['quotation', 'order', 'invoice', 'po', 'employee'].forEach(k => sys.numbering[k] = root.querySelector('#n_' + k).value.toUpperCase());
      audit({ action: 'UPDATE', entity: 'Settings', entityId: 'system', next: { thresholds: th, system: sys } });
      logContract({ method: 'PUT', path: '/api/admin/system-settings', body: { approvalThresholds: th, ...sys }, role: role() });
      toast('System settings saved', 'Approval limits and defaults updated', 'success');
    });
  });
  return `
    ${pageHeader({ title: 'System settings', subtitle: 'Approval limits, document numbering, security and defaults for the whole company.', actions: canEdit ? `<button class="btn btn-primary" id="sysSave">${icon('check', 15)} Save settings</button>` : '' })}
    ${canEdit ? '' : `<div class="notice">${icon('lock', 16)}<div>${esc(denyReason('admin', 'edit'))}</div></div>`}
    <div class="card mb-4"><div class="card-header"><div><div class="card-title">Who can do what</div><div class="text-sm text-muted">Choose how strictly actions are controlled. You can change this any time.</div></div></div>
      <div class="card-body"><div class="grid grid-2">
        <button class="card clickable" data-pm="simple" style="text-align:left;padding:16px;${simple ? 'border:2px solid var(--brand-primary);' : ''}">
          <div class="flex items-center gap-2 mb-1">${icon(simple ? 'check-circle' : 'circle', 18)}<b>Simple — everyone has full access</b></div>
          <div class="text-sm text-muted">Every signed-in user can add, edit, delete, approve and reject anywhere. Best for small teams. Delete still asks for confirmation, and posted accounting entries are reversed instead of deleted.</div></button>
        <button class="card clickable" data-pm="roles" style="text-align:left;padding:16px;${!simple ? 'border:2px solid var(--brand-primary);' : ''}">
          <div class="flex items-center gap-2 mb-1">${icon(!simple ? 'check-circle' : 'circle', 18)}<b>Role-based — limit by role</b></div>
          <div class="text-sm text-muted">Each role only gets the actions ticked in Roles &amp; permissions, and approval limits apply. Use this when many people share the system.</div></button>
      </div></div></div>
    <div class="grid grid-2">
      <div class="card"><div class="card-header"><div class="card-title">Approval limits</div></div><div class="card-body"><div class="form-grid">
        ${f('t_po_cfo', 'PO needs CFO above (₹)', th.po_cfo, 'number', fmtCurrencyINR(th.po_cfo), 'min="0"')}${f('t_po_ceo', 'PO needs CEO above (₹)', th.po_ceo, 'number', fmtCurrencyINR(th.po_ceo), 'min="0"')}
        ${f('t_disc_mgr', 'Sales Manager max discount (%)', Math.round(th.discount_manager * 100), 'number', '', 'min="0" max="100"')}${f('t_disc_cfo', 'CFO max discount (%)', Math.round(th.discount_cfo * 100), 'number', '', 'min="0" max="100"')}
        ${f('t_stock', 'Stock adjustment needs approval above (₹)', th.stock_adjust, 'number', '', 'min="0"')}
      </div></div></div>
      <div class="card"><div class="card-header"><div class="card-title">Document numbering</div></div><div class="card-body"><div class="form-grid">
        ${['quotation', 'order', 'invoice', 'po', 'employee'].map(k => f('n_' + k, { quotation: 'Quotation prefix', order: 'Sales order prefix', invoice: 'Invoice prefix', po: 'Purchase order prefix', employee: 'Employee ID prefix' }[k], sys.numbering[k], 'text', `Next: ${sys.numbering[k]}${k === 'invoice' ? '3040' : '1001'}`)).join('')}
      </div><div class="text-xs text-faint">Applied by the server when documents are numbered (per financial year).</div></div></div>
      <div class="card"><div class="card-header"><div class="card-title">Security</div></div><div class="card-body"><div class="form-grid">
        ${f('s_timeout', 'Sign out after inactivity (minutes)', sys.sessionTimeoutMin, 'number', '', 'min="5" max="480"')}${f('s_pw', 'Minimum password length', sys.passwordMinLength, 'number', '', 'min="6" max="32"')}
        <div class="field span-2"><label class="checkbox"><input type="checkbox" id="s_mfa" ${sys.requireMfaForAdmins ? 'checked' : ''} ${canEdit ? '' : 'disabled'}> Require two-factor sign-in for administrators</label></div>
      </div></div></div>
      <div class="card"><div class="card-header"><div class="card-title">Defaults</div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label for="s_gst">Default GST rate</label><select class="select" id="s_gst" data-native ${canEdit ? '' : 'disabled'}>${[0, 5, 12, 18, 28].map(x => `<option value="${x}" ${sys.defaultGst === x ? 'selected' : ''}>${x}%</option>`).join('')}</select></div>
        <div class="field"><label for="s_date">Date format</label><select class="select" id="s_date" data-native ${canEdit ? '' : 'disabled'}>${['DD MMM YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'].map(x => `<option ${sys.dateFormat === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="field"><label for="s_week">Week starts on</label><select class="select" id="s_week" data-native ${canEdit ? '' : 'disabled'}>${['Monday', 'Sunday'].map(x => `<option ${sys.weekStart === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="field"><label>Financial year starts</label><input class="input" value="${esc(sys.fiscalYearStart)}" readonly></div>
      </div></div></div>
    </div>`;
}

export function register(route) {
  route('admin/users', users.render);
  route('admin/roles-matrix', renderRoles);
  route('admin/permissions', renderPermCheck);
  route('admin/settings', renderSystem);
  registerQuickAction({ id: 'user', label: 'Invite user', icon: 'user-plus', run: () => users.openForm() });
}
