/* ============================================================
   CRM analytics — Lead dashboard (lead generation) and
   Conversion insights (sources, reps, drop-off, lost reasons).
   ============================================================ */
import { icon, esc, pageHeader, kpiCard, hbarList, avatar, person, smartTable, emptyState, statusChip } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db } from '../../state.js';
import { fmtCurrencyINR, fmtNumber, fmtDateTime, relDay } from '../../format.js';
import { barChart, lineChart, cssVar } from '../../charts.js';
import * as crm from '../../services/crm.js';
import { scoreBadge, stageChip } from './crm.js';

export function register(route) {
  route('crm/overview', renderOverview);
  route('crm/insights', renderInsights);
}

const DAY = 864e5;
let period = '90', ownerF = '';
function periodLeads(p = period, shift = 0) {
  if (p === 'all') return db.leads.filter(l => !ownerF || l.owner === ownerF);
  const n = Number(p); const end = Date.now() - shift * n * DAY; const start = end - n * DAY;
  return db.leads.filter(l => { const t = new Date(l.created).getTime(); return t >= start && t < end && (!ownerF || l.owner === ownerF); });
}
const pct = (a, b) => b ? Math.round((a / b) * 1000) / 10 : 0;
function deltaPct(cur, prev) { if (!prev) return null; return Math.round(((cur - prev) / prev) * 1000) / 10; }

function filterBar() {
  return `<div class="table-toolbar">
    <select class="select" id="fPeriod" style="width:auto" aria-label="Period" data-native>${[['30', 'Last 30 days'], ['90', 'Last 90 days'], ['180', 'Last 180 days'], ['all', 'All time']].map(([v, l]) => `<option value="${v}" ${period === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select class="select" id="fOwner" style="width:auto" aria-label="Owner" data-native><option value="">All sales reps</option>${crm.SALES_REPS.map(r => `<option ${ownerF === r ? 'selected' : ''}>${r}</option>`).join('')}</select>
    <span class="spacer"></span><span class="table-meta">Leads are counted by the date they were created</span>
  </div>`;
}
function bindFilters() {
  document.getElementById('fPeriod').onchange = e => { period = e.target.value; refresh(); };
  document.getElementById('fOwner').onchange = e => { ownerF = e.target.value; refresh(); };
}

/* ============================================================
   LEAD DASHBOARD
   ============================================================ */
function renderOverview() {
  const L = periodLeads(), P = period === 'all' ? [] : periodLeads(period, 1);
  const f = crm.funnel(L), fp = crm.funnel(P);
  const campLeads = L.filter(l => l.campaignId);
  const campSpend = db.campaigns.reduce((s, c) => s + c.spend, 0);
  const allCampLeads = db.leads.filter(l => l.campaignId).length;
  const cpl = allCampLeads ? campSpend / allCampLeads : 0;
  const fus = db.followUps.filter(x => !ownerF || x.owner === ownerF);
  const done = fus.filter(x => x.done);
  const onTime = done.filter(x => x.doneOn && x.doneOn <= x.due.slice(0, 10)).length;
  const overdue = fus.filter(x => crm.followUpState(x) === 'overdue').length;
  const bySource = crm.groupStats(L, l => l.source, crm.LEAD_SOURCES).sort((a, b) => b.leads - a.leads);
  const camp = crm.campaignStats().sort((a, b) => b.leads - a.leads);
  const attention = crm.needsAttention(db.leads.filter(l => !ownerF || l.owner === ownerF)).slice(0, 6);
  const upcoming = fus.filter(x => ['today', 'upcoming'].includes(crm.followUpState(x))).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);

  // weekly new leads (12 weeks)
  const weeks = [];
  const now = new Date(); const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  for (let i = 11; i >= 0; i--) { const s = new Date(monday.getTime() - i * 7 * DAY); weeks.push({ s, e: new Date(s.getTime() + 7 * DAY) }); }
  const scoped = db.leads.filter(l => !ownerF || l.owner === ownerF);
  const wk = weeks.map(w => scoped.filter(l => { const t = new Date(l.created); return t >= w.s && t < w.e; }));

  onMount(() => {
    bindFilters();
    barChart('chWeekly', { labels: weeks.map(w => w.s.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })), datasets: [
      { label: 'New leads', data: wk.map(x => x.length), color: cssVar('--chart-2') },
      { label: 'Became qualified', data: wk.map(x => x.filter(l => (l.reached || 0) >= 2 || l.stage === 'Won').length), color: cssVar('--chart-1') },
    ] });
    document.querySelectorAll('[data-lead]').forEach(r => r.onclick = () => navigate(`crm/leads/${r.dataset.lead}`));
    document.querySelectorAll('.kpi[data-href]').forEach(k => k.onclick = () => navigate(k.dataset.href));
  });

  const stages = [['New leads', f.total, ''], ['Qualified', f.qualified, 'qualified'], ['Opportunity', f.opportunity, 'proposal+'], ['Customer (won)', f.won, '']];
  return `
    ${pageHeader({ title: 'Lead dashboard', subtitle: 'Where leads come from, how many convert, and which ones need attention today.', actions: `<a class="btn btn-secondary" href="#/crm/insights">${icon('bar-chart', 15)} Conversion insights</a><a class="btn btn-primary" href="#/crm/capture">${icon('link', 15)} Lead capture form</a>` })}
    ${filterBar()}
    <div class="grid grid-kpi">
      ${kpiCard({ label: 'Leads generated', value: f.total, currency: false, icon: 'user-plus', delta: deltaPct(f.total, fp.total), deltaLabel: 'vs previous period', href: 'crm/leads' })}
      ${kpiCard({ label: 'Qualified leads', value: f.qualified, currency: false, icon: 'check-circle', sub: `${pct(f.qualified, f.total)}% of leads reached Qualified` })}
      ${kpiCard({ label: 'Conversion rate', display: `${pct(f.won, f.total)}%`, icon: 'target', sub: `${f.won} won · lead → customer`, delta: period === 'all' ? null : Math.round((pct(f.won, f.total) - pct(fp.won, fp.total)) * 10) / 10, deltaLabel: 'pts vs previous' })}
      ${kpiCard({ label: 'Lost leads', value: f.lost, currency: false, icon: 'x-circle', sub: `${pct(f.lost, f.total)}% of leads`, href: 'crm/insights' })}
      ${kpiCard({ label: 'Cost per lead', value: cpl, icon: 'megaphone', sub: `${fmtCurrencyINR(campSpend)} campaign spend · ${campLeads.length} campaign leads this period`, href: 'crm/campaigns' })}
      ${kpiCard({ label: 'Follow-ups on time', display: `${pct(onTime, done.length)}%`, icon: 'calendar-check', sub: overdue ? `<span class="text-critical">${overdue} overdue now</span>` : 'Nothing overdue', href: 'crm/followups' })}
    </div>

    <div class="grid grid-charts mt-4">
      <div class="card">
        <div class="card-header"><div><div class="card-title">New leads per week</div><div class="card-subtitle">Last 12 weeks · how many of each week's leads later became qualified</div></div></div>
        <div class="card-body"><div class="chart-box"><canvas id="chWeekly" role="img" aria-label="Bar chart of new and qualified leads per week"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Lead funnel</div><span class="text-xs text-muted">${period === 'all' ? 'All time' : `Last ${period} days`}</span></div>
        <div class="card-body">
          <div class="funnel">
            ${stages.map(([label, n], i) => `<div class="funnel-row"><span>${label}</span><div class="funnel-track"><div class="funnel-bar" style="width:${Math.max(8, (n / Math.max(1, f.total)) * 100)}%;${i ? `opacity:${1 - i * 0.12}` : ''}">${n}</div></div><span class="conv">${i ? `${pct(n, stages[i - 1][1])}% of previous` : '100%'}</span></div>`).join('')}
            <div class="funnel-row lost"><span>Lost</span><div class="funnel-track"><div class="funnel-bar" style="width:${Math.max(8, (f.lost / Math.max(1, f.total)) * 100)}%">${f.lost}</div></div><span class="conv">${pct(f.lost, f.total)}% of leads</span></div>
          </div>
          <div class="text-xs text-faint mt-3">Qualified = reached the Qualified stage. Opportunity = reached Proposal or later.</div>
        </div>
      </div>
    </div>

    <div class="grid grid-3 mt-4">
      <div class="card">
        <div class="card-header"><div class="card-title">Leads by source</div><a class="link-btn" href="#/crm/insights">Conversion by source</a></div>
        <div class="card-body">${bySource.some(s => s.leads) ? hbarList(bySource.filter(s => s.leads).map(s => ({ label: s.key, value: s.leads }))) : emptyState({ title: 'No leads in this period' })}</div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Leads by campaign</div><a class="link-btn" href="#/crm/campaigns">All campaigns</a></div>
        <div class="card-body flush"><table class="data-table"><thead><tr><th>Campaign</th><th class="text-right">Leads</th><th class="text-right">Won</th><th class="text-right">Cost/lead</th></tr></thead>
          <tbody>${camp.map(c => `<tr><td><div class="cell-title truncate" style="max-width:170px" title="${esc(c.name)}">${esc(c.name)}</div><div class="cell-sub">${esc(c.channel)}</div></td><td class="text-right num">${c.leads}</td><td class="text-right num">${c.won}</td><td class="text-right num">${c.cpl ? fmtCurrencyINR(c.cpl) : '—'}</td></tr>`).join('')}</tbody></table></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Follow-up performance</div><a class="link-btn" href="#/crm/followups">Open follow-ups</a></div>
        <div class="card-body">
          <div class="stat-strip mb-4">
            <div><div class="stat-label">Completed</div><div class="stat-value">${done.length}</div></div>
            <div><div class="stat-label">On time</div><div class="stat-value">${pct(onTime, done.length)}%</div></div>
            <div><div class="stat-label">Overdue</div><div class="stat-value ${overdue ? 'text-critical' : ''}">${overdue}</div></div>
          </div>
          ${hbarList(crm.SALES_REPS.filter(r => !ownerF || r === ownerF).map(r => ({ label: r, value: fus.filter(x => x.owner === r && crm.followUpState(x) === 'overdue').length, color: 'var(--critical)' })), { format: v => `${v} overdue` })}
        </div>
      </div>
    </div>

    <div class="grid grid-2 mt-4">
      <div class="card">
        <div class="card-header"><div><div class="card-title">Needs immediate follow-up</div><div class="card-subtitle">Overdue tasks first, then leads with nothing scheduled, then hot leads gone quiet</div></div></div>
        <div class="card-body" style="padding-top:4px">${attention.length ? `<div class="list">${attention.map(a => `
          <div class="list-row clickable" data-lead="${a.lead.id}" style="padding:10px 8px">
            <span class="icon-tile ${a.level}">${icon(a.level === 'critical' ? 'alert-circle' : a.level === 'warning' ? 'calendar' : 'flame', 15)}</span>
            <div class="grow"><div class="title">${esc(a.lead.company || a.lead.name)} <span class="text-muted" style="font-weight:400">· ${fmtCurrencyINR(a.lead.value)}</span></div><div class="sub">${esc(a.reason)} · ${esc(a.lead.owner)}</div></div>
            ${scoreBadge(a.lead, false)}
          </div>`).join('')}</div>` : emptyState({ title: 'Every open lead is on track', iconName: 'check-circle' })}</div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Coming up</div><a class="link-btn" href="#/crm/followups">Calendar</a></div>
        <div class="card-body" style="padding-top:4px">${upcoming.length ? `<div class="list">${upcoming.map(x => { const l = crm.leadById(x.leadId); return `
          <div class="list-row clickable" data-lead="${x.leadId}" style="padding:10px 8px">
            <span class="icon-tile brand">${icon(crm.ACTIVITY_ICONS[x.type] || 'calendar', 15)}</span>
            <div class="grow"><div class="title">${esc(x.title)}</div><div class="sub">${esc(l?.company || '')} · ${esc(x.owner)}</div></div>
            <div class="text-right"><div class="text-sm fw-600">${relDay(x.due)}</div><div class="text-xs text-muted">${new Date(x.due).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</div></div>
          </div>`; }).join('')}</div>` : emptyState({ title: 'Nothing scheduled', iconName: 'calendar' })}</div>
      </div>
    </div>`;
}

/* ============================================================
   CONVERSION INSIGHTS
   ============================================================ */
function renderInsights() {
  const L = periodLeads();
  const src = crm.groupStats(L, l => l.source, crm.LEAD_SOURCES).filter(s => s.leads).sort((a, b) => b.conversion - a.conversion || b.leads - a.leads);
  const reps = crm.groupStats(L, l => l.owner, crm.SALES_REPS).sort((a, b) => b.wonValue - a.wonValue);
  const drop = crm.stageDropOff(L);
  const worst = drop.slice().sort((a, b) => b.dropPct - a.dropPct)[0];
  const bestSrc = src.filter(s => s.leads >= 3)[0];
  const worstSrc = src.filter(s => s.leads >= 3).slice(-1)[0];
  const bestRep = reps.slice().sort((a, b) => b.conversion - a.conversion)[0];
  const lostReasons = {};
  L.filter(l => l.stage === 'Lost').forEach(l => { const r = (l.lostReason || 'Not specified').split(' — ')[0]; lostReasons[r] = (lostReasons[r] || 0) + 1; });
  const lr = Object.entries(lostReasons).sort((a, b) => b[1] - a[1]);
  const attention = crm.needsAttention(db.leads.filter(l => !ownerF || l.owner === ownerF));
  const yearTarget = db.salesTargets || {};

  onMount(() => {
    bindFilters();
    barChart('chSrc', { labels: src.map(s => s.key), datasets: [{ label: 'Lead → customer conversion', data: src.map(s => s.conversion) }], horizontal: true, format: 'pct', legend: false });
    barChart('chRep', { labels: reps.map(r => r.key.split(' ')[0]), datasets: [{ label: 'Won revenue', data: reps.map(r => r.wonValue), color: cssVar('--chart-1') }, { label: 'Annual target', data: reps.map(r => yearTarget[r.key] || 0), color: cssVar('--chart-muted') }], format: 'inr' });
    smartTable('#attnTable', {
      rows: () => attention, rowKey: 'key', search: { keys: [r => r.lead.company, r => r.lead.name, r => r.reason] }, noun: ['lead', 'leads'],
      filters: [{ key: 'level', label: 'Reason', options: [{ value: 'critical', label: 'Overdue follow-up' }, { value: 'warning', label: 'Nothing scheduled' }, { value: 'attention', label: 'Hot lead gone quiet' }] }],
      rowClick: r => navigate(`crm/leads/${r.lead.id}`), exportName: 'leads-needing-follow-up', pageSize: 8,
      columns: [
        { label: 'Lead', key: 'company', sort: r => r.lead.company, render: r => `<div class="cell-title">${esc(r.lead.company || r.lead.name)}</div><div class="cell-sub">${esc(r.lead.name)} · ${esc(r.lead.phone || '')}</div>`, csv: r => r.lead.company },
        { label: 'Why now', key: 'reason', render: r => statusChip(r.level, r.reason) },
        { label: 'Stage', key: 'stage', sort: r => crm.stageIndex(r.lead.stage), render: r => stageChip(r.lead.stage), csv: r => r.lead.stage },
        { label: 'Score', key: 'score', render: r => scoreBadge(r.lead, false) },
        { label: 'Value', key: 'value', align: 'right', sort: r => r.lead.value, render: r => fmtCurrencyINR(r.lead.value), csv: r => r.lead.value },
        { label: 'Owner', key: 'owner', sort: r => r.lead.owner, render: r => person(r.lead.owner), csv: r => r.lead.owner },
      ],
    });
    attention.forEach((a, i) => a.key = a.lead.id + i);
  });
  attention.forEach((a, i) => a.key = a.lead.id + i);

  return `
    ${pageHeader({ title: 'Conversion insights', subtitle: 'Which sources and salespeople convert, and where leads drop out of the funnel.', actions: `<a class="btn btn-secondary" href="#/reports/lead-conversion">${icon('file-text', 15)} Full report</a>` })}
    ${filterBar()}
    <div class="grid grid-3 mb-4">
      <div class="card"><div class="card-body"><div class="flex gap-3"><span class="icon-tile success">${icon('trending-up', 16)}</span><div><div class="text-xs text-muted">Best converting source</div><div class="fw-600">${bestSrc ? `${esc(bestSrc.key)} · ${bestSrc.conversion}%` : '—'}</div><div class="text-xs text-muted">${bestSrc ? `${bestSrc.won} of ${bestSrc.leads} leads became customers${worstSrc && worstSrc !== bestSrc ? ` · weakest: ${esc(worstSrc.key)} (${worstSrc.conversion}%)` : ''}` : 'Not enough data'}</div></div></div></div></div>
      <div class="card"><div class="card-body"><div class="flex gap-3"><span class="icon-tile brand">${icon('award', 16)}</span><div><div class="text-xs text-muted">Top converting salesperson</div><div class="fw-600">${bestRep ? `${esc(bestRep.key)} · ${bestRep.conversion}%` : '—'}</div><div class="text-xs text-muted">${bestRep ? `${bestRep.won} won · win rate ${bestRep.winRate}%` : ''}</div></div></div></div></div>
      <div class="card"><div class="card-body"><div class="flex gap-3"><span class="icon-tile warning">${icon('trending-down', 16)}</span><div><div class="text-xs text-muted">Biggest drop-off</div><div class="fw-600">${worst ? `${worst.from} → ${worst.to} · ${worst.dropPct}%` : '—'}</div><div class="text-xs text-muted">${worst ? `${worst.drop} of ${worst.at} leads never moved past ${worst.from}` : ''}</div></div></div></div></div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-header"><div><div class="card-title">Conversion by lead source</div><div class="card-subtitle">Share of leads that became customers</div></div></div>
        <div class="card-body"><div class="chart-box" style="height:${Math.max(220, src.length * 34)}px"><canvas id="chSrc" role="img" aria-label="Conversion rate by lead source"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Source performance</div></div>
        <div class="card-body flush" style="overflow-x:auto"><table class="data-table"><thead><tr><th>Source</th><th class="text-right">Leads</th><th class="text-right">Qualified</th><th class="text-right">Won</th><th class="text-right">Win rate</th><th class="text-right">Won value</th></tr></thead>
          <tbody>${src.map(s => `<tr><td class="fw-600">${esc(s.key)}</td><td class="text-right num">${s.leads}</td><td class="text-right num">${pct(s.qualified, s.leads)}%</td><td class="text-right num">${s.won}</td><td class="text-right num">${s.winRate}%</td><td class="text-right num">${fmtCurrencyINR(s.wonValue)}</td></tr>`).join('')}</tbody></table></div>
      </div>
    </div>

    <div class="grid grid-2 mt-4">
      <div class="card">
        <div class="card-header"><div><div class="card-title">Won revenue by salesperson</div><div class="card-subtitle">Against annual target</div></div></div>
        <div class="card-body"><div class="chart-box"><canvas id="chRep" role="img" aria-label="Won revenue and target by salesperson"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Salesperson leaderboard</div></div>
        <div class="card-body flush" style="overflow-x:auto"><table class="data-table"><thead><tr><th>Salesperson</th><th class="text-right">Leads</th><th class="text-right">Won</th><th class="text-right">Conversion</th><th class="text-right">Win rate</th><th class="text-right">Avg days to win</th></tr></thead>
          <tbody>${reps.map(r => `<tr><td>${person(r.key)}</td><td class="text-right num">${r.leads}</td><td class="text-right num">${r.won}</td><td class="text-right num">${r.conversion}%</td><td class="text-right num">${r.winRate}%</td><td class="text-right num">${r.avgDays ?? '—'}</td></tr>`).join('')}</tbody></table></div>
      </div>
    </div>

    <div class="grid grid-2 mt-4">
      <div class="card">
        <div class="card-header"><div><div class="card-title">Stage drop-off</div><div class="card-subtitle">Of leads that reached a stage, how many never reached the next</div></div></div>
        <div class="card-body">
          ${drop.map(d => `<div class="hbar mb-3" style="grid-template-columns:minmax(150px,190px) 1fr auto"><span>${d.from} → ${d.to}</span><div class="hbar-track"><div class="hbar-fill" style="width:${d.dropPct}%;background:${d === worst ? 'var(--critical)' : 'var(--chart-muted)'}"></div></div><span class="val">${d.dropPct}% <span class="text-xs text-muted">(${d.drop}/${d.at})</span></span></div>`).join('')}
          <div class="text-xs text-faint">The red bar is the largest drop. Coach the team on that step first.</div>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Why deals are lost</div></div>
        <div class="card-body">${lr.length ? hbarList(lr.map(([k, v]) => ({ label: k, value: v, color: 'var(--chart-muted)' })), { format: v => `${v} lead${v === 1 ? '' : 's'}` }) : emptyState({ title: 'No lost leads in this period', iconName: 'check-circle' })}</div>
      </div>
    </div>

    <h2 class="section-title">Leads that need immediate follow-up <span class="count-badge alert">${attention.length}</span></h2>
    <div id="attnTable"></div>`;
}
