import { dataTable, chip, icon, toast } from '../components.js';
import { db } from '../state.js';
import { fmtCurrencyINR, fmtDate } from '../format.js';
import { navigate } from '../router.js';

export function register(route) {
  route('views/customer-360', renderCustomer360);
  route('views/vendor-360',   renderVendor360);
}

/* ============ CUSTOMER 360 ============ */
function renderCustomer360() {
  const html = `
    <div class="page-header">
      <div><div class="page-title">Customer 360°</div><div class="page-subtitle">Full profile across all modules</div></div>
    </div>
    <div class="table-toolbar">
      <select class="select" id="custPick" style="max-width:340px">
        ${db.customers.map(c => `<option value="${c.id}">${c.name} (${c.id})</option>`).join('')}
      </select>
    </div>
    <div id="custContent"></div>`;
  setTimeout(() => {
    const sel = document.getElementById('custPick');
    const render = (id) => {
      const c = db.customers.find(x => x.id === id);
      if (!c) return;
      const invs = db.customerInvoices.filter(i => i.customerId === id);
      const sos = db.salesOrders.filter(s => s.customerId === id);
      document.getElementById('custContent').innerHTML = `
        <div class="entity-header">
          <div class="entity-title-row">
            <div class="entity-avatar">${c.name.slice(0,1)}</div>
            <div style="flex:1">
              <div class="entity-name">${c.name}</div>
              <div class="entity-meta">${c.id} · ${c.gst} · ${c.contact}</div>
            </div>
            ${chip(c.status === 'Active' ? 'success' : 'neutral', c.status)}
          </div>
          <div class="entity-stats">
            <div class="entity-stat"><span class="label">Revenue</span><span class="value">${fmtCurrencyINR(c.revenue)}</span></div>
            <div class="entity-stat"><span class="label">Outstanding</span><span class="value">${fmtCurrencyINR(c.outstanding)}</span></div>
            <div class="entity-stat"><span class="label">Orders</span><span class="value">${c.orders}</span></div>
            <div class="entity-stat"><span class="label">Avg Payment</span><span class="value">${c.avgPaymentDays} days</span></div>
            <div class="entity-stat"><span class="label">Credit Limit</span><span class="value">${fmtCurrencyINR(c.creditLimit)}</span></div>
          </div>
        </div>
        <div class="grid grid-2" style="margin-top:20px">
          <div class="card">
            <div class="card-header"><div class="card-title">Sales Orders</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'SO #', key: 'id', mono: true },
                { label: 'Value', align: 'right', num: true, render: r => fmtCurrencyINR(r.value) },
                { label: 'Status', render: r => chip(r.status === 'Delivered' || r.status === 'Invoiced' ? 'success' : 'info', r.status) },
              ],
              rows: sos,
            })}</div>
          </div>
          <div class="card">
            <div class="card-header"><div class="card-title">Invoices</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'Invoice #', key: 'id', mono: true },
                { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
                { label: 'Status', render: r => chip(r.status === 'Paid' ? 'success' : r.status === 'Overdue' ? 'critical' : 'warning', r.status) },
              ],
              rows: invs,
            })}</div>
          </div>
        </div>`;
    };
    render(sel.value);
    sel.addEventListener('change', e => render(e.target.value));
  }, 0);
  return html;
}

/* ============ VENDOR 360 ============ */
function renderVendor360() {
  const html = `
    <div class="page-header">
      <div><div class="page-title">Vendor 360°</div><div class="page-subtitle">Full profile across all modules</div></div>
    </div>
    <div class="table-toolbar">
      <select class="select" id="vendorPick" style="max-width:340px">
        ${db.vendors.map(v => `<option value="${v.id}">${v.name} (${v.id})</option>`).join('')}
      </select>
    </div>
    <div id="vendorContent"></div>`;
  setTimeout(() => {
    const sel = document.getElementById('vendorPick');
    const render = (id) => {
      const v = db.vendors.find(x => x.id === id);
      if (!v) return;
      const pos = db.purchaseOrders.filter(p => p.vendorId === id);
      const invs = db.vendorInvoices.filter(i => i.vendorId === id);
      const perfs = [
        { label: 'On-time', val: 90 - Math.floor((5 - v.rating) * 10) },
        { label: 'Quality', val: Math.round(v.rating * 20) },
        { label: 'Response', val: Math.round(v.rating * 19) },
      ];
      document.getElementById('vendorContent').innerHTML = `
        <div class="entity-header">
          <div class="entity-title-row">
            <div class="entity-avatar" style="background:var(--info-bg);color:var(--info)">${v.name.slice(0,1)}</div>
            <div style="flex:1">
              <div class="entity-name">${v.name}</div>
              <div class="entity-meta">${v.id} · ${v.category} · ${v.contact}</div>
            </div>
            ${chip(v.rating >= 4.5 ? 'success' : v.rating >= 4 ? 'info' : 'warning', v.rating + ' ★')}
          </div>
          <div class="entity-stats">
            <div class="entity-stat"><span class="label">Total Spend</span><span class="value">${fmtCurrencyINR(v.spend)}</span></div>
            <div class="entity-stat"><span class="label">Outstanding</span><span class="value">${fmtCurrencyINR(v.outstanding)}</span></div>
            <div class="entity-stat"><span class="label">Orders</span><span class="value">${Math.floor(v.spend/500000)}</span></div>
            <div class="entity-stat"><span class="label">Avg Delivery</span><span class="value">${v.delivery} days</span></div>
            <div class="entity-stat"><span class="label">Rating</span><span class="value">${v.rating} ★</span></div>
          </div>
        </div>
        <div class="grid grid-2" style="margin-top:20px">
          <div class="card">
            <div class="card-header"><div class="card-title">Purchase Orders</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'PO #', key: 'id', mono: true },
                { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
                { label: 'Status', render: r => chip(r.status === 'Approved' ? 'success' : 'info', r.status) },
              ],
              rows: pos,
            })}</div>
          </div>
          <div class="card">
            <div class="card-header"><div class="card-title">Delivery Performance</div></div>
            <div class="card-body">
              ${perfs.map(p => `
                <div style="margin-bottom:14px">
                  <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><span>${p.label}</span><b>${p.val}%</b></div>
                  <div class="progress"><div class="progress-bar ${p.val >= 85 ? 'success' : p.val >= 65 ? '' : 'warning'}" style="width:${p.val}%"></div></div>
                </div>`).join('')}
            </div>
          </div>
        </div>`;
    };
    render(sel.value);
    sel.addEventListener('change', e => render(e.target.value));
  }, 0);
  return html;
}