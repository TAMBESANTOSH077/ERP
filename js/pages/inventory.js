import { dataTable, chip, icon, toast, formModal, confirmDialog } from '../components.js';
import { db, adjustStock, transferStock, session } from '../state.js';
import { logContract } from '../api-contract.js';
import { fmtCurrencyINR, fmtNumber, fmtDate } from '../format.js';

export function register(route) {
  route('inventory/items',      renderItems);
  route('inventory/barcode',    renderBarcode);
  route('inventory/warehouses', renderWarehouses);
}

function renderItems() {
  const html = `
    <div class="page-header">
      <div>
        <div class="page-title">Items & Stock</div>
        <div class="page-subtitle">On-hand · safety stock · valuation</div>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-adjust" data-perm="create.stock_adjust">${icon('plus', 16)} Adjust Stock</button>
      </div>
    </div>
    <div class="card"><div class="card-body">${dataTable({
      columns: [
        { label: 'Code', key: 'code', mono: true },
        { label: 'Name', key: 'name' },
        { label: 'Category', key: 'category' },
        { label: 'On Hand', align: 'right', num: true, render: r => {
            const below = r.stock < r.safety;
            return `<span style="${below ? 'color:var(--critical);font-weight:600' : ''}">${fmtNumber(r.stock)} ${r.uom}</span>`;
        }},
        { label: 'Safety', align: 'right', num: true, render: r => fmtNumber(r.safety) },
        { label: 'Value', align: 'right', num: true, render: r => fmtCurrencyINR(r.value) },
        { label: 'Status', render: r => r.stock < r.safety ? chip('critical', 'Below safety') : chip('success', 'OK') },
        { label: 'Actions', render: r => `
            <button class="btn btn-ghost btn-sm" data-adjust="${r.code}">Adjust</button>
            <button class="btn btn-ghost btn-sm" data-transfer="${r.code}">Transfer</button>
        ` },
      ],
      rows: db.items,
    })}</div></div>`;
  setTimeout(() => {
    document.getElementById('btn-adjust')?.addEventListener('click', () => openAdjustModal());
    document.querySelectorAll('[data-adjust]').forEach(b => b.addEventListener('click', () => openAdjustModal(b.dataset.adjust)));
    document.querySelectorAll('[data-transfer]').forEach(b => b.addEventListener('click', () => openTransferModal(b.dataset.transfer)));
  }, 0);
  return html;
}

function openAdjustModal(preCode) {
  formModal({
    title: 'Adjust Stock',
    fields: [
      { name: 'itemCode', label: 'Item', type: 'select', required: true, value: preCode || '',
        options: db.items.map(i => ({ value: i.code, label: `${i.code} — ${i.name}` })) },
      { name: 'delta', label: 'Adjustment (+/−)', type: 'number', required: true, placeholder: 'e.g. 25 or -12' },
      { name: 'reason', label: 'Reason', type: 'text', required: true, placeholder: 'Cycle count variance' },
    ],
    submitLabel: 'Post Adjustment',
    onSubmit: (data) => {
      const item = adjustStock(data.itemCode, data.delta, data.reason);
      logContract({ method: 'POST', path: '/api/inventory/adjust', body: data, response: { code: item.code, stock: item.stock }, role: session.role });
      toast('Stock adjusted', `${item.name} → ${item.stock} ${item.uom}`, 'success');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  });
}

function openTransferModal(preCode) {
  formModal({
    title: 'Transfer Stock',
    fields: [
      { name: 'itemCode', label: 'Item', type: 'select', required: true, value: preCode || '',
        options: db.items.map(i => ({ value: i.code, label: `${i.code} — ${i.name}` })) },
      { name: 'fromBin', label: 'From bin', type: 'text', required: true, value: 'A-12-B-01' },
      { name: 'toBin', label: 'To bin', type: 'text', required: true, value: 'A-13-B-01' },
      { name: 'qty', label: 'Quantity', type: 'number', required: true },
    ],
    submitLabel: 'Transfer',
    onSubmit: (data) => {
      transferStock(data.itemCode, data.fromBin, data.toBin, data.qty);
      logContract({ method: 'POST', path: '/api/inventory/transfer', body: data, response: { ok: true }, role: session.role });
      toast('Transfer complete', `${data.qty} ${data.itemCode} from ${data.fromBin} → ${data.toBin}`, 'success');
    }
  });
}

function renderBarcode() {
  return `
    <div class="page-header">
      <div>
        <div class="page-title">Barcode / QR</div>
        <div class="page-subtitle">Scan · lookup · pick</div>
      </div>
    </div>
    <div class="grid grid-2">
      <div class="card">
        <div class="card-header"><div class="card-title">Scanner</div></div>
        <div class="card-body">
          <div class="field">
            <label>Enter code manually</label>
            <div style="display:flex;gap:8px">
              <input class="input mono" id="bc-input" placeholder="e.g. IT-100">
              <button class="btn btn-primary" id="bc-lookup">Lookup</button>
            </div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Result</div></div>
        <div class="card-body" id="bc-result">
          <div class="empty"><div class="empty-title">Scan a code to see details</div></div>
        </div>
      </div>
    </div>`;
}

document.addEventListener('route-rendered', (e) => {
  if (e.detail.path !== 'inventory/barcode') return;
  document.getElementById('bc-lookup')?.addEventListener('click', () => {
    const code = document.getElementById('bc-input').value.trim().toUpperCase();
    const item = db.items.find(i => i.code === code);
    if (!item) { toast('Not found', `No item matches ${code}`, 'error'); return; }
    document.getElementById('bc-result').innerHTML = `
      <div style="display:grid;gap:12px">
        <div><div class="text-muted" style="font-size:11px;text-transform:uppercase">Item</div><div style="font-weight:600">${item.code} · ${item.name}</div></div>
        <div><div class="text-muted" style="font-size:11px;text-transform:uppercase">On Hand</div><div style="font-weight:600;font-size:20px">${item.stock} ${item.uom}</div></div>
        <div>${item.stock < item.safety ? chip('critical', 'Below safety') : chip('success', 'In stock')}</div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-primary btn-sm" onclick="alert('Pick recorded')">Pick</button>
          <button class="btn btn-secondary btn-sm" onclick="alert('Adjustment opened')">Adjust</button>
        </div>
      </div>`;
    logContract({ method: 'GET', path: `/api/items/${code}/lookup`, response: item, role: session.role });
  });
});

function renderWarehouses() {
  const bins = [
    { code: 'A-12-B-01', item: 'Steel Plate 5mm', qty: 80, cap: 500, level: 'warning' },
    { code: 'A-12-B-02', item: 'Aluminium Sheet', qty: 420, cap: 500, level: 'success' },
    { code: 'A-12-B-03', item: 'Bearing SKF-6205', qty: 45, cap: 200, level: 'critical' },
    { code: 'A-13-B-01', item: 'Motor 5HP', qty: 12, cap: 50, level: 'warning' },
  ];
  return `
    <div class="page-header"><div><div class="page-title">Warehouses / Bins</div><div class="page-subtitle">Company → Warehouse → Zone → Rack → Shelf → Bin</div></div></div>
    <div class="grid grid-4">
      ${bins.map(b => `
        <div class="kpi">
          <div class="kpi-header"><span class="kpi-label">${b.code}</span>${chip(b.level, b.level === 'success' ? 'Healthy' : b.level === 'warning' ? 'Low' : 'Critical')}</div>
          <div style="font-size:13px;font-weight:600;margin:4px 0">${b.item}</div>
          <div class="progress"><div class="progress-bar ${b.level}" style="width:${(b.qty/b.cap)*100}%"></div></div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px">${b.qty} / ${b.cap}</div>
        </div>`).join('')}
    </div>`;
}





