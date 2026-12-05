/* ============================================================
   FINANCE — overview, income, expenses, payments, receivables
   (ageing), payables. Accounting figures are DEMO data: there is
   no double-entry engine in this frontend. See DEV_HANDOFF.md.
   ============================================================ */
import { icon, esc, toast, formModal, confirmDialog, smartTable, pageHeader, autoChip, statusChip, emptyState, kpiCard, hbarList, demoNotice } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db, audit, nextId, approveVendorInvoice } from '../../state.js';
import { logContract } from '../../api-contract.js';
import { fmtCurrencyINR, fmtDate, fmtNumber, isoDate } from '../../format.js';
import { barChart, lineChart, cssVar } from '../../charts.js';
import { registerQuickAction } from '../../shell.js';
import { EXPENSE_CATEGORIES } from '../../seed.js';
import * as S from '../../services/sales.js';
import { paymentForm } from './sales.js';

export function register(route) {
  route('finance/overview', renderOverview);
  route('finance/income', renderIncome);
  route('finance/expenses', renderExpenses);
  route('finance/payments', renderPayments);
  route('finance/ar', renderAR);
  route('finance/ap', renderAP);
  registerQuickAction({ id: 'expense', label: 'New expense', icon: 'receipt', run: () => expenseForm() });
}

const role = () => window.__session?.role;
const canApprove = () => (window.__db?.settings?.system?.permissionMode || 'simple') !== 'roles' || ['CEO', 'CFO'].includes(role());
const MODES = ['NEFT', 'RTGS', 'UPI', 'Cheque', 'Cash', 'Card', 'Bank transfer', 'Corporate card'];
const DAY = 864e5;
const daysOver = d => Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / DAY);
const bucketOf = due => { const n = daysOver(due); return n <= 0 ? 'Not yet due' : n <= 30 ? '1–30 days' : n <= 60 ? '31–60 days' : n <= 90 ? '61–90 days' : '90+ days'; };
const BUCKETS = ['Not yet due', '1–30 days', '31–60 days', '61–90 days', '90+ days'];
const monthKey = d => String(d).slice(0, 7);
const thisMonth = () => isoDate().slice(0, 7);

/* ============================================================
   OVERVIEW
   ============================================================ */
function renderOverview() {
  const fm = db.financeMonthly; const last = fm[fm.length - 1];
  const incM = db.incomes.filter(i => monthKey(i.date) === thisMonth()).reduce((s, i) => s + i.amount, 0);
  const expM = db.expenses.filter(e => monthKey(e.date) === thisMonth() && e.status !== 'Rejected').reduce((s, e) => s + e.amount, 0);
  const ar = db.customerInvoices.filter(i => !['Paid', 'Cancelled'].includes(i.status));
  const arTotal = ar.reduce((s, i) => s + S.balanceOf(i), 0);
  const ap = db.vendorInvoices.filter(v => v.status !== 'Paid');
  const apTotal = ap.reduce((s, v) => s + v.amount, 0);
  const cat90 = EXPENSE_CATEGORIES.map(c => ({ label: c, value: db.expenses.filter(e => e.category === c && e.status !== 'Rejected' && daysOver(e.date) <= 90).reduce((s, e) => s + e.amount, 0) })).filter(x => x.value).sort((a, b) => b.value - a.value);
  const buckets = BUCKETS.map(b => ar.filter(i => bucketOf(i.due) === b).reduce((s, i) => s + S.balanceOf(i), 0));
  onMount(() => {
    barChart('chPL', { labels: fm.map(m => `${m.month} ${String(m.year).slice(2)}`), datasets: [{ label: 'Revenue', data: fm.map(m => m.revenue), color: cssVar('--chart-1') }, { label: 'Expenses', data: fm.map(m => m.expenses), color: cssVar('--chart-2') }], format: 'inr' });
    lineChart('chMargin', { labels: fm.map(m => m.month), datasets: [{ label: 'Net margin', data: fm.map(m => Math.round(((m.revenue - m.expenses) / m.revenue) * 1000) / 10), fill: true }], format: 'pct', legend: false, yMin: 0 });
  });
  return `
    ${pageHeader({ title: 'Finance overview', subtitle: `Profit, cash collection and spending at a glance · ${new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' })}`, actions: `<a class="btn btn-secondary" href="#/reports/revenue">${icon('file-text', 15)} P&L report</a><button class="btn btn-primary" onclick="window.__newExpense()">${icon('plus', 15)} New expense</button>` })}
    ${demoNotice('Monthly revenue and expense totals are demo figures. Income, expense and payment records you add here are saved in this browser; a real general ledger needs the accounting backend.')}
    <div class="grid grid-kpi">
      ${kpiCard({ label: 'Revenue this month', value: last.revenue, icon: 'trending-up', sub: `Target ${fmtCurrencyINR(last.target)}` })}
      ${kpiCard({ label: 'Money received this month', value: incM, icon: 'download', sub: 'Recorded receipts', href: 'finance/income' })}
      ${kpiCard({ label: 'Expenses this month', value: expM, icon: 'receipt', sub: `${db.expenses.filter(e => e.status === 'Pending').length} claims pending approval`, href: 'finance/expenses' })}
      ${kpiCard({ label: 'Receivables', value: arTotal, icon: 'arrow-down-left', sub: `<span class="${buckets.slice(1).some(Boolean) ? 'text-critical' : ''}">${fmtCurrencyINR(buckets.slice(1).reduce((a, b) => a + b, 0))} overdue</span>`, href: 'finance/ar' })}
      ${kpiCard({ label: 'Payables', value: apTotal, icon: 'arrow-up-right', sub: `${ap.length} vendor invoices open`, href: 'finance/ap' })}
    </div>
    <div class="grid grid-charts mt-4">
      <div class="card"><div class="card-header"><div><div class="card-title">Revenue vs expenses</div><div class="card-subtitle">Last 12 months</div></div></div><div class="card-body"><div class="chart-box"><canvas id="chPL" role="img" aria-label="Monthly revenue and expenses"></canvas></div></div></div>
      <div class="card"><div class="card-header"><div class="card-title">Net margin</div></div><div class="card-body"><div class="chart-box"><canvas id="chMargin" role="img" aria-label="Net margin by month"></canvas></div></div></div>
    </div>
    <div class="grid grid-3 mt-4">
      <div class="card"><div class="card-header"><div class="card-title">Receivables ageing</div><a class="link-btn" href="#/finance/ar">Collect</a></div><div class="card-body">${hbarList(BUCKETS.map((b, i) => ({ label: b, value: buckets[i], color: i === 0 ? 'var(--chart-1)' : i >= 3 ? 'var(--critical)' : 'var(--chart-3)' })), { format: v => fmtCurrencyINR(v) })}</div></div>
      <div class="card"><div class="card-header"><div class="card-title">Spending by category</div><span class="text-xs text-muted">Last 90 days</span></div><div class="card-body">${cat90.length ? hbarList(cat90.slice(0, 6), { format: v => fmtCurrencyINR(v), color: 'var(--chart-2)' }) : emptyState({ title: 'No expenses' })}</div></div>
      <div class="card"><div class="card-header"><div class="card-title">Recent payments</div><a class="link-btn" href="#/finance/payments">All payments</a></div><div class="card-body" style="padding-top:4px"><div class="list">${db.payments.slice(0, 6).map(p => `<div class="list-row" style="padding:8px 2px"><span class="icon-tile ${p.direction === 'Paid' || p.type === 'vendor' ? 'warning' : 'success'}">${icon(p.direction === 'Paid' || p.type === 'vendor' ? 'arrow-up-right' : 'arrow-down-left', 14)}</span><div class="grow"><div class="title truncate">${esc(p.party || p.refId)}</div><div class="sub">${fmtDate(p.date)} · ${esc(p.mode)}</div></div><span class="fw-600 tnum ${p.direction === 'Paid' || p.type === 'vendor' ? '' : 'text-success'}">${p.direction === 'Paid' || p.type === 'vendor' ? '−' : '+'}${fmtCurrencyINR(p.amount)}</span></div>`).join('')}</div></div></div>
    </div>`;
}
window.__newExpense = () => expenseForm();

/* ============================================================
   INCOME
   ============================================================ */
function incomeForm(x = null) {
  formModal({
    title: x ? 'Edit income' : 'Record other income', submitLabel: x ? 'Save' : 'Record income', columns: 2,
    intro: x ? '' : 'Customer payments against invoices are recorded from the invoice (Record payment) so balances stay correct. Use this for other income such as scrap sales or interest.',
    fields: [
      { name: 'source', label: 'Type of income', type: 'select', required: true, value: x?.source, options: ['Service income', 'Scrap sale', 'Interest income', 'Export incentive', 'Rental income', 'Other'] },
      { name: 'party', label: 'Received from', required: true, value: x?.party },
      { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1, value: x?.amount },
      { name: 'date', label: 'Date', type: 'date', required: true, value: x?.date || isoDate() },
      { name: 'mode', label: 'Mode', type: 'select', required: true, value: x?.mode || 'NEFT', options: MODES },
      { name: 'ref', label: 'Reference', value: x?.ref === '—' ? '' : x?.ref },
    ],
    secondary: x ? { label: 'Delete', onClick: async () => { if (!await confirmDialog({ title: 'Delete this income entry?', message: 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return false; db.incomes.splice(db.incomes.indexOf(x), 1); logContract({ method: 'DELETE', path: `/api/finance/income/${x.id}`, role: role() }); toast('Deleted', x.id, 'success'); refresh(); } } : null,
    onSubmit: d => {
      d.amount = Number(d.amount); d.ref = d.ref || '—';
      if (x) Object.assign(x, d); else db.incomes.unshift({ id: nextId('INC'), ...d });
      audit({ action: x ? 'UPDATE' : 'CREATE', entity: 'Income', entityId: x?.id || db.incomes[0].id, next: d });
      logContract({ method: x ? 'PATCH' : 'POST', path: x ? `/api/finance/income/${x.id}` : '/api/finance/income', body: d, role: role() });
      toast(x ? 'Income saved' : 'Income recorded', fmtCurrencyINR(d.amount), 'success'); refresh();
    },
  });
}
function renderIncome() {
  const m = db.incomes.filter(i => monthKey(i.date) === thisMonth());
  const q = db.incomes.filter(i => daysOver(i.date) <= 90);
  const bySrc = [...new Set(q.map(i => i.source))].map(s => ({ label: s, value: q.filter(i => i.source === s).reduce((a, i) => a + i.amount, 0) })).sort((a, b) => b.value - a.value);
  onMount(() => smartTable('#incTable', {
    rows: () => db.incomes, exportName: 'income', noun: ['entry', 'entries'],
    search: { keys: ['party', 'ref', 'id', 'source'] },
    filters: [{ key: 'source', label: 'Type' }, { key: 'mode', label: 'Mode' }],
    dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
    footer: rows => `<tr><td colspan="4">Total</td><td class="text-right num">${fmtCurrencyINR(rows.reduce((s, r) => s + r.amount, 0), false)}</td><td></td></tr>`,
    rowClick: r => r.source === 'Sales receipt' ? navigate(`sales/invoices/${r.ref}`) : incomeForm(r),
    columns: [
      { label: 'Date', key: 'date', render: r => fmtDate(r.date) },
      { label: 'Type', key: 'source', render: r => `<span class="tag">${esc(r.source)}</span>` },
      { label: 'Received from', key: 'party', render: r => `<div class="cell-title">${esc(r.party)}</div><div class="cell-sub">${r.id}</div>` },
      { label: 'Reference', key: 'ref', render: r => r.source === 'Sales receipt' ? `<a href="#/sales/invoices/${r.ref}">${esc(r.ref)}</a>` : `<span class="mono">${esc(r.ref)}</span>` },
      { label: 'Amount', key: 'amount', align: 'right', render: r => fmtCurrencyINR(r.amount, false) },
      { label: 'Mode', key: 'mode' },
    ],
  }));
  return `
    ${pageHeader({ title: 'Income', subtitle: 'Customer receipts and other income.', actions: `<button class="btn btn-primary" id="btnInc" onclick="window.__newIncome()">${icon('plus', 15)} Record other income</button>` })}
    <div class="grid grid-charts mb-4">
      <div class="grid grid-3">${kpiCard({ label: 'Received this month', value: m.reduce((s, i) => s + i.amount, 0), icon: 'download', sub: `${m.length} entries` })}${kpiCard({ label: 'Last 90 days', value: q.reduce((s, i) => s + i.amount, 0), icon: 'calendar' })}${kpiCard({ label: 'Other income (90 days)', value: q.filter(i => i.source !== 'Sales receipt').reduce((s, i) => s + i.amount, 0), icon: 'plus' })}</div>
      <div class="card"><div class="card-header"><div class="card-title">By type · 90 days</div></div><div class="card-body">${hbarList(bySrc, { format: v => fmtCurrencyINR(v) })}</div></div>
    </div>
    <div id="incTable"></div>`;
}
window.__newIncome = () => incomeForm();
window.__payVendor = () => payVendorForm();

/* ============================================================
   EXPENSES
   ============================================================ */
export function expenseForm(x = null) {
  formModal({
    title: x ? `Edit expense ${x.id}` : 'New expense', submitLabel: x ? 'Save changes' : 'Submit expense', columns: 2,
    fields: [
      { name: 'date', label: 'Date', type: 'date', required: true, value: x?.date || isoDate(), validate: v => v > isoDate() ? 'Expense date cannot be in the future' : '' },
      { name: 'category', label: 'Category', type: 'select', required: true, value: x?.category, options: EXPENSE_CATEGORIES },
      { name: 'payee', label: 'Paid to', required: true, value: x?.payee, placeholder: 'Vendor or merchant' },
      { name: 'amount', label: 'Amount incl. GST (₹)', type: 'number', required: true, min: 1, value: x?.amount },
      { name: 'gst', label: 'GST included (₹)', type: 'number', min: 0, value: x?.gst ?? '', validate: (v, d) => Number(v) > Number(d.amount) ? 'GST cannot exceed the amount' : '' },
      { name: 'paidVia', label: 'Paid via', type: 'select', required: true, value: x?.paidVia || 'Corporate card', options: ['Bank transfer', 'UPI', 'Corporate card', 'Cash', 'Personal (reimburse)'] },
      { name: 'submittedBy', label: 'Submitted by', type: 'select', required: true, value: x?.submittedBy || window.__session?.name, options: [...new Set([window.__session?.name, ...db.employees.map(e => e.name)].filter(Boolean))] },
      { name: 'receipt', label: 'Receipt attached', type: 'checkbox', value: x?.receipt ?? true },
      { name: 'notes', label: 'Purpose / notes', type: 'textarea', value: x?.notes, span: 2 },
    ],
    secondary: x && x.status === 'Pending' ? { label: 'Delete', onClick: async () => { if (!await confirmDialog({ title: `Delete ${x.id}?`, message: 'Only pending claims can be deleted.', confirmText: 'Delete', variant: 'danger' })) return false; db.expenses.splice(db.expenses.indexOf(x), 1); logContract({ method: 'DELETE', path: `/api/finance/expenses/${x.id}`, role: role() }); toast('Expense deleted', x.id, 'success'); refresh(); } } : null,
    onSubmit: d => {
      d.amount = Number(d.amount); d.gst = Number(d.gst) || Math.round(d.amount * 18 / 118);
      let e;
      if (x) { Object.assign(x, d); e = x; } else { e = { id: nextId('EXP'), status: 'Pending', ...d }; db.expenses.unshift(e); }
      audit({ action: x ? 'UPDATE' : 'CREATE', entity: 'Expense', entityId: e.id, next: { amount: e.amount, category: e.category } });
      logContract({ method: x ? 'PATCH' : 'POST', path: x ? `/api/finance/expenses/${x.id}` : '/api/finance/expenses', body: d, response: { id: e.id, status: e.status }, role: role() });
      toast(x ? 'Expense saved' : 'Expense submitted', `${e.id} · ${fmtCurrencyINR(e.amount)} ${x ? '' : '— awaiting approval'}`, 'success');
      if (location.hash.includes('finance/expenses')) refresh(); else navigate('finance/expenses');
    },
  });
}
function setExpense(rows, status) {
  if (['Approved', 'Rejected', 'Reimbursed'].includes(status) && !canApprove()) { toast('Approval needed', `Only the CFO or CEO can mark expenses as ${status.toLowerCase()}. Switch role from the user menu to try it.`, 'warning', 5000); return; }
  rows.forEach(e => { const prev = e.status; e.status = status; audit({ action: 'STATUS', entity: 'Expense', entityId: e.id, prev, next: status }); logContract({ method: 'PATCH', path: `/api/finance/expenses/${e.id}`, body: { status }, role: role() }); });
  toast(`Expense${rows.length > 1 ? 's' : ''} ${status.toLowerCase()}`, `${rows.length} updated`, 'success'); refresh();
}
function renderExpenses() {
  const mm = db.expenses.filter(e => monthKey(e.date) === thisMonth() && e.status !== 'Rejected');
  const pend = db.expenses.filter(e => e.status === 'Pending');
  const noRcpt = db.expenses.filter(e => !e.receipt && e.status !== 'Rejected').length;
  const cats = EXPENSE_CATEGORIES.map(c => ({ label: c, value: mm.filter(e => e.category === c).reduce((s, e) => s + e.amount, 0) })).filter(x => x.value).sort((a, b) => b.value - a.value);
  onMount(() => {
    document.getElementById('btnExp').onclick = () => expenseForm();
    smartTable('#expTable', {
      rows: () => db.expenses, exportName: 'expenses', noun: ['expense', 'expenses'],
      search: { keys: ['payee', 'id', 'submittedBy', 'notes', 'category'] },
      filters: [{ key: 'status', label: 'Status', options: ['Pending', 'Approved', 'Reimbursed', 'Rejected'] }, { key: 'category', label: 'Category', options: EXPENSE_CATEGORIES }, { key: 'submittedBy', label: 'Submitted by' }],
      dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
      footer: rows => `<tr><td colspan="5">Total (${rows.length})</td><td class="text-right num">${fmtCurrencyINR(rows.reduce((s, r) => s + r.amount, 0), false)}</td><td colspan="2"></td></tr>`,
      rowClick: r => expenseForm(r),
      columns: [
        { label: 'Date', key: 'date', render: r => fmtDate(r.date) },
        { label: 'Expense', key: 'payee', render: r => `<div class="cell-title">${esc(r.payee)}</div><div class="cell-sub truncate" style="max-width:260px">${r.id}${r.notes ? ' · ' + esc(r.notes) : ''}</div>` },
        { label: 'Category', key: 'category', render: r => `<span class="tag">${esc(r.category)}</span>` },
        { label: 'Submitted by', key: 'submittedBy' },
        { label: 'Receipt', key: 'receipt', render: r => r.receipt ? icon('paperclip', 14) : '<span class="text-warning text-xs">Missing</span>', csv: r => r.receipt ? 'Yes' : 'No' },
        { label: 'Amount', key: 'amount', align: 'right', render: r => `${fmtCurrencyINR(r.amount, false)}<div class="cell-sub">GST ${fmtCurrencyINR(r.gst || 0, false)}</div>` },
        { label: 'Paid via', key: 'paidVia' },
        { label: 'Status', key: 'status', render: r => autoChip(r.status) },
      ],
      rowActions: r => [
        { label: 'Edit', icon: 'edit', onClick: () => expenseForm(r) },
        ...(r.status === 'Pending' ? [{ label: 'Approve', icon: 'check', onClick: () => setExpense([r], 'Approved') }, { label: 'Reject', icon: 'x-circle', onClick: () => setExpense([r], 'Rejected') }] : []),
        ...(r.status === 'Approved' && r.paidVia === 'Personal (reimburse)' || r.status === 'Approved' ? [{ label: 'Mark reimbursed / paid', icon: 'credit-card', onClick: () => setExpense([r], 'Reimbursed') }] : []),
      ],
      selectable: { actions: [{ label: 'Approve', icon: 'check', onClick: rows => setExpense(rows.filter(r => r.status === 'Pending'), 'Approved') }, { label: 'Reject', icon: 'x-circle', onClick: rows => setExpense(rows.filter(r => r.status === 'Pending'), 'Rejected') }] },
    });
  });
  return `
    ${pageHeader({ title: 'Expenses', subtitle: 'Submit, approve and track business spending.', actions: `<button class="btn btn-primary" id="btnExp">${icon('plus', 15)} New expense</button>` })}
    ${!canApprove() && pend.length ? `<div class="notice">${icon('info', 16)}<div>You can submit and edit claims. Approving needs the <b>CFO</b> or <b>CEO</b> role — switch roles from the user menu to try it.</div></div>` : ''}
    <div class="grid grid-charts mb-4">
      <div class="grid grid-3">
        ${kpiCard({ label: 'Spent this month', value: mm.reduce((s, e) => s + e.amount, 0), icon: 'receipt', sub: `${mm.length} expenses` })}
        ${kpiCard({ label: 'Awaiting approval', value: pend.reduce((s, e) => s + e.amount, 0), icon: 'clock', sub: `${pend.length} claims` })}
        ${kpiCard({ label: 'Missing receipts', value: noRcpt, currency: false, icon: 'paperclip', sub: 'Needed for GST input credit' })}
      </div>
      <div class="card"><div class="card-header"><div class="card-title">This month by category</div></div><div class="card-body">${cats.length ? hbarList(cats.slice(0, 5), { format: v => fmtCurrencyINR(v), color: 'var(--chart-2)' }) : emptyState({ title: 'No spending this month' })}</div></div>
    </div>
    <div id="expTable"></div>`;
}

/* ============================================================
   PAYMENTS
   ============================================================ */
function payVendorForm(vi = null) {
  const open = db.vendorInvoices.filter(v => v.status !== 'Paid');
  formModal({
    title: 'Pay supplier', submitLabel: 'Record payment',
    fields: [
      { name: 'refId', label: 'Vendor invoice', type: 'select', required: true, value: vi?.id, options: open.map(v => ({ value: v.id, label: `${v.id} — ${v.vendor} · ${fmtCurrencyINR(v.amount)} (${v.status})` })) },
      { name: 'date', label: 'Payment date', type: 'date', required: true, value: isoDate() },
      { name: 'mode', label: 'Mode', type: 'select', required: true, value: 'RTGS', options: MODES },
      { name: 'reference', label: 'UTR / cheque no.' },
    ],
    onSubmit: d => {
      if (!canApprove()) { toast('Approval needed', 'Only the CFO or CEO can release supplier payments in this demo.', 'warning', 5000); return false; }
      const v = db.vendorInvoices.find(x => x.id === d.refId);
      if (v.status !== 'Approved') { toast('Invoice not approved', `${v.id} must be approved (3-way matched) before payment.`, 'warning', 5000); return false; }
      v.status = 'Paid';
      const p = { id: nextId('PMT'), type: 'vendor', direction: 'Paid', refId: v.id, party: v.vendor, amount: v.amount, date: d.date, mode: d.mode, reference: d.reference, status: 'Completed' };
      db.payments.unshift(p);
      const vend = db.vendors.find(x => x.id === v.vendorId); if (vend) vend.outstanding = Math.max(0, vend.outstanding - v.amount);
      audit({ action: 'PAYMENT', entity: 'VendorInvoice', entityId: v.id, next: p });
      logContract({ method: 'POST', path: `/api/purchasing/vendor-invoices/${v.id}/payments`, body: d, response: { paymentId: p.id }, role: role() });
      toast('Supplier paid', `${v.vendor} · ${fmtCurrencyINR(v.amount)}`, 'success'); refresh();
    },
  });
}
function renderPayments() {
  const rec30 = db.payments.filter(p => p.type === 'customer' && daysOver(p.date) <= 30).reduce((s, p) => s + p.amount, 0);
  const paid30 = db.payments.filter(p => p.type !== 'customer' && daysOver(p.date) <= 30).reduce((s, p) => s + p.amount, 0);
  onMount(() => {
    document.getElementById('btnRecv').onclick = () => {
      const open = db.customerInvoices.filter(i => !['Paid', 'Cancelled'].includes(i.status));
      formModal({ title: 'Receive payment', submitLabel: 'Continue', fields: [{ name: 'inv', label: 'Invoice', type: 'select', required: true, searchable: true, options: open.map(i => ({ value: i.id, label: `${i.id} — ${i.customer} · ${fmtCurrencyINR(S.balanceOf(i))} due` })) }], onSubmit: d => { setTimeout(() => paymentForm(db.customerInvoices.find(i => i.id === d.inv)), 50); } });
    };
    document.getElementById('btnPay').onclick = () => payVendorForm();
    smartTable('#payTable', {
      rows: () => db.payments.map(p => ({ ...p, dir: p.direction || (p.type === 'customer' ? 'Received' : 'Paid') })), exportName: 'payments', noun: ['payment', 'payments'],
      search: { keys: ['party', 'refId', 'id', 'reference'] },
      filters: [{ key: 'dir', label: 'Direction', options: ['Received', 'Paid'] }, { key: 'mode', label: 'Mode' }],
      dateFilter: { key: 'date' }, initialSort: { key: 'date', dir: 'desc' },
      columns: [
        { label: 'Date', key: 'date', render: r => fmtDate(r.date) },
        { label: 'Payment', key: 'id', mono: true },
        { label: 'Party', key: 'party', render: r => `<div class="cell-title">${esc(r.party || '—')}</div>` },
        { label: 'Against', key: 'refId', render: r => r.refId?.startsWith('INV') ? `<a href="#/sales/invoices/${r.refId}">${r.refId}</a>` : r.refId?.startsWith('VI') ? `<a href="#/purchasing/vi">${r.refId}</a>` : esc(r.refId || '—') },
        { label: 'Direction', key: 'dir', render: r => statusChip(r.dir === 'Received' ? 'success' : 'info', r.dir) },
        { label: 'Mode', key: 'mode' },
        { label: 'Amount', key: 'amount', align: 'right', render: r => `<span class="${r.dir === 'Received' ? 'text-success' : ''}">${r.dir === 'Received' ? '+' : '−'}${fmtCurrencyINR(r.amount, false)}</span>` },
      ],
    });
  });
  return `
    ${pageHeader({ title: 'Payments', subtitle: 'Money received from customers and paid to suppliers.', actions: `<button class="btn btn-secondary" id="btnPay">${icon('arrow-up-right', 15)} Pay supplier</button><button class="btn btn-primary" id="btnRecv">${icon('arrow-down-left', 15)} Receive payment</button>` })}
    ${demoNotice('Payments are recorded manually. Bank feeds and payment-gateway links (e.g. Razorpay, HDFC) are listed under Integrations but are not configured.')}
    <div class="grid grid-kpi mb-4">${kpiCard({ label: 'Received · 30 days', value: rec30, icon: 'arrow-down-left' })}${kpiCard({ label: 'Paid out · 30 days', value: paid30, icon: 'arrow-up-right' })}${kpiCard({ label: 'Net cash movement', value: rec30 - paid30, icon: 'activity', sub: 'Last 30 days' })}</div>
    <div id="payTable"></div>`;
}

/* ============================================================
   RECEIVABLES (ageing)
   ============================================================ */
function reminderLink(inv) {
  const c = db.customers.find(x => x.id === inv.customerId);
  const body = `Dear ${c?.contact || 'Sir/Madam'},%0D%0A%0D%0AThis is a reminder that invoice ${inv.id} dated ${fmtDate(inv.date)} for ${fmtCurrencyINR(S.balanceOf(inv), false)} was due on ${fmtDate(inv.due)}.%0D%0APlease arrange payment at the earliest.%0D%0A%0D%0ARegards,%0D%0A${db.settings?.company?.name || ''}`;
  return `mailto:${c?.email || ''}?subject=${encodeURIComponent(`Payment reminder — ${inv.id}`)}&body=${body}`;
}
function renderAR() {
  const open = db.customerInvoices.filter(i => !['Paid', 'Cancelled'].includes(i.status));
  const total = open.reduce((s, i) => s + S.balanceOf(i), 0);
  const overdue = open.filter(i => daysOver(i.due) > 0);
  const b = BUCKETS.map(k => open.filter(i => bucketOf(i.due) === k));
  const sales90 = db.customerInvoices.filter(i => daysOver(i.date) <= 90).reduce((s, i) => s + i.amount, 0);
  const dso = sales90 ? Math.round(total / (sales90 / 90)) : 0;
  onMount(() => {
    barChart('chAge', { labels: BUCKETS, datasets: [{ label: 'Balance due', data: b.map(x => x.reduce((s, i) => s + S.balanceOf(i), 0)), colors: [cssVar('--chart-1'), cssVar('--chart-3'), cssVar('--chart-3'), cssVar('--critical'), cssVar('--critical')] }], format: 'inr', legend: false });
    smartTable('#arTable', {
      rows: () => db.customerInvoices.filter(i => !['Paid', 'Cancelled'].includes(i.status)).map(i => ({ ...i, bucket: bucketOf(i.due), over: daysOver(i.due), bal: S.balanceOf(i) })),
      exportName: 'receivables', noun: ['invoice', 'invoices'], search: { keys: ['id', 'customer'] },
      filters: [{ key: 'bucket', label: 'Age', options: BUCKETS }, { key: 'customerId', label: 'Customer', options: () => [...new Set(open.map(i => i.customerId))].map(id => ({ value: id, label: db.customers.find(c => c.id === id)?.name || id })) }],
      initialSort: { key: 'over', dir: 'desc' },
      rowClick: r => navigate(`sales/invoices/${r.id}`),
      footer: rows => `<tr><td colspan="5">Total balance due</td><td class="text-right num">${fmtCurrencyINR(rows.reduce((s, r) => s + r.bal, 0), false)}</td><td colspan="2"></td></tr>`,
      columns: [
        { label: 'Invoice', key: 'id', mono: true },
        { label: 'Customer', key: 'customer', render: r => `<a href="#/sales/customers/${r.customerId}">${esc(r.customer)}</a>` },
        { label: 'Invoice date', key: 'date', render: r => fmtDate(r.date) },
        { label: 'Due', key: 'due', render: r => fmtDate(r.due) },
        { label: 'Days overdue', key: 'over', align: 'right', render: r => r.over > 0 ? `<span class="${r.over > 60 ? 'text-critical fw-600' : 'text-warning'}">${r.over}</span>` : '<span class="text-faint">—</span>' },
        { label: 'Balance', key: 'bal', align: 'right', render: r => `${fmtCurrencyINR(r.bal, false)}${r.paid ? `<div class="cell-sub">of ${fmtCurrencyINR(r.amount, false)}</div>` : ''}` },
        { label: 'Age', key: 'bucket', sort: r => BUCKETS.indexOf(r.bucket), render: r => statusChip(r.over <= 0 ? 'neutral' : r.over > 60 ? 'critical' : 'warning', r.bucket) },
        { label: '', key: 'a', sort: false, csv: false, render: r => `<div class="flex gap-1 justify-end"><button class="btn btn-secondary btn-sm" data-pay="${r.id}">Record payment</button>${r.over > 0 ? `<a class="btn btn-ghost btn-sm" href="${reminderLink(r)}" data-remind="${r.id}" title="Opens your email app with a prefilled reminder">${icon('mail', 13)} Remind</a>` : ''}</div>` },
      ],
    });
    document.getElementById('arTable').addEventListener('click', e => {
      const p = e.target.closest('[data-pay]'); if (p) { e.stopPropagation(); paymentForm(db.customerInvoices.find(i => i.id === p.dataset.pay)); }
      const r = e.target.closest('[data-remind]'); if (r) { e.stopPropagation(); const inv = db.customerInvoices.find(i => i.id === r.dataset.remind); inv.lastReminder = isoDate(); audit({ action: 'REMIND', entity: 'Invoice', entityId: inv.id }); toast('Reminder drafted', 'Your email app opens with the text. Automatic email sending needs an email integration.', 'info', 5000); }
    });
  });
  return `
    ${pageHeader({ title: 'Receivables', subtitle: 'Who owes you money and for how long.', actions: `<a class="btn btn-secondary" href="#/reports/customers">${icon('file-text', 15)} Customer report</a><a class="btn btn-primary" href="#/sales/invoices/new">${icon('plus', 15)} New invoice</a>` })}
    <div class="grid grid-charts mb-4">
      <div class="grid grid-2">
        ${kpiCard({ label: 'Total receivable', value: total, icon: 'arrow-down-left', sub: `${open.length} open invoices` })}
        ${kpiCard({ label: 'Overdue', value: overdue.reduce((s, i) => s + S.balanceOf(i), 0), icon: 'alert-circle', sub: `${overdue.length} invoices past due` })}
        ${kpiCard({ label: 'Days sales outstanding', display: `${dso} days`, icon: 'clock', sub: 'Receivable ÷ average daily sales (90 days)' })}
        ${kpiCard({ label: 'Over 60 days', value: [...b[3], ...b[4]].reduce((s, i) => s + S.balanceOf(i), 0), icon: 'flag', sub: 'Escalate these' })}
      </div>
      <div class="card"><div class="card-header"><div class="card-title">Ageing</div></div><div class="card-body"><div class="chart-box sm"><canvas id="chAge" role="img" aria-label="Receivables by age bucket"></canvas></div></div></div>
    </div>
    <div id="arTable"></div>`;
}

/* ============================================================
   PAYABLES
   ============================================================ */
function renderAP() {
  const open = db.vendorInvoices.filter(v => v.status !== 'Paid');
  const dueWeek = open.filter(v => daysOver(v.due) > -7);
  onMount(() => smartTable('#apTable', {
    rows: () => db.vendorInvoices.map(v => ({ ...v, over: daysOver(v.due) })), exportName: 'payables', noun: ['vendor invoice', 'vendor invoices'], search: { keys: ['id', 'vendor', 'po'] },
    filters: [{ key: 'status', label: 'Status', options: ['Pending', 'Approved', 'Exception', 'Paid'] }, { key: 'vendor', label: 'Vendor' }],
    initialSort: { key: 'due', dir: 'asc' },
    columns: [
      { label: 'Invoice', key: 'id', mono: true },
      { label: 'Vendor', key: 'vendor', render: r => `<div class="cell-title">${esc(r.vendor)}</div><div class="cell-sub">PO ${esc(r.po)} · GRN ${esc(r.grn)}</div>` },
      { label: 'Match', key: 'match', render: r => statusChip(r.match === '3-Way' ? 'success' : 'warning', r.match) },
      { label: 'Due', key: 'due', render: r => `<span class="${r.status !== 'Paid' && r.over > 0 ? 'text-critical' : ''}">${fmtDate(r.due)}</span>${r.status !== 'Paid' && r.over > 0 ? `<div class="cell-sub text-critical">${r.over} days overdue</div>` : ''}` },
      { label: 'Amount', key: 'amount', align: 'right', render: r => fmtCurrencyINR(r.amount, false) },
      { label: 'Status', key: 'status', render: r => autoChip(r.status) },
    ],
    rowActions: r => [
      ...(r.status === 'Pending' ? [{ label: 'Approve', icon: 'check', onClick: () => { if (!canApprove()) { toast('Approval needed', 'Only the CFO or CEO can approve vendor invoices.', 'warning'); return; } approveVendorInvoice(r.id); logContract({ method: 'POST', path: `/api/purchasing/vendor-invoices/${r.id}/approve`, role: role() }); toast('Invoice approved', `${r.id} — journal posted`, 'success'); refresh(); } }] : []),
      ...(r.status === 'Approved' ? [{ label: 'Pay now', icon: 'credit-card', onClick: () => payVendorForm(db.vendorInvoices.find(v => v.id === r.id)) }] : []),
      ...(r.status === 'Exception' ? [{ label: 'Resolve in 3-way match', icon: 'check-circle', onClick: () => navigate('finance/three-way-live') }] : []),
      { label: 'Open vendor invoices', icon: 'external-link', onClick: () => navigate('purchasing/vi') },
    ],
  }));
  return `
    ${pageHeader({ title: 'Payables', subtitle: 'Supplier invoices to approve and pay. Payment requires an approved, matched invoice.', actions: `<button class="btn btn-primary" onclick="window.__payVendor()">${icon('credit-card', 15)} Pay supplier</button>` })}
    <div class="grid grid-kpi mb-4">
      ${kpiCard({ label: 'Total payable', value: open.reduce((s, v) => s + v.amount, 0), icon: 'arrow-up-right', sub: `${open.length} invoices` })}
      ${kpiCard({ label: 'Due within 7 days', value: dueWeek.reduce((s, v) => s + v.amount, 0), icon: 'clock', sub: `${dueWeek.length} invoices` })}
      ${kpiCard({ label: 'Exceptions', value: open.filter(v => v.status === 'Exception').length, currency: false, icon: 'alert-triangle', sub: 'Failed 3-way match' })}
    </div>
    <div id="apTable"></div>`;
}
