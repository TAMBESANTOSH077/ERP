import { dataTable, chip, icon, toast, formModal, confirmDialog, stepper } from '../components.js';
import {
  db, createPR, approvePR, createRFQFromPR, createPOFromRFQ,
  approvePO, createGRN, passQC, threeWayMatch,
  createVendorInvoice, approveVendorInvoice
} from '../state.js';
import { logContract } from '../api-contract.js';
import { navigate } from '../router.js';
import { fmtCurrencyINR, fmtDate } from '../format.js';

export function register(route) {
  route('purchasing/prs',   renderPRs);
  route('purchasing/rfq',   renderRFQ);
  route('purchasing/po',    renderPOs);
  route('purchasing/grn',   renderGRN);
  route('purchasing/vi',    renderVI);
  route('purchasing/match', renderMatch);
}

/* ============ PURCHASE REQUISITIONS ============ */
function renderPRs() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Purchase Requisitions</div>
        <div class="page-subtitle">Dept → PR → Approval → RFQ</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-pr" data-perm="create.pr">${icon('plus', 16)} New PR</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${renderPRTable()}</div></div>`;
  setTimeout(bindPRHandlers, 0);
  return html;
}

function renderPRTable() {
  return dataTable({
    columns: [
      { label: 'PR #', key: 'id', mono: true },
      { label: 'Dept', key: 'dept' },
      { label: 'Item', key: 'item' },
      { label: 'Qty', key: 'qty', align: 'right', num: true },
      { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
      { label: 'Requested', render: r => fmtDate(r.date) },
      { label: 'Status', render: r => {
          const m = { Pending: 'warning', Approved: 'success', Rejected: 'critical', 'Converted to RFQ': 'info' };
          return chip(m[r.status] || 'neutral', r.status);
      }},
      { label: 'Actions', render: r => `
          ${r.status === 'Pending'  ? `<button class="btn btn-primary btn-sm" data-approve-pr="${r.id}" data-perm="approve.pr">Approve</button>` : ''}
          ${r.status === 'Approved' ? `<button class="btn btn-primary btn-sm" data-rfq="${r.id}" data-perm="create.rfq">Create RFQ</button>` : ''}
      `},
    ],
    rows: db.purchaseRequisitions,
  });
}

function bindPRHandlers() {
  document.getElementById('btn-new-pr')?.addEventListener('click', () => {
    formModal({
      title: 'New Purchase Requisition',
      fields: [
        { name: 'dept', label: 'Department', type: 'select', required: true, options: [
          { value: 'Production', label: 'Production' },
          { value: 'Maintenance', label: 'Maintenance' },
          { value: 'Admin', label: 'Admin' },
        ]},
        { name: 'itemCode', label: 'Item', type: 'select', required: true,
          options: db.items.map(i => ({ value: i.code, label: `${i.code} — ${i.name}` })) },
        { name: 'qty', label: 'Quantity', type: 'number', required: true, placeholder: 'e.g. 500' },
      ],
      submitLabel: 'Create PR',
      onSubmit: (data) => {
        const pr = createPR(data);
        logContract({ method: 'POST', path: '/api/purchase-requisitions', body: data, response: pr, role: window.__session.role });
        toast('PR created', `${pr.id} for ${pr.item}`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    });
  });

  document.querySelectorAll('[data-approve-pr]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.approvePr;
      const ok = await confirmDialog({ title: `Approve ${id}?`, message: 'This will route the PR to the RFQ stage.' });
      if (!ok) return;
      const pr = approvePR(id);
      logContract({ method: 'PATCH', path: `/api/purchase-requisitions/${id}/approve`, response: pr, role: window.__session.role });
      toast('PR approved', `${id} is now Approved`, 'success');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  });

  document.querySelectorAll('[data-rfq]').forEach(b => {
    b.addEventListener('click', () => {
      const id = b.dataset.rfq;
      const rfq = createRFQFromPR(id);
      logContract({ method: 'POST', path: '/api/rfqs', body: { prId: id }, response: rfq, role: window.__session.role });
      toast('RFQ created', `${rfq.id} from ${id}`, 'success');
      navigate('purchasing/rfq');
    });
  });
}

/* ============ RFQ ============ */
function renderRFQ() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">RFQ Comparison</div>
        <div class="page-subtitle">Vendor responses side-by-side · award creates PO</div>
      </div>
    </div>
    ${db.rfqs.length === 0 ? `<div class="card"><div class="card-body"><div class="empty"><div class="empty-title">No open RFQs</div><div class="empty-desc">Create one from an approved PR.</div></div></div></div>` : ''}
    ${db.rfqs.map(rfq => renderRFQCard(rfq)).join('')}`;
  setTimeout(bindRFQHandlers, 0);
  return html;
}

function renderRFQCard(rfq) {
  const bestPrice = Math.min(...rfq.responses.map(r => r.price));
  const bestDel = Math.min(...rfq.responses.map(r => r.delivery));
  return `
    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <div>
          <div class="card-title">${rfq.id} · ${rfq.item} × ${rfq.qty}</div>
          <div class="card-subtitle">From ${rfq.prId} · Created ${fmtDate(rfq.created)}</div>
        </div>
        ${chip(rfq.status === 'Awarded' ? 'success' : 'info', rfq.status)}
      </div>
      <div class="card-body">
        <table class="data-table">
          <thead><tr><th>Vendor</th><th class="text-right">Price</th><th class="text-right">Delivery</th><th>Terms</th><th class="text-right">Rating</th><th class="text-right">Total</th><th></th></tr></thead>
          <tbody>
            ${rfq.responses.map(r => `
              <tr>
                <td><b>${r.vendor}</b></td>
                <td class="text-right num" style="${r.price === bestPrice ? 'color:var(--success);font-weight:600' : ''}">₹${r.price}</td>
                <td class="text-right num" style="${r.delivery === bestDel ? 'color:var(--success);font-weight:600' : ''}">${r.delivery} days</td>
                <td>${r.payTerms}</td>
                <td class="text-right num">${r.rating} ★</td>
                <td class="text-right num">${fmtCurrencyINR(r.price * rfq.qty)}</td>
                <td>${rfq.status !== 'Awarded' ? `<button class="btn btn-primary btn-sm" data-award="${rfq.id}|${r.vendorId}" data-perm="create.po">Award</button>` : ''}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

function bindRFQHandlers() {
  document.querySelectorAll('[data-award]').forEach(b => {
    b.addEventListener('click', async () => {
      const [rfqId, vendorId] = b.dataset.award.split('|');
      const ok = await confirmDialog({ title: 'Award this vendor?', message: 'A Purchase Order will be created in Pending state.' });
      if (!ok) return;
      const po = createPOFromRFQ(rfqId, vendorId);
      logContract({ method: 'POST', path: '/api/purchase-orders', body: { rfqId, vendorId }, response: po, role: window.__session.role });
      toast('PO created', `${po.id} for ${po.vendor}`, 'success');
      navigate('purchasing/po');
    });
  });
}

/* ============ PURCHASE ORDERS ============ */
function renderPOs() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Purchase Orders</div>
        <div class="page-subtitle">Approval → send → receive</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-po" data-perm="create.po">${icon('plus', 16)} New PO</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${renderPOTable()}</div></div>`;
  setTimeout(bindPOHandlers, 0);
  return html;
}

function renderPOTable() {
  return dataTable({
    columns: [
      { label: 'PO #', key: 'id', mono: true },
      { label: 'Vendor', key: 'vendor' },
      { label: 'Date', render: r => fmtDate(r.date) },
      { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
      { label: 'Expected', render: r => fmtDate(r.expected) },
      { label: 'Status', render: r => {
          const m = { Approved: 'success', Sent: 'info', Draft: 'neutral', Pending: 'warning', Received: 'success' };
          return chip(m[r.status] || 'neutral', r.status);
      }},
      { label: 'Actions', render: r => `
          ${r.status === 'Pending' || r.status === 'Draft' ? `<button class="btn btn-primary btn-sm" data-approve-po="${r.id}" data-perm="approve.po">Approve</button>` : ''}
          ${r.status === 'Approved' ? `<button class="btn btn-primary btn-sm" data-create-grn="${r.id}" data-perm="create.grn">Receive (GRN)</button>` : ''}
      `},
    ],
    rows: db.purchaseOrders,
  });
}

function bindPOHandlers() {
  document.getElementById('btn-new-po')?.addEventListener('click', () => {
    formModal({
      title: 'New Purchase Order',
      fields: [
        { name: 'vendorId', label: 'Vendor', type: 'select', required: true,
          options: db.vendors.map(v => ({ value: v.id, label: `${v.id} — ${v.name}` })) },
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true },
        { name: 'expected', label: 'Expected delivery', type: 'date', required: true },
        { name: 'items', label: 'Line items', type: 'number', required: true, placeholder: 'e.g. 3' },
      ],
      submitLabel: 'Create PO',
      onSubmit: (data) => {
        const vendor = db.vendors.find(v => v.id === data.vendorId);
        const po = {
          id: `PO-${1000 + db.purchaseOrders.length + 1}`,
          vendorId: data.vendorId,
          vendor: vendor.name,
          date: new Date().toISOString().slice(0, 10),
          amount: Number(data.amount),
          expected: data.expected,
          items: Number(data.items),
          status: 'Pending',
        };
        db.purchaseOrders.unshift(po);
        logContract({ method: 'POST', path: '/api/purchase-orders', body: data, response: po, role: window.__session.role });
        toast('PO created', `${po.id} for ${vendor.name}`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    });
  });

document.querySelectorAll('[data-approve-po]').forEach(b => {
  b.addEventListener('click', async () => {
    const id = b.dataset.approvePo;
    const po = db.purchaseOrders.find(p => p.id === id);
    await gateApproval({
      action: `PO ${id} (${po.vendor})`,
      amount: po.amount,
      onConfirm: () => {
        approvePO(id);
        logContract({ method: 'PATCH', path: `/api/purchase-orders/${id}/approve`, role: window.__session.role });
        toast('PO approved', `${id} approved`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    });
  });
});


  document.querySelectorAll('[data-create-grn]').forEach(b => {
    b.addEventListener('click', () => {
      const id = b.dataset.createGrn;
      formModal({
        title: `Receive goods against ${id}`,
        fields: [
          { name: 'qty', label: 'Quantity received', type: 'number', required: true, value: '500' },
          { name: 'bin', label: 'Bin location', type: 'text', required: true, value: 'A-12-B-01' },
        ],
        submitLabel: 'Create GRN',
        onSubmit: (data) => {
          const grn = createGRN(id, data);
          logContract({ method: 'POST', path: '/api/goods-receipts', body: { poId: id, ...data }, response: grn, role: window.__session.role });
          toast('GRN created', `${grn.id} · stock updated`, 'success');
          navigate('purchasing/grn');
        }
      });
    });
  });
}

/* ============ GOODS RECEIPT ============ */
function renderGRN() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Goods Receipt (GRN)</div>
        <div class="page-subtitle">Physical receipt · QC · put-away</div>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'GRN #', key: 'id', mono: true },
        { label: 'PO #', key: 'poId', mono: true },
        { label: 'Vendor', key: 'vendor' },
        { label: 'Date', render: r => fmtDate(r.date) },
        { label: 'Qty', key: 'qty', align: 'right', num: true },
        { label: 'Bin', key: 'bin', mono: true },
        { label: 'QC', render: r => {
            const m = { Passed: 'success', Pending: 'warning', Rejected: 'critical' };
            return chip(m[r.qc] || 'neutral', r.qc);
        }},
        { label: 'Status', render: r => `<span class="chip chip-neutral">${r.status}</span>` },
        { label: 'Actions', render: r => `
            ${r.qc === 'Pending' ? `<button class="btn btn-primary btn-sm" data-qc="${r.id}" data-perm="approve.qc">Pass QC</button>` : ''}
        `},
      ],
      rows: db.goodsReceipts,
    })}</div></div>`;
  setTimeout(() => {
    document.querySelectorAll('[data-qc]').forEach(b => {
      b.addEventListener('click', () => {
        const grn = passQC(b.dataset.qc);
        logContract({ method: 'PATCH', path: `/api/goods-receipts/${grn.id}/qc-pass`, role: window.__session.role });
        toast('QC passed', `${grn.id} ready for put-away`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    });
  }, 0);
  return html;
}

/* ============ VENDOR INVOICES ============ */
function renderVI() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Vendor Invoices</div>
        <div class="page-subtitle">Capture · match · approve → posts to GL</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-vi" data-perm="create.vendor_invoice">${icon('plus', 16)} Record Invoice</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'Invoice', key: 'id', mono: true },
        { label: 'Vendor', key: 'vendor' },
        { label: 'PO', key: 'po', mono: true },
        { label: 'GRN', key: 'grn', mono: true },
        { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
        { label: 'Due', render: r => fmtDate(r.due) },
        { label: 'Match', render: r => chip(r.match === '3-Way' ? 'success' : r.match === '2-Way' ? 'info' : 'critical', r.match) },
        { label: 'Status', render: r => chip(r.status === 'Approved' ? 'success' : r.status === 'Paid' ? 'success' : r.status === 'Pending' ? 'warning' : 'critical', r.status) },
        { label: 'Actions', render: r => r.status === 'Pending'
            ? `<button class="btn btn-primary btn-sm" data-approve-vi="${r.id}" data-perm="approve.vendor_invoice">Approve & Post</button>`
            : '' },
      ],
      rows: db.vendorInvoices,
    })}</div></div>`;
  setTimeout(() => {
    document.getElementById('btn-new-vi')?.addEventListener('click', () => {
      formModal({
        title: 'Record Vendor Invoice',
        fields: [
          { name: 'vendorId', label: 'Vendor', type: 'select', required: true,
            options: db.vendors.map(v => ({ value: v.id, label: `${v.id} — ${v.name}` })) },
          { name: 'po', label: 'Against PO', type: 'select', required: true,
            options: db.purchaseOrders.map(p => ({ value: p.id, label: p.id })) },
          { name: 'grn', label: 'Against GRN', type: 'select',
            options: db.goodsReceipts.map(g => ({ value: g.id, label: g.id })) },
          { name: 'amount', label: 'Invoice amount (₹)', type: 'number', required: true },
          { name: 'due', label: 'Due date', type: 'date', required: true },
        ],
        submitLabel: 'Record',
        onSubmit: (data) => {
          const vi = createVendorInvoice(data);
          logContract({ method: 'POST', path: '/api/vendor-invoices', body: data, response: vi, role: window.__session.role });
          toast('Invoice recorded', `${vi.id} · pending approval`, 'success');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      });
    });

    document.querySelectorAll('[data-approve-vi]').forEach(b => {
      b.addEventListener('click', async () => {
        const id = b.dataset.approveVi;
        const vi = db.vendorInvoices.find(v => v.id === id);
        const ok = await confirmDialog({ title: `Approve ${id}?`, message: `${vi.vendor} · ${fmtCurrencyINR(vi.amount)}. Will post to GL as journal entry.` });
        if (!ok) return;
        const v = approveVendorInvoice(id);
        logContract({ method: 'POST', path: `/api/vendor-invoices/${id}/approve`, response: v, role: window.__session.role });
        toast('Invoice approved', `${id} → GL journal posted`, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    });
  }, 0);
  return html;
}

/* ============ 3-WAY MATCH ============ */
function renderMatch() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">3-Way Match</div>
        <div class="page-subtitle">PO ↔ GRN ↔ Invoice verification</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-run-match">${icon('check-circle', 16)} Run Match</button>
      </div>
    </div>
    ${stepper(['PO Created', 'GRN Received', 'Invoice Captured', 'Match & Approve', 'Payment'], 3)}
    <div class="card" style="margin-bottom:16px">
      <div class="card-header"><div class="card-title">Match Summary</div></div>
      <div class="card-body" id="match-result">
        <div class="empty"><div class="empty-title">Click Run Match to verify against sample documents</div></div>
      </div>
    </div>
    <div class="grid grid-3">
      <div class="card">
        <div class="card-header"><div class="card-title">PO — PO-2011</div></div>
        <div class="card-body">
          <div class="text-muted" style="font-size:12px;margin-bottom:8px">Vendor A · ₹4,80,000</div>
          <table class="data-table"><thead><tr><th>Item</th><th class="text-right">Qty</th><th class="text-right">Rate</th><th class="text-right">Amount</th></tr></thead>
            <tbody><tr><td>IT-100 Steel Plate</td><td class="text-right num">500</td><td class="text-right num">₹100</td><td class="text-right num">₹50,000</td></tr>
            <tr><td>IT-205 Aluminium</td><td class="text-right num">100</td><td class="text-right num">₹220</td><td class="text-right num">₹22,000</td></tr></tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">GRN — GRN-2011</div></div>
        <div class="card-body">
          <div class="text-muted" style="font-size:12px;margin-bottom:8px">Received 24 Aug 2026 · 500 KG</div>
          <table class="data-table"><thead><tr><th>Item</th><th class="text-right">Recd</th><th class="text-right">Rate</th><th class="text-right">Amount</th></tr></thead>
            <tbody><tr><td>IT-100</td><td class="text-right num">500</td><td class="text-right num">₹100</td><td class="text-right num">₹50,000</td></tr>
            <tr><td>IT-205</td><td class="text-right num">100</td><td class="text-right num">₹220</td><td class="text-right num">₹22,000</td></tr></tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Invoice — VI-3001</div></div>
        <div class="card-body">
          <div class="text-muted" style="font-size:12px;margin-bottom:8px">Vendor A · ₹4,80,000</div>
          <table class="data-table"><thead><tr><th>Item</th><th class="text-right">Qty</th><th class="text-right">Rate</th><th class="text-right">Amount</th></tr></thead>
            <tbody><tr><td>IT-100</td><td class="text-right num">500</td><td class="text-right num" style="color:var(--critical);font-weight:600">₹102.9</td><td class="text-right num">₹51,450</td></tr>
            <tr><td>IT-205</td><td class="text-right num">100</td><td class="text-right num">₹220</td><td class="text-right num">₹22,000</td></tr></tbody>
          </table>
        </div>
      </div>
    </div>`;

  setTimeout(() => {
    document.getElementById('btn-run-match').onclick = () => {
      const result = threeWayMatch('PO-2011', 'GRN-2011', 'VI-3001');
      const variance = result.variance;
      const level = result.status === 'Matched' ? 'success' : 'critical';
      document.getElementById('match-result').innerHTML = `
        <div style="display:flex;align-items:center;gap:16px">
          <div style="width:48px;height:48px;border-radius:50%;background:var(--${level}-bg);color:var(--${level});display:grid;place-items:center;font-size:22px">${result.status === 'Matched' ? '✓' : '!'}</div>
          <div style="flex:1">
            <div style="font-weight:600;font-size:16px">Match ${result.status} — Variance ${variance > 0 ? '+' : ''}${fmtCurrencyINR(variance)}</div>
            <div class="text-muted" style="font-size:13px">Tolerance threshold: 2% of PO value</div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-secondary" data-act="hold">Hold</button>
            <button class="btn btn-primary" data-act="approve" data-perm="approve.vendor_invoice">Approve Override</button>
          </div>
        </div>`;
      logContract({ method: 'POST', path: '/api/match/three-way', body: { poId: 'PO-2011', grnId: 'GRN-2011', invoiceId: 'VI-3001' }, response: result, role: window.__session.role });

      document.querySelector('[data-act="hold"]').onclick = () => toast('Held', 'Invoice moved to exceptions', 'warning');
      document.querySelector('[data-act="approve"]').onclick = async () => {
        const ok = await confirmDialog({ title: 'Approve with override?', message: 'This variance will be logged against your user ID.', confirmText: 'Approve & log', variant: 'danger' });
        if (ok) {
          logContract({ method: 'POST', path: '/api/match/three-way/override', body: { invoiceId: 'VI-3001', reason: 'price variance approved' }, role: window.__session.role });
          toast('Override approved', 'Invoice cleared, GL will post', 'success');
        }
      };
    };
  }, 0);

  return html;
}