/* ============================================================
   SALES — customers (list + profile), products & services,
   quotations / orders / invoices (list + document editor + print),
   payments against invoices, sales returns.
   ============================================================ */
import { icon, esc, toast, formModal, openModal, confirmDialog, menu, smartTable, pageHeader, autoChip, statusChip, person, emptyState, kpiCard, initTabs, enhanceSelects, demoNotice } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db } from '../../state.js';
import { fmtCurrencyINR, fmtDate, fmtNumber, isoDate } from '../../format.js';
import { registerQuickAction, setCrumb } from '../../shell.js';
import * as S from '../../services/sales.js';
import * as crm from '../../services/crm.js';
import { stageChip } from './crm.js';

export function register(route) {
  route('sales/customers', renderCustomers);
  route('sales/products', renderProducts);
  route('sales/quotations', (p, s, id, mode) => docRoute('quotation', id, mode));
  route('sales/orders', (p, s, id, mode) => docRoute('order', id, mode));
  route('sales/invoices', (p, s, id, mode) => docRoute('invoice', id, mode));
  route('sales/returns', renderReturns);
  registerQuickAction({ id: 'customer', label: 'New customer', icon: 'building', run: () => customerForm() });
  registerQuickAction({ id: 'quote', label: 'New quotation', icon: 'file-text', run: () => navigate('sales/quotations/new') });
  registerQuickAction({ id: 'invoice', label: 'New invoice', icon: 'receipt', run: () => navigate('sales/invoices/new') });
}

const custOpts = () => db.customers.filter(c => c.status !== 'Inactive').map(c => ({ value: c.id, label: `${c.name} (${c.id})` }));
const PAY_MODES = ['NEFT', 'RTGS', 'UPI', 'Cheque', 'Cash', 'Card'];

/* ============================================================
   CUSTOMERS
   ============================================================ */
export function customerForm(c = null) {
  formModal({
    title: c ? `Edit ${c.name}` : 'New customer', submitLabel: c ? 'Save changes' : 'Create customer', columns: 2,
    fields: [
      { type: 'section', label: 'Company' },
      { name: 'name', label: 'Company name', required: true, value: c?.name, validate: v => !c && db.customers.some(x => x.name.toLowerCase() === v.toLowerCase()) ? 'A customer with this name already exists' : '' },
      { name: 'gst', label: 'GSTIN', value: c?.gst, placeholder: '27AAAAA0000A1Z5', validate: v => v && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i.test(v) ? 'GSTIN should be 15 characters, e.g. 27AAACA1234B1Z5' : '' },
      { name: 'industry', label: 'Industry', value: c?.industry },
      { name: 'city', label: 'City', value: c?.city },
      { name: 'address', label: 'Billing address', type: 'textarea', value: c?.address, span: 2 },
      { type: 'section', label: 'Primary contact' },
      { name: 'contact', label: 'Contact name', required: true, value: c?.contact },
      { name: 'phone', label: 'Phone', type: 'tel', required: true, value: c?.phone },
      { name: 'email', label: 'Email', type: 'email', required: true, value: c?.email },
      { name: 'owner', label: 'Account owner', type: 'select', value: c?.owner, options: crm.SALES_REPS },
      { type: 'section', label: 'Credit' },
      { name: 'creditLimit', label: 'Credit limit (₹)', type: 'number', min: 0, required: true, value: c?.creditLimit ?? 1000000 },
      { name: 'paymentTerms', label: 'Payment terms', type: 'select', value: c?.paymentTerms || '30 days', options: ['Advance', '15 days', '30 days', '45 days', '60 days'] },
      ...(c ? [{ name: 'status', label: 'Status', type: 'select', value: c.status, options: ['Active', 'Inactive', 'On hold'] }] : []),
    ],
    onSubmit: d => {
      const x = S.saveCustomer(d, c?.id);
      toast(c ? 'Customer saved' : 'Customer created', `${x.name} (${x.id})`, 'success');
      if (!c) navigate(`sales/customers/${x.id}`); else refresh();
    },
  });
}

function renderCustomers(path, _s, id) {
  if (id) return renderCustomerDetail(id);
  const total = db.customers.length;
  const out = db.customers.reduce((s, c) => s + S.customerBalance(c.id), 0);
  onMount(() => {
    document.getElementById('btnNewCust').onclick = () => customerForm();
    smartTable('#custTable', {
      rows: () => db.customers, exportName: 'customers', noun: ['customer', 'customers'],
      search: { keys: ['name', 'id', 'contact', 'email', 'phone', 'city', 'gst'] },
      filters: [{ key: 'status', label: 'Status', options: ['Active', 'Inactive', 'On hold'] }, { key: 'owner', label: 'Owner', options: crm.SALES_REPS }, { key: 'city', label: 'City' }, { key: 'due', label: 'Balance', options: [{ value: 'due', label: 'Has balance due' }, { value: 'overdue', label: 'Has overdue invoices' }], match: (r, v) => v === 'due' ? S.customerBalance(r.id) > 0 : db.customerInvoices.some(i => i.customerId === r.id && i.status === 'Overdue') }],
      initialSort: { key: 'revenue', dir: 'desc' },
      rowClick: r => navigate(`sales/customers/${r.id}`),
      columns: [
        { label: 'Customer', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.id}${r.city ? ' · ' + esc(r.city) : ''}${r.industry ? ' · ' + esc(r.industry) : ''}</div>` },
        { label: 'Contact', key: 'contact', render: r => `<div class="text-sm">${esc(r.contact)}</div><div class="cell-sub">${esc(r.phone || '')}</div>` },
        { label: 'Owner', key: 'owner', render: r => r.owner ? person(r.owner) : '—' },
        { label: 'Lifetime revenue', key: 'revenue', align: 'right', render: r => fmtCurrencyINR(r.revenue) },
        { label: 'Balance due', key: 'balance', align: 'right', sort: r => S.customerBalance(r.id), csv: r => S.customerBalance(r.id), render: r => { const b = S.customerBalance(r.id); const od = db.customerInvoices.some(i => i.customerId === r.id && i.status === 'Overdue'); return b ? `<span class="${od ? 'text-critical' : ''}">${fmtCurrencyINR(b)}</span>` : '<span class="text-faint">—</span>'; } },
        { label: 'Credit used', key: 'credit', align: 'right', sort: r => S.customerBalance(r.id) / (r.creditLimit || 1), csv: false, render: r => { const p = Math.round((S.customerBalance(r.id) / (r.creditLimit || 1)) * 100); return `<div style="min-width:90px"><div class="text-xs mb-1">${p}%</div><div class="progress"><div class="progress-bar ${p > 90 ? 'critical' : p > 70 ? 'warning' : ''}" style="width:${Math.min(100, p)}%"></div></div></div>`; } },
        { label: 'Status', key: 'status', render: r => autoChip(r.status) },
      ],
      rowActions: r => [
        { label: 'Open profile', icon: 'eye', onClick: () => navigate(`sales/customers/${r.id}`) },
        { label: 'New quotation', icon: 'file-text', onClick: () => navigate(`sales/quotations/new?c=${r.id}`) },
        { label: 'New invoice', icon: 'receipt', onClick: () => navigate(`sales/invoices/new?c=${r.id}`) },
        { label: 'Edit', icon: 'edit', onClick: () => customerForm(r) },
        'sep',
        { label: 'Delete', icon: 'trash', danger: true, onClick: async () => { if (!await confirmDialog({ title: `Delete ${esc(r.name)}?`, message: 'Only customers without quotations, orders or invoices can be deleted.', confirmText: 'Delete', variant: 'danger' })) return; try { S.deleteCustomer(r.id); toast('Customer deleted', r.name, 'success'); refresh(); } catch (e) { toast('Cannot delete', e.message, 'warning', 5000); } } },
      ],
    });
  });
  return `
    ${pageHeader({ title: 'Customers', subtitle: `${total} customers · ${fmtCurrencyINR(out)} balance due`, actions: `<a class="btn btn-secondary" href="#/views/customer-360">${icon('eye', 15)} Customer 360°</a><button class="btn btn-primary" id="btnNewCust">${icon('plus', 15)} New customer</button>` })}
    <div id="custTable"></div>`;
}

let custTab = 'overview';
function renderCustomerDetail(id) {
  const c = db.customers.find(x => x.id === id);
  if (!c) return `${pageHeader({ title: 'Customer not found', back: { path: 'sales/customers', label: 'Customers' } })}${emptyState({ title: 'This customer does not exist', action: '<a class="btn btn-primary" href="#/sales/customers">All customers</a>' })}`;
  setCrumb(c.name);
  const q = db.quotations.filter(x => x.customerId === id), so = db.salesOrders.filter(x => x.customerId === id), inv = db.customerInvoices.filter(x => x.customerId === id);
  const pays = db.payments.filter(p => inv.some(i => i.id === p.refId));
  const leads = db.leads.filter(l => l.customerId === id || (l.company || '').toLowerCase() === c.name.toLowerCase());
  const contacts = db.contacts.filter(x => x.customerId === id);
  const bal = S.customerBalance(id); const overdue = inv.filter(i => i.status === 'Overdue');
  onMount(root => {
    initTabs(root, t => custTab = t);
    root.querySelector('#btnEditC').onclick = () => customerForm(c);
    root.querySelector('#btnMoreC').onclick = e => menu(e.currentTarget, [
      { label: 'New quotation', icon: 'file-text', onClick: () => navigate(`sales/quotations/new?c=${id}`) },
      { label: 'New sales order', icon: 'clipboard', onClick: () => navigate(`sales/orders/new?c=${id}`) },
      { label: 'New invoice', icon: 'receipt', onClick: () => navigate(`sales/invoices/new?c=${id}`) },
      { label: 'New opportunity', icon: 'target', onClick: () => import('./crm.js').then(m => m.openLeadForm(null, { company: c.name, name: c.contact, email: c.email, phone: c.phone, city: c.city, source: 'Referral' })) },
      'sep', { label: 'Open Customer 360°', icon: 'eye', onClick: () => navigate('views/customer-360') },
    ]);
  });
  const docTable = (rows, kind) => rows.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Number</th><th>Date</th><th class="text-right">Amount</th><th>Status</th></tr></thead><tbody>${rows.map(d => `<tr class="clickable" onclick="location.hash='#/${S.KINDS[kind].path}/${d.id}'"><td class="mono">${d.id}</td><td>${fmtDate(d.date)}</td><td class="text-right num">${fmtCurrencyINR(S.docValue(d))}${kind === 'invoice' && S.balanceOf(d) && d.status !== 'Paid' ? `<div class="cell-sub">${fmtCurrencyINR(S.balanceOf(d))} due</div>` : ''}</td><td>${autoChip(d.status)}</td></tr>`).join('')}</tbody></table></div>` : emptyState({ title: `No ${S.KINDS[kind].plural.toLowerCase()} yet`, action: `<a class="btn btn-secondary btn-sm" href="#/${S.KINDS[kind].path}/new?c=${id}">Create ${S.KINDS[kind].label.toLowerCase()}</a>` });
  return `
    ${pageHeader({ back: { path: 'sales/customers', label: 'Customers' }, title: esc(c.name), subtitle: `<span class="mono">${c.id}</span>${c.gst ? ` · GSTIN ${esc(c.gst)}` : ''}${c.city ? ' · ' + esc(c.city) : ''}`, actions: `<button class="btn btn-secondary" id="btnEditC">${icon('edit', 15)} Edit</button><a class="btn btn-primary" href="#/sales/invoices/new?c=${id}">${icon('plus', 15)} New invoice</a><button class="btn btn-secondary btn-icon" id="btnMoreC" aria-label="More" style="width:34px;height:34px">${icon('more-horizontal', 16)}</button>` })}
    <div class="grid grid-kpi mb-4">
      ${kpiCard({ label: 'Lifetime revenue', value: c.revenue, icon: 'trending-up', sub: `${c.orders || so.length} orders` })}
      ${kpiCard({ label: 'Balance due', value: bal, icon: 'clock', sub: overdue.length ? `<span class="text-critical">${overdue.length} overdue</span>` : 'Nothing overdue' })}
      ${kpiCard({ label: 'Credit limit', value: c.creditLimit, icon: 'shield', sub: `${Math.round((bal / (c.creditLimit || 1)) * 100)}% used · ${esc(c.paymentTerms || '30 days')}` })}
      ${kpiCard({ label: 'Avg. days to pay', display: `${c.avgPaymentDays || '—'}`, icon: 'calendar', sub: 'Based on payment history' })}
    </div>
    <div class="card"><div class="card-body">
      <div class="tabs">
        ${[['overview', 'Overview'], ['quotes', `Quotations <span class="count-badge">${q.length}</span>`], ['orders', `Orders <span class="count-badge">${so.length}</span>`], ['invoices', `Invoices <span class="count-badge">${inv.length}</span>`], ['payments', `Payments <span class="count-badge">${pays.length}</span>`], ['opps', `Opportunities <span class="count-badge">${leads.length}</span>`]].map(([k, l]) => `<button class="tab ${custTab === k ? 'active' : ''}" data-tab="${k}">${l}</button>`).join('')}
      </div>
      <div class="tab-panel ${custTab === 'overview' ? 'active' : ''}" data-panel="overview">
        <div class="grid grid-2">
          <dl class="dl">
            <dt>Primary contact</dt><dd>${esc(c.contact)}</dd><dt>Phone</dt><dd>${c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>` : '—'}</dd>
            <dt>Email</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'}</dd><dt>Address</dt><dd>${esc(c.address) || '—'}</dd>
            <dt>Industry</dt><dd>${esc(c.industry) || '—'}</dd><dt>Account owner</dt><dd>${esc(c.owner) || '—'}</dd><dt>Customer since</dt><dd>${fmtDate(c.since)}</dd><dt>Status</dt><dd>${autoChip(c.status)}</dd>
          </dl>
          <div><div class="fw-600 text-sm mb-2">Contacts</div>${contacts.length ? `<div class="list">${contacts.map(x => `<div class="list-row">${person(x.name, x.title)}<span class="flex-1"></span><span class="text-xs text-muted">${esc(x.email || x.phone || '')}</span></div>`).join('')}</div>` : '<div class="text-sm text-muted">No contacts yet.</div>'}</div>
        </div>
      </div>
      <div class="tab-panel ${custTab === 'quotes' ? 'active' : ''}" data-panel="quotes">${docTable(q, 'quotation')}</div>
      <div class="tab-panel ${custTab === 'orders' ? 'active' : ''}" data-panel="orders">${docTable(so, 'order')}</div>
      <div class="tab-panel ${custTab === 'invoices' ? 'active' : ''}" data-panel="invoices">${docTable(inv, 'invoice')}</div>
      <div class="tab-panel ${custTab === 'payments' ? 'active' : ''}" data-panel="payments">${pays.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Payment</th><th>Date</th><th>Invoice</th><th>Mode</th><th class="text-right">Amount</th></tr></thead><tbody>${pays.map(p => `<tr><td class="mono">${p.id}</td><td>${fmtDate(p.date)}</td><td><a href="#/sales/invoices/${p.refId}">${p.refId}</a></td><td>${esc(p.mode)}</td><td class="text-right num">${fmtCurrencyINR(p.amount)}</td></tr>`).join('')}</tbody></table></div>` : emptyState({ title: 'No payments recorded' })}</div>
      <div class="tab-panel ${custTab === 'opps' ? 'active' : ''}" data-panel="opps">${leads.length ? `<div class="list">${leads.map(l => `<a class="list-row clickable" href="#/crm/leads/${l.id}" style="color:inherit;padding:10px 8px"><div class="grow"><div class="title">${esc(l.requirement || l.company)}</div><div class="sub">${esc(l.owner)} · ${fmtCurrencyINR(l.value)}</div></div>${stageChip(l.stage)}</a>`).join('')}</div>` : emptyState({ title: 'No opportunities linked' })}</div>
    </div></div>`;
}

/* ============================================================
   PRODUCTS & SERVICES
   ============================================================ */
export function productForm(it = null, preset = {}) {
  const v = it || preset;
  const isNew = !it;
  formModal({
    title: it ? `Edit ${it.name}` : 'New product or service', submitLabel: it ? 'Save changes' : 'Create', columns: 2,
    fields: [
      { name: 'name', label: 'Name', required: true, value: v.name, span: 2 },
      { name: 'type', label: 'Type', type: 'select', required: true, value: v.type || 'Finished Good', options: ['Finished Good', 'Service', 'Raw Material', 'Component', 'Packaging', 'Consumable'] },
      { name: 'category', label: 'Category', type: 'select', value: v.category, options: db.categories.map(c => c.name) },
      { name: 'uom', label: 'Unit of measure', type: 'select', required: true, value: v.uom || 'PCS', options: ['PCS', 'KG', 'MTR', 'LTR', 'SET', 'BOX', 'VISIT', 'HOUR', 'YEAR'] },
      { name: 'hsn', label: 'HSN / SAC code', value: v.hsn, validate: x => x && !/^\d{4,8}$/.test(x) ? 'HSN/SAC is 4–8 digits' : '' },
      { name: 'salePrice', label: 'Selling price (₹)', type: 'number', min: 0, value: v.salePrice, validate: (x, d) => ['Finished Good', 'Service'].includes(d.type) && !x ? 'Selling price is required for products you sell' : '' },
      { name: 'rate', label: 'Cost price (₹)', type: 'number', min: 0, value: v.rate },
      { name: 'tax', label: 'GST rate', type: 'select', required: true, value: String(v.tax ?? 18), options: ['0', '5', '12', '18', '28'].map(x => ({ value: x, label: `${x}%` })) },
      { name: 'status', label: 'Status', type: 'select', required: true, value: v.status || 'Active', options: ['Active', 'Inactive'] },
      ...(isNew ? [{ name: 'openingStock', label: 'Opening stock', type: 'number', min: 0, value: 0, hint: 'Ignored for services' }, { name: 'wh', label: 'Warehouse', type: 'select', value: 'WH-PUN', options: db.warehouses.map(w => ({ value: w.id, label: w.name })) }] : []),
      { name: 'safety', label: 'Safety stock', type: 'number', min: 0, value: v.safety, hint: 'Alert when stock falls below this' },
      { name: 'reorder', label: 'Reorder quantity', type: 'number', min: 0, value: v.reorder },
      { name: 'description', label: 'Description', type: 'textarea', value: v.description, span: 2 },
    ],
    onSubmit: d => { const x = S.saveProduct(d, it?.code); toast(it ? 'Saved' : 'Created', `${x.name} (${x.code})`, 'success'); refresh(); },
  });
}
function renderProducts() {
  onMount(() => {
    document.getElementById('btnNewProd').onclick = () => productForm();
    smartTable('#prodTable', {
      rows: () => db.items.filter(i => i.sellable), rowKey: 'code', exportName: 'products-services', noun: ['product', 'products'],
      search: { keys: ['name', 'code', 'hsn', 'category'] },
      filters: [{ key: 'type', label: 'Type', options: ['Finished Good', 'Service'] }, { key: 'status', label: 'Status', options: ['Active', 'Inactive'] }],
      initialSort: { key: 'name', dir: 'asc' },
      rowClick: r => r.type === 'Service' ? productForm(r) : navigate(`inventory/products/${r.code}`),
      columns: [
        { label: 'Product / service', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.code} · HSN ${esc(r.hsn || '—')}</div>` },
        { label: 'Type', key: 'type', render: r => `<span class="tag">${esc(r.type)}</span>` },
        { label: 'Selling price', key: 'salePrice', align: 'right', render: r => `${fmtCurrencyINR(r.salePrice, false)}<div class="cell-sub">per ${esc(r.uom)}</div>` },
        { label: 'GST', key: 'tax', align: 'right', render: r => `${r.tax}%` },
        { label: 'Margin', key: 'margin', align: 'right', sort: r => r.rate ? (r.salePrice - r.rate) / r.salePrice : 0, csv: r => r.rate ? Math.round(((r.salePrice - r.rate) / r.salePrice) * 100) + '%' : '', render: r => r.rate ? `${Math.round(((r.salePrice - r.rate) / r.salePrice) * 100)}%` : '<span class="text-faint">—</span>' },
        { label: 'In stock', key: 'stock', align: 'right', render: r => r.stock == null ? '<span class="text-faint">Service</span>' : `<span class="${r.stock === 0 ? 'text-critical' : r.stock < r.safety ? 'text-warning' : ''}">${fmtNumber(r.stock)} ${esc(r.uom)}</span>` },
        { label: 'Status', key: 'status', render: r => autoChip(r.status) },
      ],
      rowActions: r => [{ label: 'Edit', icon: 'edit', onClick: () => productForm(r) }, r.stock != null ? { label: 'Stock & movements', icon: 'package', onClick: () => navigate(`inventory/products/${r.code}`) } : null, { label: 'Quote this product', icon: 'file-text', onClick: () => navigate(`sales/quotations/new?p=${r.code}`) }],
    });
  });
  return `${pageHeader({ title: 'Products & services', subtitle: 'What you sell, with prices and GST rates used on quotations and invoices.', actions: `<button class="btn btn-primary" id="btnNewProd">${icon('plus', 15)} New product or service</button>` })}<div id="prodTable"></div>`;
}

/* ============================================================
   SALES DOCUMENTS — list, view, editor
   ============================================================ */
function hashQuery() { const q = location.hash.split('?')[1] || ''; return Object.fromEntries(new URLSearchParams(q)); }
function docRoute(kind, id, mode) {
  if (id && id.startsWith('new')) return renderDocEditor(kind, null);
  if (id && mode === 'edit') return renderDocEditor(kind, id);
  if (id) return renderDocView(kind, id);
  return renderDocList(kind);
}

function renderDocList(kind) {
  const K = S.KINDS[kind];
  const rows = db[K.coll];
  let kpis = '';
  if (kind === 'quotation') {
    const open = rows.filter(r => ['Draft', 'Sent', 'Pending Approval'].includes(r.status));
    const decided = rows.filter(r => ['Accepted', 'Rejected'].includes(r.status));
    kpis = [kpiCard({ label: 'Open quotations', value: open.length, currency: false, icon: 'file-text', sub: fmtCurrencyINR(open.reduce((s, r) => s + S.docValue(r), 0)) }), kpiCard({ label: 'Acceptance rate', display: `${decided.length ? Math.round(rows.filter(r => r.status === 'Accepted').length / decided.length * 100) : 0}%`, icon: 'check-circle', sub: `${decided.length} decided` }), kpiCard({ label: 'Expiring in 7 days', value: open.filter(r => r.expiry && (new Date(r.expiry) - Date.now()) < 7 * 864e5 && new Date(r.expiry) >= new Date()).length, currency: false, icon: 'clock' })].join('');
  } else if (kind === 'order') {
    const open = rows.filter(r => ['Confirmed', 'In Progress'].includes(r.status));
    kpis = [kpiCard({ label: 'Open orders', value: open.length, currency: false, icon: 'clipboard', sub: fmtCurrencyINR(open.reduce((s, r) => s + S.docValue(r), 0)) }), kpiCard({ label: 'Delivered, not invoiced', value: rows.filter(r => r.status === 'Delivered').length, currency: false, icon: 'truck' }), kpiCard({ label: 'Late deliveries', value: open.filter(r => r.delivery && new Date(r.delivery) < new Date()).length, currency: false, icon: 'alert-triangle' })].join('');
  } else {
    const unpaid = rows.filter(r => !['Paid', 'Cancelled'].includes(r.status));
    const od = rows.filter(r => r.status === 'Overdue');
    kpis = [kpiCard({ label: 'Outstanding', value: unpaid.reduce((s, r) => s + S.balanceOf(r), 0), icon: 'clock', sub: `${unpaid.length} unpaid invoices` }), kpiCard({ label: 'Overdue', value: od.reduce((s, r) => s + S.balanceOf(r), 0), icon: 'alert-circle', sub: `${od.length} invoices past due` }), kpiCard({ label: 'Collected · 30 days', value: db.payments.filter(p => p.type === 'customer' && (Date.now() - new Date(p.date)) < 30 * 864e5).reduce((s, p) => s + p.amount, 0), icon: 'check-circle' })].join('');
  }
  onMount(() => {
    smartTable('#docTable', {
      rows: () => db[K.coll], exportName: K.plural.toLowerCase().replace(/ /g, '-'), noun: [K.label.toLowerCase(), K.plural.toLowerCase()],
      search: { keys: ['id', 'customer', 'ref'] },
      filters: [{ key: 'status', label: 'Status', options: K.statuses.filter(s => rows.some(r => r.status === s) || ['Draft', 'Pending', 'Confirmed'].includes(s)) }, { key: 'customerId', label: 'Customer', options: () => db.customers.map(c => ({ value: c.id, label: c.name })) }],
      dateFilter: { key: 'date', label: 'Date' },
      initialSort: { key: 'date', dir: 'desc' },
      rowClick: r => navigate(`${K.path}/${r.id}`),
      columns: [
        { label: 'Number', key: 'id', mono: true },
        { label: 'Customer', key: 'customer', render: r => `<div class="cell-title">${esc(r.customer)}</div>${r.ref ? `<div class="cell-sub">Ref ${esc(r.ref)}</div>` : ''}` },
        { label: 'Date', key: 'date', render: r => fmtDate(r.date) },
        { label: K.dateLabel, key: K.dateKey, render: r => { const d = r[K.dateKey]; const late = d && new Date(d) < new Date() && !['Paid', 'Accepted', 'Rejected', 'Delivered', 'Invoiced', 'Cancelled', 'Expired'].includes(r.status); return `<span class="${late ? 'text-critical' : ''}">${fmtDate(d)}</span>`; } },
        { label: 'Amount', key: kind === 'invoice' ? 'amount' : 'value', align: 'right', render: r => fmtCurrencyINR(S.docValue(r)) },
        ...(kind === 'invoice' ? [{ label: 'Balance', key: 'bal', align: 'right', sort: r => S.balanceOf(r), csv: r => S.balanceOf(r), render: r => S.balanceOf(r) ? fmtCurrencyINR(S.balanceOf(r)) : '<span class="text-faint">—</span>' }] : []),
        { label: 'Status', key: 'status', render: r => autoChip(r.status) },
      ],
      rowActions: r => docActions(kind, r),
      empty: { title: `No ${K.plural.toLowerCase()} yet`, desc: `Create your first ${K.label.toLowerCase()}.`, icon: 'file-text' },
    });
  });
  return `
    ${pageHeader({ title: K.plural, subtitle: kind === 'quotation' ? 'Quote → order → invoice. Accepted quotes convert to orders in one click.' : kind === 'order' ? 'Confirmed customer orders and their delivery status.' : 'Invoices, balances due and payments received.', actions: `<a class="btn btn-primary" href="#/${K.path}/new">${icon('plus', 15)} New ${K.label.toLowerCase()}</a>` })}
    <div class="grid grid-3 mb-4">${kpis}</div>
    <div id="docTable"></div>`;
}

function docActions(kind, d) {
  const K = S.KINDS[kind];
  const a = [{ label: 'Open', icon: 'eye', onClick: () => navigate(`${K.path}/${d.id}`) }, { label: 'Edit', icon: 'edit', onClick: () => navigate(`${K.path}/${d.id}/edit`), disabled: kind === 'invoice' && d.paid > 0 }];
  if (kind === 'quotation') {
    if (['Draft', 'Pending Approval'].includes(d.status)) a.push({ label: 'Mark as sent', icon: 'send', onClick: () => { S.setDocStatus(kind, d.id, 'Sent'); toast('Marked as sent', d.id, 'success'); refresh(); } });
    if (!['Accepted', 'Rejected'].includes(d.status)) a.push({ label: 'Convert to sales order', icon: 'clipboard', onClick: () => doConvertQuote(d.id) });
    if (d.status === 'Sent') a.push({ label: 'Mark as rejected', icon: 'x-circle', onClick: () => { S.setDocStatus(kind, d.id, 'Rejected'); refresh(); } });
  }
  if (kind === 'order') {
    if (d.status === 'Confirmed') a.push({ label: 'Start fulfilment', icon: 'play', onClick: () => { S.setDocStatus(kind, d.id, 'In Progress'); refresh(); } });
    if (['Confirmed', 'In Progress'].includes(d.status)) a.push({ label: 'Mark as delivered', icon: 'truck', onClick: () => { S.setDocStatus(kind, d.id, 'Delivered'); toast('Marked as delivered', d.id, 'success'); refresh(); } });
    if (d.status !== 'Invoiced' && d.status !== 'Cancelled') a.push({ label: 'Create invoice', icon: 'receipt', onClick: () => { const inv = S.invoiceFromOrder(d.id); toast('Invoice created', inv.id, 'success'); navigate(`sales/invoices/${inv.id}`); } });
  }
  if (kind === 'invoice' && !['Paid', 'Cancelled'].includes(d.status)) a.push({ label: 'Record payment', icon: 'credit-card', onClick: () => paymentForm(d) });
  if (kind === 'invoice') a.push({ label: 'Create return', icon: 'corner-up-left', onClick: () => returnForm(d.id) });
  a.push({ label: 'Print / save PDF', icon: 'printer', onClick: () => { navigate(`${K.path}/${d.id}`); setTimeout(() => window.print(), 400); } });
  a.push('sep', { label: 'Delete', icon: 'trash', danger: true, onClick: async () => { if (!await confirmDialog({ title: `Delete ${d.id}?`, message: 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return; try { S.deleteDoc(kind, d.id); toast('Deleted', d.id, 'success'); navigate(K.path); } catch (e) { toast('Cannot delete', e.message, 'warning', 5000); } } });
  return a;
}
function doConvertQuote(id) { const so = S.convertQuote(id); toast('Sales order created', `${so.id} from ${id}`, 'success'); navigate(`sales/orders/${so.id}`); }

export function paymentForm(inv) {
  const bal = S.balanceOf(inv);
  formModal({
    title: `Record payment — ${inv.id}`, submitLabel: 'Record payment',
    intro: `${esc(inv.customer)} · balance due <b>${fmtCurrencyINR(bal, false)}</b>`,
    fields: [
      { name: 'amount', label: 'Amount received (₹)', type: 'number', required: true, min: 1, max: Math.ceil(bal), value: bal },
      { name: 'date', label: 'Payment date', type: 'date', required: true, value: isoDate(), validate: v => v > isoDate() ? 'Payment date cannot be in the future' : '' },
      { name: 'mode', label: 'Mode', type: 'select', required: true, value: 'NEFT', options: PAY_MODES },
      { name: 'reference', label: 'Reference / UTR', placeholder: 'e.g. HDFC0012345' },
    ],
    onSubmit: d => { S.recordInvoicePayment(inv.id, d); toast('Payment recorded', `${fmtCurrencyINR(Number(d.amount))} against ${inv.id}`, 'success'); refresh(); },
  });
}

function companyBlock() {
  const co = db.settings?.company || {};
  return `<div><div class="doc-title">${esc(co.name || 'Your company')}</div><div class="text-sm text-muted" style="max-width:280px">${esc(co.address || '')}<br>GSTIN ${esc(co.gstin || '')} · ${esc(co.phone || '')}</div></div>`;
}

function renderDocView(kind, id) {
  const K = S.KINDS[kind]; const d = S.getDoc(kind, id);
  if (!d) return `${pageHeader({ title: `${K.label} not found`, back: { path: K.path, label: K.plural } })}${emptyState({ title: `${id} does not exist`, action: `<a class="btn btn-primary" href="#/${K.path}">All ${K.plural.toLowerCase()}</a>` })}`;
  setCrumb(d.id);
  const lines = S.linesOf(d); const t = S.docTotals(lines);
  const c = db.customers.find(x => x.id === d.customerId) || {};
  const pays = kind === 'invoice' ? db.payments.filter(p => p.refId === d.id) : [];
  const primary = kind === 'quotation' && !['Accepted', 'Rejected'].includes(d.status) ? `<button class="btn btn-primary" id="pAct">${icon('clipboard', 15)} Convert to order</button>`
    : kind === 'order' && !['Invoiced', 'Cancelled'].includes(d.status) ? `<button class="btn btn-primary" id="pAct">${icon('receipt', 15)} Create invoice</button>`
    : kind === 'invoice' && !['Paid', 'Cancelled'].includes(d.status) ? `<button class="btn btn-primary" id="pAct">${icon('credit-card', 15)} Record payment</button>` : '';
  onMount(root => {
    root.querySelector('#pAct')?.addEventListener('click', () => kind === 'quotation' ? doConvertQuote(id) : kind === 'order' ? (() => { const inv = S.invoiceFromOrder(id); toast('Invoice created', inv.id, 'success'); navigate(`sales/invoices/${inv.id}`); })() : paymentForm(d));
    root.querySelector('#btnPrint').onclick = () => window.print();
    root.querySelector('#btnDocMore').onclick = e => menu(e.currentTarget, docActions(kind, d).filter(a => a === 'sep' || !['Open', 'Print / save PDF'].includes(a.label)));
  });
  return `
    ${pageHeader({ back: { path: K.path, label: K.plural }, title: `${K.label} ${d.id}`, subtitle: `${esc(d.customer)} · ${fmtCurrencyINR(t.total, false)} · ${autoChip(d.status)}`, actions: `<button class="btn btn-secondary" id="btnPrint">${icon('printer', 15)} Print / PDF</button><a class="btn btn-secondary" href="#/${K.path}/${d.id}/edit">${icon('edit', 15)} Edit</a>${primary}<button class="btn btn-secondary btn-icon" id="btnDocMore" aria-label="More actions" style="width:34px;height:34px">${icon('more-horizontal', 16)}</button>` })}
    ${!d.lines?.length ? demoNotice('This record was created before line items existed, so it shows a single summary line. Edit it to add item detail.') : ''}
    <div class="grid grid-main-side">
      <div class="doc-sheet">
        <div class="doc-head">${companyBlock()}<div class="text-right"><div class="doc-title">${K.label.toUpperCase() === 'INVOICE' ? 'Tax invoice' : K.label}</div><div class="mono" style="font-size:15px">${d.id}${d.ver ? ` · ${d.ver}` : ''}</div><div class="text-sm text-muted">Date ${fmtDate(d.date)} · ${K.dateLabel} ${fmtDate(d[K.dateKey])}</div></div></div>
        <div class="grid grid-2 mb-4"><div><div class="text-xs text-muted mb-1">Bill to</div><div class="fw-600">${esc(d.customer)}</div><div class="text-sm text-muted">${esc(c.address || c.city || '')}${c.gst ? `<br>GSTIN ${esc(c.gst)}` : ''}<br>${esc(c.contact || '')} · ${esc(c.phone || '')}</div></div>
          <div class="text-right">${d.ref ? `<div class="text-xs text-muted">Reference</div><div class="mono">${esc(d.ref)}</div>` : ''}${d.owner ? `<div class="text-xs text-muted mt-2">Salesperson</div><div class="text-sm">${esc(d.owner)}</div>` : ''}</div></div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Item & description</th><th class="text-right">Qty</th><th class="text-right">Rate</th><th class="text-right">Disc.</th><th class="text-right">GST</th><th class="text-right">Amount</th></tr></thead>
          <tbody>${lines.map((l, i) => `<tr><td>${i + 1}</td><td><div class="cell-title">${esc(l.desc)}</div>${l.itemCode ? `<div class="cell-sub">${esc(l.itemCode)}</div>` : ''}</td><td class="text-right num">${fmtNumber(l.qty)}</td><td class="text-right num">${fmtCurrencyINR(l.rate, false)}</td><td class="text-right num">${l.disc ? l.disc + '%' : '—'}</td><td class="text-right num">${l.tax}%</td><td class="text-right num">${fmtCurrencyINR(Math.round(S.lineNet(l)), false)}</td></tr>`).join('')}</tbody></table></div>
        <div class="doc-totals">
          <span class="text-muted">Subtotal</span><span class="text-right tnum">${fmtCurrencyINR(Math.round(t.gross), false)}</span>
          ${t.discount ? `<span class="text-muted">Discount</span><span class="text-right tnum">− ${fmtCurrencyINR(Math.round(t.discount), false)}</span>` : ''}
          <span class="text-muted">CGST</span><span class="text-right tnum">${fmtCurrencyINR(Math.round(t.cgst), false)}</span>
          <span class="text-muted">SGST</span><span class="text-right tnum">${fmtCurrencyINR(Math.round(t.sgst), false)}</span>
          <span class="grand">Total</span><span class="grand text-right tnum">${fmtCurrencyINR(t.total, false)}</span>
          ${kind === 'invoice' ? `<span class="text-muted">Paid</span><span class="text-right tnum">${fmtCurrencyINR(d.paid || 0, false)}</span><span class="fw-600">Balance due</span><span class="text-right fw-600 tnum ${S.balanceOf(d) ? 'text-critical' : ''}">${fmtCurrencyINR(S.balanceOf(d), false)}</span>` : ''}
        </div>
        ${d.notes ? `<div class="mt-6 text-sm"><div class="text-xs text-muted mb-1">Notes & terms</div>${esc(d.notes)}</div>` : ''}
        <div class="text-xs text-faint mt-6">Tax split assumes an intra-state supply (CGST + SGST). Inter-state IGST and e-invoice IRN generation need backend GST logic.</div>
      </div>
      <div class="stack no-print">
        <div class="card"><div class="card-header"><div class="card-title">Status</div>${autoChip(d.status)}</div><div class="card-body">
          <div class="flex flex-wrap gap-2">${K.statuses.filter(s => s !== d.status && !(kind === 'invoice' && ['Paid', 'Partially Paid', 'Overdue', 'Pending'].includes(s))).map(s => `<button class="btn btn-secondary btn-sm" onclick="window.__setDocStatus('${kind}','${d.id}','${s}')">${s}</button>`).join('')}</div>
          ${kind === 'invoice' ? '<div class="text-xs text-faint mt-2">Paid / overdue status updates automatically from payments and the due date.</div>' : ''}
        </div></div>
        ${kind === 'invoice' ? `<div class="card"><div class="card-header"><div class="card-title">Payments</div></div><div class="card-body" style="padding-top:4px">${pays.length ? `<div class="list">${pays.map(p => `<div class="list-row"><span class="icon-tile success">${icon('check', 14)}</span><div class="grow"><div class="title">${fmtCurrencyINR(p.amount, false)}</div><div class="sub">${fmtDate(p.date)} · ${esc(p.mode)}${p.reference ? ' · ' + esc(p.reference) : ''}</div></div></div>`).join('')}</div>` : '<div class="text-sm text-muted">No payments yet.</div>'}</div></div>` : ''}
        <div class="card"><div class="card-header"><div class="card-title">Linked records</div></div><div class="card-body"><dl class="dl">
          <dt>Customer</dt><dd><a href="#/sales/customers/${d.customerId}">${esc(d.customer)}</a></dd>
          ${d.fromId ? `<dt>Created from</dt><dd><a href="#/${d.fromId.startsWith('Q') ? 'sales/quotations' : 'sales/orders'}/${d.fromId}">${d.fromId}</a></dd>` : ''}
          ${d.soId ? `<dt>Sales order</dt><dd><a href="#/sales/orders/${d.soId}">${d.soId}</a></dd>` : ''}
          ${d.invoiceId ? `<dt>Invoice</dt><dd><a href="#/sales/invoices/${d.invoiceId}">${d.invoiceId}</a></dd>` : ''}
          ${d.leadId ? `<dt>Lead</dt><dd><a href="#/crm/leads/${d.leadId}">${d.leadId}</a></dd>` : ''}
        </dl></div></div>
      </div>
    </div>`;
}
window.__setDocStatus = (kind, id, s) => { S.setDocStatus(kind, id, s); toast('Status updated', `${id} → ${s}`, 'success', 1500); refresh(); };

function renderDocEditor(kind, id) {
  const K = S.KINDS[kind];
  const d = id ? S.getDoc(kind, id) : null;
  if (id && !d) return renderDocView(kind, id);
  if (d) setCrumb(`Edit ${d.id}`);
  const qp = hashQuery();
  const preProduct = qp.p ? db.items.find(i => i.code === qp.p) : null;
  const sellable = db.items.filter(i => i.sellable && i.status !== 'Inactive');
  let lines = d ? S.linesOf(d).map(l => ({ ...l })) : preProduct ? [{ itemCode: preProduct.code, desc: preProduct.name, qty: 1, rate: preProduct.salePrice, disc: 0, tax: preProduct.tax ?? 18 }] : [{ itemCode: '', desc: '', qty: 1, rate: 0, disc: 0, tax: 18 }];
  const defDue = new Date(Date.now() + (kind === 'invoice' ? 30 : kind === 'order' ? 14 : 21) * 864e5);

  onMount(root => {
    const body = root.querySelector('#lineBody');
    const drawLines = () => {
      body.innerHTML = lines.map((l, i) => `
        <tr data-i="${i}">
          <td style="min-width:200px"><select class="select" data-f="itemCode" aria-label="Item" data-searchable><option value="">Custom line…</option>${sellable.map(it => `<option value="${it.code}" ${it.code === l.itemCode ? 'selected' : ''}>${esc(it.name)} (${it.code})</option>`).join('')}</select>
            <input class="input mt-2" data-f="desc" value="${esc(l.desc)}" placeholder="Description" aria-label="Description"></td>
          <td style="width:90px"><input class="input text-right" data-f="qty" type="number" min="0" step="any" value="${l.qty}" aria-label="Quantity"></td>
          <td style="width:130px"><input class="input text-right" data-f="rate" type="number" min="0" step="any" value="${l.rate}" aria-label="Rate"></td>
          <td style="width:80px"><input class="input text-right" data-f="disc" type="number" min="0" max="100" step="any" value="${l.disc || 0}" aria-label="Discount percent"></td>
          <td style="width:90px"><select class="select" data-f="tax" aria-label="GST rate" data-native>${[0, 5, 12, 18, 28].map(x => `<option value="${x}" ${Number(l.tax) === x ? 'selected' : ''}>${x}%</option>`).join('')}</select></td>
          <td class="text-right num" style="width:120px" data-total>${fmtCurrencyINR(Math.round(S.lineNet(l)), false)}</td>
          <td style="width:40px"><button class="btn-icon btn-sm" data-rm="${i}" aria-label="Remove line" ${lines.length === 1 ? 'disabled' : ''}>${icon('trash', 14)}</button></td>
        </tr>`).join('');
      enhanceSelects(body);
      drawTotals();
    };
    const drawTotals = () => {
      const t = S.docTotals(lines);
      root.querySelector('#totals').innerHTML = `<span class="text-muted">Subtotal</span><span class="text-right tnum">${fmtCurrencyINR(Math.round(t.gross), false)}</span>${t.discount ? `<span class="text-muted">Discount</span><span class="text-right tnum">− ${fmtCurrencyINR(Math.round(t.discount), false)}</span>` : ''}<span class="text-muted">GST (CGST + SGST)</span><span class="text-right tnum">${fmtCurrencyINR(Math.round(t.tax), false)}</span><span class="grand">Total</span><span class="grand text-right tnum">${fmtCurrencyINR(t.total, false)}</span>`;
      const c = db.customers.find(x => x.id === root.querySelector('#fCust').value);
      const warn = root.querySelector('#creditWarn');
      if (c && kind !== 'quotation') { const after = S.customerBalance(c.id) - (d && kind === 'invoice' ? S.balanceOf(d) : 0) + (kind === 'invoice' ? t.total : 0); warn.innerHTML = after > c.creditLimit ? `<div class="notice warning">${icon('alert-triangle', 16)}<div>This takes <b>${esc(c.name)}</b> to ${fmtCurrencyINR(after)} owed — above their ${fmtCurrencyINR(c.creditLimit)} credit limit. A CFO approval rule would normally apply.</div></div>` : ''; } else warn.innerHTML = '';
    };
    body.addEventListener('input', e => {
      const tr = e.target.closest('tr'); const i = Number(tr.dataset.i); const f = e.target.dataset.f; if (!f) return;
      lines[i][f] = ['qty', 'rate', 'disc'].includes(f) ? e.target.value : e.target.value;
      tr.querySelector('[data-total]').textContent = fmtCurrencyINR(Math.round(S.lineNet(lines[i])), false);
      drawTotals();
    });
    body.addEventListener('change', e => {
      const tr = e.target.closest('tr'); if (!tr) return; const i = Number(tr.dataset.i); const f = e.target.dataset.f;
      if (f === 'itemCode') { const it = db.items.find(x => x.code === e.target.value); lines[i].itemCode = e.target.value; if (it) { lines[i].desc = it.name; lines[i].rate = it.salePrice || 0; lines[i].tax = it.tax ?? 18; } drawLines(); }
      if (f === 'tax') { lines[i].tax = Number(e.target.value); drawLines(); }
    });
    body.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { lines.splice(Number(b.dataset.rm), 1); drawLines(); } });
    root.querySelector('#addLine').onclick = () => { lines.push({ itemCode: '', desc: '', qty: 1, rate: 0, disc: 0, tax: 18 }); drawLines(); body.querySelector('tr:last-child .combo-btn')?.focus(); };
    root.querySelector('#fCust').addEventListener('change', drawTotals);
    const save = status => {
      const err = root.querySelector('#docErr'); err.textContent = '';
      const cust = root.querySelector('#fCust').value, date = root.querySelector('#fDate').value, due = root.querySelector('#fDue').value;
      const problems = [];
      if (!cust) problems.push('Choose a customer.');
      if (!date) problems.push('Enter the document date.');
      if (!due) problems.push(`Enter the ${K.dateLabel.toLowerCase()}.`);
      if (date && due && due < date) problems.push(`${K.dateLabel} cannot be before the document date.`);
      const valid = lines.filter(l => (l.desc || '').trim() && Number(l.qty) > 0);
      if (!valid.length) problems.push('Add at least one line with a description and quantity.');
      if (lines.some(l => Number(l.rate) < 0 || Number(l.disc) > 100 || Number(l.disc) < 0)) problems.push('Rates must be positive and discounts between 0 and 100%.');
      if (problems.length) { err.innerHTML = problems.join(' '); err.scrollIntoView({ block: 'nearest' }); return; }
      const doc = S.saveDoc(kind, { customerId: cust, date, dueDate: due, lines: valid, notes: root.querySelector('#fNotes').value, ref: root.querySelector('#fRef').value, owner: root.querySelector('#fOwner').value, status }, d?.id);
      if (status && d) S.setDocStatus(kind, d.id, status);
      toast(d ? `${K.label} saved` : `${K.label} created`, `${doc.id} · ${fmtCurrencyINR(S.docValue(doc), false)}`, 'success');
      navigate(`${K.path}/${doc.id}`);
    };
    root.querySelector('#btnSave').onclick = () => save(null);
    root.querySelector('#btnSaveSend')?.addEventListener('click', () => save('Sent'));
    drawLines();
  });

  return `
    ${pageHeader({ back: { path: d ? `${K.path}/${d.id}` : K.path, label: d ? d.id : K.plural }, title: d ? `Edit ${K.label.toLowerCase()} ${d.id}` : `New ${K.label.toLowerCase()}`, subtitle: 'Prices and GST rates fill in from the product catalogue; you can override them per line.' })}
    <div class="doc-sheet">
      <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
        <div class="field"><label for="fCust">Customer<span class="req">*</span></label><select class="select" id="fCust" data-searchable><option value="">Select customer…</option>${custOpts().map(o => `<option value="${o.value}" ${o.value === (d?.customerId || qp.c) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div>
        <div class="field"><label for="fDate">Date<span class="req">*</span></label><input class="input" type="date" id="fDate" value="${d?.date || isoDate()}"></div>
        <div class="field"><label for="fDue">${K.dateLabel}<span class="req">*</span></label><input class="input" type="date" id="fDue" value="${d?.[K.dateKey] || isoDate(defDue)}"></div>
        <div class="field"><label for="fRef">Reference</label><input class="input" id="fRef" value="${esc(d?.ref || '')}" placeholder="Customer PO / enquiry no."></div>
        <div class="field"><label for="fOwner">Salesperson</label><select class="select" id="fOwner" data-native>${crm.SALES_REPS.map(r => `<option ${r === (d?.owner || window.__session?.name) ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      </div>
      <div id="creditWarn"></div>
      <div class="table-wrap line-items" style="overflow:visible"><table class="data-table"><thead><tr><th>Item</th><th class="text-right">Qty</th><th class="text-right">Rate (₹)</th><th class="text-right">Disc %</th><th class="text-right">GST</th><th class="text-right">Amount</th><th></th></tr></thead><tbody id="lineBody"></tbody></table></div>
      <button class="btn btn-ghost btn-sm mt-2" id="addLine">${icon('plus', 14)} Add line</button>
      <div class="doc-totals" id="totals"></div>
      <div class="field mt-4"><label for="fNotes">Notes & terms</label><textarea class="textarea" id="fNotes" rows="3" placeholder="Delivery terms, payment terms, warranty…">${esc(d?.notes || (kind === 'quotation' ? 'Prices are ex-works Pune. Delivery 2–3 weeks from PO. Payment 30 days from invoice.' : ''))}</textarea></div>
      <div class="text-sm text-critical mb-3" id="docErr" role="alert"></div>
      <div class="flex gap-2 justify-between flex-wrap"><a class="btn btn-ghost" href="#/${d ? `${K.path}/${d.id}` : K.path}">Cancel</a><div class="flex gap-2">
        <button class="btn btn-secondary" id="btnSave">${d ? 'Save changes' : kind === 'quotation' ? 'Save as draft' : `Create ${K.label.toLowerCase()}`}</button>
        ${kind === 'quotation' ? `<button class="btn btn-primary" id="btnSaveSend">${icon('send', 14)} Save & mark as sent</button>` : ''}
      </div></div>
    </div>`;
}

/* ============================================================
   SALES RETURNS
   ============================================================ */
function returnForm(invoiceId = '') {
  const invs = db.customerInvoices.filter(i => i.status !== 'Cancelled');
  const m = formModal({
    title: 'New sales return', submitLabel: 'Create return',
    fields: [
      { name: 'invoiceId', label: 'Invoice', type: 'select', required: true, value: invoiceId, searchable: true, options: invs.map(i => ({ value: i.id, label: `${i.id} — ${i.customer}` })) },
      { name: 'line', label: 'Item returned', type: 'select', required: true, options: [] },
      { name: 'qty', label: 'Quantity returned', type: 'number', required: true, min: 1 },
      { name: 'reason', label: 'Reason', type: 'select', required: true, options: ['Damaged in transit', 'Wrong variant supplied', 'Quality issue', 'Dimensional mismatch', 'Customer changed requirement', 'Other'] },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: d => { const r = S.createReturn(d); toast('Return created', `${r.id} · ${fmtCurrencyINR(r.amount)} pending inspection`, 'success'); if (location.hash.includes('sales/returns')) refresh(); else navigate('sales/returns'); },
  });
  const invSel = m.form.querySelector('[name=invoiceId]'), lineSel = m.form.querySelector('[name=line]');
  const fill = () => { const inv = db.customerInvoices.find(i => i.id === invSel.value); lineSel.innerHTML = '<option value="">Select item…</option>' + (inv ? S.linesOf(inv).map(l => `<option value="${esc(l.itemCode || l.desc)}">${esc(l.desc)} — ${l.qty} invoiced</option>`).join('') : ''); lineSel.dispatchEvent(new Event('sync')); };
  invSel.addEventListener('change', fill); fill();
}
function renderReturns() {
  onMount(() => {
    document.getElementById('btnNewRet').onclick = () => returnForm();
    smartTable('#retTable', {
      rows: () => db.salesReturns, exportName: 'sales-returns', noun: ['return', 'returns'],
      search: { keys: ['id', 'customer', 'item', 'invoiceId', 'reason'] },
      filters: [{ key: 'status', label: 'Status', options: S.RETURN_FLOW }, { key: 'reason', label: 'Reason' }],
      dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
      columns: [
        { label: 'Return', key: 'id', mono: true },
        { label: 'Date', key: 'date', render: r => fmtDate(r.date) },
        { label: 'Customer', key: 'customer', render: r => `<div class="cell-title">${esc(r.customer)}</div><div class="cell-sub">Invoice <a href="#/sales/invoices/${r.invoiceId}">${r.invoiceId}</a></div>` },
        { label: 'Item', key: 'item', render: r => `${esc(r.item)}<div class="cell-sub">Qty ${r.qty}</div>` },
        { label: 'Reason', key: 'reason' },
        { label: 'Credit value', key: 'amount', align: 'right', render: r => fmtCurrencyINR(r.amount) },
        { label: 'Status', key: 'status', render: r => autoChip(r.status === 'Pending inspection' ? 'Pending' : r.status === 'Credit note issued' ? 'Completed' : r.status).replace(/>[^<]*<\/span>$/, `> ${esc(r.status)}</span>`) },
      ],
      rowActions: r => [
        ...(r.status === 'Pending inspection' ? [{ label: 'Approve after inspection', icon: 'check', onClick: () => { S.setReturnStatus(r.id, 'Approved'); refresh(); } }, { label: 'Reject', icon: 'x-circle', onClick: () => { S.setReturnStatus(r.id, 'Rejected'); refresh(); } }] : []),
        ...(r.status === 'Approved' ? [{ label: 'Issue credit note & restock', icon: 'receipt', onClick: async () => { if (await confirmDialog({ title: `Issue credit note for ${r.id}?`, message: `${fmtCurrencyINR(r.amount)} will be credited against ${r.invoiceId} and ${r.qty} units returned to stock.`, confirmText: 'Issue credit note' })) { S.setReturnStatus(r.id, 'Credit note issued'); toast('Credit note issued', `${r.invoiceId} balance reduced; stock updated`, 'success'); refresh(); } } }] : []),
        { label: 'Open invoice', icon: 'receipt', onClick: () => navigate(`sales/invoices/${r.invoiceId}`) },
      ],
      empty: { title: 'No returns', desc: 'Returns raised against invoices appear here.', icon: 'corner-up-left' },
    });
  });
  const pend = db.salesReturns.filter(r => r.status === 'Pending inspection').length;
  return `${pageHeader({ title: 'Sales returns', subtitle: `${pend} awaiting inspection · flow: Pending inspection → Approved → Credit note issued`, actions: `<button class="btn btn-primary" id="btnNewRet">${icon('plus', 15)} New return</button>` })}<div id="retTable"></div>`;
}
