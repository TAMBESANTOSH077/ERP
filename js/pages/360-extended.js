import { dataTable, chip, icon, toast } from '../components.js';
import { db } from '../state.js';
import { fmtCurrencyINR, fmtDate, fmtNumber, initials } from '../format.js';

export function register(route) {
  route('views/item-360',     renderItem360);
  route('views/employee-360', renderEmployee360);
  route('views/machine-360',  renderMachine360);
}

/* ============ ITEM 360 ============ */
function renderItem360() {
  const html = `
    <div class="page-header">
      <div><div class="page-title">Item 360°</div><div class="page-subtitle">Stock · movements · POs · BOM usage</div></div>
    </div>
    <div class="table-toolbar">
      <select class="select" id="itemPick" style="max-width:340px">
        ${db.items.map(i => `<option value="${i.code}">${i.code} — ${i.name}</option>`).join('')}
      </select>
    </div>
    <div id="itemContent"></div>`;
  setTimeout(() => {
    const sel = document.getElementById('itemPick');
    const render = (code) => {
      const i = db.items.find(x => x.code === code);
      if (!i) return;
      const pos = db.purchaseOrders.filter(p => p.id.includes('2011') || p.id.includes('2014')).slice(0, 3);
      const grns = db.goodsReceipts.filter(g => g.bin === 'A-12-B-01' || g.bin === 'A-12-B-02').slice(0, 3);
      document.getElementById('itemContent').innerHTML = `
        <div class="entity-header">
          <div class="entity-title-row">
            <div class="entity-avatar">${i.name.slice(0,1)}</div>
            <div style="flex:1">
              <div class="entity-name">${i.name}</div>
              <div class="entity-meta">${i.code} · ${i.category} · UOM: ${i.uom}</div>
            </div>
            ${i.stock < i.safety ? chip('critical', 'Below safety') : chip('success', 'In stock')}
          </div>
          <div class="entity-stats">
            <div class="entity-stat"><span class="label">On Hand</span><span class="value">${fmtNumber(i.stock)} ${i.uom}</span></div>
            <div class="entity-stat"><span class="label">Safety</span><span class="value">${i.safety}</span></div>
            <div class="entity-stat"><span class="label">Reorder</span><span class="value">${i.reorder}</span></div>
            <div class="entity-stat"><span class="label">Lead Time</span><span class="value">${i.leadTime} days</span></div>
            <div class="entity-stat"><span class="label">Value</span><span class="value">${fmtCurrencyINR(i.value)}</span></div>
          </div>
        </div>
        <div class="grid grid-2" style="margin-top:20px">
          <div class="card">
            <div class="card-header"><div class="card-title">Recent Goods Receipts</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'GRN #', key: 'id', mono: true },
                { label: 'Qty', align: 'right', num: true, key: 'qty' },
                { label: 'Bin', key: 'bin', mono: true },
                { label: 'QC', render: r => chip(r.qc === 'Passed' ? 'success' : 'warning', r.qc) },
              ],
              rows: grns,
            })}</div>
          </div>
          <div class="card">
            <div class="card-header"><div class="card-title">Recent POs</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'PO #', key: 'id', mono: true },
                { label: 'Amount', align: 'right', num: true, render: r => fmtCurrencyINR(r.amount) },
                { label: 'Status', render: r => chip(r.status === 'Approved' ? 'success' : 'info', r.status) },
              ],
              rows: pos,
            })}</div>
          </div>
        </div>
        <div class="card" style="margin-top:20px">
          <div class="card-header"><div class="card-title">Used In BOMs</div></div>
          <div class="card-body">${dataTable({
            columns: [
              { label: 'BOM #', key: 'id', mono: true },
              { label: 'Product', key: 'product' },
              { label: 'Level', align: 'right', num: true, key: 'level' },
              { label: 'Status', render: r => chip(r.status === 'Active' ? 'success' : 'warning', r.status) },
            ],
            rows: db.boms.slice(0, 2),
          })}</div>
        </div>`;
    };
    render(sel.value);
    sel.addEventListener('change', e => render(e.target.value));
  }, 0);
  return html;
}

/* ============ EMPLOYEE 360 ============ */
function renderEmployee360() {
  const html = `
    <div class="page-header">
      <div><div class="page-title">Employee 360°</div><div class="page-subtitle">Attendance · leave · payroll · performance</div></div>
    </div>
    <div class="table-toolbar">
      <select class="select" id="empPick" style="max-width:340px">
        ${db.employees.map(e => `<option value="${e.id}">${e.name} (${e.id})</option>`).join('')}
      </select>
    </div>
    <div id="empContent"></div>`;
  setTimeout(() => {
    const sel = document.getElementById('empPick');
    const render = (id) => {
      const e = db.employees.find(x => x.id === id);
      if (!e) return;
      const att = db.attendance.filter(a => a.empId === id);
      const leaves = db.leaveRequests.filter(l => l.empId === id);
      const perf = db.performance.find(p => p.name === e.name);
      document.getElementById('empContent').innerHTML = `
        <div class="entity-header">
          <div class="entity-title-row">
            <div class="avatar" style="width:56px;height:56px;font-size:20px">${initials(e.name)}</div>
            <div style="flex:1">
              <div class="entity-name">${e.name}</div>
              <div class="entity-meta">${e.id} · ${e.designation} · ${e.dept}</div>
            </div>
            ${chip(e.status === 'Active' ? 'success' : 'warning', e.status)}
          </div>
          <div class="entity-stats">
            <div class="entity-stat"><span class="label">Joined</span><span class="value">${fmtDate(e.joined)}</span></div>
            <div class="entity-stat"><span class="label">CTC</span><span class="value">${fmtCurrencyINR(e.ctc)}</span></div>
            <div class="entity-stat"><span class="label">Email</span><span class="value" style="font-size:12px">${e.email}</span></div>
            ${perf && perf.rating ? `<div class="entity-stat"><span class="label">Rating</span><span class="value">${perf.rating} ★</span></div>` : ''}
            <div class="entity-stat"><span class="label">Dept</span><span class="value">${e.dept}</span></div>
          </div>
        </div>
        <div class="grid grid-3" style="margin-top:20px">
          <div class="card">
            <div class="card-header"><div class="card-title">Recent Attendance</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'In', key: 'in', mono: true },
                { label: 'Out', key: 'out', mono: true },
                { label: 'Hrs', align: 'right', num: true, key: 'hrs' },
                { label: 'Status', render: r => chip(r.status === 'Present' ? 'success' : r.status === 'Late' ? 'warning' : 'critical', r.status) },
              ],
              rows: att,
              empty: 'No attendance recorded.',
            })}</div>
          </div>
          <div class="card">
            <div class="card-header"><div class="card-title">Leave History</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'Type', key: 'type' },
                { label: 'Days', align: 'right', num: true, key: 'days' },
                { label: 'Status', render: r => chip(r.status === 'Approved' ? 'success' : r.status === 'Rejected' ? 'critical' : 'warning', r.status) },
              ],
              rows: leaves,
              empty: 'No leave requests.',
            })}</div>
          </div>
          <div class="card">
            <div class="card-header"><div class="card-title">Payroll History</div></div>
            <div class="card-body">
              <div style="font-size:13px;line-height:2">
                <div style="display:flex;justify-content:space-between"><span class="text-muted">Last Gross</span><b>${fmtCurrencyINR(Math.round(e.ctc/12))}</b></div>
                <div style="display:flex;justify-content:space-between"><span class="text-muted">Last Net</span><b>${fmtCurrencyINR(Math.round(e.ctc/12*0.85))}</b></div>
                <div style="display:flex;justify-content:space-between"><span class="text-muted">YTD Paid</span><b>${fmtCurrencyINR(Math.round(e.ctc/12*7))}</b></div>
              </div>
            </div>
          </div>
        </div>`;
    };
    render(sel.value);
    sel.addEventListener('change', e => render(e.target.value));
  }, 0);
  return html;
}

/* ============ MACHINE 360 ============ */
function renderMachine360() {
  const html = `
    <div class="page-header">
      <div><div class="page-title">Machine 360°</div><div class="page-subtitle">Runtime · MTBF · maintenance</div></div>
    </div>
    <div class="table-toolbar">
      <select class="select" id="mchPick" style="max-width:340px">
        ${db.machines.map(m => `<option value="${m.id}">${m.id} — ${m.name}</option>`).join('')}
      </select>
    </div>
    <div id="mchContent"></div>`;
  setTimeout(() => {
    const sel = document.getElementById('mchPick');
    const render = (id) => {
      const m = db.machines.find(x => x.id === id);
      if (!m) return;
      document.getElementById('mchContent').innerHTML = `
        <div class="entity-header">
          <div class="entity-title-row">
            <div class="entity-avatar" style="background:var(--warning-bg);color:var(--warning)">${icon('cpu', 24)}</div>
            <div style="flex:1">
              <div class="entity-name">${m.name}</div>
              <div class="entity-meta">${m.id} · ${m.make} · WC ${m.wc}</div>
            </div>
            ${chip(m.status === 'Running' ? 'success' : 'warning', m.status)}
          </div>
          <div class="entity-stats">
            <div class="entity-stat"><span class="label">Runtime</span><span class="value">${fmtNumber(m.runtime)} hrs</span></div>
            <div class="entity-stat"><span class="label">MTBF</span><span class="value">${m.mtbf} hrs</span></div>
            <div class="entity-stat"><span class="label">Installed</span><span class="value">${fmtDate(m.installed)}</span></div>
            <div class="entity-stat"><span class="label">Last Maint.</span><span class="value">${fmtDate(m.lastMaint)}</span></div>
            <div class="entity-stat"><span class="label">Work Center</span><span class="value">${m.wc}</span></div>
          </div>
        </div>
        <div class="grid grid-2" style="margin-top:20px">
          <div class="card">
            <div class="card-header"><div class="card-title">Downtime Log</div></div>
            <div class="card-body">
              <div style="font-size:13px;line-height:2.2">
                <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding:6px 0"><span>Unplanned maintenance</span><b>5.5 hrs</b></div>
                <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding:6px 0"><span>Setup changeover</span><b>2.5 hrs</b></div>
                <div style="display:flex;justify-content:space-between;padding:6px 0"><span>Material wait</span><b>1.5 hrs</b></div>
              </div>
            </div>
          </div>
          <div class="card">
            <div class="card-header"><div class="card-title">Recent Production Runs</div></div>
            <div class="card-body">${dataTable({
              columns: [
                { label: 'Order', key: 'id', mono: true },
                { label: 'Product', key: 'product' },
                { label: 'Qty', align: 'right', num: true, key: 'qty' },
                { label: 'Status', render: r => chip(r.status === 'Completed' ? 'success' : 'info', r.status) },
              ],
              rows: db.productionOrders,
            })}</div>
          </div>
        </div>`;
    };
    render(sel.value);
    sel.addEventListener('change', e => render(e.target.value));
  }, 0);
  return html;
}