/* ============================================================
   INVENTORY — products (+ detail), categories, stock levels with
   low-stock alerts, warehouses, stock movements, suppliers, valuation.
   ============================================================ */
import { icon, esc, toast, formModal, confirmDialog, smartTable, pageHeader, autoChip, statusChip, emptyState, kpiCard, hbarList, demoNotice } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db, audit, nextId, createPR } from '../../state.js';
import { logContract } from '../../api-contract.js';
import { fmtCurrencyINR, fmtDate, fmtDateTime, fmtNumber } from '../../format.js';
import { barChart, doughnutChart, cssVar } from '../../charts.js';
import { registerQuickAction, setCrumb } from '../../shell.js';
import { productForm } from './sales.js';

export function register(route) {
  route('inventory/products', renderProducts);
  route('inventory/categories', renderCategories);
  route('inventory/stock', renderStock);
  route('inventory/warehouses', renderWarehouses);
  route('inventory/movements', renderMovements);
  route('inventory/suppliers', renderSuppliers);
  route('inventory/valuation', renderValuation);
  registerQuickAction({ id: 'stockmove', label: 'Record stock movement', icon: 'package', run: () => movementForm() });
}

const role = () => window.__session?.role;
const stocked = () => db.items.filter(i => i.stock != null);
const whName = id => db.warehouses.find(w => w.id === id)?.name || id || '—';
export function stockStatus(i) { if (i.stock == null) return 'Service'; if (i.stock <= 0) return 'Out of stock'; if (i.stock < (i.safety || 0)) return 'Low stock'; return 'In stock'; }
const stockChip = i => { const s = stockStatus(i); return statusChip(s === 'Out of stock' ? 'critical' : s === 'Low stock' ? 'warning' : s === 'Service' ? 'neutral' : 'success', s); };
const coverDays = i => i.demand ? Math.round(i.stock / (i.demand / 30)) : null;
const valueOf = i => (i.stock || 0) * (i.rate || 0);

/* ---------- Stock mutations ---------- */
function move({ itemCode, type, qty, from, to, ref, note }) {
  const it = db.items.find(i => i.code === itemCode); if (!it) throw new Error('Choose an item');
  qty = Number(qty); if (!(qty > 0)) throw new Error('Quantity must be greater than zero');
  it.stockByWh = it.stockByWh || {};
  const take = (wh, q) => { const have = it.stockByWh[wh] || 0; if (q > have) throw new Error(`Only ${have} ${it.uom} of ${it.name} in ${whName(wh)}`); it.stockByWh[wh] = have - q; };
  const put = (wh, q) => { it.stockByWh[wh] = (it.stockByWh[wh] || 0) + q; };
  let signed = qty;
  if (type === 'Receipt' || type === 'Return') put(to, qty);
  else if (type === 'Transfer') { if (from === to) throw new Error('Choose two different warehouses'); take(from, qty); put(to, qty); signed = 0; }
  else if (type === 'Adjustment (+)') put(to, qty);
  else { take(from, qty); signed = -qty; }
  if (type === 'Adjustment (+)') signed = qty;
  it.stock = Object.values(it.stockByWh).reduce((s, v) => s + v, 0);
  it.value = valueOf(it);
  const mv = { id: nextId('MV'), date: new Date().toISOString(), itemCode, item: it.name, type: type.replace(/ \([+−-]\)/, ''), qty: type === 'Transfer' ? qty : signed, uom: it.uom, from: from || '—', to: to || '—', ref: ref || '—', by: window.__session?.name, value: qty * (it.rate || 0), note: note || '' };
  db.stockMovements.unshift(mv);
  audit({ action: 'STOCK', entity: 'Item', entityId: itemCode, next: { type, qty, from, to }, reason: note });
  logContract({ method: 'POST', path: '/api/inventory/movements', body: { itemCode, type, qty, from, to, ref }, response: { id: mv.id, onHand: it.stock }, role: role() });
  return mv;
}

export function movementForm(preset = {}) {
  const types = ['Receipt', 'Issue to production', 'Delivery to customer', 'Transfer', 'Adjustment (+)', 'Adjustment (−)', 'Return'];
  const whs = db.warehouses.map(w => ({ value: w.id, label: w.name }));
  const m = formModal({
    title: preset.type === 'Transfer' ? 'Transfer stock' : preset.type?.startsWith('Adjust') ? 'Adjust stock' : 'Record stock movement', submitLabel: 'Save movement', columns: 2,
    fields: [
      { name: 'itemCode', label: 'Item', type: 'select', required: true, searchable: true, value: preset.itemCode, span: 2, options: stocked().map(i => ({ value: i.code, label: `${i.name} (${i.code}) — ${i.stock} ${i.uom}` })) },
      { name: 'type', label: 'Movement type', type: 'select', required: true, value: preset.type || 'Receipt', options: types },
      { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 0.01 },
      { name: 'from', label: 'From warehouse', type: 'select', options: whs, value: preset.from, validate: (v, d) => !['Receipt', 'Adjustment (+)', 'Return'].includes(d.type) && !v ? 'Choose the warehouse stock leaves from' : '' },
      { name: 'to', label: 'To warehouse', type: 'select', options: whs, value: preset.to, validate: (v, d) => ['Receipt', 'Adjustment (+)', 'Return', 'Transfer'].includes(d.type) && !v ? 'Choose the warehouse stock goes into' : '' },
      { name: 'ref', label: 'Reference', placeholder: 'GRN / SO / production order no.' },
      { name: 'note', label: 'Reason / note', placeholder: 'Required for adjustments', validate: (v, d) => d.type.startsWith('Adjustment') && !v ? 'Explain why stock is being adjusted (kept in the audit trail)' : '' },
    ],
    onSubmit: d => { const mv = move(d); toast('Stock updated', `${mv.item}: ${d.type} ${d.qty}`, 'success'); refresh(); },
  });
  const typeSel = m.form.querySelector('[name=type]');
  const sync = () => { const t = typeSel.value; m.form.querySelector('[data-field=from]').style.display = ['Receipt', 'Adjustment (+)', 'Return'].includes(t) ? 'none' : ''; m.form.querySelector('[data-field=to]').style.display = ['Receipt', 'Adjustment (+)', 'Return', 'Transfer'].includes(t) ? '' : 'none'; };
  typeSel.addEventListener('change', sync); sync();
  const itSel = m.form.querySelector('[name=itemCode]');
  const setSel = (k, v) => { const s = m.form.querySelector(`[name=${k}]`); s.value = v; s.dispatchEvent(new Event('sync')); };
  const defWh = () => {
    const it = db.items.find(i => i.code === itSel.value); if (!it) return;
    const held = Object.entries(it.stockByWh || {}).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const w = held[0] || it.wh || db.warehouses[0].id;
    const fromSel = m.form.querySelector('[name=from]'), toSel = m.form.querySelector('[name=to]');
    if (!fromSel.value) setSel('from', w);
    if (!toSel.value || (typeSel.value === 'Transfer' && toSel.value === fromSel.value)) setSel('to', typeSel.value === 'Transfer' ? (db.warehouses.find(x => x.id !== fromSel.value)?.id || w) : (it.wh || w));
  };
  itSel.addEventListener('change', defWh); typeSel.addEventListener('change', defWh); defWh();
}
function raisePR(it) {
  formModal({
    title: `Raise purchase requisition — ${it.name}`, submitLabel: 'Raise requisition',
    intro: `On hand ${it.stock} ${it.uom} · safety stock ${it.safety} · reorder qty ${it.reorder}`,
    fields: [{ name: 'qty', label: `Quantity (${it.uom})`, type: 'number', required: true, min: 1, value: Math.max(it.reorder || 0, (it.safety || 0) - it.stock) }, { name: 'dept', label: 'Department', type: 'select', required: true, value: 'Production', options: ['Production', 'Maintenance', 'Warehouse', 'Sales'] }],
    onSubmit: d => { const pr = createPR({ itemCode: it.code, qty: d.qty, dept: d.dept }); logContract({ method: 'POST', path: '/api/purchasing/requisitions', body: { itemCode: it.code, ...d }, response: { id: pr.id }, role: role() }); toast('Requisition raised', `${pr.id} for ${d.qty} ${it.uom} — awaiting approval`, 'success'); refresh(); },
  });
}

/* ============================================================
   PRODUCTS (all items)
   ============================================================ */
function renderProducts(path, _s, code) {
  if (code) return renderProductDetail(code);
  onMount(() => {
    document.getElementById('btnNewItem').onclick = () => productForm(null, { type: 'Raw Material' });
    smartTable('#itemTable', {
      rows: () => db.items, rowKey: 'code', exportName: 'products', noun: ['product', 'products'],
      search: { keys: ['name', 'code', 'category', 'hsn'] },
      filters: [{ key: 'category', label: 'Category', options: () => db.categories.map(c => c.name) }, { key: 'status', label: 'Stock', options: ['In stock', 'Low stock', 'Out of stock', 'Service'], match: (r, v) => stockStatus(r) === v }, { key: 'wh', label: 'Warehouse', options: () => db.warehouses.map(w => ({ value: w.id, label: w.name })), match: (r, v) => (r.stockByWh?.[v] || 0) > 0 }],
      initialSort: { key: 'name', dir: 'asc' },
      rowClick: r => navigate(`inventory/products/${r.code}`),
      columns: [
        { label: 'Product', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.code} · ${esc(r.category)}</div>` },
        { label: 'On hand', key: 'stock', align: 'right', render: r => r.stock == null ? '<span class="text-faint">—</span>' : `${fmtNumber(r.stock)} <span class="text-muted text-xs">${esc(r.uom)}</span>` },
        { label: 'Safety stock', key: 'safety', align: 'right', render: r => r.stock == null ? '—' : fmtNumber(r.safety) },
        { label: 'Cost', key: 'rate', align: 'right', render: r => r.rate ? fmtCurrencyINR(r.rate, false) : '—' },
        { label: 'Selling price', key: 'salePrice', align: 'right', render: r => r.salePrice ? fmtCurrencyINR(r.salePrice, false) : '<span class="text-faint">Not sold</span>' },
        { label: 'Stock value', key: 'val', align: 'right', sort: valueOf, csv: valueOf, render: r => r.stock == null ? '—' : fmtCurrencyINR(valueOf(r)) },
        { label: 'Status', key: 'st', sort: r => stockStatus(r), csv: r => stockStatus(r), render: stockChip },
      ],
      rowActions: r => [
        { label: 'Open', icon: 'eye', onClick: () => navigate(`inventory/products/${r.code}`) },
        { label: 'Edit', icon: 'edit', onClick: () => productForm(r) },
        r.stock != null ? { label: 'Adjust stock', icon: 'sliders', onClick: () => movementForm({ itemCode: r.code, type: 'Adjustment (+)' }) } : null,
        r.stock != null ? { label: 'Raise requisition', icon: 'clipboard', onClick: () => raisePR(r) } : null,
      ],
    });
  });
  return `${pageHeader({ title: 'Products', subtitle: 'Every item you buy, make, stock or sell — one shared catalogue for sales, purchasing and production.', actions: `<button class="btn btn-secondary" onclick="window.__movement()">${icon('package', 15)} Record movement</button><button class="btn btn-primary" id="btnNewItem">${icon('plus', 15)} New product</button>` })}<div id="itemTable"></div>`;
}
window.__movement = () => movementForm();

function renderProductDetail(code) {
  const it = db.items.find(i => i.code === code);
  if (!it) return `${pageHeader({ title: 'Product not found', back: { path: 'inventory/products', label: 'Products' } })}${emptyState({ title: `${esc(code)} does not exist` })}`;
  setCrumb(it.name);
  const mv = db.stockMovements.filter(m => m.itemCode === code);
  const sold = db.salesOrders.concat(db.customerInvoices).filter(d => (d.lines || []).some(l => l.itemCode === code));
  onMount(root => {
    root.querySelector('#bEdit').onclick = () => productForm(it);
    root.querySelector('#bAdj')?.addEventListener('click', () => movementForm({ itemCode: code, type: 'Adjustment (+)' }));
    root.querySelector('#bTr')?.addEventListener('click', () => movementForm({ itemCode: code, type: 'Transfer' }));
    root.querySelector('#bPR')?.addEventListener('click', () => raisePR(it));
  });
  const svc = it.stock == null;
  return `
    ${pageHeader({ back: { path: 'inventory/products', label: 'Products' }, title: esc(it.name), subtitle: `<span class="mono">${it.code}</span> · ${esc(it.category)} · HSN ${esc(it.hsn || '—')} · ${stockChip(it)}`, actions: `<button class="btn btn-secondary" id="bEdit">${icon('edit', 15)} Edit</button>${svc ? '' : `<button class="btn btn-secondary" id="bTr">${icon('refresh-cw', 15)} Transfer</button><button class="btn btn-secondary" id="bAdj">${icon('sliders', 15)} Adjust stock</button><button class="btn btn-primary" id="bPR">${icon('clipboard', 15)} Raise requisition</button>`}` })}
    ${!svc && it.stock < it.safety ? `<div class="notice warning">${icon('alert-triangle', 16)}<div><b>${it.stock === 0 ? 'Out of stock.' : 'Below safety stock.'}</b> ${it.stock} ${esc(it.uom)} on hand vs safety ${it.safety}. Lead time is ${it.leadTime} days — raise a requisition for ${Math.max(it.reorder, it.safety - it.stock)} ${esc(it.uom)}.</div></div>` : ''}
    <div class="grid grid-kpi mb-4">
      ${svc ? kpiCard({ label: 'Selling price', value: it.salePrice, icon: 'tag', sub: `per ${it.uom} · GST ${it.tax}%` }) : `
      ${kpiCard({ label: 'On hand', display: `${fmtNumber(it.stock)} ${esc(it.uom)}`, icon: 'package', sub: `Safety ${it.safety} · reorder ${it.reorder}` })}
      ${kpiCard({ label: 'Stock value', value: valueOf(it), icon: 'wallet', sub: `at cost ${fmtCurrencyINR(it.rate, false)}/${esc(it.uom)}` })}
      ${kpiCard({ label: 'Days of cover', display: coverDays(it) == null ? '—' : `${coverDays(it)} days`, icon: 'calendar', sub: `Demand ≈ ${it.demand} ${esc(it.uom)}/month` })}
      ${kpiCard({ label: 'Selling price', display: it.salePrice ? fmtCurrencyINR(it.salePrice, false) : 'Not sold', icon: 'tag', sub: it.salePrice && it.rate ? `${Math.round(((it.salePrice - it.rate) / it.salePrice) * 100)}% margin` : '' })}`}
    </div>
    <div class="grid grid-main-side">
      <div class="stack">
        ${svc ? '' : `<div class="card"><div class="card-header"><div class="card-title">Stock by warehouse</div></div><div class="card-body flush"><table class="data-table"><thead><tr><th>Warehouse</th><th>City</th><th class="text-right">On hand</th><th class="text-right">Value</th></tr></thead><tbody>
          ${db.warehouses.map(w => `<tr><td class="fw-600">${esc(w.name)}</td><td>${esc(w.city)}</td><td class="text-right num">${fmtNumber(it.stockByWh?.[w.id] || 0)} ${esc(it.uom)}</td><td class="text-right num">${fmtCurrencyINR((it.stockByWh?.[w.id] || 0) * it.rate)}</td></tr>`).join('')}
          </tbody></table></div></div>`}
        <div class="card"><div class="card-header"><div class="card-title">Recent stock movements</div><a class="link-btn" href="#/inventory/movements">All movements</a></div>
          <div class="card-body flush">${mv.length ? `<table class="data-table"><thead><tr><th>Date</th><th>Type</th><th class="text-right">Qty</th><th>From → to</th><th>Reference</th></tr></thead><tbody>${mv.slice(0, 10).map(m => `<tr><td>${fmtDateTime(m.date)}</td><td>${esc(m.type)}</td><td class="text-right num ${m.qty < 0 ? 'text-critical' : 'text-success'}">${m.qty > 0 ? '+' : ''}${fmtNumber(m.qty)}</td><td class="text-sm">${esc(whName(m.from))} → ${esc(whName(m.to))}</td><td class="mono">${esc(m.ref)}</td></tr>`).join('')}</tbody></table>` : emptyState({ title: 'No movements recorded' })}</div></div>
      </div>
      <div class="stack">
        <div class="card"><div class="card-header"><div class="card-title">Details</div></div><div class="card-body"><dl class="dl">
          <dt>Type</dt><dd>${esc(it.type || it.category)}</dd><dt>Unit</dt><dd>${esc(it.uom)}</dd><dt>GST rate</dt><dd>${it.tax ?? 18}%</dd><dt>Lead time</dt><dd>${it.leadTime ?? '—'} days</dd>
          <dt>Primary warehouse</dt><dd>${esc(whName(it.wh))}</dd><dt>Status</dt><dd>${autoChip(it.status || 'Active')}</dd>${it.description ? `<dt>Description</dt><dd>${esc(it.description)}</dd>` : ''}
        </dl></div></div>
        <div class="card"><div class="card-header"><div class="card-title">Sold on</div></div><div class="card-body" style="padding-top:4px">${sold.length ? `<div class="list">${sold.slice(0, 6).map(d => `<a class="list-row clickable" style="color:inherit;padding:8px" href="#/${d.id.startsWith('SO') ? 'sales/orders' : 'sales/invoices'}/${d.id}"><div class="grow"><div class="title">${d.id}</div><div class="sub">${esc(d.customer)} · ${fmtDate(d.date)}</div></div>${autoChip(d.status)}</a>`).join('')}</div>` : '<div class="text-sm text-muted">Not on any order or invoice yet.</div>'}</div></div>
      </div>
    </div>`;
}

/* ============================================================
   CATEGORIES
   ============================================================ */
function catForm(c = null) {
  formModal({
    title: c ? 'Edit category' : 'New category', submitLabel: c ? 'Save' : 'Create category',
    fields: [{ name: 'name', label: 'Name', required: true, value: c?.name, validate: v => db.categories.some(x => x !== c && x.name.toLowerCase() === v.toLowerCase()) ? 'This category already exists' : '' }, { name: 'desc', label: 'Description', value: c?.desc }, { name: 'account', label: 'Inventory / GL account', value: c?.account, placeholder: 'e.g. 1300 · Raw material inventory' }],
    secondary: c ? { label: 'Delete', onClick: async () => { if (db.items.some(i => i.category === c.name)) { toast('Category in use', 'Move its products to another category first', 'warning'); return false; } if (!await confirmDialog({ title: `Delete ${esc(c.name)}?`, message: 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return false; db.categories.splice(db.categories.indexOf(c), 1); toast('Category deleted', c.name, 'success'); refresh(); } } : null,
    onSubmit: d => {
      if (c) { const old = c.name; Object.assign(c, d); db.items.forEach(i => { if (i.category === old) i.category = d.name; }); } else db.categories.push({ id: `CAT-${d.name.slice(0, 3).toUpperCase()}${db.categories.length}`, ...d });
      logContract({ method: c ? 'PATCH' : 'POST', path: c ? `/api/inventory/categories/${c.id}` : '/api/inventory/categories', body: d, role: role() });
      toast(c ? 'Category saved' : 'Category created', d.name, 'success'); refresh();
    },
  });
}
function renderCategories() {
  onMount(() => {
    document.getElementById('btnNewCat').onclick = () => catForm();
    smartTable('#catTable', {
      rows: () => db.categories.map(c => { const its = db.items.filter(i => i.category === c.name); return { ...c, count: its.length, value: its.reduce((s, i) => s + valueOf(i), 0), low: its.filter(i => ['Low stock', 'Out of stock'].includes(stockStatus(i))).length }; }),
      noun: ['category', 'categories'], exportName: 'categories', initialSort: { key: 'value', dir: 'desc' },
      rowClick: r => catForm(db.categories.find(c => c.id === r.id)),
      columns: [
        { label: 'Category', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${esc(r.desc || '')}</div>` },
        { label: 'GL account', key: 'account' },
        { label: 'Products', key: 'count', align: 'right' },
        { label: 'Below safety stock', key: 'low', align: 'right', render: r => r.low ? `<span class="text-warning">${r.low}</span>` : '0' },
        { label: 'Stock value', key: 'value', align: 'right', render: r => fmtCurrencyINR(r.value) },
      ],
      rowActions: r => [{ label: 'Edit', icon: 'edit', onClick: () => catForm(db.categories.find(c => c.id === r.id)) }, { label: 'View products', icon: 'package', onClick: () => navigate('inventory/products') }],
    });
  });
  return `${pageHeader({ title: 'Categories', subtitle: 'Group products for reporting, valuation and GL posting.', actions: `<button class="btn btn-primary" id="btnNewCat">${icon('plus', 15)} New category</button>` })}<div id="catTable"></div>`;
}

/* ============================================================
   STOCK LEVELS
   ============================================================ */
function renderStock() {
  const items = stocked();
  const low = items.filter(i => stockStatus(i) === 'Low stock'), out = items.filter(i => stockStatus(i) === 'Out of stock');
  onMount(() => smartTable('#stockTable', {
    rows: () => stocked(), rowKey: 'code', exportName: 'stock-levels', noun: ['item', 'items'],
    search: { keys: ['name', 'code', 'category'] },
    filters: [{ key: 'st', label: 'Status', value: '', options: ['In stock', 'Low stock', 'Out of stock'], match: (r, v) => stockStatus(r) === v }, { key: 'category', label: 'Category', options: () => db.categories.map(c => c.name) }, { key: 'wh', label: 'Warehouse', options: () => db.warehouses.map(w => ({ value: w.id, label: w.name })), match: (r, v) => (r.stockByWh?.[v] || 0) > 0 }],
    initialSort: { key: 'cover', dir: 'asc' }, pageSize: 25,
    rowClick: r => navigate(`inventory/products/${r.code}`),
    columns: [
      { label: 'Item', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.code} · ${esc(r.category)}</div>` },
      ...db.warehouses.map(w => ({ label: w.name.replace(' Warehouse', '').replace(' Plant Store', '').replace(' Depot', ''), key: 'wh_' + w.id, align: 'right', sort: r => r.stockByWh?.[w.id] || 0, csv: r => r.stockByWh?.[w.id] || 0, render: r => r.stockByWh?.[w.id] ? fmtNumber(r.stockByWh[w.id]) : '<span class="text-faint">—</span>' })),
      { label: 'Total on hand', key: 'stock', align: 'right', render: r => `<b>${fmtNumber(r.stock)}</b> <span class="text-xs text-muted">${esc(r.uom)}</span>` },
      { label: 'Safety / reorder', key: 'safety', align: 'right', render: r => `${fmtNumber(r.safety)} / ${fmtNumber(r.reorder)}` },
      { label: 'Days of cover', key: 'cover', align: 'right', sort: r => coverDays(r) ?? 9999, csv: coverDays, render: r => { const d = coverDays(r); return d == null ? '—' : `<span class="${d < (r.leadTime || 0) ? 'text-critical' : ''}" title="Lead time ${r.leadTime} days">${d} d</span>`; } },
      { label: 'Status', key: 'status', sort: r => ['Out of stock', 'Low stock', 'In stock'].indexOf(stockStatus(r)), csv: r => stockStatus(r), render: stockChip },
    ],
    rowActions: r => [{ label: 'Raise requisition', icon: 'clipboard', onClick: () => raisePR(r) }, { label: 'Receive stock', icon: 'download', onClick: () => movementForm({ itemCode: r.code, type: 'Receipt' }) }, { label: 'Transfer', icon: 'refresh-cw', onClick: () => movementForm({ itemCode: r.code, type: 'Transfer' }) }, { label: 'Adjust', icon: 'sliders', onClick: () => movementForm({ itemCode: r.code, type: 'Adjustment (+)' }) }],
  }));
  return `
    ${pageHeader({ title: 'Stock levels', subtitle: 'On-hand quantity by warehouse, with alerts when items fall below safety stock.', actions: `<a class="btn btn-secondary" href="#/supply-chain/replenishment">${icon('refresh-cw', 15)} Replenishment</a><button class="btn btn-primary" onclick="window.__movement()">${icon('package', 15)} Record movement</button>` })}
    ${low.length || out.length ? `<div class="notice warning">${icon('alert-triangle', 16)}<div><b>${out.length} out of stock and ${low.length} below safety stock:</b> ${[...out, ...low].slice(0, 5).map(i => `<a href="#/inventory/products/${i.code}">${esc(i.name)}</a>`).join(', ')}${out.length + low.length > 5 ? '…' : ''}. Days of cover in red are shorter than the supplier lead time.</div></div>` : ''}
    <div class="grid grid-kpi mb-4">
      ${kpiCard({ label: 'Stocked items', value: items.length, currency: false, icon: 'package' })}
      ${kpiCard({ label: 'Below safety stock', value: low.length, currency: false, icon: 'alert-triangle' })}
      ${kpiCard({ label: 'Out of stock', value: out.length, currency: false, icon: 'x-circle' })}
      ${kpiCard({ label: 'Total stock value', value: items.reduce((s, i) => s + valueOf(i), 0), icon: 'wallet', href: 'inventory/valuation' })}
    </div>
    <div id="stockTable"></div>`;
}

/* ============================================================
   WAREHOUSES (replaces v1 screen with editable records)
   ============================================================ */
function whForm(w = null) {
  formModal({
    title: w ? `Edit ${w.name}` : 'New warehouse', submitLabel: w ? 'Save' : 'Create warehouse', columns: 2,
    secondary: w ? { label: 'Delete warehouse', onClick: async () => { const held = stocked().filter(i => (i.stockByWh?.[w.id] || 0) > 0).length; if (held) { toast('Warehouse holds stock', `${held} item(s) are stored here. Transfer them out first.`, 'warning', 5000); return false; } if (!await confirmDialog({ title: `Delete ${esc(w.name)}?`, message: 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return false; db.warehouses.splice(db.warehouses.indexOf(w), 1); logContract({ method: 'DELETE', path: `/api/inventory/warehouses/${w.id}`, role: role() }); toast('Warehouse deleted', w.name, 'success'); refresh(); } } : null,
    fields: [{ name: 'name', label: 'Name', required: true, value: w?.name }, { name: 'city', label: 'City', required: true, value: w?.city }, { name: 'address', label: 'Address', value: w?.address, span: 2 }, { name: 'manager', label: 'Manager', type: 'select', value: w?.manager, options: db.employees.map(e => e.name) }, { name: 'type', label: 'Used for', value: w?.type }, { name: 'capacity', label: 'Capacity (units)', type: 'number', min: 1, required: true, value: w?.capacity }, { name: 'bins', label: 'Bin locations', type: 'number', min: 0, value: w?.bins }],
    onSubmit: d => { d.capacity = Number(d.capacity); d.bins = Number(d.bins) || 0; if (w) Object.assign(w, d); else db.warehouses.push({ id: `WH-${d.city.slice(0, 3).toUpperCase()}${db.warehouses.length}`, ...d }); logContract({ method: w ? 'PATCH' : 'POST', path: w ? `/api/inventory/warehouses/${w.id}` : '/api/inventory/warehouses', body: d, role: role() }); toast(w ? 'Warehouse saved' : 'Warehouse created', d.name, 'success'); refresh(); },
  });
}
function renderWarehouses() {
  const rows = db.warehouses.map(w => { const its = stocked().filter(i => (i.stockByWh?.[w.id] || 0) > 0); const units = its.reduce((s, i) => s + i.stockByWh[w.id], 0); return { w, its, units, value: its.reduce((s, i) => s + i.stockByWh[w.id] * i.rate, 0), util: Math.round((units / w.capacity) * 100), low: its.filter(i => stockStatus(i) !== 'In stock').length }; });
  onMount(root => { root.querySelector('#btnNewWh').onclick = () => whForm(); root.querySelectorAll('[data-wh-edit]').forEach(b => b.onclick = e => { e.stopPropagation(); whForm(db.warehouses.find(w => w.id === b.dataset.whEdit)); }); });
  return `
    ${pageHeader({ title: 'Warehouses', subtitle: 'Storage locations, what they hold and how full they are.', actions: `<button class="btn btn-primary" id="btnNewWh">${icon('plus', 15)} New warehouse</button>` })}
    <div class="grid grid-3">${rows.map(r => `
      <div class="card"><div class="card-header"><div><div class="card-title">${esc(r.w.name)}</div><div class="card-subtitle">${esc(r.w.city)} · ${esc(r.w.type || '')}</div></div><button class="btn-icon btn-sm" data-wh-edit="${r.w.id}" aria-label="Edit ${esc(r.w.name)}">${icon('edit', 14)}</button></div>
        <div class="card-body">
          <div class="flex justify-between text-sm mb-2"><span class="text-muted">Space used</span><b>${r.util}%</b></div>
          <div class="progress mb-4" style="height:8px"><div class="progress-bar ${r.util > 85 ? 'critical' : r.util > 70 ? 'warning' : ''}" style="width:${Math.min(100, r.util)}%"></div></div>
          <div class="stat-strip mb-4"><div><div class="stat-label">SKUs</div><div class="stat-value">${r.its.length}</div></div><div><div class="stat-label">Units</div><div class="stat-value">${fmtNumber(r.units)}</div></div><div><div class="stat-label">Value</div><div class="stat-value">${fmtCurrencyINR(r.value)}</div></div></div>
          <dl class="dl"><dt>Manager</dt><dd>${esc(r.w.manager || '—')}</dd><dt>Address</dt><dd>${esc(r.w.address || '—')}</dd><dt>Bins</dt><dd>${r.w.bins || '—'}</dd><dt>Needs attention</dt><dd>${r.low ? `<span class="text-warning">${r.low} items low / out</span>` : 'None'}</dd></dl>
        </div>
        <div class="card-footer" style="justify-content:space-between"><a class="link-btn" href="#/inventory/movements">Movements</a><a class="link-btn" href="#/inventory/stock">Stock levels</a></div>
      </div>`).join('')}</div>`;
}

/* ============================================================
   STOCK MOVEMENTS
   ============================================================ */
function renderMovements() {
  onMount(() => {
    document.getElementById('btnMv').onclick = () => movementForm();
    smartTable('#mvTable', {
      rows: () => db.stockMovements, exportName: 'stock-movements', noun: ['movement', 'movements'],
      search: { keys: ['item', 'itemCode', 'ref', 'by', 'id'] },
      filters: [{ key: 'type', label: 'Type', options: ['Receipt', 'Issue to production', 'Delivery to customer', 'Transfer', 'Adjustment', 'Return'] }, { key: 'wh', label: 'Warehouse', options: () => db.warehouses.map(w => ({ value: w.id, label: w.name })), match: (r, v) => r.from === v || r.to === v }],
      dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' }, pageSize: 25,
      columns: [
        { label: 'Date', key: 'date', render: r => `<div>${fmtDate(r.date)}</div><div class="cell-sub">${new Date(r.date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</div>` },
        { label: 'Item', key: 'item', render: r => `<a href="#/inventory/products/${r.itemCode}">${esc(r.item)}</a><div class="cell-sub">${r.itemCode}</div>` },
        { label: 'Type', key: 'type', render: r => `<span class="tag">${esc(r.type)}</span>` },
        { label: 'Quantity', key: 'qty', align: 'right', render: r => `<span class="${r.type === 'Transfer' ? '' : r.qty < 0 ? 'text-critical' : 'text-success'}">${r.type !== 'Transfer' && r.qty > 0 ? '+' : ''}${fmtNumber(r.qty)}</span> <span class="text-xs text-muted">${esc(r.uom)}</span>` },
        { label: 'From', key: 'from', render: r => esc(whName(r.from)) },
        { label: 'To', key: 'to', render: r => esc(whName(r.to)) },
        { label: 'Reference', key: 'ref', mono: true },
        { label: 'Value', key: 'value', align: 'right', render: r => fmtCurrencyINR(r.value) },
        { label: 'By', key: 'by' },
      ],
    });
  });
  return `${pageHeader({ title: 'Stock movements', subtitle: 'Every receipt, issue, delivery, transfer and adjustment — the audit trail for inventory.', actions: `<button class="btn btn-primary" id="btnMv">${icon('plus', 15)} Record movement</button>` })}<div id="mvTable"></div>`;
}

/* ============================================================
   SUPPLIERS
   ============================================================ */
function supplierForm(v = null) {
  formModal({
    title: v ? `Edit ${v.name}` : 'New supplier', submitLabel: v ? 'Save' : 'Add supplier', columns: 2,
    secondary: v ? { label: 'Delete supplier', onClick: () => deleteSupplier(v) } : null,
    fields: [
      { name: 'name', label: 'Supplier name', required: true, value: v?.name }, { name: 'category', label: 'Supplies', type: 'select', required: true, value: v?.category, options: ['Raw Material', 'Components', 'Packaging', 'Consumables', 'Services', 'Logistics'] },
      { name: 'contact', label: 'Contact person', required: true, value: v?.contact }, { name: 'phone', label: 'Phone', type: 'tel', required: true, value: v?.phone },
      { name: 'email', label: 'Email', type: 'email', value: v?.email }, { name: 'gstin', label: 'GSTIN', value: v?.gstin, validate: x => x && x.length !== 15 ? 'GSTIN is 15 characters' : '' },
      { name: 'terms', label: 'Payment terms', type: 'select', value: v?.terms || '30 Days', options: ['Advance', '15 Days', '30 Days', '45 Days', '60 Days'] },
      { name: 'delivery', label: 'Typical lead time (days)', type: 'number', min: 0, value: v?.delivery },
    ],
    onSubmit: d => {
      d.delivery = Number(d.delivery) || 0;
      if (v) Object.assign(v, d, { payTerms: d.terms }); else db.vendors.push({ id: nextId('V'), ...d, payTerms: d.terms, currency: 'INR', rating: 0, spend: 0, outstanding: 0, price: 0 });
      logContract({ method: v ? 'PATCH' : 'POST', path: v ? `/api/vendors/${v.id}` : '/api/vendors', body: d, role: role() });
      toast(v ? 'Supplier saved' : 'Supplier added', d.name, 'success'); refresh();
    },
  });
}
async function deleteSupplier(v) {
  const used = db.purchaseOrders.some(p => p.vendorId === v.id) || db.vendorInvoices.some(i => i.vendorId === v.id || i.vendor === v.name);
  if (used) { toast('Supplier in use', 'Purchase orders or invoices exist for this supplier, so it cannot be deleted.', 'warning', 5000); return false; }
  if (!await confirmDialog({ title: `Delete ${esc(v.name)}?`, message: 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return false;
  db.vendors.splice(db.vendors.indexOf(v), 1); logContract({ method: 'DELETE', path: `/api/vendors/${v.id}`, role: role() }); toast('Supplier deleted', v.name, 'success'); refresh();
}
function renderSuppliers() {
  onMount(() => {
    document.getElementById('btnNewSup').onclick = () => supplierForm();
    smartTable('#supTable', {
      rows: () => db.vendors, exportName: 'suppliers', noun: ['supplier', 'suppliers'],
      search: { keys: ['name', 'id', 'contact', 'email', 'category'] },
      filters: [{ key: 'category', label: 'Supplies' }],
      initialSort: { key: 'spend', dir: 'desc' },
      rowClick: r => supplierForm(r),
      columns: [
        { label: 'Supplier', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.id} · ${esc(r.category)}</div>` },
        { label: 'Contact', key: 'contact', render: r => `${esc(r.contact)}<div class="cell-sub">${esc(r.phone || '')}</div>` },
        { label: 'Terms', key: 'terms' },
        { label: 'Lead time', key: 'delivery', align: 'right', render: r => `${r.delivery ?? '—'} d` },
        { label: 'On-time delivery', key: 'ontime', align: 'right', sort: r => db.suppliers.find(s => s.id === r.id)?.onTime ?? -1, csv: r => db.suppliers.find(s => s.id === r.id)?.onTime ?? '', render: r => { const s = db.suppliers.find(x => x.id === r.id); return s ? `<span class="${s.onTime < 85 ? 'text-warning' : ''}">${s.onTime}%</span>` : '<span class="text-faint">No data</span>'; } },
        { label: 'Rating', key: 'rating', align: 'right', render: r => r.rating ? `${r.rating} ★` : '—' },
        { label: 'Spend (YTD)', key: 'spend', align: 'right', render: r => fmtCurrencyINR(r.spend) },
        { label: 'Payable', key: 'outstanding', align: 'right', render: r => fmtCurrencyINR(r.outstanding) },
      ],
      rowActions: r => [{ label: 'Edit', icon: 'edit', onClick: () => supplierForm(r) }, { label: 'Vendor 360°', icon: 'eye', onClick: () => navigate('views/vendor-360') }, { label: 'Purchase orders', icon: 'clipboard', onClick: () => navigate('purchasing/po') }, 'sep', { label: 'Delete', icon: 'trash', danger: true, onClick: () => deleteSupplier(r) }],
    });
  });
  return `${pageHeader({ title: 'Suppliers', subtitle: 'Who you buy from, their terms and delivery performance.', actions: `<a class="btn btn-secondary" href="#/purchasing/po">${icon('clipboard', 15)} Purchase orders</a><button class="btn btn-primary" id="btnNewSup">${icon('plus', 15)} New supplier</button>` })}<div id="supTable"></div>`;
}

/* ============================================================
   VALUATION (ABC analysis)
   ============================================================ */
function renderValuation() {
  const items = stocked().map(i => ({ ...i, val: valueOf(i) })).sort((a, b) => b.val - a.val);
  const total = items.reduce((s, i) => s + i.val, 0);
  let cum = 0; items.forEach(i => { cum += i.val; i.cumPct = total ? (cum / total) * 100 : 0; i.abc = i.cumPct <= 80 ? 'A' : i.cumPct <= 95 ? 'B' : 'C'; });
  const byCat = db.categories.map(c => ({ label: c.name, value: items.filter(i => i.category === c.name).reduce((s, i) => s + i.val, 0) })).filter(x => x.value).sort((a, b) => b.value - a.value);
  const byWh = db.warehouses.map(w => ({ label: w.name, value: stocked().reduce((s, i) => s + (i.stockByWh?.[w.id] || 0) * i.rate, 0) }));
  onMount(() => {
    barChart('chCat', { labels: byCat.map(x => x.label), datasets: [{ label: 'Stock value', data: byCat.map(x => x.value) }], horizontal: true, format: 'inr', legend: false });
    doughnutChart('chWh', { labels: byWh.map(x => x.label), data: byWh.map(x => x.value), format: 'inr' });
    smartTable('#valTable', {
      rows: () => items, rowKey: 'code', exportName: 'inventory-valuation', noun: ['item', 'items'], search: { keys: ['name', 'code'] },
      filters: [{ key: 'abc', label: 'ABC class', options: [{ value: 'A', label: 'A — top 80% of value' }, { value: 'B', label: 'B — next 15%' }, { value: 'C', label: 'C — last 5%' }] }, { key: 'category', label: 'Category' }],
      initialSort: { key: 'val', dir: 'desc' }, pageSize: 25,
      footer: rows => `<tr><td colspan="3">Total (${rows.length} items)</td><td class="text-right num">${fmtCurrencyINR(rows.reduce((s, r) => s + r.val, 0), false)}</td><td colspan="2"></td></tr>`,
      columns: [
        { label: 'Item', key: 'name', render: r => `<a href="#/inventory/products/${r.code}">${esc(r.name)}</a><div class="cell-sub">${r.code} · ${esc(r.category)}</div>` },
        { label: 'Quantity', key: 'stock', align: 'right', render: r => `${fmtNumber(r.stock)} ${esc(r.uom)}` },
        { label: 'Unit cost', key: 'rate', align: 'right', render: r => fmtCurrencyINR(r.rate, false) },
        { label: 'Value', key: 'val', align: 'right', render: r => fmtCurrencyINR(r.val, false) },
        { label: 'Share', key: 'share', align: 'right', sort: r => r.val, csv: r => (r.val / total * 100).toFixed(1) + '%', render: r => `${total ? (r.val / total * 100).toFixed(1) : 0}%` },
        { label: 'ABC', key: 'abc', render: r => `<span class="chip ${r.abc === 'A' ? 'chip-brand' : 'chip-neutral'}">${r.abc}</span>` },
      ],
    });
  });
  return `
    ${pageHeader({ title: 'Inventory valuation', subtitle: `Total ${fmtCurrencyINR(total, false)} at cost · ABC classes show which items carry most of the money.`, actions: `<button class="btn btn-secondary" onclick="window.print()">${icon('printer', 15)} Print</button>` })}
    ${demoNotice('Valuation uses each item’s current cost rate. A production system would apply weighted-average or FIFO cost layers from purchase receipts — that needs backend costing.')}
    <div class="grid grid-2 mb-4">
      <div class="card"><div class="card-header"><div class="card-title">Value by category</div></div><div class="card-body"><div class="chart-box sm"><canvas id="chCat" role="img" aria-label="Stock value by category"></canvas></div></div></div>
      <div class="card"><div class="card-header"><div class="card-title">Value by warehouse</div></div><div class="card-body"><div class="chart-box sm"><canvas id="chWh" role="img" aria-label="Stock value by warehouse"></canvas></div></div></div>
    </div>
    <div id="valTable"></div>`;
}
