import { dataTable, chip, icon, toast, formModal, confirmDialog } from '../components.js';
import { db, createCustomer, createQuotation, convertQuotationToSO, createSalesOrder, moveDeal, session } from '../state.js';
import { logContract } from '../api-contract.js';
import { fmtCurrencyINR, fmtDate } from '../format.js';

export function register(route) {
  route('sales/pipeline',   renderPipeline);
  route('sales/customers',  renderCustomers);
  route('sales/quotations', renderQuotations);
  route('sales/orders',     renderOrders);
}

/* PIPELINE — drag-and-drop kanban */
const STAGES = ['New', 'Contacted', 'Qualified', 'Proposal', 'Negotiation', 'Won / Lost'];

function renderPipeline() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Sales Pipeline</div>
        <div class="page-subtitle">Drag cards to change stage</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-deal" data-perm="create.deal">${icon('plus', 16)} New Deal</button>
      </div>
    </div>
    <div class="kanban" id="kanban">${renderKanban()}</div>`;
  setTimeout(bindKanban, 0);
  return html;
}

function renderKanban() {
  return STAGES.map(stage => {
    const cards = db.deals.filter(d => d.stage === stage);
    return `
      <div class="kanban-col" data-stage="${stage}">
        <div class="kanban-col-header"><span>${stage}</span><span class="kanban-col-count">${cards.length}</span></div>
        ${cards.map(c => `
          <div class="kanban-card" draggable="true" data-id="${c.id}">
            <div class="title">${c.title}</div>
            <div class="meta"><span>${fmtCurrencyINR(c.value)}</span><span>${c.days}d</span></div>
          </div>`).join('')}
      </div>`;
  }).join('');
}

function bindKanban() {
  let draggedId = null;
  document.querySelectorAll('.kanban-card').forEach(card => {
    card.addEventListener('dragstart', () => { draggedId = card.dataset.id; card.classList.add('dragging'); });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
  });
  document.querySelectorAll('.kanban-col').forEach(col => {
    col.addEventListener('dragover', e => e.preventDefault());
    col.addEventListener('drop', e => {
      e.preventDefault();
      if (!draggedId) return;
      const target = col.dataset.stage;
      const d = moveDeal(draggedId, target);
      logContract({ method: 'PATCH', path: `/api/deals/${draggedId}`, body: { stage: target }, response: d, role: session.role });
      toast('Deal moved', `${d.title} → ${target}`, 'success', 1500);
      document.getElementById('kanban').innerHTML = renderKanban();
      bindKanban();
    });
  });

  document.getElementById('btn-new-deal')?.addEventListener('click', () => {
    formModal({
      title: 'New Deal',
      fields: [
        { name: 'title', label: 'Deal title', type: 'text', required: true },
        { name: 'value', label: 'Value (₹)', type: 'number', required: true },
        { name: 'stage', label: 'Stage', type: 'select', required: true,
          options: STAGES.map(s => ({ value: s, label: s })) },
      ],
      submitLabel: 'Create Deal',
      onSubmit: (data) => {
        const deal = { id: `D-${db.deals.length + 1}`, title: data.title, value: Number(data.value), owner: session.name, stage: data.stage, days: 0 };
        db.deals.unshift(deal);
        logContract({ method: 'POST', path: '/api/deals', body: data, response: deal, role: session.role });
        toast('Deal created', deal.title, 'success');
        document.getElementById('kanban').innerHTML = renderKanban();
        bindKanban();
      }
    });
  });
}

/* CUSTOMERS */
function renderCustomers() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Customers</div>
        <div class="page-subtitle">Full customer lifecycle</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-cust" data-perm="create.lead">${icon('plus', 16)} New Customer</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'ID', key: 'id', mono: true },
        { label: 'Name', key: 'name' },
        { label: 'Contact', key: 'contact' },
        { label: 'Revenue', align: 'right', num: true, render: r => fmtCurrencyINR(r.revenue) },
        { label: 'Outstanding', align: 'right', num: true, render: r => fmtCurrencyINR(r.outstanding) },
        { label: 'Orders', align: 'right', num: true, key: 'orders' },
        { label: 'Status', render: r => chip(r.status === 'Active' ? 'success' : 'neutral', r.status) },
      ],
      rows: db.customers,
    })}</div></div>`;
  setTimeout(() => {
    document.getElementById('btn-new-cust')?.addEventListener('click', () => {
      formModal({
        title: 'New Customer',
        fields: [
          { name: 'name', label: 'Company name', type: 'text', required: true },
          { name: 'contact', label: 'Primary contact', type: 'text', required: true },
          { name: 'phone', label: 'Phone', type: 'text', required: true },
          { name: 'email', label: 'Email', type: 'email', required: true },
          { name: 'gst', label: 'GSTIN', type: 'text' },
          { name: 'creditLimit', label: 'Credit limit (₹)', type: 'number', required: true },
        ],
        submitLabel: 'Create',
        onSubmit: (data) => {
          const c = createCustomer(data);
          logContract({ method: 'POST', path: '/api/customers', body: data, response: c, role: session.role });
          toast('Customer created', c.name, 'success');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      });
    });
  }, 0);
  return html;
}

/* QUOTATIONS */
function renderQuotations() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Quotations</div>
        <div class="page-subtitle">Opportunity → Quote → SO</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-q" data-perm="create.quotation">${icon('plus', 16)} New Quote</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'Quote #', key: 'id', mono: true },
        { label: 'Customer', key: 'customer' },
        { label: 'Value', align: 'right', num: true, render: r => fmtCurrencyINR(r.value) },
        { label: 'Expiry', render: r => fmtDate(r.expiry) },
        { label: 'Status', render: r => chip(r.status === 'Accepted' ? 'success' : r.status === 'Pending Approval' ? 'warning' : 'info', r.status) },
        { label: 'Actions', render: r => r.status === 'Sent' || r.status === 'Draft'
            ? `<button class="btn btn-primary btn-sm" data-convert="${r.id}" data-perm="create.sales_order">Convert to SO</button>` : '' },
      ],
      rows: db.quotations,
    })}</div></div>`;
  setTimeout(() => {
    document.getElementById('btn-new-q')?.addEventListener('click', () => {
      formModal({
        title: 'New Quotation',
        fields: [
          { name: 'customerId', label: 'Customer', type: 'select', required: true,
            options: db.customers.map(c => ({ value: c.id, label: c.name })) },
          { name: 'value', label: 'Value (₹)', type: 'number', required: true },
          { name: 'expiry', label: 'Valid until', type: 'date', required: true },
        ],
        submitLabel: 'Create',
        onSubmit: (data) => {
          const q = createQuotation(data);
          logContract({ method: 'POST', path: '/api/quotations', body: data, response: q, role: session.role });
          toast('Quotation created', q.id, 'success');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      });
    });
    document.querySelectorAll('[data-convert]').forEach(b => {
      b.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: 'Convert to Sales Order?', message: 'A new SO will be created.' });
        if (!ok) return;
        const so = convertQuotationToSO(b.dataset.convert);
        logContract({ method: 'POST', path: '/api/sales-orders', body: { fromQuote: b.dataset.convert }, response: so, role: session.role });
        toast('SO created', so.id, 'success');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    });
  }, 0);
  return html;
}

/* SALES ORDERS */
function renderOrders() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Sales Orders</div>
        <div class="page-subtitle">Confirmed · delivery · invoiced</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-new-so" data-perm="create.sales_order">${icon('plus', 16)} New SO</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'SO #', key: 'id', mono: true },
        { label: 'Customer', key: 'customer' },
        { label: 'Value', align: 'right', num: true, render: r => fmtCurrencyINR(r.value) },
        { label: 'Date', render: r => fmtDate(r.date) },
        { label: 'Delivery', render: r => fmtDate(r.delivery) },
        { label: 'Status', render: r => chip(r.status === 'Delivered' || r.status === 'Invoiced' ? 'success' : 'info', r.status) },
      ],
      rows: db.salesOrders,
    })}</div></div>`;
  setTimeout(() => {
    document.getElementById('btn-new-so')?.addEventListener('click', () => {
      formModal({
        title: 'New Sales Order',
        fields: [
          { name: 'customerId', label: 'Customer', type: 'select', required: true,
            options: db.customers.map(c => ({ value: c.id, label: c.name })) },
          { name: 'value', label: 'Value (₹)', type: 'number', required: true },
          { name: 'delivery', label: 'Delivery date', type: 'date', required: true },
          { name: 'items', label: 'Line items', type: 'number', required: true, value: '1' },
        ],
        submitLabel: 'Create',
        onSubmit: (data) => {
          const so = createSalesOrder(data);
          logContract({ method: 'POST', path: '/api/sales-orders', body: data, response: so, role: session.role });
          toast('Sales Order created', so.id, 'success');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      });
    });
  }, 0);
  return html;
}