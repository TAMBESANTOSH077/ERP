/* ============================================================
   CRUD ENGINE — one consistent way to list, add, view, edit and
   delete any record type, with role-based permissions, validation,
   workflow actions, audit trail and API-contract logging.

   const page = crudPage({ ...config });  route('hrms/training', page.render);
   See js/pages/v2/hr-extra.js for complete examples.
   ============================================================ */
import { icon, esc, toast, formModal, confirmDialog, openDrawer, smartTable, pageHeader, kpiCard, autoChip, demoNotice, menu } from '../../components.js';
import { onMount, refresh } from '../../router.js';
import { db, audit, nextId } from '../../state.js';
import { logContract } from '../../api-contract.js';
import { fmtCurrencyINR, fmtDate, fmtNumber } from '../../format.js';

/* ---------------- Role-based access (data-driven, editable in Admin › Roles) ---------------- */
export const MODULES = [
  ['dashboard', 'Dashboard'], ['crm', 'CRM'], ['sales', 'Sales'], ['purchasing', 'Purchasing'], ['inventory', 'Inventory'],
  ['manufacturing', 'Manufacturing'], ['supplychain', 'Supply chain'], ['finance', 'Finance'], ['hr', 'HR'],
  ['reports', 'Reports'], ['ai', 'Intelligence'], ['admin', 'Administration'],
];
export const ACTIONS = [['view', 'View'], ['create', 'Create'], ['edit', 'Edit'], ['delete', 'Delete'], ['approve', 'Approve'], ['export', 'Export']];

export function currentRole() {
  const name = window.__session?.role;
  return (db.roles || []).find(r => r.name === name) || null;
}
/** allowed('hr', 'create') → true/false for the signed-in user's role */
export const fullAccess = () => (window.__db?.settings?.system?.permissionMode || 'simple') !== 'roles';
export function allowed(module, action) {
  if (window.__session && fullAccess()) return true;
  const r = currentRole();
  if (!r) return action === 'view';
  return !!r.perms?.[module]?.includes(action);
}
export function denyReason(module, action) {
  const m = MODULES.find(x => x[0] === module)?.[1] || module;
  return `Your role (${window.__session?.role}) cannot ${action} in ${m}. An administrator can change this in Administration › Roles & permissions.`;
}

/* ---------------- Engine ---------------- */
export function crudPage(cfg) {
  const coll = () => (db[cfg.coll] = db[cfg.coll] || []);
  const keyOf = r => r[cfg.key || 'id'];
  const label = r => (cfg.label ? cfg.label(r) : r.name || r.title || keyOf(r));
  const api = cfg.api;
  const can = a => allowed(cfg.module, a);
  const guard = a => { if (can(a)) return true; toast('Not allowed', denyReason(cfg.module, a), 'warning', 5000); return false; };

  function toRecord(data, old) {
    const out = {};
    cfg.fields.filter(f => f.type !== 'section').forEach(f => {
      if (!(f.name in data)) return; // field not on this form (create-only / edit-only) — keep the stored value
      let v = data[f.name];
      if (f.type === 'number') v = v === '' || v == null ? (f.emptyAs ?? null) : Number(v);
      if (f.type === 'checkbox') v = !!v;
      if (f.type === 'multiselect') v = Array.isArray(v) ? v : [];
      out[f.name] = v;
    });
    return cfg.transform ? cfg.transform(out, old) : out;
  }

  function openForm(rec = null, preset = {}) {
    if (!guard(rec ? 'edit' : 'create')) return;
    const v = rec || { ...(cfg.defaults ? cfg.defaults() : {}), ...preset };
    // values passed in by another screen that are not form fields (e.g. prId, rfqId) are kept on the new record
    const formNames = new Set((typeof cfg.fields === 'function' ? cfg.fields() : cfg.fields).map(f => f.name));
    const carry = rec ? {} : Object.fromEntries(Object.entries(preset).filter(([k]) => !formNames.has(k)));
    const fields = (typeof cfg.fields === 'function' ? cfg.fields() : cfg.fields).map(f => {
      const ff = { ...f, value: f.type === 'section' ? undefined : (Object.prototype.hasOwnProperty.call(f, 'valueOf') ? f.valueOf(v) : v[f.name]) };
      if (typeof f.options === 'function') ff.options = f.options(v);
      if (f.validateUnique) ff.validate = (val, d) => (coll().some(x => x !== rec && String(x[f.name] || '').toLowerCase() === String(val).toLowerCase()) ? `Another ${cfg.noun[0]} already uses this ${f.label.toLowerCase()}` : '') || (f.validate ? f.validate(val, d) : '');
      if (f.editOnly && !rec) return null;
      if (f.createOnly && rec) return null;
      return ff;
    }).filter(Boolean);
    formModal({
      title: rec ? `Edit ${cfg.noun[0]} — ${esc(label(rec))}` : `New ${cfg.noun[0]}`,
      submitLabel: rec ? 'Save changes' : `Add ${cfg.noun[0]}`,
      columns: cfg.columnsInForm || (fields.length > 5 ? 2 : 1),
      intro: rec ? '' : cfg.formIntro || '',
      fields,
      secondary: rec && cfg.allowDelete !== false ? { label: 'Delete', onClick: async () => { const done = await remove(rec); return done ? undefined : false; } } : null,
      onSubmit: data => {
        if (cfg.validateRecord) { const msg = cfg.validateRecord(data, rec); if (msg) { toast('Check the form', msg, 'warning', 5000); return false; } }
        const body = toRecord(data, rec);
        let saved;
        if (rec) {
          const prev = { ...rec };
          Object.assign(rec, body);
          saved = rec;
          audit({ action: 'UPDATE', entity: cfg.entity, entityId: keyOf(rec), prev: pick(prev, Object.keys(body)), next: body });
          logContract({ method: 'PATCH', path: `${api}/${keyOf(rec)}`, body, response: { id: keyOf(rec) }, role: window.__session?.role });
        } else {
          saved = { [cfg.key || 'id']: cfg.makeId ? cfg.makeId(body) : nextId(cfg.idPrefix), ...carry, ...(cfg.newExtras ? cfg.newExtras(body) : {}), ...body, createdOn: new Date().toISOString().slice(0, 10), createdBy: window.__session?.name };
          (cfg.addToEnd ? coll().push(saved) : coll().unshift(saved));
          audit({ action: 'CREATE', entity: cfg.entity, entityId: keyOf(saved), next: body });
          logContract({ method: 'POST', path: api, body, response: { id: keyOf(saved) }, role: window.__session?.role });
        }
        cfg.afterSave?.(saved, !rec);
        toast(rec ? `${cap(cfg.noun[0])} saved` : `${cap(cfg.noun[0])} added`, label(saved), 'success');
        refresh();
      },
    });
  }

  async function remove(rec) {
    if (!guard('delete')) return false;
    const block = cfg.canDelete ? cfg.canDelete(rec) : true;
    if (block !== true) { toast('Cannot delete', block, 'warning', 5000); return false; }
    const ok = await confirmDialog({ title: `Delete ${esc(label(rec))}?`, message: cfg.deleteMessage ? cfg.deleteMessage(rec) : `This ${cfg.noun[0]} will be removed permanently. The deletion is kept in the audit trail.`, confirmText: 'Delete', variant: 'danger' });
    if (!ok) return false;
    const i = coll().indexOf(rec); if (i >= 0) coll().splice(i, 1);
    cfg.afterDelete?.(rec);
    audit({ action: 'DELETE', entity: cfg.entity, entityId: keyOf(rec), prev: label(rec) });
    logContract({ method: 'DELETE', path: `${api}/${keyOf(rec)}`, role: window.__session?.role });
    toast(`${cap(cfg.noun[0])} deleted`, label(rec), 'success');
    refresh();
    return true;
  }

  /* status / workflow change with audit */
  function setStatus(rec, status, extra = {}, action) {
    if (!guard(action || 'edit')) return false;
    const key = cfg.statusKey || 'status';
    const prev = rec[key];
    rec[key] = status; Object.assign(rec, extra);
    audit({ action: 'STATUS', entity: cfg.entity, entityId: keyOf(rec), prev, next: status });
    logContract({ method: 'PATCH', path: `${api}/${keyOf(rec)}/status`, body: { [key]: status, ...extra }, response: { id: keyOf(rec), [key]: status }, role: window.__session?.role });
    toast('Status updated', `${label(rec)} → ${status}`, 'success', 1800);
    refresh();
    return true;
  }

  function openView(rec) {
    const fields = (typeof cfg.fields === 'function' ? cfg.fields() : cfg.fields).filter(f => f.type !== 'section' && !f.hideInView);
    const d = openDrawer({
      title: `${esc(label(rec))}`, width: cfg.drawerWidth || '480px',
      body: `
        <div class="flex items-center gap-2 mb-3"><span class="mono">${esc(keyOf(rec))}</span>${rec[cfg.statusKey || 'status'] != null && typeof rec[cfg.statusKey || 'status'] === 'string' ? autoChip(rec[cfg.statusKey || 'status']) : ''}</div>
        ${cfg.detailTop ? cfg.detailTop(rec) : ''}
        <dl class="dl">${fields.map(f => `<dt>${esc(f.label)}</dt><dd>${fmtField(f, rec)}</dd>`).join('')}
          ${rec.createdOn ? `<dt>Created</dt><dd>${fmtDate(rec.createdOn)}${rec.createdBy ? ' · ' + esc(rec.createdBy) : ''}</dd>` : ''}</dl>
        ${cfg.detail ? `<div class="mt-4">${cfg.detail(rec)}</div>` : ''}`,
      footer: `${cfg.allowDelete !== false ? `<button class="btn btn-danger-ghost" data-del ${can('delete') ? '' : 'disabled title="No delete permission"'}>${icon('trash', 14)} Delete</button>` : ''}<span class="flex-1"></span>${(cfg.rowActions ? cfg.rowActions(rec, api_) : []).filter(Boolean).filter(a => a !== 'sep').slice(0, 2).map((a, i) => `<button class="btn btn-secondary" data-ra="${i}">${a.icon ? icon(a.icon, 14) : ''} ${a.label}</button>`).join('')}<button class="btn btn-primary" data-edit ${can('edit') ? '' : 'disabled title="No edit permission"'}>${icon('edit', 14)} Edit</button>`,
    });
    d.el.querySelector('[data-edit]').onclick = () => { d.close(); openForm(rec); };
    d.el.querySelector('[data-del]')?.addEventListener('click', async () => { d.close(); await remove(rec); });
    const ras = (cfg.rowActions ? cfg.rowActions(rec, api_) : []).filter(Boolean).filter(a => a !== 'sep').slice(0, 2);
    d.el.querySelectorAll('[data-ra]').forEach(b => b.onclick = () => { d.close(); ras[Number(b.dataset.ra)].onClick(); });
    cfg.bindDetail?.(d, rec, api_);
  }

  const api_ = { openForm, openView, remove, setStatus, guard, can, coll };

  function render() {
    const rows = coll();
    onMount(root => {
      root.querySelector('[data-crud-add]')?.addEventListener('click', () => openForm());
      cfg.bindHeader?.(root, api_);
      smartTable('#crudTable', {
        stateKey: 'crud:' + cfg.coll,
        rows: () => (cfg.rows ? cfg.rows(coll()) : coll()), rowKey: cfg.key || 'id',
        exportName: can('export') ? cfg.exportName || cfg.coll : null,
        noun: cfg.noun, search: { keys: cfg.searchKeys || [...new Set([...cfg.columns.filter(c => c.key).map(c => c.key), ...(typeof cfg.fields === 'function' ? [] : cfg.fields).filter(f => !['number', 'checkbox', 'multiselect', 'date', 'section'].includes(f.type)).map(f => f.name), 'name', 'title', 'item', 'vendor', 'emp'])], placeholder: `Search ${cfg.noun[1]}…` },
        filters: cfg.filters || [], dateFilter: cfg.dateFilter, initialSort: cfg.initialSort, pageSize: cfg.pageSize || 10,
        footer: cfg.footer,
        rowClick: r => openView(r),
        columns: cfg.columns,
        rowActions: r => [
          { label: 'View details', icon: 'eye', onClick: () => openView(r) },
          { label: 'Edit', icon: 'edit', onClick: () => openForm(r), disabled: !can('edit') },
          ...(cfg.rowActions ? ['sep', ...cfg.rowActions(r, api_)] : []),
          ...(cfg.allowDelete !== false ? ['sep', { label: 'Delete', icon: 'trash', danger: true, onClick: () => remove(r), disabled: !can('delete') }] : []),
        ].filter(Boolean),
        selectable: cfg.allowDelete !== false && can('delete') ? { actions: [
          ...(cfg.bulkActions ? cfg.bulkActions(api_) : []),
          { label: 'Delete selected', icon: 'trash', onClick: async sel => {
            const blocked = cfg.canDelete ? sel.filter(r => cfg.canDelete(r) !== true) : [];
            const ok = await confirmDialog({ title: `Delete ${sel.length - blocked.length} ${cfg.noun[1]}?`, message: blocked.length ? `${blocked.length} cannot be deleted and will be skipped.` : 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' });
            if (!ok) return;
            sel.filter(r => !blocked.includes(r)).forEach(r => { const i = coll().indexOf(r); if (i >= 0) coll().splice(i, 1); cfg.afterDelete?.(r); audit({ action: 'DELETE', entity: cfg.entity, entityId: keyOf(r) }); logContract({ method: 'DELETE', path: `${api}/${keyOf(r)}`, role: window.__session?.role }); });
            toast('Deleted', `${sel.length - blocked.length} ${cfg.noun[1]}`, 'success'); refresh();
          } },
        ] } : null,
        empty: { title: `No ${cfg.noun[1]} yet`, desc: can('create') ? `Use “Add ${cfg.noun[0]}” to create the first one.` : '', icon: cfg.icon || 'inbox' },
      });
    });
    const k = cfg.kpis ? cfg.kpis(rows) : [];
    return `
      ${pageHeader({
        title: cfg.title, subtitle: cfg.subtitle ? (typeof cfg.subtitle === 'function' ? cfg.subtitle(rows) : cfg.subtitle) : '',
        actions: `${cfg.headerActions ? cfg.headerActions(api_) : ''}${cfg.allowCreate === false ? '' : `<button class="btn btn-primary" data-crud-add ${can('create') ? '' : `disabled title="${esc(denyReason(cfg.module, 'create'))}"`}>${icon('plus', 15)} Add ${cfg.noun[0]}</button>`}`,
      })}
      ${!can('create') && cfg.allowCreate !== false ? `<div class="notice">${icon('lock', 16)}<div>You can view ${cfg.noun[1]}. Adding, editing and deleting needs a role with those permissions (Administration › Roles &amp; permissions).</div></div>` : ''}
      ${cfg.notice ? demoNotice(cfg.notice) : ''}
      ${k.length ? `<div class="grid grid-kpi mb-4">${k.map(x => kpiCard({ currency: false, ...x })).join('')}</div>` : ''}
      ${cfg.above ? cfg.above(rows, api_) : ''}
      <div id="crudTable"></div>
      ${cfg.below ? cfg.below(rows, api_) : ''}`;
  }

  return { render, ...api_ };
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function pick(o, keys) { const r = {}; keys.forEach(k => r[k] = o[k]); return r; }
function fmtField(f, rec) {
  const v = typeof f.viewOf === 'function' ? f.viewOf(rec) : rec[f.name];
  if (typeof f.viewOf === 'function') return v ?? '—';
  if (v == null || v === '') return '<span class="text-faint">—</span>';
  if (f.type === 'checkbox') return v ? 'Yes' : 'No';
  if (f.money) return fmtCurrencyINR(v, false);
  if (f.type === 'number') return fmtNumber(v);
  if (f.type === 'date') return fmtDate(v);
  if (Array.isArray(v)) return v.map(x => `<span class="tag">${esc(x)}</span>`).join(' ');
  if (f.type === 'select' && f.options) { const o = (typeof f.options === 'function' ? f.options(rec) : f.options).find(o => (o.value ?? o) === v); if (o?.label) return esc(o.label); }
  return esc(v);
}

/* Small helpers used by page configs */
export const money = (k, label = 'Amount') => ({ label, key: k, align: 'right', render: r => fmtCurrencyINR(r[k] || 0, false) });
export const dateCol = (k, label) => ({ label, key: k, render: r => fmtDate(r[k]) });
export const statusCol = (k = 'status', label = 'Status') => ({ label, key: k, render: r => autoChip(r[k]) });
export const titleCol = (k, label, sub) => ({ label, key: k, render: r => `<div class="cell-title">${esc(r[k])}</div>${sub ? `<div class="cell-sub">${esc(sub(r) || '')}</div>` : ''}` });
export function statusMenu(api, rec, steps, key = 'status', action = 'edit') {
  return steps.filter(s => s !== rec[key]).map(s => ({ label: `Mark as ${s.toLowerCase()}`, icon: 'arrow-right', onClick: () => api.setStatus(rec, s, {}, action) }));
}
export { menu };
