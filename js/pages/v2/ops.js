/* ============================================================
   OPERATIONS — full CRUD + workflows for Purchasing,
   Manufacturing, Supply chain, Finance (GL, assets, tax),
   Inventory (batches, cycle counts) and Automation rules.
   ============================================================ */
import { icon, esc, toast, formModal, confirmDialog, statusChip, autoChip, avatar } from '../../components.js';
import { refresh, navigate } from '../../router.js';
import { db, audit, nextId, createPR, adjustStock } from '../../state.js';
import { logContract } from '../../api-contract.js';
import { fmtCurrencyINR, fmtDate, fmtNumber, isoDate } from '../../format.js';
import { registerQuickAction } from '../../shell.js';
import { crudPage, money, dateCol, statusCol, statusMenu, allowed, fullAccess } from './crud.js';

const role = () => window.__session?.role;
const itemOpts = (pred = () => true) => () => db.items.filter(i => i.stock != null && pred(i)).map(i => ({ value: i.code, label: `${i.name} (${i.code})` }));
const itemOf = code => db.items.find(i => i.code === code);
const vendorOpts = () => db.vendors.map(v => ({ value: v.id, label: `${v.name} (${v.id})` }));
const vendorName = id => db.vendors.find(v => v.id === id)?.name || id;
const today = () => isoDate();
const DAY = 864e5;

/* ============================ PURCHASING ============================ */
const PR_ST = ['Pending', 'Approved', 'Rejected', 'Converted to PO'];
const prs = crudPage({
  module: 'purchasing', coll: 'purchaseRequisitions', idPrefix: 'PR', entity: 'PurchaseRequisition', api: '/api/purchasing/requisitions',
  title: 'Purchase requisitions', noun: ['requisition', 'requisitions'], icon: 'clipboard', label: r => `${r.id} · ${r.item}`,
  subtitle: rows => `${rows.filter(r => r.status === 'Pending').length} awaiting approval · ${fmtCurrencyINR(rows.filter(r => r.status === 'Pending').reduce((s, r) => s + (r.amount || 0), 0))}`,
  defaults: () => ({ date: today(), status: 'Pending', requestedBy: window.__session?.name, dept: 'Production', needBy: isoDate(new Date(Date.now() + 14 * DAY)) }),
  fields: [
    { name: 'itemCode', label: 'Item', type: 'select', required: true, searchable: true, options: itemOpts() },
    { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'amount', label: 'Estimated value (₹) — blank = qty × cost', type: 'number', min: 0, money: true },
    { name: 'dept', label: 'Department', type: 'select', required: true, options: ['Production', 'Maintenance', 'Warehouse', 'Sales', 'Admin', 'Quality'] },
    { name: 'requestedBy', label: 'Requested by', type: 'select', required: true, options: () => db.employees.map(e => e.name) },
    { name: 'date', label: 'Request date', type: 'date', required: true },
    { name: 'needBy', label: 'Needed by', type: 'date', validate: (v, d) => v && v < d.date ? 'Must be after the request date' : '' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: PR_ST },
    { name: 'reason', label: 'Reason / notes', type: 'textarea' },
  ],
  transform: o => { const it = itemOf(o.itemCode); return { ...o, item: it?.name || o.itemCode, amount: o.amount ?? Math.round((it?.rate || 0) * o.qty) }; },
  canDelete: r => r.status === 'Converted to PO' ? 'This requisition is already on a purchase order.' : true,
  columns: [
    { label: 'Requisition', key: 'id', render: r => `<div class="cell-title">${esc(r.item)}</div><div class="cell-sub">${r.id} · ${esc(r.dept)}</div>` },
    { label: 'Qty', key: 'qty', align: 'right', render: r => `${fmtNumber(r.qty)} ${esc(itemOf(r.itemCode)?.uom || '')}` },
    money('amount', 'Est. value'),
    { label: 'Requested by', key: 'requestedBy' }, dateCol('date', 'Date'), dateCol('needBy', 'Needed by'), statusCol(),
  ],
  filters: [{ key: 'status', label: 'Status', options: PR_ST }, { key: 'dept', label: 'Department' }], dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
  kpis: rows => [{ label: 'Awaiting approval', value: rows.filter(r => r.status === 'Pending').length, icon: 'clock' }, { label: 'Approved, not ordered', value: rows.filter(r => r.status === 'Approved').length, icon: 'check-circle' }, { label: 'Value pending', value: rows.filter(r => r.status === 'Pending').reduce((s, r) => s + (r.amount || 0), 0), currency: true, icon: 'wallet' }],
  rowActions: (r, api) => [
    r.status === 'Pending' ? { label: 'Approve', icon: 'check', onClick: () => api.setStatus(r, 'Approved', { approvedBy: window.__session?.name }, 'approve') } : null,
    r.status === 'Pending' ? { label: 'Reject', icon: 'x-circle', onClick: () => api.setStatus(r, 'Rejected', {}, 'approve') } : null,
    r.status === 'Approved' ? { label: 'Create purchase order', icon: 'clipboard', onClick: () => pos.openForm(null, { prId: r.id, amount: r.amount, items: 1, notes: `From ${r.id}: ${r.qty} × ${r.item}`, vendorId: db.vendors[0]?.id }) } : null,
    r.status === 'Approved' ? { label: 'Request quotes (RFQ)', icon: 'file-text', onClick: () => rfqs.openForm(null, { prId: r.id, itemCode: r.itemCode, qty: r.qty }) } : null,
  ],
  bulkActions: api => [{ label: 'Approve', icon: 'check', onClick: rows => { if (!api.guard('approve')) return; rows.filter(r => r.status === 'Pending').forEach(r => { r.status = 'Approved'; audit({ action: 'APPROVE', entity: 'PurchaseRequisition', entityId: r.id }); }); toast('Approved', `${rows.length} requisitions`, 'success'); refresh(); } }],
});

const RFQ_ST = ['Open', 'Evaluating', 'Awarded', 'Cancelled'];
const rfqs = crudPage({
  module: 'purchasing', coll: 'rfqs', idPrefix: 'RFQ', entity: 'RFQ', api: '/api/purchasing/rfqs', title: 'RFQs & quote comparison', noun: ['RFQ', 'RFQs'], icon: 'file-text', label: r => `${r.id} · ${r.item}`,
  defaults: () => ({ created: today(), status: 'Open', dueDate: isoDate(new Date(Date.now() + 7 * DAY)), responses: [] }),
  fields: [
    { name: 'itemCode', label: 'Item', type: 'select', required: true, searchable: true, options: itemOpts(), valueOf: r => r.itemCode || db.items.find(i => i.name === r.item)?.code },
    { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'prId', label: 'From requisition', type: 'select', options: () => db.purchaseRequisitions.map(p => ({ value: p.id, label: `${p.id} — ${p.item}` })) },
    { name: 'created', label: 'Issued on', type: 'date', required: true },
    { name: 'dueDate', label: 'Quotes due by', type: 'date', required: true, validate: (v, d) => v < d.created ? 'Must be after the issue date' : '' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: RFQ_ST },
    { name: 'invited', label: 'Invite suppliers', type: 'multiselect', options: vendorOpts, hideInView: true },
  ],
  transform: (o, old) => ({ ...o, item: itemOf(o.itemCode)?.name || old?.item, responses: old?.responses || [] }),
  columns: [
    { label: 'RFQ', key: 'id', render: r => `<div class="cell-title">${esc(r.item)}</div><div class="cell-sub">${r.id}${r.prId ? ' · ' + r.prId : ''}</div>` },
    { label: 'Qty', key: 'qty', align: 'right' },
    { label: 'Quotes', key: 'q', align: 'right', sort: r => r.responses?.length || 0, render: r => `${r.responses?.length || 0}` },
    { label: 'Best price', key: 'best', align: 'right', sort: r => Math.min(...(r.responses || []).map(x => x.price), Infinity), render: r => { const b = (r.responses || []).slice().sort((a, b) => a.price - b.price)[0]; return b ? `${fmtCurrencyINR(b.price, false)}<div class="cell-sub">${esc(b.vendor)}</div>` : '—'; } },
    dateCol('dueDate', 'Due'), statusCol(),
  ],
  filters: [{ key: 'status', label: 'Status', options: RFQ_ST }], initialSort: { key: 'created', dir: 'desc' },
  detail: r => { const rs = (r.responses || []).slice().sort((a, b) => a.price - b.price); return `<div class="flex justify-between items-center mb-2"><b class="text-sm">Supplier quotes</b><button class="btn btn-secondary btn-sm" data-addq>${icon('plus', 13)} Add quote</button></div>${rs.length ? `<table class="data-table"><thead><tr><th>Supplier</th><th class="text-right">Price</th><th class="text-right">Days</th><th>Terms</th><th></th></tr></thead><tbody>${rs.map((x, i) => `<tr><td>${esc(x.vendor)}${i === 0 ? ' <span class="chip chip-success">Lowest</span>' : ''}${r.awardedTo === x.vendorId ? ' <span class="chip chip-brand">Awarded</span>' : ''}</td><td class="text-right num">${fmtCurrencyINR(x.price, false)}</td><td class="text-right">${x.delivery}</td><td>${esc(x.payTerms)}</td><td>${r.status !== 'Awarded' ? `<button class="btn btn-ghost btn-sm" data-award="${x.vendorId}">Award</button> <button class="btn-icon btn-sm" data-rmq="${x.vendorId}" aria-label="Remove quote">${icon('trash', 13)}</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="text-sm text-muted">No quotes yet.</div>'}`; },
  bindDetail: (d, r, api) => {
    d.el.querySelector('[data-addq]').onclick = () => { if (!api.guard('edit')) return; d.close(); formModal({ title: `Add quote — ${r.id}`, submitLabel: 'Add quote', fields: [{ name: 'vendorId', label: 'Supplier', type: 'select', required: true, options: vendorOpts }, { name: 'price', label: 'Unit price (₹)', type: 'number', required: true, min: 0.01 }, { name: 'delivery', label: 'Delivery (days)', type: 'number', required: true, min: 0 }, { name: 'payTerms', label: 'Payment terms', type: 'select', required: true, options: ['Advance', '15 Days', '30 Days', '45 Days', '60 Days'] }], onSubmit: x => { r.responses = (r.responses || []).filter(q => q.vendorId !== x.vendorId); r.responses.push({ vendorId: x.vendorId, vendor: vendorName(x.vendorId), price: Number(x.price), delivery: Number(x.delivery), payTerms: x.payTerms, rating: db.vendors.find(v => v.id === x.vendorId)?.rating || 0 }); if (r.status === 'Open') r.status = 'Evaluating'; logContract({ method: 'POST', path: `/api/purchasing/rfqs/${r.id}/quotes`, body: x, role: role() }); toast('Quote added', vendorName(x.vendorId), 'success'); refresh(); } }); };
    d.el.querySelectorAll('[data-rmq]').forEach(b => b.onclick = () => { if (!api.guard('edit')) return; r.responses = r.responses.filter(q => q.vendorId !== b.dataset.rmq); d.close(); refresh(); });
    d.el.querySelectorAll('[data-award]').forEach(b => b.onclick = () => { if (!api.guard('approve')) return; const q = r.responses.find(x => x.vendorId === b.dataset.award); r.awardedTo = q.vendorId; d.close(); api.setStatus(r, 'Awarded', {}, 'approve'); pos.openForm(null, { vendorId: q.vendorId, amount: Math.round(q.price * r.qty * 1.18), items: 1, rfqId: r.id, prId: r.prId, notes: `Awarded from ${r.id}: ${r.qty} × ${r.item} @ ₹${q.price}` }); });
  },
});

const PO_ST = ['Draft', 'Pending', 'Approved', 'Sent', 'Partially received', 'Received', 'Closed', 'Cancelled'];
function needApprover(amount) { const t = db.approvalThresholds; return amount > t.po_ceo ? 'CEO' : amount > t.po_cfo ? 'CFO' : 'Purchase Manager'; }
function canApprovePO(amount) { if (fullAccess()) return true; const need = needApprover(amount); const r = role(); return r === 'Administrator' || r === 'CEO' || (need === 'CFO' && r === 'CFO') || (need === 'Purchase Manager' && ['Purchase Manager', 'CFO'].includes(r)); }
const pos = crudPage({
  module: 'purchasing', coll: 'purchaseOrders', idPrefix: 'PO', entity: 'PurchaseOrder', api: '/api/purchasing/purchase-orders', title: 'Purchase orders', noun: ['purchase order', 'purchase orders'], icon: 'clipboard', label: r => `${r.id} · ${r.vendor}`,
  subtitle: () => `Approval: up to ${fmtCurrencyINR(db.approvalThresholds.po_cfo)} Purchase Manager · above that CFO · above ${fmtCurrencyINR(db.approvalThresholds.po_ceo)} CEO`,
  defaults: () => ({ date: today(), expected: isoDate(new Date(Date.now() + 10 * DAY)), status: 'Draft', items: 1 }),
  fields: [
    { name: 'vendorId', label: 'Supplier', type: 'select', required: true, options: vendorOpts, viewOf: r => esc(r.vendor) },
    { name: 'date', label: 'Order date', type: 'date', required: true },
    { name: 'expected', label: 'Expected delivery', type: 'date', required: true, validate: (v, d) => v < d.date ? 'Must be on or after the order date' : '' },
    { name: 'items', label: 'Number of line items', type: 'number', required: true, min: 1 },
    { name: 'amount', label: 'Total value incl. GST (₹)', type: 'number', required: true, min: 1, money: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: PO_ST, validate: (v, d) => ['Approved', 'Sent'].includes(v) && !canApprovePO(Number(d.amount)) ? `${fmtCurrencyINR(Number(d.amount))} needs ${needApprover(Number(d.amount))} approval — save as Pending` : '' },
    { name: 'notes', label: 'Items / notes', type: 'textarea' },
  ],
  transform: o => ({ ...o, vendor: vendorName(o.vendorId) }),
  afterSave: (po, isNew) => { if (isNew && po.prId) { const pr = db.purchaseRequisitions.find(p => p.id === po.prId); if (pr) pr.status = 'Converted to PO'; } },
  canDelete: r => ['Draft', 'Cancelled'].includes(r.status) ? true : 'Only draft or cancelled purchase orders can be deleted. Cancel it first.',
  columns: [
    { label: 'PO', key: 'id', render: r => `<div class="cell-title">${r.id}</div><div class="cell-sub">${esc(r.vendor)}</div>` },
    dateCol('date', 'Date'), { label: 'Expected', key: 'expected', render: r => `<span class="${r.expected < today() && !['Received', 'Closed', 'Cancelled'].includes(r.status) ? 'text-critical' : ''}">${fmtDate(r.expected)}</span>` },
    { label: 'Lines', key: 'items', align: 'right' }, money('amount', 'Value'),
    { label: 'Approver', key: 'appr', sort: r => r.amount, csv: r => needApprover(r.amount), render: r => `<span class="text-sm text-muted">${needApprover(r.amount)}</span>` },
    statusCol(),
  ],
  filters: [{ key: 'status', label: 'Status', options: PO_ST }, { key: 'vendorId', label: 'Supplier', options: vendorOpts }], dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
  kpis: rows => [{ label: 'Open POs', value: rows.filter(r => !['Received', 'Closed', 'Cancelled'].includes(r.status)).length, icon: 'clipboard' }, { label: 'Awaiting approval', value: rows.filter(r => r.status === 'Pending').length, icon: 'clock' }, { label: 'Late deliveries', value: rows.filter(r => r.expected < today() && ['Approved', 'Sent', 'Partially received'].includes(r.status)).length, icon: 'alert-triangle' }, { label: 'Open value', value: rows.filter(r => !['Received', 'Closed', 'Cancelled'].includes(r.status)).reduce((s, r) => s + r.amount, 0), currency: true, icon: 'wallet' }],
  rowActions: (r, api) => [
    r.status === 'Draft' ? { label: 'Submit for approval', icon: 'send', onClick: () => api.setStatus(r, 'Pending') } : null,
    r.status === 'Pending' ? { label: `Approve (${needApprover(r.amount)})`, icon: 'check', onClick: () => { if (!canApprovePO(r.amount)) { toast('Approval limit', `${fmtCurrencyINR(r.amount)} needs ${needApprover(r.amount)} approval. Your role: ${role()}.`, 'warning', 5000); return; } api.setStatus(r, 'Approved', { approvedBy: window.__session?.name }, 'approve'); } } : null,
    r.status === 'Approved' ? { label: 'Send to supplier', icon: 'send', onClick: () => api.setStatus(r, 'Sent', { sentOn: today() }) } : null,
    ['Sent', 'Approved', 'Partially received'].includes(r.status) ? { label: 'Record goods receipt', icon: 'download', onClick: () => grns.openForm(null, { poId: r.id }) } : null,
    r.status === 'Received' ? { label: 'Close', icon: 'archive', onClick: () => api.setStatus(r, 'Closed') } : null,
    !['Received', 'Closed', 'Cancelled'].includes(r.status) ? { label: 'Cancel', icon: 'x-circle', onClick: () => api.setStatus(r, 'Cancelled') } : null,
  ],
});

const GRN_ST = ['QC in progress', 'Awaiting invoice', 'Put-away done', 'Rejected'];
const grns = crudPage({
  module: 'purchasing', coll: 'goodsReceipts', idPrefix: 'GRN', entity: 'GoodsReceipt', api: '/api/purchasing/goods-receipts', title: 'Goods receipts', noun: ['goods receipt', 'goods receipts'], icon: 'download', label: r => `${r.id} · ${r.vendor}`,
  defaults: () => ({ date: today(), qc: 'Pending', status: 'QC in progress', items: 1 }),
  fields: [
    { name: 'poId', label: 'Purchase order', type: 'select', required: true, options: () => db.purchaseOrders.filter(p => !['Draft', 'Cancelled'].includes(p.status)).map(p => ({ value: p.id, label: `${p.id} — ${p.vendor}` })) },
    { name: 'date', label: 'Received on', type: 'date', required: true, validate: v => v > today() ? 'Cannot be in the future' : '' },
    { name: 'items', label: 'Line items received', type: 'number', required: true, min: 1 },
    { name: 'qty', label: 'Total quantity', type: 'number', required: true, min: 1 },
    { name: 'bin', label: 'Bin location', required: true, placeholder: 'e.g. A-12-B-01' },
    { name: 'qc', label: 'Quality check', type: 'select', required: true, options: ['Pending', 'Passed', 'Failed'] },
    { name: 'status', label: 'Status', type: 'select', required: true, options: GRN_ST },
    { name: 'complete', label: 'This completes the purchase order', type: 'checkbox', hideInView: true },
  ],
  transform: o => ({ ...o, vendor: db.purchaseOrders.find(p => p.id === o.poId)?.vendor || '' }),
  afterSave: (g) => { const po = db.purchaseOrders.find(p => p.id === g.poId); if (po && !['Closed', 'Cancelled'].includes(po.status)) po.status = g.complete ? 'Received' : 'Partially received'; },
  canDelete: g => db.vendorInvoices.some(v => v.grn === g.id) ? 'A vendor invoice is linked to this receipt.' : true,
  columns: [{ label: 'GRN', key: 'id', render: r => `<div class="cell-title">${r.id}</div><div class="cell-sub">${r.poId} · ${esc(r.vendor)}</div>` }, dateCol('date', 'Received'), { label: 'Qty', key: 'qty', align: 'right' }, { label: 'Bin', key: 'bin' }, { label: 'QC', key: 'qc', render: r => autoChip(r.qc) }, statusCol()],
  filters: [{ key: 'qc', label: 'QC', options: ['Pending', 'Passed', 'Failed'] }, { key: 'status', label: 'Status', options: GRN_ST }], dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
  rowActions: (r, api) => [
    r.qc === 'Pending' ? { label: 'QC passed', icon: 'check', onClick: () => api.setStatus(r, 'Awaiting invoice', { qc: 'Passed' }, 'approve') } : null,
    r.qc === 'Pending' ? { label: 'QC failed — reject', icon: 'x-circle', onClick: () => api.setStatus(r, 'Rejected', { qc: 'Failed' }, 'approve') } : null,
    r.qc === 'Passed' && r.status !== 'Put-away done' ? { label: 'Mark put-away done', icon: 'package', onClick: () => api.setStatus(r, 'Put-away done') } : null,
    r.qc === 'Passed' && !db.vendorInvoices.some(v => v.grn === r.id) ? { label: 'Record vendor invoice', icon: 'receipt', onClick: () => vis.openForm(null, { grn: r.id, po: r.poId, vendorId: db.purchaseOrders.find(p => p.id === r.poId)?.vendorId, amount: db.purchaseOrders.find(p => p.id === r.poId)?.amount }) } : null,
  ],
});

const VI_ST = ['Pending', 'Approved', 'Exception', 'Paid'];
const vis = crudPage({
  module: 'purchasing', coll: 'vendorInvoices', idPrefix: 'VI', entity: 'VendorInvoice', api: '/api/purchasing/vendor-invoices', title: 'Vendor invoices', noun: ['vendor invoice', 'vendor invoices'], icon: 'receipt', label: r => `${r.id} · ${r.vendor}`,
  defaults: () => ({ date: today(), due: isoDate(new Date(Date.now() + 30 * DAY)), status: 'Pending' }),
  fields: [
    { name: 'vendorId', label: 'Supplier', type: 'select', required: true, options: vendorOpts, valueOf: r => r.vendorId || db.vendors.find(v => v.name === r.vendor)?.id, viewOf: r => esc(r.vendor) },
    { name: 'invoiceNo', label: 'Supplier invoice number', required: true, valueOf: r => r.invoiceNo || r.id },
    { name: 'po', label: 'Purchase order', type: 'select', required: true, options: () => db.purchaseOrders.map(p => ({ value: p.id, label: `${p.id} — ${p.vendor}` })) },
    { name: 'grn', label: 'Goods receipt', type: 'select', options: () => db.goodsReceipts.map(g => ({ value: g.id, label: `${g.id} — ${g.poId}` })) },
    { name: 'date', label: 'Invoice date', type: 'date', required: true },
    { name: 'due', label: 'Due date', type: 'date', required: true, validate: (v, d) => v < d.date ? 'Must be after the invoice date' : '' },
    { name: 'amount', label: 'Amount incl. GST (₹)', type: 'number', required: true, min: 1, money: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: VI_ST },
  ],
  validateRecord: (d, old) => db.vendorInvoices.some(v => v !== old && v.vendorId === d.vendorId && (v.invoiceNo || v.id) === d.invoiceNo) ? 'This supplier invoice number is already recorded (possible duplicate).' : '',
  transform: o => { const po = db.purchaseOrders.find(p => p.id === o.po); const diff = po ? Math.abs(o.amount - po.amount) / po.amount : 1; return { ...o, vendor: vendorName(o.vendorId), match: !o.grn ? '2-Way' : diff <= 0.02 ? '3-Way' : 'Mismatch', status: o.status === 'Pending' && o.grn && diff > 0.02 ? 'Exception' : o.status }; },
  canDelete: r => r.status === 'Paid' ? 'Paid invoices cannot be deleted.' : true,
  columns: [{ label: 'Invoice', key: 'id', render: r => `<div class="cell-title">${esc(r.invoiceNo || r.id)}</div><div class="cell-sub">${esc(r.vendor)} · ${r.po}</div>` }, { label: 'Match', key: 'match', render: r => statusChip(r.match === '3-Way' ? 'success' : r.match === 'Mismatch' ? 'critical' : 'warning', r.match) }, { label: 'Due', key: 'due', render: r => `<span class="${r.due < today() && r.status !== 'Paid' ? 'text-critical' : ''}">${fmtDate(r.due)}</span>` }, money('amount'), statusCol()],
  filters: [{ key: 'status', label: 'Status', options: VI_ST }, { key: 'match', label: 'Match', options: ['3-Way', '2-Way', 'Mismatch'] }], initialSort: { key: 'due', dir: 'asc' },
  kpis: rows => [{ label: 'To approve', value: rows.filter(r => r.status === 'Pending').length, icon: 'clock' }, { label: 'Exceptions', value: rows.filter(r => r.status === 'Exception').length, icon: 'alert-triangle' }, { label: 'Payable', value: rows.filter(r => r.status !== 'Paid').reduce((s, r) => s + r.amount, 0), currency: true, icon: 'wallet' }],
  rowActions: (r, api) => [
    ['Pending', 'Exception'].includes(r.status) ? { label: r.status === 'Exception' ? 'Approve with override' : 'Approve', icon: 'check', onClick: () => api.setStatus(r, 'Approved', { approvedBy: window.__session?.name }, 'approve') } : null,
    r.status === 'Approved' ? { label: 'Pay supplier', icon: 'credit-card', onClick: () => navigate('finance/ap') } : null,
    { label: 'Open 3-way match', icon: 'check-circle', onClick: () => navigate('purchasing/match') },
  ],
});

/* ============================ MANUFACTURING ============================ */
const fgNames = () => db.items.filter(i => i.type === 'Finished Good').map(i => i.name);
const boms = crudPage({
  module: 'manufacturing', coll: 'boms', idPrefix: 'BOM', entity: 'BOM', api: '/api/manufacturing/boms', title: 'Bills of materials', noun: ['BOM', 'BOMs'], icon: 'layers', label: r => `${r.product} ${r.ver}`,
  defaults: () => ({ ver: 'v1', level: 1, effective: today(), status: 'Draft' }),
  fields: [
    { name: 'product', label: 'Finished product', type: 'select', required: true, options: fgNames },
    { name: 'ver', label: 'Version', required: true, validate: v => !/^v\d+(\.\d+)?$/i.test(v) ? 'Use a version like v1 or v2.1' : '' },
    { name: 'components', label: 'Number of components', type: 'number', required: true, min: 1 },
    { name: 'level', label: 'BOM levels', type: 'number', required: true, min: 1, max: 10 },
    { name: 'effective', label: 'Effective from', type: 'date', required: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['Draft', 'Active', 'Obsolete'] },
    { name: 'notes', label: 'Components / notes', type: 'textarea' },
  ],
  validateRecord: (d, old) => d.status === 'Active' && db.boms.some(b => b !== old && b.product === d.product && b.status === 'Active') ? `${d.product} already has an active BOM. Mark the old one Obsolete first.` : '',
  canDelete: b => b.status === 'Active' ? 'Active BOMs cannot be deleted — mark it Obsolete.' : true,
  columns: [{ label: 'Product', key: 'product', render: r => `<div class="cell-title">${esc(r.product)}</div><div class="cell-sub">${r.id}</div>` }, { label: 'Version', key: 'ver' }, { label: 'Components', key: 'components', align: 'right' }, { label: 'Levels', key: 'level', align: 'right' }, dateCol('effective', 'Effective'), statusCol()],
  filters: [{ key: 'status', label: 'Status', options: ['Draft', 'Active', 'Obsolete'] }], initialSort: { key: 'product', dir: 'asc' },
  rowActions: (r, api) => [r.status !== 'Active' ? { label: 'Activate', icon: 'check', onClick: () => { const cur = db.boms.find(b => b !== r && b.product === r.product && b.status === 'Active'); if (cur) cur.status = 'Obsolete'; api.setStatus(r, 'Active', {}, 'approve'); } } : null, { label: 'New version', icon: 'copy', onClick: () => api.openForm(null, { ...r, ver: `v${(parseInt(String(r.ver).slice(1)) || 1) + 1}`, status: 'Draft', effective: today() }) }],
});
const PRO_ST = ['Planned', 'Released', 'In Progress', 'Completed', 'Cancelled'];
const prods = crudPage({
  module: 'manufacturing', coll: 'productionOrders', idPrefix: 'PRO', entity: 'ProductionOrder', api: '/api/manufacturing/production-orders', title: 'Production orders', noun: ['production order', 'production orders'], icon: 'factory', label: r => `${r.id} · ${r.product}`,
  defaults: () => ({ status: 'Planned', progress: 0, start: today(), due: isoDate(new Date(Date.now() + 7 * DAY)) }),
  fields: [
    { name: 'product', label: 'Product', type: 'select', required: true, options: fgNames },
    { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'wc', label: 'Main work center', type: 'select', options: () => db.workCenters.map(w => ({ value: w.id, label: `${w.name} (${w.id})` })) },
    { name: 'start', label: 'Start date', type: 'date', required: true },
    { name: 'due', label: 'Due date', type: 'date', required: true, validate: (v, d) => v < d.start ? 'Due date must be after the start date' : '' },
    { name: 'progress', label: 'Progress (%)', type: 'number', min: 0, max: 100 },
    { name: 'status', label: 'Status', type: 'select', required: true, options: PRO_ST },
  ],
  validateRecord: d => d.status === 'Completed' && Number(d.progress) < 100 ? 'A completed order must be at 100% progress.' : '',
  afterSave: (p) => { if (p.status === 'Completed' && !p.stockPosted) postFG(p); },
  canDelete: p => ['In Progress', 'Completed'].includes(p.status) ? 'Orders in progress or completed cannot be deleted — cancel instead.' : true,
  columns: [{ label: 'Order', key: 'id', render: r => `<div class="cell-title">${esc(r.product)}</div><div class="cell-sub">${r.id}${r.wc ? ' · ' + r.wc : ''}</div>` }, { label: 'Qty', key: 'qty', align: 'right' }, { label: 'Progress', key: 'progress', render: r => `<div style="min-width:110px"><div class="text-xs mb-1">${r.progress || 0}%</div><div class="progress"><div class="progress-bar ${r.progress >= 100 ? 'success' : ''}" style="width:${r.progress || 0}%"></div></div></div>` }, { label: 'Due', key: 'due', render: r => `<span class="${r.due < today() && !['Completed', 'Cancelled'].includes(r.status) ? 'text-critical' : ''}">${fmtDate(r.due)}</span>` }, statusCol()],
  filters: [{ key: 'status', label: 'Status', options: PRO_ST }, { key: 'product', label: 'Product' }], initialSort: { key: 'due', dir: 'asc' },
  kpis: rows => [{ label: 'In progress', value: rows.filter(r => r.status === 'In Progress').length, icon: 'play' }, { label: 'Planned / released', value: rows.filter(r => ['Planned', 'Released'].includes(r.status)).length, icon: 'calendar' }, { label: 'Late', value: rows.filter(r => r.due < today() && !['Completed', 'Cancelled'].includes(r.status)).length, icon: 'alert-triangle' }, { label: 'Units completed', value: rows.filter(r => r.status === 'Completed').reduce((s, r) => s + r.qty, 0), icon: 'check-circle' }],
  rowActions: (r, api) => [
    r.status === 'Planned' ? { label: 'Release to shop floor', icon: 'send', onClick: () => api.setStatus(r, 'Released', {}, 'approve') } : null,
    r.status === 'Released' ? { label: 'Start production', icon: 'play', onClick: () => api.setStatus(r, 'In Progress', { progress: Math.max(r.progress || 0, 5) }) } : null,
    r.status === 'In Progress' ? { label: 'Update progress…', icon: 'sliders', onClick: () => formModal({ title: `Progress — ${r.id}`, submitLabel: 'Update', fields: [{ name: 'progress', label: 'Progress (%)', type: 'number', required: true, min: 0, max: 100, value: r.progress }], onSubmit: d => { r.progress = Number(d.progress); if (r.progress >= 100) { r.status = 'Completed'; postFG(r); } audit({ action: 'PROGRESS', entity: 'ProductionOrder', entityId: r.id, next: r.progress }); logContract({ method: 'PATCH', path: `/api/manufacturing/production-orders/${r.id}`, body: d, role: role() }); refresh(); } }) } : null,
    r.status === 'In Progress' ? { label: 'Complete & receive stock', icon: 'check-circle', onClick: () => { r.progress = 100; api.setStatus(r, 'Completed', { completedOn: today() }); postFG(r); } } : null,
    r.status === 'Completed' ? { label: 'Record quality check', icon: 'check', onClick: () => qcs.openForm(null, { order: r.id, sampled: Math.min(r.qty, 50) }) } : null,
    !['Completed', 'Cancelled'].includes(r.status) ? { label: 'Cancel', icon: 'x-circle', onClick: () => api.setStatus(r, 'Cancelled') } : null,
  ],
});
function postFG(p) {
  const it = db.items.find(i => i.name === p.product); if (!it || p.stockPosted) return;
  adjustStock(it.code, p.qty, `Production ${p.id} completed`); p.stockPosted = true;
  toast('Finished goods received', `${p.qty} × ${it.name} added to stock`, 'success', 3000);
}
const wcs = crudPage({
  module: 'manufacturing', coll: 'workCenters', idPrefix: 'WC', entity: 'WorkCenter', api: '/api/manufacturing/work-centers', title: 'Work centers', noun: ['work center', 'work centers'], icon: 'cpu', label: r => r.name,
  makeId: () => { let n = db.workCenters.length + 1, id; do { id = `WC-${String(n++).padStart(2, '0')}`; } while (db.workCenters.some(w => w.id === id)); return id; },
  defaults: () => ({ capacity: 40, used: 0, rate: 800, status: 'Active', shifts: 1 }),
  fields: [
    { name: 'name', label: 'Name', required: true, validateUnique: true }, { name: 'location', label: 'Location', type: 'select', options: ['Chakan Plant', 'Pune HQ'] },
    { name: 'capacity', label: 'Capacity (hours / week)', type: 'number', required: true, min: 1 }, { name: 'used', label: 'Hours loaded this week', type: 'number', min: 0 },
    { name: 'rate', label: 'Cost rate (₹ / hour)', type: 'number', required: true, min: 0, money: true }, { name: 'shifts', label: 'Shifts per day', type: 'number', min: 1, max: 3 },
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['Active', 'Inactive'] },
  ],
  canDelete: w => db.machines.some(m => m.wc === w.id) ? 'Machines are assigned to this work center. Move them first.' : true,
  columns: [{ label: 'Work center', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.id}</div>` }, { label: 'Load', key: 'load', sort: r => r.used / r.capacity, csv: r => Math.round(r.used / r.capacity * 100) + '%', render: r => { const p = Math.round((r.used / r.capacity) * 100); return `<div style="min-width:120px"><div class="text-xs mb-1">${r.used} / ${r.capacity} h · ${p}%</div><div class="progress"><div class="progress-bar ${p > 95 ? 'critical' : p > 85 ? 'warning' : ''}" style="width:${Math.min(100, p)}%"></div></div></div>`; } }, { label: 'Machines', key: 'm', align: 'right', sort: r => db.machines.filter(m => m.wc === r.id).length, render: r => db.machines.filter(m => m.wc === r.id).length }, money('rate', '₹ / hour'), statusCol()],
  initialSort: { key: 'id', dir: 'asc' },
});
const routings = crudPage({
  module: 'manufacturing', coll: 'routings', idPrefix: 'RT', entity: 'Routing', api: '/api/manufacturing/routings', title: 'Routings', noun: ['routing', 'routings'], icon: 'git-branch', label: r => `${r.product} ${r.ver}`,
  defaults: () => ({ ver: 'v1', status: 'Draft', ops: 1 }),
  fields: [{ name: 'product', label: 'Product', type: 'select', required: true, options: fgNames }, { name: 'ver', label: 'Version', required: true }, { name: 'ops', label: 'Number of operations', type: 'number', required: true, min: 1 }, { name: 'wcs', label: 'Work centers used', required: true, placeholder: 'e.g. WC-01, WC-03, QC' }, { name: 'cycleMin', label: 'Total cycle time (minutes / unit)', type: 'number', min: 0 }, { name: 'status', label: 'Status', type: 'select', required: true, options: ['Draft', 'Active', 'Obsolete'] }, { name: 'notes', label: 'Operation steps', type: 'textarea' }],
  columns: [{ label: 'Product', key: 'product', render: r => `<div class="cell-title">${esc(r.product)}</div><div class="cell-sub">${r.id}</div>` }, { label: 'Version', key: 'ver' }, { label: 'Operations', key: 'ops', align: 'right' }, { label: 'Work centers', key: 'wcs' }, { label: 'Cycle (min)', key: 'cycleMin', align: 'right', render: r => r.cycleMin ?? '—' }, statusCol()],
  canDelete: r => r.status === 'Active' ? 'Active routings cannot be deleted — mark Obsolete.' : true,
});
const MCH_ST = ['Running', 'Idle', 'Maintenance', 'Breakdown', 'Retired'];
const machines = crudPage({
  module: 'manufacturing', coll: 'machines', idPrefix: 'MCH', entity: 'Machine', api: '/api/manufacturing/machines', title: 'Machines', noun: ['machine', 'machines'], icon: 'cpu', label: r => r.name,
  defaults: () => ({ status: 'Running', installed: today(), runtime: 0, mtbf: 400, lastMaint: today(), maintEvery: 90 }),
  fields: [{ name: 'name', label: 'Machine name', required: true }, { name: 'make', label: 'Make', required: true }, { name: 'wc', label: 'Work center', type: 'select', required: true, options: () => db.workCenters.map(w => ({ value: w.id, label: `${w.name} (${w.id})` })) }, { name: 'installed', label: 'Installed on', type: 'date', required: true }, { name: 'runtime', label: 'Runtime (hours)', type: 'number', min: 0 }, { name: 'mtbf', label: 'MTBF (hours)', type: 'number', min: 1 }, { name: 'lastMaint', label: 'Last maintenance', type: 'date' }, { name: 'maintEvery', label: 'Service every (days)', type: 'number', min: 1 }, { name: 'status', label: 'Status', type: 'select', required: true, options: MCH_ST }],
  columns: [{ label: 'Machine', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.id} · ${esc(r.make)}</div>` }, { label: 'Work center', key: 'wc' }, { label: 'Runtime', key: 'runtime', align: 'right', render: r => `${fmtNumber(r.runtime)} h` }, { label: 'Next service', key: 'next', sort: r => r.lastMaint, csv: r => nextService(r), render: r => { const n = nextService(r); return `<span class="${n < today() ? 'text-critical' : ''}">${fmtDate(n)}</span>`; } }, { label: 'Status', key: 'status', render: r => statusChip(r.status === 'Running' ? 'success' : r.status === 'Breakdown' ? 'critical' : r.status === 'Maintenance' ? 'warning' : 'neutral', r.status) }],
  filters: [{ key: 'status', label: 'Status', options: MCH_ST }, { key: 'wc', label: 'Work center' }], initialSort: { key: 'id', dir: 'asc' },
  kpis: rows => [{ label: 'Running', value: rows.filter(r => r.status === 'Running').length, icon: 'play' }, { label: 'In maintenance / breakdown', value: rows.filter(r => ['Maintenance', 'Breakdown'].includes(r.status)).length, icon: 'alert-triangle' }, { label: 'Service overdue', value: rows.filter(r => nextService(r) < today() && r.status !== 'Retired').length, icon: 'clock' }],
  rowActions: (r, api) => [{ label: 'Log maintenance done', icon: 'check', onClick: () => api.setStatus(r, 'Running', { lastMaint: today() }) }, r.status === 'Running' ? { label: 'Report breakdown', icon: 'alert-triangle', onClick: () => api.setStatus(r, 'Breakdown') } : null, r.status !== 'Maintenance' ? { label: 'Send for maintenance', icon: 'settings', onClick: () => api.setStatus(r, 'Maintenance') } : null, { label: 'Machine 360°', icon: 'eye', onClick: () => navigate('views/machine-360') }],
});
function nextService(m) { const d = new Date(m.lastMaint || m.installed); d.setDate(d.getDate() + (m.maintEvery || 90)); return isoDate(d); }
const qcs = crudPage({
  module: 'manufacturing', coll: 'qualityChecks', idPrefix: 'QC', entity: 'QualityCheck', api: '/api/manufacturing/quality-checks', title: 'Quality control', noun: ['quality check', 'quality checks'], icon: 'check-circle', label: r => `${r.id} · ${r.item}`,
  defaults: () => ({ insp: window.__session?.name, date: today() }),
  fields: [{ name: 'order', label: 'Production order', type: 'select', required: true, options: () => db.productionOrders.map(p => ({ value: p.id, label: `${p.id} — ${p.product}` })) }, { name: 'sampled', label: 'Units inspected', type: 'number', required: true, min: 1 }, { name: 'passed', label: 'Units passed', type: 'number', required: true, min: 0, validate: (v, d) => Number(v) > Number(d.sampled) ? 'Cannot pass more units than were inspected' : '' }, { name: 'insp', label: 'Inspector', type: 'select', required: true, options: () => db.employees.map(e => e.name) }, { name: 'date', label: 'Inspection date', type: 'date', required: true }, { name: 'defectType', label: 'Main defect type', type: 'select', options: ['—', 'Dimensional', 'Surface finish', 'Material', 'Assembly', 'Leakage', 'Other'] }, { name: 'notes', label: 'Notes', type: 'textarea' }],
  transform: o => { const defects = o.sampled - o.passed; const rate = defects / o.sampled; return { ...o, item: db.productionOrders.find(p => p.id === o.order)?.product || '', defects, result: defects === 0 ? 'Passed' : rate <= 0.02 ? 'Conditional' : 'Failed' }; },
  statusKey: 'result',
  columns: [{ label: 'Check', key: 'id', render: r => `<div class="cell-title">${esc(r.item)}</div><div class="cell-sub">${r.id} · ${r.order}</div>` }, { label: 'Inspected', key: 'sampled', align: 'right' }, { label: 'Defects', key: 'defects', align: 'right', render: r => r.defects ? `<span class="text-critical">${r.defects}</span>` : '0' }, { label: 'Yield', key: 'y', align: 'right', sort: r => r.passed / r.sampled, csv: r => (r.passed / r.sampled * 100).toFixed(1) + '%', render: r => `${(r.passed / r.sampled * 100).toFixed(1)}%` }, { label: 'Inspector', key: 'insp' }, { label: 'Result', key: 'result', render: r => autoChip(r.result) }],
  filters: [{ key: 'result', label: 'Result', options: ['Passed', 'Conditional', 'Failed'] }], initialSort: { key: 'id', dir: 'desc' },
  kpis: rows => { const s = rows.reduce((a, r) => a + r.sampled, 0), p = rows.reduce((a, r) => a + r.passed, 0); return [{ label: 'First-pass yield', display: `${s ? (p / s * 100).toFixed(1) : 0}%`, icon: 'check-circle' }, { label: 'Failed checks', value: rows.filter(r => r.result === 'Failed').length, icon: 'x-circle' }, { label: 'Defects found', value: s - p, icon: 'alert-triangle' }]; },
});

/* ============================ SUPPLY CHAIN ============================ */
const mrp = crudPage({
  module: 'supplychain', coll: 'mrpRuns', idPrefix: 'MRP', entity: 'MRPSuggestion', api: '/api/supply-chain/mrp', title: 'MRP suggestions', noun: ['suggestion', 'suggestions'], icon: 'refresh-cw', label: r => `${r.id} · ${r.name}`,
  subtitle: 'Material needs vs stock. “Run MRP” recalculates from current stock and monthly demand.',
  defaults: () => ({ status: 'Suggested' }),
  fields: [{ name: 'itemCode', label: 'Item', type: 'select', required: true, searchable: true, options: itemOpts() }, { name: 'required', label: 'Required quantity', type: 'number', required: true, min: 0 }, { name: 'available', label: 'Available (blank = current stock)', type: 'number', min: 0 }, { name: 'vendor', label: 'Preferred supplier', type: 'select', options: () => db.vendors.map(v => v.name) }, { name: 'status', label: 'Status', type: 'select', required: true, options: ['Suggested', 'Pending', 'PR raised', 'OK', 'Ignored'] }],
  transform: o => { const it = itemOf(o.itemCode); const avail = o.available ?? it?.stock ?? 0; const gap = Math.max(0, o.required - avail); return { ...o, name: it?.name, available: avail, gap, action: gap ? `Purchase ${gap + (it?.safety || 0)} ${it?.uom || ''}` : 'No action' }; },
  columns: [{ label: 'Item', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.itemCode}</div>` }, { label: 'Required', key: 'required', align: 'right' }, { label: 'Available', key: 'available', align: 'right' }, { label: 'Shortage', key: 'gap', align: 'right', render: r => r.gap ? `<span class="text-critical">${r.gap}</span>` : '0' }, { label: 'Action', key: 'action' }, { label: 'Supplier', key: 'vendor' }, statusCol()],
  filters: [{ key: 'status', label: 'Status', options: ['Suggested', 'Pending', 'PR raised', 'OK', 'Ignored'] }], initialSort: { key: 'gap', dir: 'desc' },
  headerActions: () => `<button class="btn btn-secondary" data-mrp ${allowed('supplychain', 'create') ? '' : 'disabled'}>${icon('refresh-cw', 15)} Run MRP</button>`,
  bindHeader: root => root.querySelector('[data-mrp]').onclick = () => { const keep = db.mrpRuns.filter(r => r.status === 'PR raised'); const fresh = db.items.filter(i => i.stock != null && i.type !== 'Finished Good' && i.demand && !keep.some(k => k.itemCode === i.code)).map(i => { const gap = Math.max(0, i.demand - i.stock); return { id: nextId('MRP'), itemCode: i.code, name: i.name, required: i.demand, available: i.stock, gap, action: gap ? `Purchase ${gap + i.safety} ${i.uom}` : 'No action', vendor: db.vendors[0]?.name, status: gap ? 'Suggested' : 'OK' }; }); db.mrpRuns.splice(0, db.mrpRuns.length, ...keep, ...fresh); logContract({ method: 'POST', path: '/api/supply-chain/mrp/run', response: { suggestions: fresh.length }, role: role() }); toast('MRP complete', `${fresh.filter(f => f.gap).length} shortages found across ${fresh.length} items`, 'success'); refresh(); },
  rowActions: (r, api) => [r.gap && r.status !== 'PR raised' ? { label: 'Raise requisition', icon: 'clipboard', onClick: () => { const it = itemOf(r.itemCode); const pr = createPR({ itemCode: r.itemCode, qty: r.gap + (it?.safety || 0), dept: 'Production' }); api.setStatus(r, 'PR raised', { prId: pr.id }); toast('Requisition raised', pr.id, 'success'); } } : null, r.status === 'Suggested' ? { label: 'Ignore', icon: 'x-circle', onClick: () => api.setStatus(r, 'Ignored') } : null],
});
const repl = crudPage({
  module: 'supplychain', coll: 'replenishments', idPrefix: 'REP', entity: 'ReplenishmentRule', api: '/api/supply-chain/replenishment', title: 'Replenishment rules', noun: ['rule', 'rules'], icon: 'refresh-cw', label: r => r.name,
  defaults: () => ({ auto: false }),
  fields: [{ name: 'itemCode', label: 'Item', type: 'select', required: true, searchable: true, options: itemOpts() }, { name: 'safety', label: 'Safety stock', type: 'number', required: true, min: 0 }, { name: 'recommend', label: 'Reorder quantity', type: 'number', required: true, min: 1 }, { name: 'vendor', label: 'Supplier', type: 'select', required: true, options: () => db.vendors.map(v => v.name) }, { name: 'auto', label: 'Raise requisition automatically when below safety stock', type: 'checkbox' }],
  validateRecord: (d, old) => db.replenishments.some(r => r !== old && r.itemCode === d.itemCode) ? 'This item already has a replenishment rule.' : '',
  transform: o => { const it = itemOf(o.itemCode); if (it) { it.safety = o.safety; it.reorder = o.recommend; } return { ...o, name: it?.name, stock: it?.stock }; },
  rows: list => list.map(r => Object.assign(r, { stock: itemOf(r.itemCode)?.stock ?? r.stock })),
  columns: [{ label: 'Item', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.itemCode}</div>` }, { label: 'On hand', key: 'stock', align: 'right', render: r => `<span class="${r.stock < r.safety ? 'text-critical' : ''}">${fmtNumber(r.stock)}</span>` }, { label: 'Safety', key: 'safety', align: 'right' }, { label: 'Reorder qty', key: 'recommend', align: 'right' }, { label: 'Supplier', key: 'vendor' }, { label: 'Auto', key: 'auto', render: r => r.auto ? statusChip('success', 'Auto') : '<span class="text-faint">Manual</span>', csv: r => r.auto ? 'Auto' : 'Manual' }],
  initialSort: { key: 'name', dir: 'asc' },
  rowActions: (r, api) => [r.stock < r.safety ? { label: 'Raise requisition now', icon: 'clipboard', onClick: () => { if (!api.guard('create')) return; const pr = createPR({ itemCode: r.itemCode, qty: r.recommend, dept: 'Warehouse' }); toast('Requisition raised', `${pr.id} for ${r.recommend}`, 'success'); refresh(); } } : null, { label: r.auto ? 'Switch to manual' : 'Switch to automatic', icon: 'refresh-cw', onClick: () => { if (!api.guard('edit')) return; r.auto = !r.auto; refresh(); } }],
});
const leadTimes = crudPage({
  module: 'supplychain', coll: 'suppliers', entity: 'SupplierPerformance', api: '/api/supply-chain/supplier-performance', title: 'Supplier lead time', noun: ['supplier record', 'supplier records'], icon: 'truck', label: r => r.name,
  makeId: b => b.vendorId,
  fields: [{ name: 'vendorId', label: 'Supplier', type: 'select', required: true, createOnly: true, options: () => db.vendors.filter(v => !db.suppliers.some(s => s.id === v.id)).map(v => ({ value: v.id, label: v.name })) }, { name: 'quoted', label: 'Quoted lead time (days)', type: 'number', required: true, min: 0 }, { name: 'actual', label: 'Actual average (days)', type: 'number', required: true, min: 0 }, { name: 'onTime', label: 'On-time delivery (%)', type: 'number', required: true, min: 0, max: 100 }, { name: 'rating', label: 'Rating (1–5)', type: 'number', min: 1, max: 5, step: 0.1 }],
  transform: (o, old) => ({ ...o, name: vendorName(o.vendorId || old?.id), variance: o.actual - o.quoted }),
  columns: [{ label: 'Supplier', key: 'name' }, { label: 'Quoted', key: 'quoted', align: 'right', render: r => `${r.quoted} d` }, { label: 'Actual', key: 'actual', align: 'right', render: r => `${r.actual} d` }, { label: 'Variance', key: 'variance', align: 'right', render: r => `<span class="${r.variance > 0 ? 'text-critical' : 'text-success'}">${r.variance > 0 ? '+' : ''}${r.variance} d</span>` }, { label: 'On time', key: 'onTime', align: 'right', render: r => `<span class="${r.onTime < 85 ? 'text-warning' : ''}">${r.onTime}%</span>` }, { label: 'Rating', key: 'rating', align: 'right', render: r => r.rating ? `${r.rating} ★` : '—' }],
  initialSort: { key: 'onTime', dir: 'asc' },
});

/* ============================ FINANCE ============================ */
const ACCOUNTS = ['1000 · Cash & bank', '1100 · Receivables', '1300 · Raw material inventory', '1320 · Finished goods', '1500 · Fixed assets', '2000 · Payables', '2200 · GST payable', '2300 · TDS payable', '3000 · Capital', '4000 · Revenue', '4100 · Service revenue', '5000 · Cost of goods sold', '5100 · Salaries', '5200 · Rent', '5300 · Utilities', '5400 · Consumables', '5900 · Depreciation'];
const journals = crudPage({
  module: 'finance', coll: 'journals', idPrefix: 'JE', entity: 'JournalLine', api: '/api/finance/journals', title: 'General ledger', noun: ['journal entry', 'journal entries'], icon: 'book', label: r => `${r.id} · ${r.account}`,
  notice: 'Each row is one ledger line. Posted lines cannot be edited or deleted — reverse them instead. A real double-entry engine (balanced vouchers, period close) needs the accounting backend.',
  defaults: () => ({ date: today(), status: 'Draft', debit: 0, credit: 0 }),
  fields: [{ name: 'date', label: 'Date', type: 'date', required: true }, { name: 'ref', label: 'Reference', required: true, placeholder: 'e.g. INV-3021' }, { name: 'account', label: 'Account', type: 'select', required: true, searchable: true, options: ACCOUNTS }, { name: 'narrative', label: 'Narration', required: true, span: 2 }, { name: 'debit', label: 'Debit (₹)', type: 'number', min: 0, money: true, emptyAs: 0 }, { name: 'credit', label: 'Credit (₹)', type: 'number', min: 0, money: true, emptyAs: 0, validate: (v, d) => (Number(v) > 0) === (Number(d.debit) > 0) ? 'Enter either a debit or a credit amount (not both)' : '' }, { name: 'status', label: 'Status', type: 'select', required: true, options: ['Draft', 'Posted'], validate: v => v === 'Posted' && !allowed('finance', 'approve') ? 'Posting needs the Approve permission for Finance' : '' }],
  canDelete: j => j.status === 'Draft' ? true : 'Posted entries cannot be deleted. Use “Reverse” to cancel their effect.',
  columns: [{ label: 'Entry', key: 'id', render: r => `<div class="cell-title">${esc(r.narrative)}</div><div class="cell-sub">${r.id} · ${esc(r.ref)}</div>` }, dateCol('date', 'Date'), { label: 'Account', key: 'account' }, { label: 'Debit', key: 'debit', align: 'right', render: r => r.debit ? fmtCurrencyINR(r.debit, false) : '' }, { label: 'Credit', key: 'credit', align: 'right', render: r => r.credit ? fmtCurrencyINR(r.credit, false) : '' }, statusCol()],
  filters: [{ key: 'status', label: 'Status', options: ['Draft', 'Posted', 'Reversed'] }, { key: 'account', label: 'Account', options: ACCOUNTS }], dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' }, pageSize: 25,
  footer: rows => { const d = rows.reduce((s, r) => s + (r.debit || 0), 0), c = rows.reduce((s, r) => s + (r.credit || 0), 0); return `<tr><td></td><td colspan="3">Totals ${Math.round(d) === Math.round(c) ? '<span class="chip chip-success">Balanced</span>' : `<span class="chip chip-critical">Difference ${fmtCurrencyINR(Math.abs(d - c), false)}</span>`}</td><td class="text-right num">${fmtCurrencyINR(d, false)}</td><td class="text-right num">${fmtCurrencyINR(c, false)}</td><td></td><td></td></tr>`; },
  rowActions: (r, api) => [r.status === 'Draft' ? { label: 'Post to ledger', icon: 'check', onClick: () => api.setStatus(r, 'Posted', {}, 'approve') } : null, r.status === 'Posted' ? { label: 'Reverse entry', icon: 'rotate-ccw', onClick: async () => { if (!api.guard('approve')) return; if (!await confirmDialog({ title: `Reverse ${r.id}?`, message: 'A new posted entry with opposite debit/credit is created and this one is marked Reversed.', confirmText: 'Reverse' })) return; db.journals.unshift({ id: nextId('JE'), date: today(), ref: r.id, narrative: `Reversal of ${r.id} — ${r.narrative}`, account: r.account, debit: r.credit, credit: r.debit, status: 'Posted' }); api.setStatus(r, 'Reversed', {}, 'approve'); } } : null],
});
const deprOf = a => { if (a.status === 'Disposed') return a.dep; const yrs = Math.max(0, (Date.now() - new Date(a.acquired)) / (365.25 * DAY)); return Math.min(a.cost - (a.salvage || 0), Math.round(((a.cost - (a.salvage || 0)) / a.life) * yrs)); };
const assets = crudPage({
  module: 'finance', coll: 'fixedAssets', idPrefix: 'FA', entity: 'FixedAsset', api: '/api/finance/fixed-assets', title: 'Fixed assets', noun: ['asset', 'assets'], icon: 'building', label: r => r.name,
  subtitle: 'Straight-line depreciation calculated to today from cost, salvage value and useful life.',
  defaults: () => ({ acquired: today(), life: 10, salvage: 0, status: 'In use', loc: 'Pune HQ' }),
  fields: [{ name: 'name', label: 'Asset name', required: true, span: 2 }, { name: 'category', label: 'Category', type: 'select', required: true, options: ['Plant & Machinery', 'Buildings', 'Vehicles', 'Computers', 'Furniture', 'Office equipment'] }, { name: 'loc', label: 'Location', type: 'select', options: ['Pune HQ', 'Chakan Plant', 'Bengaluru Depot'] }, { name: 'cost', label: 'Purchase cost (₹)', type: 'number', required: true, min: 1, money: true }, { name: 'salvage', label: 'Salvage value (₹)', type: 'number', min: 0, money: true, validate: (v, d) => Number(v) >= Number(d.cost) ? 'Must be less than the cost' : '' }, { name: 'acquired', label: 'Acquired on', type: 'date', required: true, validate: v => v > today() ? 'Cannot be in the future' : '' }, { name: 'life', label: 'Useful life (years)', type: 'number', required: true, min: 1, max: 60 }, { name: 'custodian', label: 'Custodian', type: 'select', options: () => ['Facilities', ...db.employees.map(e => e.name)] }, { name: 'status', label: 'Status', type: 'select', required: true, options: ['In use', 'Under repair', 'Idle', 'Disposed'] }],
  rows: list => list.map(a => { a.status = a.status || 'In use'; a.dep = deprOf(a); a.nbv = a.cost - a.dep; return a; }),
  columns: [{ label: 'Asset', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${r.id} · ${esc(r.category)} · ${esc(r.loc || '')}</div>` }, money('cost', 'Cost'), money('dep', 'Depreciation'), money('nbv', 'Book value'), dateCol('acquired', 'Acquired'), { label: 'Life', key: 'life', align: 'right', render: r => `${r.life} yrs` }, statusCol()],
  filters: [{ key: 'category', label: 'Category' }, { key: 'status', label: 'Status', options: ['In use', 'Under repair', 'Idle', 'Disposed'] }], initialSort: { key: 'cost', dir: 'desc' },
  kpis: rows => [{ label: 'Gross block', value: rows.reduce((s, r) => s + r.cost, 0), currency: true, icon: 'building' }, { label: 'Accumulated depreciation', value: rows.reduce((s, r) => s + deprOf(r), 0), currency: true, icon: 'trending-down' }, { label: 'Net book value', value: rows.reduce((s, r) => s + r.cost - deprOf(r), 0), currency: true, icon: 'wallet' }],
  rowActions: (r, api) => [r.status !== 'Disposed' ? { label: 'Dispose / sell', icon: 'archive', onClick: () => formModal({ title: `Dispose ${esc(r.name)}`, submitLabel: 'Dispose', fields: [{ name: 'date', label: 'Disposal date', type: 'date', required: true, value: today() }, { name: 'proceeds', label: 'Sale proceeds (₹)', type: 'number', min: 0, value: 0 }], onSubmit: d => { const nbv = r.cost - deprOf(r); r.dep = deprOf(r); api.setStatus(r, 'Disposed', { disposedOn: d.date, proceeds: Number(d.proceeds), gainLoss: Number(d.proceeds) - nbv }, 'approve'); toast(Number(d.proceeds) - nbv >= 0 ? 'Gain on disposal' : 'Loss on disposal', fmtCurrencyINR(Math.abs(Number(d.proceeds) - nbv), false), 'info', 4000); } }) } : null],
});
const TAX_ST = ['Pending', 'Filed', 'Filed late'];
const taxes = crudPage({
  module: 'finance', coll: 'taxFilings', idPrefix: 'TX', entity: 'TaxFiling', api: '/api/finance/tax-filings', title: 'Tax & GST filings', noun: ['filing', 'filings'], icon: 'percent', label: r => `${r.form} · ${r.period}`,
  defaults: () => ({ status: 'Pending' }),
  fields: [{ name: 'form', label: 'Return / form', type: 'select', required: true, options: ['GSTR-1', 'GSTR-3B', 'GSTR-9', 'TDS 24Q', 'TDS 26Q', 'Advance tax', 'PF ECR', 'ESI', 'Professional tax'] }, { name: 'period', label: 'Period', required: true, placeholder: 'e.g. Nov 2026, Q3 FY27' }, { name: 'due', label: 'Due date', type: 'date', required: true }, { name: 'amount', label: 'Tax payable (₹)', type: 'number', min: 0, money: true }, { name: 'status', label: 'Status', type: 'select', required: true, options: TAX_ST }, { name: 'filedOn', label: 'Filed on', type: 'date', validate: (v, d) => d.status !== 'Pending' && !v ? 'Enter the filing date' : '' }, { name: 'arn', label: 'Acknowledgement (ARN)', validate: (v, d) => d.status !== 'Pending' && !v ? 'Enter the acknowledgement number' : '' }],
  validateRecord: (d, old) => db.taxFilings.some(t => t !== old && t.form === d.form && t.period === d.period) ? `${d.form} for ${d.period} already exists.` : '',
  transform: o => ({ ...o, status: o.status !== 'Pending' && o.filedOn && o.filedOn > o.due ? 'Filed late' : o.status }),
  columns: [{ label: 'Return', key: 'form', render: r => `<div class="cell-title">${esc(r.form)}</div><div class="cell-sub">${esc(r.period)}</div>` }, { label: 'Due', key: 'due', render: r => { const late = r.status === 'Pending' && r.due < today(); return `<span class="${late ? 'text-critical fw-600' : ''}">${fmtDate(r.due)}${late ? ' · overdue' : ''}</span>`; } }, { label: 'Payable', key: 'amount', align: 'right', render: r => r.amount ? fmtCurrencyINR(r.amount, false) : '—' }, dateCol('filedOn', 'Filed on'), { label: 'ARN', key: 'arn', render: r => r.arn ? `<span class="mono">${esc(r.arn)}</span>` : '—' }, { label: 'Status', key: 'status', render: r => autoChip(r.status === 'Filed late' ? 'Late' : r.status).replace(/Late<\/span>$/, 'Filed late</span>') }],
  filters: [{ key: 'status', label: 'Status', options: TAX_ST }, { key: 'form', label: 'Form' }], initialSort: { key: 'due', dir: 'asc' },
  kpis: rows => [{ label: 'Pending returns', value: rows.filter(r => r.status === 'Pending').length, icon: 'clock' }, { label: 'Overdue', value: rows.filter(r => r.status === 'Pending' && r.due < today()).length, icon: 'alert-circle' }, { label: 'Due in 15 days', value: rows.filter(r => r.status === 'Pending' && r.due >= today() && (new Date(r.due) - Date.now()) < 15 * DAY).length, icon: 'calendar' }],
  rowActions: (r, api) => [r.status === 'Pending' ? { label: 'Mark as filed…', icon: 'check', onClick: () => api.openForm(r) } : null],
  notice: 'Returns are tracked here; actual filing on the GST / TRACES portals needs a GSP integration.',
});

/* ============================ INVENTORY EXTRAS ============================ */
const daysLeft = b => Math.round((new Date(b.exp) - new Date(today())) / DAY);
const batches = crudPage({
  module: 'inventory', coll: 'batchSerials', entity: 'Batch', api: '/api/inventory/batches', title: 'Batch & serial tracking', noun: ['batch', 'batches'], icon: 'tag', label: r => r.id,
  makeId: b => b.batchNo.toUpperCase(),
  defaults: () => ({ mfg: today(), exp: isoDate(new Date(Date.now() + 365 * DAY)) }),
  fields: [{ name: 'batchNo', label: 'Batch / serial number', required: true, createOnly: true, validate: v => db.batchSerials.some(b => b.id === v.toUpperCase()) ? 'This batch number already exists' : '' }, { name: 'itemCode', label: 'Item', type: 'select', required: true, searchable: true, options: itemOpts(), valueOf: r => r.itemCode || String(r.item || '').split(' ')[0] }, { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 0 }, { name: 'bin', label: 'Bin', required: true }, { name: 'mfg', label: 'Manufactured on', type: 'date', required: true }, { name: 'exp', label: 'Expires on', type: 'date', required: true, validate: (v, d) => v <= d.mfg ? 'Expiry must be after the manufacturing date' : '' }, { name: 'supplierLot', label: 'Supplier lot no.' }],
  transform: o => { const it = itemOf(o.itemCode); const r = { ...o, item: `${o.itemCode} ${it?.name || ''}`.trim() }; delete r.batchNo; return r; },
  rows: list => list.map(b => Object.assign(b, { daysLeft: daysLeft(b), state: daysLeft(b) < 0 ? 'Expired' : daysLeft(b) <= 45 ? 'Expiring soon' : 'OK' })),
  statusKey: 'state',
  columns: [{ label: 'Batch', key: 'id', mono: true }, { label: 'Item', key: 'item' }, { label: 'Qty', key: 'qty', align: 'right' }, { label: 'Bin', key: 'bin' }, dateCol('mfg', 'Mfg'), dateCol('exp', 'Expiry'), { label: 'Days left', key: 'daysLeft', align: 'right', render: r => `<span class="${r.daysLeft < 0 ? 'text-critical' : r.daysLeft <= 45 ? 'text-warning' : ''}">${r.daysLeft}</span>` }, { label: 'State', key: 'state', render: r => statusChip(r.state === 'Expired' ? 'critical' : r.state === 'OK' ? 'success' : 'warning', r.state) }],
  filters: [{ key: 'state', label: 'State', options: ['OK', 'Expiring soon', 'Expired'] }], initialSort: { key: 'daysLeft', dir: 'asc' },
  kpis: rows => [{ label: 'Batches tracked', value: rows.length, icon: 'tag' }, { label: 'Expiring in 45 days', value: rows.filter(r => r.daysLeft >= 0 && r.daysLeft <= 45).length, icon: 'clock' }, { label: 'Expired', value: rows.filter(r => r.daysLeft < 0).length, icon: 'alert-circle' }],
});
const counts = crudPage({
  module: 'inventory', coll: 'cycleCounts', idPrefix: 'CC', entity: 'CycleCount', api: '/api/inventory/cycle-counts', title: 'Cycle counts', noun: ['count', 'counts'], icon: 'list-checks', label: r => `${r.id} · ${r.item}`,
  defaults: () => ({ date: today(), countedBy: window.__session?.name }),
  fields: [{ name: 'itemCode', label: 'Item', type: 'select', required: true, searchable: true, options: itemOpts(), valueOf: r => r.itemCode || String(r.item || '').split(' ')[0] }, { name: 'date', label: 'Count date', type: 'date', required: true, validate: v => v > today() ? 'Cannot be in the future' : '' }, { name: 'physical', label: 'Physical count', type: 'number', required: true, min: 0 }, { name: 'countedBy', label: 'Counted by', type: 'select', options: () => db.employees.map(e => e.name) }, { name: 'note', label: 'Note', type: 'textarea' }],
  transform: (o, old) => { const it = itemOf(o.itemCode); const system = old?.status === 'Posted' ? old.system : it?.stock ?? 0; const diff = o.physical - system; return { ...o, item: `${o.itemCode} ${it?.name || ''}`.trim(), system, diff, value: Math.round(diff * (it?.rate || 0)), status: old?.status === 'Posted' ? 'Posted' : diff === 0 ? 'Matched' : 'Adjustment pending' }; },
  validateRecord: (d, old) => old?.status === 'Posted' ? 'This count is already posted to stock and cannot be changed.' : '',
  canDelete: c => c.status === 'Posted' ? 'Posted counts are part of the stock history.' : true,
  columns: [{ label: 'Count', key: 'id', render: r => `<div class="cell-title">${esc(r.item)}</div><div class="cell-sub">${r.id}</div>` }, dateCol('date', 'Date'), { label: 'System', key: 'system', align: 'right' }, { label: 'Physical', key: 'physical', align: 'right' }, { label: 'Difference', key: 'diff', align: 'right', render: r => `<span class="${r.diff < 0 ? 'text-critical' : r.diff > 0 ? 'text-success' : ''}">${r.diff > 0 ? '+' : ''}${r.diff}</span>` }, money('value', 'Value impact'), statusCol()],
  filters: [{ key: 'status', label: 'Status', options: ['Matched', 'Adjustment pending', 'Posted'] }], dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
  kpis: rows => [{ label: 'Counts', value: rows.length, icon: 'list-checks' }, { label: 'Accuracy', display: `${Math.round(rows.filter(r => r.diff === 0).length / Math.max(1, rows.length) * 100)}%`, icon: 'target' }, { label: 'Adjustments pending', value: rows.filter(r => r.status === 'Adjustment pending').length, icon: 'clock' }],
  rowActions: (r, api) => [r.status === 'Adjustment pending' ? { label: 'Post adjustment to stock', icon: 'check', onClick: async () => { if (!api.guard('approve')) return; if (Math.abs(r.value) > db.approvalThresholds.stock_adjust && !fullAccess() && !['CEO', 'CFO', 'Administrator'].includes(role())) { toast('Approval needed', `Adjustments above ${fmtCurrencyINR(db.approvalThresholds.stock_adjust)} need CFO or CEO approval.`, 'warning', 5000); return; } const code = r.itemCode || String(r.item).split(' ')[0]; if (!await confirmDialog({ title: `Post ${r.diff > 0 ? '+' : ''}${r.diff} to ${esc(r.item)}?`, message: `Stock will change by ${r.diff} (value ${fmtCurrencyINR(r.value, false)}).`, confirmText: 'Post adjustment' })) return; adjustStock(code, r.diff, `Cycle count ${r.id}`); api.setStatus(r, 'Posted', { postedBy: window.__session?.name }, 'approve'); } } : null],
});

/* ============================ AUTOMATION ============================ */
const rules = crudPage({
  module: 'ai', coll: 'automationRules', idPrefix: 'R', entity: 'AutomationRule', api: '/api/automation/rules', title: 'Automation rules', noun: ['rule', 'rules'], icon: 'zap', label: r => r.name || r.when,
  notice: 'Rules are saved and switched on/off here. Running them automatically (scheduled checks, emails) needs the backend rule engine.',
  defaults: () => ({ active: true, module: 'Inventory' }),
  fields: [{ name: 'name', label: 'Rule name', required: true, valueOf: r => r.name || r.when }, { name: 'module', label: 'Module', type: 'select', required: true, options: ['CRM', 'Sales', 'Purchasing', 'Inventory', 'Finance', 'HR', 'Manufacturing'] }, { name: 'when', label: 'When (trigger)', required: true, placeholder: 'e.g. Stock falls below reorder level' }, { name: 'if_', label: 'If (condition, optional)', placeholder: 'e.g. Supplier is preferred' }, { name: 'then', label: 'Then (action)', required: true, placeholder: 'e.g. Create purchase requisition' }, { name: 'active', label: 'Rule is active', type: 'checkbox' }],
  rows: list => list.map(r => Object.assign(r, { module: r.module || 'General', state: r.active ? 'Active' : 'Paused' })),
  statusKey: 'state',
  columns: [{ label: 'Rule', key: 'name', sort: r => r.name || r.when, render: r => `<div class="cell-title">${esc(r.name || r.when)}</div><div class="cell-sub">${r.id} · ${esc(r.module)}</div>` }, { label: 'When', key: 'when' }, { label: 'If', key: 'if_', render: r => esc(r.if_ || '—') }, { label: 'Then', key: 'then' }, { label: 'State', key: 'state', render: r => statusChip(r.active ? 'success' : 'neutral', r.active ? 'Active' : 'Paused') }],
  filters: [{ key: 'module', label: 'Module' }, { key: 'state', label: 'State', options: ['Active', 'Paused'] }],
  rowActions: (r, api) => [{ label: r.active ? 'Pause rule' : 'Activate rule', icon: r.active ? 'pause' : 'play', onClick: () => { if (!api.guard('edit')) return; r.active = !r.active; audit({ action: r.active ? 'ACTIVATE' : 'PAUSE', entity: 'AutomationRule', entityId: r.id }); logContract({ method: 'PATCH', path: `/api/automation/rules/${r.id}`, body: { active: r.active }, role: role() }); toast(r.active ? 'Rule activated' : 'Rule paused', r.name || r.when, 'success', 1500); refresh(); } }],
});

export function register(route) {
  route('purchasing/prs', prs.render); route('purchasing/rfq', rfqs.render); route('purchasing/po', pos.render);
  route('purchasing/grn', grns.render); route('purchasing/vi', vis.render);
  route('manufacturing/bom', boms.render); route('manufacturing/production', prods.render); route('manufacturing/wc', wcs.render);
  route('manufacturing/routing', routings.render); route('manufacturing/machines', machines.render); route('manufacturing/qc', qcs.render);
  route('supply-chain/mrp', mrp.render); route('supply-chain/replenishment', repl.render); route('supply-chain/lead-time', leadTimes.render);
  route('finance/gl', journals.render); route('finance/assets', assets.render); route('finance/tax', taxes.render);
  route('inventory/batch-serial', batches.render); route('inventory/cycle-count', counts.render);
  route('ai/automation', rules.render);
  registerQuickAction({ id: 'pr', label: 'New purchase requisition', icon: 'clipboard', run: () => prs.openForm() });
  registerQuickAction({ id: 'po', label: 'New purchase order', icon: 'truck', run: () => pos.openForm() });
  registerQuickAction({ id: 'prod', label: 'New production order', icon: 'factory', run: () => prods.openForm() });
}
