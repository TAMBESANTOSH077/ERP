import { dataTable, chip, icon, toast, formModal, confirmDialog } from '../components.js';
import { db, createJournal, approveVendorInvoice, recordPayment, capitalizeAsset, fileTaxReturn, session } from '../state.js';
import { logContract } from '../api-contract.js';
import { fmtCurrencyINR, fmtDate } from '../format.js';

export function register(route) {
  route('finance/gl',         renderGL);
  route('finance/ap',         renderAP);
  route('finance/ar',         renderAR);
  route('finance/bank-recon', renderBankRecon);
  route('finance/assets',     renderAssets);
  route('finance/cash-flow',  renderCashFlow);
  route('finance/tax',        renderTax);
}

/* ============ GENERAL LEDGER ============ */
function renderGL() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">General Ledger</div>
        <div class="page-subtitle">Journal entries · posted and posted-to-be</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-je" data-perm="create.journal">${icon('plus', 16)} New Journal Entry</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'JE #', key: 'id', mono: true },
        { label: 'Date', render: r => fmtDate(r.date) },
        { label: 'Ref', key: 'ref', mono: true },
        { label: 'Narrative', key: 'narrative' },
        { label: 'Account', key: 'account', mono: true },
        { label: 'Debit', align: 'right', num: true, render: r => r.debit ? fmtCurrencyINR(r.debit) : '—' },
        { label: 'Credit', align: 'right', num: true, render: r => r.credit ? fmtCurrencyINR(r.credit) : '—' },
        { label: 'Status', render: r => chip('success', r.status) },
      ],
      rows: db.journals,
    })}</div></div>`;
  setTimeout(() => {
    document.getElementById('btn-new-je')?.addEventListener('click', () => {
      formModal({
        title: 'New Journal Entry',
        fields: [
          { name: 'date', label: 'Date', type: 'date', required: true, value: new Date().toISOString().slice(0,10) },
          { name: 'ref', label: 'Reference', type: 'text', required: true },
          { name: 'narrative', label: 'Narrative', type: 'text', required: true },
          { name: 'account', label: 'Account', type: 'select', required: true, options: [
            { value: '1000 · Cash', label: '1000 · Cash' },
            { value: '1100 · Receivables', label: '1100 · Receivables' },
            { value: '2000 · Payables', label: '2000 · Payables' },
            { value: '4000 · Revenue', label: '4000 · Revenue' },
          ]},
          { name: 'debit', label: 'Debit (₹)', type: 'number', value: '0' },
          { name: 'credit', label: 'Credit (₹)', type: 'number', value: '0' },
        ],
        submitLabel: 'Post Journal',
        onSubmit: (data) => {
          const je = createJournal(data);
          logContract({ method: 'POST', path: '/api/journals', body: data, response: je, role: session.X });
          toast('Journal posted', `${je.id}`, 'success');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      });
    });
  }, 0);
  return html;
}

/* ============ ACCOUNTS PAYABLE ============ */
function renderAP() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Accounts Payable</div>
        <div class="page-subtitle">Vendor invoices · 3-way match status · payment</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" id="btn-export-ap">Export</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'Invoice', key: 'id', mono: true },
        { label: 'Vendor', key: 'vendor' },
        { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
        { label: 'Due', render: r => fmtDate(r.due) },
        { label: 'Match', key: 'match' },
        { label: 'Status', render: r => chip(r.status === 'Approved' ? 'success' : r.status === 'Paid' ? 'success' : 'warning', r.status) },
        { label: 'Actions', render: r => `
            ${r.status === 'Pending' ? `<button class="btn btn-primary btn-sm" data-approve="${r.id}" data-perm="approve.vendor_invoice">Approve</button>` : ''}
            ${r.status === 'Approved' ? `<button class="btn btn-success btn-sm" data-pay="${r.id}" data-perm="create.payment">Pay</button>` : ''}
        ` },
      ],
      rows: db.vendorInvoices,
    })}</div></div>`;
  setTimeout(() => {
    document.querySelectorAll('[data-approve]').forEach(b => {
      b.addEventListener('click', async () => {
        const id = b.dataset.approve;
        const vi = db.vendorInvoices.find(v => v.id === id);
        const ok = await confirmDialog({ title: `Approve ${id}?`, message: `${fmtCurrencyINR(vi.amount)} → will post to GL` });
        if (!ok) return;
        approveVendorInvoice(id);
        logContract({ method: 'PATCH', path: `/api/vendor-invoices/${id}/approve`, role: session.role });
        toast('Invoice approved', `${id} → GL`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    });
    document.querySelectorAll('[data-pay]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.pay;
        formModal({
          title: `Record Payment — ${id}`,
          fields: [
            { name: 'amount', label: 'Amount (₹)', type: 'number', required: true },
            { name: 'mode', label: 'Mode', type: 'select', required: true, options: [
              { value: 'NEFT', label: 'NEFT' },
              { value: 'RTGS', label: 'RTGS' },
              { value: 'Cheque', label: 'Cheque' },
            ]},
          ],
          submitLabel: 'Record Payment',
          onSubmit: (data) => {
            const pmt = recordPayment({ type: 'vendor', refId: id, ...data });
            logContract({ method: 'POST', path: '/api/payments', body: { type: 'vendor', refId: id, ...data }, response: pmt, role: session.role });
            toast('Payment recorded', `${fmtCurrencyINR(data.amount)} to ${id}`, 'success');
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          }
        });
      });
    });
    document.getElementById('btn-export-ap')?.addEventListener('click', () => toast('Export queued', 'AP register will be emailed', 'info'));
  }, 0);
  return html;
}

/* ============ ACCOUNTS RECEIVABLE ============ */
function renderAR() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Accounts Receivable</div>
        <div class="page-subtitle">Customer invoices · ageing · collections</div>
      </div>
    </div>
    <div class="grid grid-kpi">
      <div class="kpi"><div class="kpi-header"><span class="kpi-label">Total Receivable</span></div><div class="kpi-value">₹1.80 Cr</div></div>
      <div class="kpi"><div class="kpi-header"><span class="kpi-label">Overdue</span></div><div class="kpi-value" style="color:var(--critical)">₹12.4 L</div></div>
      <div class="kpi"><div class="kpi-header"><span class="kpi-label">Avg Collection</span></div><div class="kpi-value">34 days</div></div>
    </div>
    <div class="card" style="margin-top:20px"><div class="card-body">${dataTable({
      columns: [
        { label: 'Invoice', key: 'id', mono: true },
        { label: 'Customer', key: 'customer' },
        { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
        { label: 'Due', render: r => fmtDate(r.due) },
        { label: 'Status', render: r => chip(r.status === 'Paid' ? 'success' : r.status === 'Overdue' ? 'critical' : 'warning', r.status) },
        { label: 'Actions', render: r => r.status !== 'Paid'
            ? `<button class="btn btn-success btn-sm" data-receipt="${r.id}" data-perm="create.payment">Record Receipt</button>` : '' },
      ],
      rows: db.customerInvoices,
    })}</div></div>`;
  setTimeout(() => {
    document.querySelectorAll('[data-receipt]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.receipt;
        const inv = db.customerInvoices.find(i => i.id === id);
        formModal({
          title: `Record Receipt — ${id}`,
          fields: [
            { name: 'amount', label: 'Amount received (₹)', type: 'number', required: true, value: inv.amount },
            { name: 'mode', label: 'Mode', type: 'select', required: true, options: [
              { value: 'NEFT', label: 'NEFT' },
              { value: 'RTGS', label: 'RTGS' },
              { value: 'UPI', label: 'UPI' },
            ]},
          ],
          submitLabel: 'Record',
          onSubmit: (data) => {
            const pmt = recordPayment({ type: 'customer', refId: id, ...data });
            logContract({ method: 'POST', path: '/api/payments', body: { type: 'customer', refId: id, ...data }, response: pmt, role: session.role });
            toast('Receipt recorded', `${id} marked Paid`, 'success');
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          }
        });
      });
    });
  }, 0);
  return html;
}

/* ============ BANK RECON ============ */
function renderBankRecon() {
  const r = db.bankRecon;
  const cols = [
    { label: 'Date', render: x => fmtDate(x.date) },
    { label: 'Ref', key: 'ref', mono: true },
    { label: 'Description', key: 'desc' },
    { label: 'Amount', align: 'right', num: true, render: x => fmtCurrencyINR(x.amount) },
  ];
  return `
    <div class="page-header">
      <div>
        <div class="page-title">Bank Reconciliation</div>
        <div class="page-subtitle">4-bucket triage</div>
      </div>
    </div>
    <div class="tabs">
      <div class="tab active" data-tab="matched">Matched (${r.matched.length})</div>
      <div class="tab" data-tab="unmatched">Unmatched (${r.unmatched.length})</div>
      <div class="tab" data-tab="partial">Partial (${r.partial.length})</div>
      <div class="tab" data-tab="exceptions">Exceptions (${r.exceptions.length})</div>
    </div>
    <div class="tab-panel active" data-panel="matched"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: r.matched })}</div></div></div>
    <div class="tab-panel" data-panel="unmatched"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: r.unmatched })}</div></div></div>
    <div class="tab-panel" data-panel="partial"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: r.partial })}</div></div></div>
    <div class="tab-panel" data-panel="exceptions"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: r.exceptions })}</div></div></div>`;
}

/* ============ FIXED ASSETS ============ */
function renderAssets() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Fixed Assets</div>
        <div class="page-subtitle">Register · depreciation · NBV</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-fa" data-perm="create.asset">${icon('plus', 16)} Capitalize Asset</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'Asset #', key: 'id', mono: true },
        { label: 'Name', key: 'name' },
        { label: 'Category', key: 'category' },
        { label: 'Location', key: 'loc' },
        { label: 'Cost', align: 'right', num: true, render: r => fmtCurrencyINR(r.cost) },
        { label: 'Depreciation', align: 'right', num: true, render: r => fmtCurrencyINR(r.dep) },
        { label: 'NBV', align: 'right', num: true, render: r => `<b>${fmtCurrencyINR(r.nbv)}</b>` },
        { label: 'Custodian', key: 'custodian' },
      ],
      rows: db.fixedAssets,
    })}</div></div>`;
  setTimeout(() => {
    document.getElementById('btn-new-fa')?.addEventListener('click', () => {
      formModal({
        title: 'Capitalize Fixed Asset',
        fields: [
          { name: 'name', label: 'Asset name', type: 'text', required: true },
          { name: 'category', label: 'Category', type: 'select', required: true, options: [
            { value: 'Plant & Machinery', label: 'Plant & Machinery' },
            { value: 'Buildings', label: 'Buildings' },
            { value: 'Vehicles', label: 'Vehicles' },
            { value: 'IT Equipment', label: 'IT Equipment' },
          ]},
          { name: 'loc', label: 'Location', type: 'text', required: true },
          { name: 'cost', label: 'Cost (₹)', type: 'number', required: true },
          { name: 'life', label: 'Life (years)', type: 'number', required: true },
          { name: 'acquired', label: 'Acquired date', type: 'date', required: true, value: new Date().toISOString().slice(0,10) },
          { name: 'custodian', label: 'Custodian', type: 'text', required: true },
        ],
        submitLabel: 'Capitalize',
        onSubmit: (data) => {
          const fa = capitalizeAsset(data);
          logContract({ method: 'POST', path: '/api/fixed-assets', body: data, response: fa, role: session.role });
          toast('Asset capitalized', `${fa.id} added to register`, 'success');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      });
    });
  }, 0);
  return html;
}

/* ============ CASH FLOW ============ */
function renderCashFlow() {
  return `
    <div class="page-header">
      <div>
        <div class="page-title">Cash Flow Forecast</div>
        <div class="page-subtitle">Waterfall · next 90 days</div>
      </div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">Cash Flow Bridge</div></div>
      <div class="card-body" style="height:340px"><canvas id="cf-chart"></canvas></div>
    </div>`;
}

/* ============ TAX ============ */
function renderTax() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Tax & Compliance</div>
        <div class="page-subtitle">GST · TDS · filing calendar</div>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'Form', key: 'form', mono: true },
        { label: 'Period', key: 'period' },
        { label: 'Due', render: r => fmtDate(r.due) },
        { label: 'Status', render: r => chip(r.status === 'Filed' ? 'success' : 'warning', r.status) },
        { label: 'Actions', render: r => r.status !== 'Filed'
            ? `<button class="btn btn-primary btn-sm" data-file="${r.id}" data-perm="create.journal">File Now</button>` : '' },
      ],
      rows: db.taxFilings,
    })}</div></div>`;
  setTimeout(() => {
    document.querySelectorAll('[data-file]').forEach(b => {
      b.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: 'File return?', message: 'Status will be set to Filed.' });
        if (!ok) return;
        const t = fileTaxReturn(b.dataset.file);
        logContract({ method: 'POST', path: `/api/tax-filings/${t.id}/file`, role: session.role });
        toast('Filed', `${t.form} for ${t.period}`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    });
  }, 0);
  return html;
}