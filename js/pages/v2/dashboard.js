/* ============================================================
   DASHBOARD — business overview (replaces v1 dashboard)
   ============================================================ */
import { icon, esc, kpiCard, pageHeader, hbarList, emptyState, autoChip, avatar } from '../../components.js';
import { onMount, navigate } from '../../router.js';
import { db } from '../../state.js';
import { fmtCurrencyINR, fmtNumber, fmtDateTime, relDay } from '../../format.js';
import { lineChart, barChart, doughnutChart, cssVar } from '../../charts.js';
import * as crm from '../../services/crm.js';

export function register(route) { route('dashboard', render); }

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const pctChange = (a, b) => b ? Math.round(((a - b) / b) * 1000) / 10 : null;

function roleFocus(role) {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const low = db.items.filter(i => i.stock != null && i.stock < (i.safety || 0));
  const present = db.attendance.filter(a => ['Present', 'Late', 'Half Day'].includes(a.status)).length;
  const myFu = db.followUps.filter(f => !f.done && f.owner === window.__session?.name);
  const F = {
    'CEO': [['Open pipeline', fmtCurrencyINR(db.leads.filter(crm.isOpen).reduce((s, l) => s + l.value, 0)), 'crm/pipeline'], ['Overdue invoices', db.customerInvoices.filter(i => i.status === 'Overdue').length, 'finance/ar'], ['Pending approvals', db.purchaseOrders.filter(p => p.status === 'Pending').length + db.expenses.filter(e => e.status === 'Pending').length, 'finance/expenses']],
    'CFO': [['Expense claims to approve', db.expenses.filter(e => e.status === 'Pending').length, 'finance/expenses'], ['Vendor invoices pending', db.vendorInvoices.filter(v => v.status !== 'Approved' && v.status !== 'Paid').length, 'purchasing/vi'], ['GST returns due', db.taxFilings.filter(t => t.status === 'Pending').length, 'finance/tax']],
    'Sales Manager': [['My follow-ups due', myFu.filter(f => new Date(f.due) < new Date(t0.getTime() + 864e5)).length, 'crm/followups'], ['Hot leads', db.leads.filter(l => crm.isOpen(l) && crm.scoreLead(l).band === 'hot').length, 'crm/leads'], ['Quotes awaiting reply', db.quotations.filter(q => q.status === 'Sent').length, 'sales/quotations']],
    'Purchase Manager': [['Requisitions pending', db.purchaseRequisitions.filter(p => p.status === 'Pending').length, 'purchasing/prs'], ['Items below safety stock', low.length, 'inventory/stock'], ['Open POs', db.purchaseOrders.filter(p => !['Received', 'Closed'].includes(p.status)).length, 'purchasing/po']],
    'Purchase Executive': [['Requisitions pending', db.purchaseRequisitions.filter(p => p.status === 'Pending').length, 'purchasing/prs'], ['Open RFQs', db.rfqs.filter(r => r.status === 'Open').length, 'purchasing/rfq'], ['Items below safety stock', low.length, 'inventory/stock']],
    'Warehouse Manager': [['Items below safety stock', low.length, 'inventory/stock'], ['Out of stock', db.items.filter(i => i.stock === 0).length, 'inventory/stock'], ['Cycle-count adjustments', db.cycleCounts.filter(c => c.status !== 'Matched').length, 'inventory/cycle-count']],
    'Production Manager': [['Production orders in progress', db.productionOrders.filter(p => p.status === 'In Progress').length, 'manufacturing/production'], ['QC failures', db.qualityChecks.filter(q => q.result === 'Failed').length, 'manufacturing/qc'], ['Machines in maintenance', db.machines.filter(m => m.status === 'Maintenance').length, 'manufacturing/machines']],
    'HR Manager': [['Present today', `${present}/${db.employees.length}`, 'hrms/attendance'], ['Leave requests pending', db.leaveRequests.filter(l => l.status === 'Pending').length, 'hrms/leave'], ['Open positions', db.recruitment.reduce((s, r) => s + r.openings, 0), 'hrms/recruitment']],
  };
  return F[role] || F.CEO;
}

function render() {
  const s = window.__session || {};
  const fm = db.financeMonthly;
  const last = fm[fm.length - 1], prev = fm[fm.length - 2];
  const rev12 = fm.reduce((a, m) => a + m.revenue, 0), exp12 = fm.reduce((a, m) => a + m.expenses, 0);
  const profit = rev12 - exp12;
  const unpaid = db.customerInvoices.filter(i => i.status !== 'Paid');
  const pending = unpaid.reduce((a, i) => a + i.amount - (i.paid || 0), 0);
  const overdue = unpaid.filter(i => i.status === 'Overdue');
  const opps = db.leads.filter(crm.isOpportunity);
  const open = db.leads.filter(crm.isOpen);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const newLeadsMonth = db.leads.filter(l => new Date(l.created) >= monthStart).length;
  const low = db.items.filter(i => i.stock != null && i.stock < (i.safety || 0));
  const out = db.items.filter(i => i.stock === 0);
  const invValue = db.items.filter(i => i.stock != null).reduce((a, i) => a + i.stock * (i.rate || 0), 0);
  const focus = roleFocus(s.role);

  const stageVals = crm.OPEN_STAGES.map(st => db.leads.filter(l => l.stage === st).reduce((a, l) => a + l.value, 0));
  const srcCounts = crm.LEAD_SOURCES.map(k => [k, db.leads.filter(l => l.source === k).length]).sort((a, b) => b[1] - a[1]);
  const top3 = srcCounts.slice(0, 3); const other = srcCounts.slice(3).reduce((a, x) => a + x[1], 0);

  // recent activity: lead activities + audit log, newest first
  const acts = [];
  db.leads.forEach(l => l.activities.slice(0, 3).forEach(a => acts.push({ date: a.date, icon: crm.ACTIVITY_ICONS[a.type] || 'activity', title: `${a.subject}`, sub: `${l.company || l.name} · ${a.by}`, link: `crm/leads/${l.id}` })));
  db.auditLog.slice(0, 15).forEach(a => acts.push({ date: a.ts, icon: 'edit', title: `${a.action.charAt(0) + a.action.slice(1).toLowerCase()} ${a.entity} ${a.entityId || ''}`, sub: a.user, link: 'admin/audit' }));
  acts.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // upcoming tasks: follow-ups + approvals
  const tasks = [];
  db.followUps.filter(f => !f.done).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5).forEach(f => { const l = crm.leadById(f.leadId); tasks.push({ icon: crm.ACTIVITY_ICONS[f.type] || 'calendar', title: f.title, sub: `${l?.company || ''} · ${f.owner}`, when: relDay(f.due, { past: 'overdue' }), overdue: crm.followUpState(f) === 'overdue', link: `crm/leads/${f.leadId}` }); });
  db.leaveRequests.filter(l => l.status === 'Pending').slice(0, 2).forEach(l => tasks.push({ icon: 'calendar', title: `Approve leave — ${l.emp}`, sub: `${l.type} · ${l.days} days`, when: 'Approval', link: 'hrms/leave' }));
  db.expenses.filter(e => e.status === 'Pending').slice(0, 2).forEach(e => tasks.push({ icon: 'receipt', title: `Approve expense — ${e.payee}`, sub: `${e.category} · ${fmtCurrencyINR(e.amount)}`, when: 'Approval', link: 'finance/expenses' }));

  onMount(root => {
    lineChart('chPerf', { labels: fm.map(m => `${m.month} ${String(m.year).slice(2)}`), datasets: [{ label: 'Revenue', data: fm.map(m => m.revenue), color: cssVar('--chart-1'), fill: true }, { label: 'Expenses', data: fm.map(m => m.expenses), color: cssVar('--chart-2') }], format: 'inr' });
    barChart('chPipe', { labels: crm.OPEN_STAGES, datasets: [{ label: 'Pipeline value', data: stageVals, color: cssVar('--chart-1') }], format: 'inr', legend: false });
    doughnutChart('chSrc', { labels: [...top3.map(x => x[0]), 'Other sources'], data: [...top3.map(x => x[1]), other], format: v => `${v} leads` });
    root.querySelectorAll('.kpi[data-href]').forEach(k => { k.onclick = () => navigate(k.dataset.href); k.onkeydown = e => { if (e.key === 'Enter') navigate(k.dataset.href); }; });
    root.querySelectorAll('[data-go]').forEach(r => r.onclick = () => navigate(r.dataset.go));
  });

  const salesThisMonth = last.revenue, target = last.target;
  const repsWon = crm.groupStats(db.leads.filter(l => l.stage === 'Won' && (Date.now() - new Date(l.closedOn)) < 90 * 864e5), l => l.owner, crm.SALES_REPS).sort((a, b) => b.wonValue - a.wonValue);

  return `
    ${pageHeader({
      title: `${greet()}, ${esc((s.name || 'there').split(' ')[0])}`,
      subtitle: `${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${esc(db.settings?.company?.name || '')}`,
      actions: `<a class="btn btn-secondary" href="#/ai/copilot">${icon('bot', 15)} Ask copilot</a><a class="btn btn-secondary" href="#/reports">${icon('bar-chart', 15)} Reports</a>`,
    })}

    <div class="card mb-4"><div class="card-body" style="padding:12px 20px">
      <div class="flex items-center gap-4 flex-wrap">
        <div class="text-sm fw-600" style="min-width:120px">Your focus today<div class="text-xs text-muted" style="font-weight:400">${esc(s.role || '')}</div></div>
        ${focus.map(([label, val, link]) => `<button class="list-row clickable" data-go="${link}" style="border:0;padding:6px 12px;flex:1;min-width:180px;text-align:left"><div class="grow"><div class="sub">${label}</div><div class="fw-600" style="font-size:18px">${val}</div></div>${icon('chevron-right', 15)}</button>`).join('')}
      </div>
    </div></div>

    <div class="grid grid-4">
      ${kpiCard({ label: 'Revenue · last 12 months', value: rev12, icon: 'trending-up', delta: pctChange(last.revenue, prev.revenue), deltaLabel: 'this month vs last', href: 'finance/overview' })}
      ${kpiCard({ label: 'Expenses · last 12 months', value: exp12, icon: 'receipt', delta: pctChange(last.expenses, prev.expenses), deltaLabel: 'this month vs last', invert: true, href: 'finance/expenses' })}
      ${kpiCard({ label: 'Net profit · last 12 months', value: profit, icon: 'wallet', sub: `${Math.round((profit / rev12) * 1000) / 10}% net margin`, href: 'reports/revenue' })}
      ${kpiCard({ label: 'Pending payments', value: pending, icon: 'clock', sub: overdue.length ? `<span class="text-critical">${overdue.length} invoices overdue · ${fmtCurrencyINR(overdue.reduce((a, i) => a + i.amount - (i.paid || 0), 0))}</span>` : 'Nothing overdue', href: 'finance/ar' })}
      ${kpiCard({ label: 'Customers', value: db.customers.length, currency: false, icon: 'building', sub: `${db.customers.filter(c => c.since && (Date.now() - new Date(c.since)) < 90 * 864e5).length} added in the last 90 days`, href: 'sales/customers' })}
      ${kpiCard({ label: 'Leads', value: db.leads.length, currency: false, icon: 'user-plus', sub: `${newLeadsMonth} new this month · ${open.length} open`, href: 'crm/overview' })}
      ${kpiCard({ label: 'Active opportunities', value: opps.length, currency: false, icon: 'target', sub: `${fmtCurrencyINR(opps.reduce((a, l) => a + l.value, 0))} in Qualified → Negotiation`, href: 'crm/opportunities' })}
      ${kpiCard({ label: 'Inventory value', value: invValue, icon: 'package', sub: low.length ? `<span class="text-warning">${low.length} items below safety stock${out.length ? ` · ${out.length} out of stock` : ''}</span>` : 'All items above safety stock', href: 'inventory/stock' })}
    </div>

    <div class="grid grid-charts mt-4">
      <div class="card">
        <div class="card-header"><div><div class="card-title">Business performance</div><div class="card-subtitle">Revenue and expenses, last 12 months</div></div><a class="link-btn" href="#/reports/revenue">Revenue report</a></div>
        <div class="card-body"><div class="chart-box"><canvas id="chPerf" role="img" aria-label="Line chart of monthly revenue and expenses"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Sales performance</div><a class="link-btn" href="#/reports/sales">Sales report</a></div>
        <div class="card-body">
          <div class="text-sm text-muted">This month vs target</div>
          <div class="flex items-center justify-between mt-2"><span class="fw-600" style="font-size:22px">${fmtCurrencyINR(salesThisMonth)}</span><span class="text-sm text-muted">of ${fmtCurrencyINR(target)}</span></div>
          <div class="progress mt-2 mb-4" style="height:8px"><div class="progress-bar ${salesThisMonth >= target ? 'success' : ''}" style="width:${Math.min(100, (salesThisMonth / target) * 100)}%"></div></div>
          <div class="text-sm text-muted mb-3">Won by salesperson · last 90 days</div>
          ${repsWon.some(r => r.wonValue) ? hbarList(repsWon.map(r => ({ label: r.key, value: r.wonValue })), { format: v => fmtCurrencyINR(v) }) : emptyState({ title: 'No deals won in the last 90 days' })}
        </div>
      </div>
    </div>

    <div class="grid grid-3 mt-4">
      <div class="card">
        <div class="card-header"><div class="card-title">Pipeline by stage</div><a class="link-btn" href="#/crm/pipeline">Open pipeline</a></div>
        <div class="card-body"><div class="chart-box sm"><canvas id="chPipe" role="img" aria-label="Bar chart of open pipeline value by stage"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Leads by source</div><a class="link-btn" href="#/crm/insights">Insights</a></div>
        <div class="card-body"><div class="chart-box sm"><canvas id="chSrc" role="img" aria-label="Doughnut chart of leads by source"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Inventory status</div><a class="link-btn" href="#/inventory/stock">Stock levels</a></div>
        <div class="card-body" style="padding-top:8px">
          <div class="stat-strip mb-3">
            <div><div class="stat-label">In stock</div><div class="stat-value">${db.items.filter(i => i.stock != null && i.stock >= (i.safety || 0)).length}</div></div>
            <div><div class="stat-label">Low</div><div class="stat-value text-warning">${low.length - out.length}</div></div>
            <div><div class="stat-label">Out</div><div class="stat-value text-critical">${out.length}</div></div>
          </div>
          <div class="list">${low.slice(0, 4).map(i => `<div class="list-row clickable" data-go="inventory/products/${i.code}" style="padding:8px 4px"><div class="grow"><div class="title">${esc(i.name)}</div><div class="sub">${i.stock} ${i.uom} on hand · safety ${i.safety}</div></div>${autoChip(i.stock === 0 ? 'Out of stock' : 'Low stock')}</div>`).join('')}</div>
        </div>
      </div>
    </div>

    <div class="grid grid-3 mt-4">
      <div class="card">
        <div class="card-header"><div class="card-title">Upcoming tasks</div><a class="link-btn" href="#/crm/followups">All follow-ups</a></div>
        <div class="card-body" style="padding-top:4px">${tasks.length ? `<div class="list">${tasks.slice(0, 7).map(t => `
          <div class="list-row clickable" data-go="${t.link}" style="padding:9px 4px"><span class="icon-tile ${t.overdue ? 'critical' : 'brand'}">${icon(t.icon, 15)}</span>
            <div class="grow"><div class="title truncate">${esc(t.title)}</div><div class="sub truncate">${esc(t.sub)}</div></div><span class="text-xs ${t.overdue ? 'text-critical' : 'text-muted'} nowrap">${t.when}</span></div>`).join('')}</div>` : emptyState({ title: 'No tasks due' })}</div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Recent activity</div><a class="link-btn" href="#/admin/audit">Audit trail</a></div>
        <div class="card-body" style="padding-top:4px"><div class="list">${acts.slice(0, 7).map(a => `
          <div class="list-row clickable" data-go="${a.link}" style="padding:9px 4px"><span class="icon-tile">${icon(a.icon, 15)}</span>
            <div class="grow"><div class="title truncate">${esc(a.title)}</div><div class="sub truncate">${esc(a.sub)}</div></div><span class="text-xs text-muted nowrap">${relDay(a.date)}</span></div>`).join('')}</div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">AI alerts</div><a class="link-btn" href="#/ai/alerts">View all</a></div>
        <div class="card-body" style="padding-top:4px"><div class="list">${db.aiAlerts.slice(0, 4).map(a => `
          <div class="list-row" style="padding:9px 4px"><span class="icon-tile ${a.level}">${icon(a.level === 'critical' ? 'alert-circle' : a.level === 'warning' ? 'alert-triangle' : a.level === 'attention' ? 'clock' : 'info', 15)}</span>
            <div class="grow"><div class="title">${esc(a.title)}</div><div class="sub">${esc(a.msg)}</div></div></div>`).join('')}</div>
          <div class="text-xs text-faint mt-2">Alerts are rule-based demo signals; no AI model is connected.</div></div>
      </div>
    </div>`;
}
