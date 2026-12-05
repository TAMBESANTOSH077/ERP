/* ============================================================
   SALES SERVICE — customers, quotations, orders, invoices,
   payments, returns. Totals are computed client-side for the demo;
   the backend must recompute and own them (see DEV_HANDOFF).
   ============================================================ */
import { db, audit, nextId, createCustomer, addDays } from '../state.js';
import { logContract } from '../api-contract.js';

const role = () => window.__session?.role;
const today = () => new Date().toISOString().slice(0, 10);
export const KINDS = {
  quotation: { coll: 'quotations', prefix: 'Q', label: 'Quotation', plural: 'Quotations', path: 'sales/quotations', dateLabel: 'Valid until', dateKey: 'expiry', api: '/api/sales/quotations', statuses: ['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired', 'Pending Approval'] },
  order: { coll: 'salesOrders', prefix: 'SO', label: 'Sales order', plural: 'Sales orders', path: 'sales/orders', dateLabel: 'Delivery date', dateKey: 'delivery', api: '/api/sales/orders', statuses: ['Confirmed', 'In Progress', 'Delivered', 'Invoiced', 'Cancelled'] },
  invoice: { coll: 'customerInvoices', prefix: 'INV', label: 'Invoice', plural: 'Invoices', path: 'sales/invoices', dateLabel: 'Due date', dateKey: 'due', api: '/api/sales/invoices', statuses: ['Pending', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'] },
};

export function lineNet(l) { return (Number(l.qty) || 0) * (Number(l.rate) || 0) * (1 - (Number(l.disc) || 0) / 100); }
export function docTotals(lines = []) {
  const gross = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  const taxable = lines.reduce((s, l) => s + lineNet(l), 0);
  const tax = lines.reduce((s, l) => s + lineNet(l) * (Number(l.tax) || 0) / 100, 0);
  return { gross, discount: gross - taxable, taxable, tax, cgst: tax / 2, sgst: tax / 2, total: Math.round(taxable + tax) };
}
export const docValue = d => d.value ?? d.amount ?? 0;
/* v1 records have no line items — synthesise one so they can be viewed/printed */
export function linesOf(d) {
  if (d.lines?.length) return d.lines;
  const v = docValue(d);
  return [{ itemCode: '', desc: 'As per agreed scope (migrated record — no line detail)', qty: 1, rate: Math.round(v / 1.18), disc: 0, tax: 18 }];
}
export const getDoc = (kind, id) => db[KINDS[kind].coll].find(d => d.id === id);
export const balanceOf = inv => Math.max(0, (inv.amount || 0) - (inv.paid || 0));
export function customerBalance(cid) { return db.customerInvoices.filter(i => i.customerId === cid && i.status !== 'Cancelled').reduce((s, i) => s + balanceOf(i), 0); }
export function customerRevenue(cid) { return db.customerInvoices.filter(i => i.customerId === cid && i.status !== 'Cancelled').reduce((s, i) => s + (i.amount || 0), 0); }
export function refreshInvoiceStatus(inv) {
  if (inv.status === 'Cancelled') return inv;
  const bal = balanceOf(inv);
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  inv.status = bal <= 0 ? 'Paid' : inv.paid > 0 ? (new Date(inv.due) < t0 ? 'Overdue' : 'Partially Paid') : new Date(inv.due) < t0 ? 'Overdue' : 'Pending';
  return inv;
}
export function syncCustomerOutstanding() { db.customers.forEach(c => { c.outstanding = customerBalance(c.id); }); }

/* ---------- Save (create or update) a sales document ---------- */
export function saveDoc(kind, data, id = null) {
  const K = KINDS[kind];
  const c = db.customers.find(x => x.id === data.customerId);
  if (!c) throw new Error('Choose a customer');
  const lines = data.lines.map(l => ({ itemCode: l.itemCode || '', desc: l.desc, qty: Number(l.qty), rate: Number(l.rate), disc: Number(l.disc) || 0, tax: Number(l.tax) || 0 }));
  const t = docTotals(lines);
  const base = { customerId: c.id, customer: c.name, date: data.date, [K.dateKey]: data.dueDate, lines, notes: data.notes || '', ref: data.ref || '', items: lines.length, owner: data.owner || c.owner || window.__session?.name };
  let doc;
  if (id) {
    doc = getDoc(kind, id); if (!doc) throw new Error(`${K.label} not found`);
    const prev = docValue(doc);
    Object.assign(doc, base);
    if (kind === 'invoice') { doc.amount = t.total; refreshInvoiceStatus(doc); } else doc.value = t.total;
    if (kind === 'quotation' && doc.status !== 'Draft') doc.ver = `v${(parseInt(String(doc.ver).replace('v', '')) || 1) + 1}`;
    audit({ action: 'UPDATE', entity: K.label, entityId: id, prev, next: t.total });
    logContract({ method: 'PUT', path: `${K.api}/${id}`, body: { ...base, total: t.total }, response: { id, total: t.total }, role: role() });
  } else {
    doc = { id: nextId(K.prefix), ...base, status: data.status || (kind === 'quotation' ? 'Draft' : kind === 'order' ? 'Confirmed' : 'Pending') };
    if (kind === 'invoice') { doc.amount = t.total; doc.paid = 0; refreshInvoiceStatus(doc); } else doc.value = t.total;
    if (kind === 'quotation') doc.ver = 'v1';
    if (data.leadId) doc.leadId = data.leadId;
    if (data.fromId) doc.fromId = data.fromId;
    db[K.coll].unshift(doc);
    audit({ action: 'CREATE', entity: K.label, entityId: doc.id, next: { customer: c.name, total: t.total } });
    logContract({ method: 'POST', path: K.api, body: { ...base, total: t.total }, response: { id: doc.id, total: t.total, status: doc.status }, role: role() });
  }
  if (kind === 'invoice') syncCustomerOutstanding();
  return doc;
}

export function setDocStatus(kind, id, status) {
  const d = getDoc(kind, id); if (!d) throw new Error('Not found');
  const prev = d.status; d.status = status;
  audit({ action: 'STATUS', entity: KINDS[kind].label, entityId: id, prev, next: status });
  logContract({ method: 'PATCH', path: `${KINDS[kind].api}/${id}`, body: { status }, response: { id, status }, role: role() });
  return d;
}
export function deleteDoc(kind, id) {
  const coll = db[KINDS[kind].coll]; const i = coll.findIndex(d => d.id === id);
  if (i < 0) return;
  if (kind === 'invoice' && coll[i].paid > 0) throw new Error('This invoice has payments recorded. Cancel it instead of deleting.');
  coll.splice(i, 1);
  audit({ action: 'DELETE', entity: KINDS[kind].label, entityId: id });
  logContract({ method: 'DELETE', path: `${KINDS[kind].api}/${id}`, role: role() });
  if (kind === 'invoice') syncCustomerOutstanding();
}

export function convertQuote(id) {
  const q = getDoc('quotation', id); if (!q) throw new Error('Quotation not found');
  const so = saveDoc('order', { customerId: q.customerId, date: today(), dueDate: addDays(new Date(), 14).toISOString().slice(0, 10), lines: linesOf(q), notes: q.notes, ref: q.id, fromId: q.id });
  q.status = 'Accepted'; q.soId = so.id;
  if (q.leadId) { const l = db.leads.find(x => x.id === q.leadId); if (l && !['Won', 'Lost'].includes(l.stage)) { l.stage = 'Won'; l.reached = 5; l.closedOn = today(); l.activities.unshift({ id: nextId('ACT'), type: 'status', subject: 'Stage → Won', body: `Quotation ${q.id} accepted, order ${so.id} created`, date: new Date().toISOString(), by: window.__session?.name }); } }
  return so;
}
export function invoiceFromOrder(id) {
  const so = getDoc('order', id); if (!so) throw new Error('Order not found');
  const inv = saveDoc('invoice', { customerId: so.customerId, date: today(), dueDate: addDays(new Date(), 30).toISOString().slice(0, 10), lines: linesOf(so), notes: so.notes, ref: so.id, fromId: so.id });
  inv.soId = so.id; so.status = 'Invoiced'; so.invoiceId = inv.id;
  return inv;
}

export function recordInvoicePayment(id, { amount, date, mode, reference }) {
  const inv = getDoc('invoice', id); if (!inv) throw new Error('Invoice not found');
  const amt = Number(amount);
  if (!(amt > 0)) throw new Error('Enter an amount greater than zero');
  if (amt > balanceOf(inv) + 0.5) throw new Error(`Amount is more than the balance due (₹${balanceOf(inv).toLocaleString('en-IN')})`);
  inv.paid = (inv.paid || 0) + amt;
  refreshInvoiceStatus(inv);
  const pay = { id: nextId('PMT'), type: 'customer', direction: 'Received', refId: id, party: inv.customer, amount: amt, date, mode, reference: reference || '', status: 'Completed' };
  db.payments.unshift(pay);
  db.incomes.unshift({ id: nextId('INC'), date, source: 'Sales receipt', party: inv.customer, ref: id, amount: amt, mode });
  syncCustomerOutstanding();
  audit({ action: 'PAYMENT', entity: 'Invoice', entityId: id, next: { amount: amt, status: inv.status } });
  logContract({ method: 'POST', path: `/api/sales/invoices/${id}/payments`, body: { amount: amt, date, mode, reference }, response: { paymentId: pay.id, invoiceStatus: inv.status, balance: balanceOf(inv) }, role: role() });
  return pay;
}

/* ---------- Customers ---------- */
export function saveCustomer(data, id = null) {
  if (id) {
    const c = db.customers.find(x => x.id === id); if (!c) throw new Error('Customer not found');
    const prev = { ...c };
    Object.assign(c, { ...data, creditLimit: Number(data.creditLimit) || c.creditLimit });
    db.quotations.concat(db.salesOrders, db.customerInvoices).forEach(d => { if (d.customerId === id) d.customer = c.name; });
    audit({ action: 'UPDATE', entity: 'Customer', entityId: id, prev: prev.name, next: c.name });
    logContract({ method: 'PATCH', path: `/api/customers/${id}`, body: data, response: { id }, role: role() });
    return c;
  }
  const c = createCustomer(data);
  Object.assign(c, { city: data.city || '', industry: data.industry || '', owner: data.owner || window.__session?.name, since: today(), address: data.address || '', paymentTerms: data.paymentTerms || '30 days' });
  logContract({ method: 'POST', path: '/api/customers', body: data, response: { id: c.id }, role: role() });
  return c;
}
export function deleteCustomer(id) {
  const used = db.quotations.concat(db.salesOrders, db.customerInvoices).some(d => d.customerId === id);
  if (used) throw new Error('This customer has quotations, orders or invoices. Mark it Inactive instead.');
  const i = db.customers.findIndex(c => c.id === id); if (i >= 0) db.customers.splice(i, 1);
  audit({ action: 'DELETE', entity: 'Customer', entityId: id });
  logContract({ method: 'DELETE', path: `/api/customers/${id}`, role: role() });
}

/* ---------- Returns ---------- */
export const RETURN_FLOW = ['Pending inspection', 'Approved', 'Credit note issued', 'Rejected'];
export function createReturn(data) {
  const inv = getDoc('invoice', data.invoiceId); if (!inv) throw new Error('Choose an invoice');
  const line = linesOf(inv).find(l => (l.itemCode || l.desc) === data.line) || linesOf(inv)[0];
  const qty = Number(data.qty);
  if (qty > (line.qty || 0)) throw new Error(`Only ${line.qty} were invoiced for this item`);
  const amount = Math.round(lineNet({ ...line, qty }) * (1 + (line.tax || 0) / 100));
  const r = { id: nextId('SR'), date: today(), invoiceId: inv.id, customer: inv.customer, itemCode: line.itemCode, item: line.desc, qty, amount, reason: data.reason, notes: data.notes || '', status: 'Pending inspection' };
  db.salesReturns.unshift(r);
  audit({ action: 'CREATE', entity: 'SalesReturn', entityId: r.id, next: r });
  logContract({ method: 'POST', path: '/api/sales/returns', body: data, response: { id: r.id, amount }, role: role() });
  return r;
}
export function setReturnStatus(id, status) {
  const r = db.salesReturns.find(x => x.id === id); if (!r) return;
  const prev = r.status; r.status = status;
  if (status === 'Credit note issued') {
    const inv = getDoc('invoice', r.invoiceId);
    if (inv) { inv.creditNotes = (inv.creditNotes || 0) + r.amount; inv.paid = (inv.paid || 0) + Math.min(r.amount, balanceOf(inv)); refreshInvoiceStatus(inv); syncCustomerOutstanding(); }
    if (r.itemCode) { const it = db.items.find(i => i.code === r.itemCode); if (it && it.stock != null) { it.stock += r.qty; const wh = it.wh || Object.keys(it.stockByWh || {})[0]; if (it.stockByWh && wh) it.stockByWh[wh] = (it.stockByWh[wh] || 0) + r.qty; db.stockMovements?.unshift({ id: nextId('MV'), date: new Date().toISOString(), itemCode: it.code, item: it.name, type: 'Return', qty: r.qty, uom: it.uom, from: '—', to: wh || '—', ref: r.id, by: window.__session?.name, value: r.qty * (it.rate || 0) }); } }
  }
  audit({ action: 'STATUS', entity: 'SalesReturn', entityId: id, prev, next: status });
  logContract({ method: 'PATCH', path: `/api/sales/returns/${id}`, body: { status }, response: { id, status }, role: role() });
}

/* ---------- Products (sellable items) ---------- */
export function saveProduct(data, code = null) {
  const num = k => data[k] === '' || data[k] == null ? undefined : Number(data[k]);
  if (code) {
    const it = db.items.find(i => i.code === code); if (!it) throw new Error('Product not found');
    Object.assign(it, { name: data.name, category: data.category, type: data.type, uom: data.uom, salePrice: num('salePrice'), rate: num('rate') ?? it.rate, tax: num('tax') ?? 18, hsn: data.hsn, safety: num('safety') ?? it.safety, reorder: num('reorder') ?? it.reorder, status: data.status, sellable: data.sellable === true || data.sellable === 'true' || data.type === 'Finished Good' || data.type === 'Service', description: data.description || '' });
    audit({ action: 'UPDATE', entity: 'Item', entityId: code });
    logContract({ method: 'PATCH', path: `/api/items/${code}`, body: data, response: { code }, role: role() });
    return it;
  }
  const prefix = data.type === 'Service' ? 'SV' : data.type === 'Finished Good' ? 'FG' : 'IT';
  let n = 100; let c; do { n++; c = `${prefix}-${n}`; } while (db.items.find(i => i.code === c));
  const isSvc = data.type === 'Service';
  const it = { code: data.code || c, name: data.name, category: data.category || data.type, type: data.type, uom: data.uom || (isSvc ? 'VISIT' : 'PCS'), stock: isSvc ? null : Number(data.openingStock) || 0, safety: num('safety') || 0, demand: 0, leadTime: 7, reorder: num('reorder') || 0, rate: num('rate') || 0, salePrice: num('salePrice'), tax: num('tax') ?? 18, hsn: data.hsn || '', wh: isSvc ? '' : data.wh || 'WH-PUN', sellable: isSvc || data.type === 'Finished Good' || !!data.sellable, status: data.status || 'Active', description: data.description || '' };
  it.stockByWh = isSvc ? {} : { [it.wh]: it.stock };
  it.value = (it.stock || 0) * it.rate;
  db.items.push(it);
  audit({ action: 'CREATE', entity: 'Item', entityId: it.code, next: it });
  logContract({ method: 'POST', path: '/api/items', body: data, response: { code: it.code }, role: role() });
  return it;
}
