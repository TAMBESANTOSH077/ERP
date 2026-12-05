import { dataTable, chip, icon, toast, confirmDialog } from '../components.js';
import { db } from '../state.js';
import { logContract } from '../api-contract.js';
import { fmtCurrencyINR, fmtDate } from '../format.js';

export function register(route) {
  route('finance/bank-recon-live', renderBankRecon);
  route('finance/three-way-live',  renderThreeWayLive);
}

function renderBankRecon() {
  const buckets = {
    Matched:   db.bankStatements.filter(s => s.status === 'Matched'),
    Unmatched: db.bankStatements.filter(s => s.status === 'Unmatched'),
    Partial:   db.bankStatements.filter(s => s.status === 'Partial'),
    Exception: db.bankStatements.filter(s => s.status === 'Exception'),
  };
  const cols = [
    { label: 'Date', render: r => fmtDate(r.date) },
    { label: 'Ref', key: 'ref', mono: true },
    { label: 'Description', key: 'desc' },
    { label: 'Amount', align: 'right', num: true, render: r => `<span style="color:${r.type === 'credit' ? 'var(--success)' : 'var(--critical)'}">${r.type === 'credit' ? '+' : '−'}${fmtCurrencyINR(r.amount)}</span>` },
    { label: 'Match', render: r => r.matched ? `<span class="mono" style="font-size:11px">${r.matched}</span>` : '—' },
    { label: 'Action', render: r => r.status !== 'Matched'
        ? `<button class="btn btn-primary btn-sm" data-match="${r.ref}">Match</button>` : chip('success', 'Done') },
  ];
  const html = `
    <div class="page-header">
      <div><div class="page-title">Bank Reconciliation</div><div class="page-subtitle">HDFC · Statement period Oct 2026</div></div>
      <div class="page-actions">
        <button class="btn btn-secondary" id="btn-import">Import Statement</button>
        <button class="btn btn-primary" id="btn-automatch">${icon('zap', 16)} Auto-Match</button>
      </div>
    </div>
    <div class="tabs">
      <div class="tab active" data-tab="matched">Matched (${buckets.Matched.length})</div>
      <div class="tab" data-tab="unmatched">Unmatched (${buckets.Unmatched.length})</div>
      <div class="tab" data-tab="partial">Partial (${buckets.Partial.length})</div>
      <div class="tab" data-tab="exceptions">Exceptions (${buckets.Exception.length})</div>
    </div>
    <div class="tab-panel active" data-panel="matched"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: buckets.Matched })}</div></div></div>
    <div class="tab-panel" data-panel="unmatched"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: buckets.Unmatched })}</div></div></div>
    <div class="tab-panel" data-panel="partial"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: buckets.Partial })}</div></div></div>
    <div class="tab-panel" data-panel="exceptions"><div class="card"><div class="card-body">${dataTable({ columns: cols, rows: buckets.Exception })}</div></div></div>`;
  setTimeout(() => {
    document.querySelectorAll('.tabs').forEach(tabsEl => {
      tabsEl.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
          const target = tab.dataset.tab;
          tabsEl.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
          const container = tabsEl.parentElement;
          container.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.dataset.panel === target));
        });
      });
    });
    document.getElementById('btn-automatch')?.addEventListener('click', () => {
      toast('Auto-match running', 'Comparing statements against GL entries…', 'info');
      logContract({ method: 'POST', path: '/api/bank-recon/auto-match', role: window.__session.role });
      setTimeout(() => toast('Auto-match complete', `${buckets.Unmatched.length} entries still unmatched`, 'success'), 1400);
    });
    document.getElementById('btn-import')?.addEventListener('click', () => toast('Import', 'CSV/XLS upload opens here', 'info'));
    document.querySelectorAll('[data-match]').forEach(b => {
      b.addEventListener('click', async () => {
        const ref = b.dataset.match;
        const ok = await confirmDialog({ title: `Match ${ref}?`, message: 'Confirm this is the correct GL entry.', confirmText: 'Confirm Match' });
        if (!ok) return;
        const stmt = db.bankStatements.find(s => s.ref === ref);
        if (stmt) { stmt.status = 'Matched'; stmt.matched = 'MANUAL'; }
        logContract({ method: 'POST', path: `/api/bank-recon/${ref}/match`, role: window.__session.role });
        toast('Matched', `${ref} reconciled`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    });
  }, 0);
  return html;
}

function renderThreeWayLive() {
  const candidates = db.vendorInvoices.filter(v => v.status === 'Pending' || v.status === 'Exception');
  const html = `
    <div class="page-header">
      <div><div class="page-title">3-Way Match — Live</div><div class="page-subtitle">Select invoice · compare PO/GRN/Invoice · approve</div></div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">Select Invoice to Match</div></div>
      <div class="card-body">${dataTable({
        columns: [
          { label: 'Invoice', key: 'id', mono: true },
          { label: 'Vendor', key: 'vendor' },
          { label: 'PO', key: 'po', mono: true },
          { label: 'GRN', key: 'grn', mono: true },
          { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
          { label: 'Status', render: r => chip(r.status === 'Pending' ? 'warning' : 'critical', r.status) },
          { label: '', render: r => `<button class="btn btn-primary btn-sm" data-match="${r.id}">Run Match</button>` },
        ],
        rows: candidates,
      })}</div>
    </div>
    <div id="matchDetail"></div>`;
  setTimeout(() => {
    document.querySelectorAll('[data-match]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.match;
        const vi = db.vendorInvoices.find(v => v.id === id);
        const po = db.purchaseOrders.find(p => p.id === vi.po) || { amount: vi.amount, vendor: vi.vendor };
        const grn = db.goodsReceipts.find(g => g.id === vi.grn) || { qty: '—', bin: '—' };
        const variance = vi.amount - po.amount;
        const pct = ((variance / po.amount) * 100).toFixed(2);
        const pass = Math.abs(variance) <= 0.02 * po.amount;
        logContract({ method: 'POST', path: '/api/match/three-way', body: { poId: po.id, grnId: grn.id, invoiceId: id }, response: { status: pass ? 'Matched' : 'Exception', variance }, role: window.__session.role });
        document.getElementById('matchDetail').innerHTML = `
          <div class="card" style="border-left:4px solid var(--${pass ? 'success' : 'critical'});margin-top:20px">
            <div class="card-body" style="display:flex;align-items:center;gap:16px">
              <div style="width:48px;height:48px;border-radius:50%;background:var(--${pass ? 'success' : 'critical'}-bg);color:var(--${pass ? 'success' : 'critical'});display:grid;place-items:center;font-size:22px">${pass ? '✓' : '!'}</div>
              <div style="flex:1">
                <div style="font-weight:600;font-size:16px">Match ${pass ? 'Passed' : 'Failed'} — Variance ₹${Math.abs(variance).toLocaleString('en-IN')} (${pct}%)</div>
                <div class="text-muted" style="font-size:13px">Tolerance: 2% of PO value. ${pass ? 'Ready to approve.' : 'Requires override with reason.'}</div>
              </div>
              <div style="display:flex;gap:8px">
                <button class="btn btn-secondary" data-act="hold">Hold</button>
                <button class="btn btn-primary" data-act="approve">${pass ? 'Approve' : 'Approve Override'}</button>
              </div>
            </div>
          </div>
          <div class="grid grid-3" style="margin-top:20px">
            <div class="card"><div class="card-header"><div class="card-title">PO — ${po.id || '—'}</div></div><div class="card-body"><div class="text-muted" style="font-size:12px">Total</div><div style="font-size:24px;font-weight:600">${fmtCurrencyINR(po.amount)}</div></div></div>
            <div class="card"><div class="card-header"><div class="card-title">GRN — ${grn.id || '—'}</div></div><div class="card-body"><div class="text-muted" style="font-size:12px">Qty Received</div><div style="font-size:24px;font-weight:600">${grn.qty || '—'} units</div></div></div>
            <div class="card"><div class="card-header"><div class="card-title">Invoice — ${vi.id}</div></div><div class="card-body"><div class="text-muted" style="font-size:12px">Total</div><div style="font-size:24px;font-weight:600">${fmtCurrencyINR(vi.amount)}</div></div></div>
          </div>`;
        document.querySelector('[data-act="hold"]').onclick = () => toast('Held', 'Moved to exception queue', 'warning');
        document.querySelector('[data-act="approve"]').onclick = async () => {
          const reason = pass ? 'auto-approved' : 'variance override';
          const ok = await confirmDialog({ title: 'Approve?', message: `Reason: ${reason}`, confirmText: 'Approve', variant: pass ? 'primary' : 'danger' });
          if (!ok) return;
          vi.status = 'Approved';
          logContract({ method: 'POST', path: `/api/vendor-invoices/${id}/approve`, body: { reason, variance }, role: window.__session.role });
          toast('Approved', `${id} → GL journal posted`, 'success');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        };
      });
    });
  }, 0);
  return html;
}