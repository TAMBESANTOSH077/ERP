/* ============================================================
   REPORTS — report center + one generic report engine.
   Each report: date range + group-by → KPIs, chart, table,
   CSV export and print.
   ============================================================ */
import { icon, esc, pageHeader, smartTable, kpiCard, emptyState, demoNotice } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db } from '../../state.js';
import { fmtCurrencyINR, fmtNumber, fmtDate, isoDate } from '../../format.js';
import { barChart, lineChart, cssVar } from '../../charts.js';
import { setCrumb } from '../../shell.js';
import * as crm from '../../services/crm.js';
import * as S from '../../services/sales.js';
import { stockStatus } from './inventory.js';

export function register(route) { route('reports', renderReports); }

const DAY = 864e5;
const PRESETS = [['30', 'Last 30 days'], ['90', 'Last 90 days'], ['180', 'Last 6 months'], ['365', 'Last 12 months'], ['fy', 'This financial year'], ['all', 'All time'], ['custom', 'Custom range…']];
let range = { preset: '365', from: '', to: '' };
const groupState = {};
function rangeBounds() {
  const now = new Date(); const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (range.preset === 'all') return [new Date(2000, 0, 1), end];
  if (range.preset === 'custom') return [range.from ? new Date(range.from) : new Date(2000, 0, 1), range.to ? new Date(new Date(range.to).getTime() + DAY) : end];
  if (range.preset === 'fy') { const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; return [new Date(y, 3, 1), end]; }
  return [new Date(end.getTime() - Number(range.preset) * DAY), end];
}
const inRange = d => { const [a, b] = rangeBounds(); const t = new Date(d); return t >= a && t < b; };
const monthLabel = k => { const [y, m] = k.split('-'); return new Date(+y, +m - 1, 1).toLocaleString('en-IN', { month: 'short', year: '2-digit' }); };
function groupSum(rows, keyFn, valFn) { const m = new Map(); rows.forEach(r => { const k = keyFn(r) || '—'; m.set(k, (m.get(k) || 0) + valFn(r)); }); return m; }

/* ---------------- Report definitions ---------------- */
const REPORTS = {
  sales: {
    title: 'Sales report', icon: 'tag', area: 'Sales', desc: 'Invoiced sales by month, customer, product or salesperson.',
    groups: ['Month', 'Customer', 'Product', 'Salesperson'],
    build(g) {
      const inv = db.customerInvoices.filter(i => i.status !== 'Cancelled' && inRange(i.date));
      const total = inv.reduce((s, i) => s + i.amount, 0), paid = inv.reduce((s, i) => s + (i.paid || 0), 0);
      let rows;
      if (g === 'Product') {
        const m = new Map();
        inv.forEach(i => S.linesOf(i).forEach(l => { const k = l.desc; const o = m.get(k) || { key: k, qty: 0, amount: 0, docs: new Set() }; o.qty += Number(l.qty); o.amount += S.lineNet(l) * (1 + (l.tax || 0) / 100); o.docs.add(i.id); m.set(k, o); }));
        rows = [...m.values()].map(o => ({ key: o.key, count: o.docs.size, qty: o.qty, amount: Math.round(o.amount) }));
      } else {
        const kf = g === 'Month' ? i => i.date.slice(0, 7) : g === 'Customer' ? i => i.customer : i => i.owner || db.customers.find(c => c.id === i.customerId)?.owner || 'Unassigned';
        const m = new Map();
        inv.forEach(i => { const k = kf(i); const o = m.get(k) || { key: k, count: 0, amount: 0, paid: 0 }; o.count++; o.amount += i.amount; o.paid += i.paid || 0; m.set(k, o); });
        rows = [...m.values()].map(o => ({ ...o, balance: o.amount - o.paid }));
      }
      if (g === 'Month') rows.sort((a, b) => a.key.localeCompare(b.key)); else rows.sort((a, b) => b.amount - a.amount);
      return {
        kpis: [['Invoiced', fmtCurrencyINR(total)], ['Invoices', fmtNumber(inv.length)], ['Collected', fmtCurrencyINR(paid)], ['Average invoice', fmtCurrencyINR(inv.length ? total / inv.length : 0)]],
        chart: { kind: g === 'Month' ? 'bar' : 'hbar', labels: rows.slice(0, 12).map(r => g === 'Month' ? monthLabel(r.key) : r.key), datasets: [{ label: 'Invoiced', data: rows.slice(0, 12).map(r => r.amount) }], format: 'inr' },
        columns: [{ label: g, key: 'key', render: r => g === 'Month' ? monthLabel(r.key) : esc(r.key), csv: r => r.key }, { label: g === 'Product' ? 'Invoices' : 'Invoices', key: 'count', align: 'right' }, ...(g === 'Product' ? [{ label: 'Quantity', key: 'qty', align: 'right', render: r => fmtNumber(r.qty) }] : [{ label: 'Collected', key: 'paid', align: 'right', render: r => fmtCurrencyINR(r.paid, false) }, { label: 'Balance', key: 'balance', align: 'right', render: r => fmtCurrencyINR(r.balance, false) }]), { label: 'Invoiced', key: 'amount', align: 'right', render: r => fmtCurrencyINR(r.amount, false) }],
        rows, total: rows => ({ label: 'Total', value: fmtCurrencyINR(rows.reduce((s, r) => s + r.amount, 0), false) }),
      };
    },
  },
  'lead-conversion': {
    title: 'Lead conversion report', icon: 'target', area: 'CRM', desc: 'Leads, qualification, wins and win rate by source, salesperson, campaign or month.',
    groups: ['Source', 'Salesperson', 'Campaign', 'Month created'],
    build(g) {
      const L = db.leads.filter(l => inRange(l.created));
      const kf = g === 'Source' ? l => l.source : g === 'Salesperson' ? l => l.owner : g === 'Campaign' ? l => db.campaigns.find(c => c.id === l.campaignId)?.name || 'No campaign' : l => l.created.slice(0, 7);
      const rows = crm.groupStats(L, kf).map(r => ({ ...r }));
      if (g === 'Month created') rows.sort((a, b) => a.key.localeCompare(b.key)); else rows.sort((a, b) => b.leads - a.leads);
      const f = crm.funnel(L);
      return {
        kpis: [['Leads', fmtNumber(f.total)], ['Qualified', `${crm.rate(f.qualified, f.total)}%`], ['Converted to customer', `${crm.rate(f.won, f.total)}%`], ['Win rate (won ÷ closed)', `${crm.rate(f.won, f.won + f.lost)}%`]],
        chart: { kind: g === 'Month created' ? 'bar' : 'hbar', labels: rows.map(r => g === 'Month created' ? monthLabel(r.key) : r.key), datasets: [{ label: 'Leads', data: rows.map(r => r.leads), color: cssVar('--chart-2') }, { label: 'Won', data: rows.map(r => r.won), color: cssVar('--chart-1') }], format: 'num' },
        columns: [{ label: g, key: 'key', render: r => g === 'Month created' ? monthLabel(r.key) : esc(r.key), csv: r => r.key }, { label: 'Leads', key: 'leads', align: 'right' }, { label: 'Qualified', key: 'qualified', align: 'right' }, { label: 'Open', key: 'open', align: 'right' }, { label: 'Won', key: 'won', align: 'right' }, { label: 'Lost', key: 'lost', align: 'right' }, { label: 'Conversion', key: 'conversion', align: 'right', render: r => `${r.conversion}%` }, { label: 'Win rate', key: 'winRate', align: 'right', render: r => `${r.winRate}%` }, { label: 'Won value', key: 'wonValue', align: 'right', render: r => fmtCurrencyINR(r.wonValue, false) }],
        rows, total: rows => ({ label: 'Total leads', value: fmtNumber(rows.reduce((s, r) => s + r.leads, 0)) }),
      };
    },
  },
  revenue: {
    title: 'Revenue & profit report', icon: 'trending-up', area: 'Finance', desc: 'Monthly revenue, expenses, net profit and margin.',
    groups: ['Month'],
    build() {
      const rows = db.financeMonthly.filter(m => inRange(`${m.key}-15`)).map(m => ({ key: m.key, revenue: m.revenue, expenses: m.expenses, profit: m.revenue - m.expenses, margin: Math.round(((m.revenue - m.expenses) / m.revenue) * 1000) / 10, target: m.target, vsTarget: Math.round((m.revenue / m.target) * 1000) / 10 }));
      const r = rows.reduce((s, x) => s + x.revenue, 0), e = rows.reduce((s, x) => s + x.expenses, 0);
      return {
        kpis: [['Revenue', fmtCurrencyINR(r)], ['Expenses', fmtCurrencyINR(e)], ['Net profit', fmtCurrencyINR(r - e)], ['Net margin', `${r ? Math.round(((r - e) / r) * 1000) / 10 : 0}%`]],
        chart: { kind: 'line', labels: rows.map(x => monthLabel(x.key)), datasets: [{ label: 'Revenue', data: rows.map(x => x.revenue), color: cssVar('--chart-1') }, { label: 'Expenses', data: rows.map(x => x.expenses), color: cssVar('--chart-2') }], format: 'inr' },
        columns: [{ label: 'Month', key: 'key', render: x => monthLabel(x.key), csv: x => x.key }, { label: 'Revenue', key: 'revenue', align: 'right', render: x => fmtCurrencyINR(x.revenue, false) }, { label: 'Expenses', key: 'expenses', align: 'right', render: x => fmtCurrencyINR(x.expenses, false) }, { label: 'Net profit', key: 'profit', align: 'right', render: x => fmtCurrencyINR(x.profit, false) }, { label: 'Margin', key: 'margin', align: 'right', render: x => `${x.margin}%` }, { label: 'vs target', key: 'vsTarget', align: 'right', render: x => `<span class="${x.vsTarget >= 100 ? 'text-success' : ''}">${x.vsTarget}%</span>` }],
        rows, total: rows => ({ label: 'Net profit', value: fmtCurrencyINR(rows.reduce((s, x) => s + x.profit, 0), false) }),
        note: 'Monthly totals are demo figures, not computed from a general ledger.',
      };
    },
  },
  customers: {
    title: 'Customer report', icon: 'building', area: 'Sales', desc: 'Sales, balances and overdue amounts per customer.',
    groups: ['Customer', 'City', 'Industry', 'Account owner'],
    build(g) {
      const kf = g === 'Customer' ? c => c.name : g === 'City' ? c => c.city : g === 'Industry' ? c => c.industry : c => c.owner;
      const m = new Map();
      db.customers.forEach(c => {
        const inv = db.customerInvoices.filter(i => i.customerId === c.id && i.status !== 'Cancelled');
        const inR = inv.filter(i => inRange(i.date));
        const k = kf(c) || '—'; const o = m.get(k) || { key: k, customers: 0, invoiced: 0, balance: 0, overdue: 0, invoices: 0 };
        o.customers++; o.invoiced += inR.reduce((s, i) => s + i.amount, 0); o.invoices += inR.length; o.balance += inv.reduce((s, i) => s + S.balanceOf(i), 0); o.overdue += inv.filter(i => i.status === 'Overdue').reduce((s, i) => s + S.balanceOf(i), 0);
        m.set(k, o);
      });
      const rows = [...m.values()].sort((a, b) => b.invoiced - a.invoiced);
      return {
        kpis: [['Customers', fmtNumber(db.customers.length)], ['Invoiced in period', fmtCurrencyINR(rows.reduce((s, r) => s + r.invoiced, 0))], ['Balance due', fmtCurrencyINR(rows.reduce((s, r) => s + r.balance, 0))], ['Overdue', fmtCurrencyINR(rows.reduce((s, r) => s + r.overdue, 0))]],
        chart: { kind: 'hbar', labels: rows.slice(0, 10).map(r => r.key), datasets: [{ label: 'Invoiced', data: rows.slice(0, 10).map(r => r.invoiced), color: cssVar('--chart-1') }, { label: 'Balance due', data: rows.slice(0, 10).map(r => r.balance), color: cssVar('--chart-3') }], format: 'inr' },
        columns: [{ label: g, key: 'key' }, ...(g !== 'Customer' ? [{ label: 'Customers', key: 'customers', align: 'right' }] : []), { label: 'Invoices', key: 'invoices', align: 'right' }, { label: 'Invoiced', key: 'invoiced', align: 'right', render: r => fmtCurrencyINR(r.invoiced, false) }, { label: 'Balance due', key: 'balance', align: 'right', render: r => fmtCurrencyINR(r.balance, false) }, { label: 'Overdue', key: 'overdue', align: 'right', render: r => r.overdue ? `<span class="text-critical">${fmtCurrencyINR(r.overdue, false)}</span>` : '—' }],
        rows, total: rows => ({ label: 'Balance due', value: fmtCurrencyINR(rows.reduce((s, r) => s + r.balance, 0), false) }),
        note: 'Balances are current (not limited to the date range); invoiced amounts use the selected range.',
      };
    },
  },
  inventory: {
    title: 'Inventory report', icon: 'package', area: 'Inventory', desc: 'Stock value and status by category or warehouse, with movements in the period.',
    groups: ['Category', 'Warehouse', 'Item'],
    build(g) {
      const items = db.items.filter(i => i.stock != null);
      const mv = db.stockMovements.filter(m => inRange(m.date));
      let rows;
      if (g === 'Warehouse') rows = db.warehouses.map(w => ({ key: w.name, items: items.filter(i => (i.stockByWh?.[w.id] || 0) > 0).length, qty: items.reduce((s, i) => s + (i.stockByWh?.[w.id] || 0), 0), value: items.reduce((s, i) => s + (i.stockByWh?.[w.id] || 0) * i.rate, 0), low: items.filter(i => (i.stockByWh?.[w.id] || 0) > 0 && stockStatus(i) !== 'In stock').length, moves: mv.filter(m => m.from === w.id || m.to === w.id).length }));
      else if (g === 'Item') rows = items.map(i => ({ key: i.name, items: 1, qty: i.stock, value: i.stock * i.rate, low: stockStatus(i) !== 'In stock' ? 1 : 0, moves: mv.filter(m => m.itemCode === i.code).length, status: stockStatus(i) }));
      else rows = db.categories.map(c => { const its = items.filter(i => i.category === c.name); return { key: c.name, items: its.length, qty: its.reduce((s, i) => s + i.stock, 0), value: its.reduce((s, i) => s + i.stock * i.rate, 0), low: its.filter(i => stockStatus(i) !== 'In stock').length, moves: mv.filter(m => its.some(i => i.code === m.itemCode)).length }; }).filter(r => r.items);
      rows.sort((a, b) => b.value - a.value);
      return {
        kpis: [['Stock value', fmtCurrencyINR(items.reduce((s, i) => s + i.stock * i.rate, 0))], ['Stocked items', fmtNumber(items.length)], ['Low or out of stock', fmtNumber(items.filter(i => stockStatus(i) !== 'In stock').length)], ['Movements in period', fmtNumber(mv.length)]],
        chart: { kind: 'hbar', labels: rows.slice(0, 12).map(r => r.key), datasets: [{ label: 'Stock value', data: rows.slice(0, 12).map(r => Math.round(r.value)) }], format: 'inr' },
        columns: [{ label: g, key: 'key' }, ...(g === 'Item' ? [{ label: 'Status', key: 'status' }] : [{ label: 'Items', key: 'items', align: 'right' }]), { label: 'Quantity', key: 'qty', align: 'right', render: r => fmtNumber(r.qty) }, { label: 'Value', key: 'value', align: 'right', render: r => fmtCurrencyINR(r.value, false) }, { label: 'Low / out', key: 'low', align: 'right', render: r => r.low ? `<span class="text-warning">${r.low}</span>` : '0' }, { label: 'Movements', key: 'moves', align: 'right' }],
        rows, total: rows => ({ label: 'Total value', value: fmtCurrencyINR(rows.reduce((s, r) => s + r.value, 0), false) }),
        note: 'Stock quantities and values are as of today; movements use the selected range.',
      };
    },
  },
  expenses: {
    title: 'Expense report', icon: 'receipt', area: 'Finance', desc: 'Spending by category, month, payee or employee.',
    groups: ['Category', 'Month', 'Submitted by', 'Payee'],
    build(g) {
      const ex = db.expenses.filter(e => e.status !== 'Rejected' && inRange(e.date));
      const kf = g === 'Category' ? e => e.category : g === 'Month' ? e => e.date.slice(0, 7) : g === 'Submitted by' ? e => e.submittedBy : e => e.payee;
      const m = new Map();
      ex.forEach(e => { const k = kf(e); const o = m.get(k) || { key: k, count: 0, amount: 0, gst: 0, pending: 0 }; o.count++; o.amount += e.amount; o.gst += e.gst || 0; if (e.status === 'Pending') o.pending += e.amount; m.set(k, o); });
      const rows = [...m.values()]; if (g === 'Month') rows.sort((a, b) => a.key.localeCompare(b.key)); else rows.sort((a, b) => b.amount - a.amount);
      const tot = ex.reduce((s, e) => s + e.amount, 0);
      return {
        kpis: [['Total spend', fmtCurrencyINR(tot)], ['Expenses', fmtNumber(ex.length)], ['GST input', fmtCurrencyINR(ex.reduce((s, e) => s + (e.gst || 0), 0))], ['Pending approval', fmtCurrencyINR(ex.filter(e => e.status === 'Pending').reduce((s, e) => s + e.amount, 0))]],
        chart: { kind: g === 'Month' ? 'bar' : 'hbar', labels: rows.slice(0, 12).map(r => g === 'Month' ? monthLabel(r.key) : r.key), datasets: [{ label: 'Spend', data: rows.slice(0, 12).map(r => r.amount), color: cssVar('--chart-2') }], format: 'inr' },
        columns: [{ label: g, key: 'key', render: r => g === 'Month' ? monthLabel(r.key) : esc(r.key), csv: r => r.key }, { label: 'Expenses', key: 'count', align: 'right' }, { label: 'GST', key: 'gst', align: 'right', render: r => fmtCurrencyINR(r.gst, false) }, { label: 'Pending', key: 'pending', align: 'right', render: r => r.pending ? fmtCurrencyINR(r.pending, false) : '—' }, { label: 'Amount', key: 'amount', align: 'right', render: r => fmtCurrencyINR(r.amount, false) }, { label: 'Share', key: 'share', align: 'right', sort: r => r.amount, csv: r => tot ? (r.amount / tot * 100).toFixed(1) : 0, render: r => `${tot ? (r.amount / tot * 100).toFixed(1) : 0}%` }],
        rows, total: rows => ({ label: 'Total', value: fmtCurrencyINR(rows.reduce((s, r) => s + r.amount, 0), false) }),
      };
    },
  },
  employees: {
    title: 'Employee report', icon: 'users', area: 'HR', desc: 'Headcount, attendance today, leave taken and payroll cost by department.',
    groups: ['Department', 'Location', 'Employment type'],
    build(g) {
      const pay = (window.__db?.settings?.system?.permissionMode || 'simple') !== 'roles' || ['CEO', 'CFO', 'HR Manager'].includes(window.__session?.role);
      const kf = g === 'Department' ? e => e.dept : g === 'Location' ? e => e.location : e => e.type || 'Full-time';
      const m = new Map();
      db.employees.filter(e => e.status !== 'Exited').forEach(e => {
        const k = kf(e) || '—'; const o = m.get(k) || { key: k, head: 0, present: 0, leaveDays: 0, ctc: 0, joiners: 0 };
        o.head++; const a = db.attendance.find(x => x.empId === e.id); if (a && ['Present', 'Late', 'Half Day'].includes(a.status)) o.present++;
        o.leaveDays += db.leaveRequests.filter(l => l.empId === e.id && l.status === 'Approved' && inRange(l.from)).reduce((s, l) => s + l.days, 0);
        o.ctc += e.ctc || 0; if (inRange(e.joined)) o.joiners++;
        m.set(k, o);
      });
      const rows = [...m.values()].sort((a, b) => b.head - a.head);
      return {
        kpis: [['Headcount', fmtNumber(rows.reduce((s, r) => s + r.head, 0))], ['In today', fmtNumber(rows.reduce((s, r) => s + r.present, 0))], ['Joined in period', fmtNumber(rows.reduce((s, r) => s + r.joiners, 0))], ['Annual payroll cost', pay ? fmtCurrencyINR(rows.reduce((s, r) => s + r.ctc, 0)) : 'Restricted']],
        chart: { kind: 'hbar', labels: rows.map(r => r.key), datasets: [{ label: 'Headcount', data: rows.map(r => r.head) }], format: 'num' },
        columns: [{ label: g, key: 'key' }, { label: 'Headcount', key: 'head', align: 'right' }, { label: 'In today', key: 'present', align: 'right' }, { label: 'Joined in period', key: 'joiners', align: 'right' }, { label: 'Leave days taken', key: 'leaveDays', align: 'right' }, ...(pay ? [{ label: 'Annual CTC', key: 'ctc', align: 'right', render: r => fmtCurrencyINR(r.ctc, false) }] : [])],
        rows, total: rows => ({ label: 'Headcount', value: fmtNumber(rows.reduce((s, r) => s + r.head, 0)) }),
      };
    },
  },
};

function renderReports(path, id) {
  if (id && REPORTS[id]) return renderReport(id);
  const areas = [...new Set(Object.values(REPORTS).map(r => r.area))];
  return `
    ${pageHeader({ title: 'Reports', subtitle: 'Every report supports date ranges, grouping, CSV export and printing.' })}
    ${areas.map(a => `<h2 class="section-title">${a}</h2><div class="grid grid-3">${Object.entries(REPORTS).filter(([, r]) => r.area === a).map(([k, r]) => `
      <button class="report-tile" onclick="location.hash='#/reports/${k}'"><span class="icon-tile brand">${icon(r.icon, 16)}</span><div><div class="t">${r.title}</div><div class="d">${r.desc}</div></div></button>`).join('')}</div>`).join('')}
    <h2 class="section-title">Other analytical screens</h2>
    <div class="grid grid-3">
      ${[['crm/insights', 'Conversion insights', 'Best sources, reps and stage drop-off', 'bar-chart'], ['finance/ar', 'Receivables ageing', 'Overdue invoices by age bucket', 'clock'], ['inventory/valuation', 'Inventory valuation (ABC)', 'Which items hold most of the stock value', 'layers'], ['finance/cash-flow-chart', 'Cash flow forecast', '90-day inflow and outflow bridge', 'activity'], ['supply-chain/forecast', 'Demand forecast', 'Forecast vs actual sales volume', 'trending-up'], ['manufacturing/oee', 'OEE monitor', 'Availability, performance and quality', 'gauge']].map(([p, t, d, ic]) => `<button class="report-tile" onclick="location.hash='#/${p}'"><span class="icon-tile">${icon(ic, 16)}</span><div><div class="t">${t}</div><div class="d">${d}</div></div></button>`).join('')}
    </div>
    <div class="notice demo mt-6">${icon('info', 16)}<div>Scheduled email delivery of reports and PDF export from the server need the backend. Today you can export CSV or use Print → Save as PDF.</div></div>`;
}

function renderReport(id) {
  const R = REPORTS[id];
  setCrumb(R.title);
  const g = groupState[id] || R.groups[0];
  const out = R.build(g);
  const [a, b] = rangeBounds();
  onMount(root => {
    root.querySelector('#rPreset').onchange = e => { range.preset = e.target.value; if (range.preset === 'custom' && !range.from) { range.from = isoDate(new Date(Date.now() - 90 * DAY)); range.to = isoDate(); } refresh(); };
    root.querySelector('#rFrom')?.addEventListener('change', e => { range.from = e.target.value; refresh(); });
    root.querySelector('#rTo')?.addEventListener('change', e => { range.to = e.target.value; refresh(); });
    root.querySelector('#rGroup')?.addEventListener('change', e => { groupState[id] = e.target.value; refresh(); });
    root.querySelector('#rPrint').onclick = () => window.print();
    if (out.rows.length) {
      const c = out.chart;
      if (c.kind === 'line') lineChart('rChart', { labels: c.labels, datasets: c.datasets, format: c.format });
      else barChart('rChart', { labels: c.labels, datasets: c.datasets, horizontal: c.kind === 'hbar', format: c.format, legend: c.datasets.length > 1 });
    }
    smartTable('#rTable', {
      rows: () => out.rows, rowKey: 'key', columns: out.columns, exportName: `${id}-report-by-${g.toLowerCase().replace(/ /g, '-')}`, pageSize: 25,
      search: { placeholder: `Search ${g.toLowerCase()}…`, keys: ['key'] },
      footer: out.total ? rows => { const t = out.total(rows); return `<tr><td colspan="${out.columns.length - 1}">${t.label}</td><td class="text-right num">${t.value}</td></tr>`; } : null,
      empty: { title: 'No data in this range', desc: 'Choose a longer date range.' },
    });
  });
  const hbarH = out.chart.kind === 'hbar' ? Math.max(220, Math.min(12, out.chart.labels.length) * (out.chart.datasets.length > 1 ? 44 : 32)) : 300;
  return `
    ${pageHeader({ back: { path: 'reports', label: 'Reports' }, title: R.title, subtitle: `${R.desc} · ${fmtDate(a)} – ${fmtDate(new Date(b.getTime() - DAY))}`, actions: `<button class="btn btn-secondary" id="rPrint">${icon('printer', 15)} Print / PDF</button>` })}
    <div class="table-toolbar no-print">
      <select class="select" id="rPreset" style="width:auto" aria-label="Date range" data-native>${PRESETS.map(([v, l]) => `<option value="${v}" ${range.preset === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${range.preset === 'custom' ? `<input class="input" type="date" id="rFrom" value="${range.from}" style="width:auto" aria-label="From"><span class="text-muted">to</span><input class="input" type="date" id="rTo" value="${range.to}" style="width:auto" aria-label="To">` : ''}
      ${R.groups.length > 1 ? `<span class="text-sm text-muted" style="margin-left:8px">Group by</span><select class="select" id="rGroup" style="width:auto" aria-label="Group by" data-native>${R.groups.map(x => `<option ${x === g ? 'selected' : ''}>${x}</option>`).join('')}</select>` : ''}
    </div>
    ${out.note ? demoNotice(out.note) : ''}
    <div class="grid grid-4 mb-4">${out.kpis.map(([l, v]) => `<div class="kpi"><div class="kpi-label">${l}</div><div class="kpi-value" style="font-size:22px">${v}</div></div>`).join('')}</div>
    <div class="card mb-4"><div class="card-header"><div class="card-title">${out.chart.datasets.map(d => d.label).join(' vs ')} by ${g.toLowerCase()}</div>${out.chart.labels.length > 12 || out.rows.length > 12 ? '<span class="text-xs text-muted">Chart shows the top 12 — the table has every row</span>' : ''}</div>
      <div class="card-body">${out.rows.length ? `<div class="chart-box" style="height:${hbarH}px"><canvas id="rChart" role="img" aria-label="${esc(R.title)} chart"></canvas></div>` : emptyState({ title: 'No data in this range', desc: 'Choose a longer date range.' })}</div></div>
    <div id="rTable"></div>`;
}
