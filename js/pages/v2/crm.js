/* ============================================================
   CRM — Leads, lead detail, pipeline (kanban), opportunities,
   follow-ups (list + calendar), contacts, campaigns, lead capture.
   ============================================================ */
import { icon, esc, toast, formModal, openModal, openDrawer, confirmDialog, menu, smartTable, pageHeader, autoChip, statusChip, avatar, person, emptyState, initTabs, demoNotice, enhanceSelects } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db } from '../../state.js';
import { fmtCurrencyINR, fmtDate, fmtDateTime, relDay, toLocalInput, fmtNumber } from '../../format.js';
import { registerQuickAction, setCrumb } from '../../shell.js';
import * as crm from '../../services/crm.js';
import { logContract } from '../../api-contract.js';

const { LEAD_STAGES, LEAD_SOURCES, SALES_REPS, LOST_REASONS } = crm;

export function register(route) {
  route('crm/leads', renderLeads);
  route('crm/pipeline', renderPipeline);
  route('crm/opportunities', renderOpportunities);
  route('crm/followups', renderFollowUps);
  route('crm/contacts', renderContacts);
  route('crm/campaigns', renderCampaigns);
  route('crm/capture', renderCapture);
  registerQuickAction({ id: 'lead', label: 'New lead', icon: 'user-plus', run: () => openLeadForm() });
  registerQuickAction({ id: 'followup', label: 'Schedule follow-up', icon: 'calendar-check', run: () => openFollowUpForm() });
}

/* ---------- small renderers ---------- */
export function scoreBadge(l, withLabel = true) {
  if (l.stage === 'Lost') return '<span class="text-faint text-sm">—</span>';
  const s = crm.scoreLead(l);
  return `<span class="score ${s.band}" title="Lead score ${s.total}/100 · ${crm.bandLabel(s.band)}"><span class="score-dot"></span>${s.total}${withLabel ? ` <span class="text-xs text-muted" style="font-weight:500">${crm.bandLabel(s.band)}</span>` : ''}</span>`;
}
export function stageChip(stage) {
  const lvl = { New: 'neutral', Contacted: 'info', Qualified: 'brand', Proposal: 'info', Negotiation: 'warning', Won: 'success', Lost: 'critical' }[stage] || 'neutral';
  return `<span class="chip chip-${lvl}">${esc(stage)}</span>`;
}
function followUpCell(l) {
  if (!crm.isOpen(l)) return '<span class="text-faint">—</span>';
  const f = crm.nextFollowUp(l.id);
  if (!f) return '<span class="text-warning text-sm">Not scheduled</span>';
  const st = crm.followUpState(f);
  return `<span class="${st === 'overdue' ? 'text-critical' : ''} text-sm" title="${esc(f.title)}">${icon(crm.ACTIVITY_ICONS[f.type] || 'calendar', 13)} ${relDay(f.due, { past: 'overdue' })}</span>`;
}
const campaignName = id => db.campaigns.find(c => c.id === id)?.name || '';

/* ============================================================
   LEAD FORM (create / edit)
   ============================================================ */
export function openLeadForm(lead = null, preset = {}) {
  const v = lead || preset;
  const isEdit = !!lead;
  formModal({
    title: isEdit ? `Edit lead — ${lead.company || lead.name}` : 'New lead',
    submitLabel: isEdit ? 'Save changes' : 'Create lead',
    columns: 2,
    fields: [
      { type: 'section', label: 'Contact' },
      { name: 'name', label: 'Contact name', required: true, value: v.name, placeholder: 'e.g. Rakesh Patil' },
      { name: 'company', label: 'Company', value: v.company, placeholder: 'e.g. Deccan Auto Components' },
      { name: 'title', label: 'Job title', value: v.title, placeholder: 'e.g. Purchase Head' },
      { name: 'email', label: 'Email', type: 'email', value: v.email, placeholder: 'name@company.com' },
      { name: 'phone', label: 'Phone', type: 'tel', value: v.phone, placeholder: '+91 98xxx xxxxx', validate: (val, d) => !val && !d.email ? 'Add a phone number or an email so the lead can be contacted' : '' },
      { name: 'city', label: 'City', value: v.city, placeholder: 'e.g. Pune' },
      { type: 'section', label: 'Opportunity' },
      { name: 'source', label: 'Lead source', type: 'select', required: true, value: v.source, options: LEAD_SOURCES },
      { name: 'campaignId', label: 'Campaign', type: 'select', value: v.campaignId, placeholder: 'No campaign', options: db.campaigns.map(c => ({ value: c.id, label: c.name })) },
      { name: 'owner', label: 'Lead owner', type: 'select', required: true, value: v.owner || (SALES_REPS.includes(window.__session?.name) ? window.__session.name : ''), options: SALES_REPS },
      { name: 'value', label: 'Expected value (₹)', type: 'number', min: 0, value: v.value, placeholder: 'e.g. 450000' },
      { name: 'industry', label: 'Industry', type: 'select', value: v.industry, options: ['Manufacturing', 'Pharma', 'Food Processing', 'Textiles', 'Infrastructure', 'Energy', 'Hospitality', 'Healthcare', 'Chemicals', 'Automotive', 'Other'] },
      { name: 'expectedClose', label: 'Expected close date', type: 'date', value: v.expectedClose },
      { name: 'requirement', label: 'Requirement', type: 'textarea', value: v.requirement, placeholder: 'What does the customer need? Quantities, timelines, constraints…' },
      ...(isEdit ? [] : [
        { type: 'section', label: 'First follow-up (optional)' },
        { name: 'followUpType', label: 'Type', type: 'select', value: 'Call', options: ['Call', 'Email', 'Meeting', 'WhatsApp'] },
        { name: 'followUpDate', label: 'Due', type: 'datetime-local', value: toLocalInput(new Date(Date.now() + 864e5).setHours(11, 0, 0, 0)) },
      ]),
    ],
    onSubmit: data => {
      if (isEdit) {
        crm.updateLead(lead.id, data);
        toast('Lead updated', `${data.company || data.name} saved`, 'success');
      } else {
        const l = crm.createLead({ ...data, captureChannel: preset.captureChannel || 'Manual entry' });
        toast('Lead created', `${l.company || l.name} · score ${crm.scoreLead(l).total}`, 'success');
        if (!location.hash.startsWith('#/crm/leads/')) { navigate(`crm/leads/${l.id}`); return; }
      }
      refresh();
    },
  });
}

/* ============================================================
   LEADS LIST (table / board toggle)
   ============================================================ */
let leadView = 'table';
function renderLeads(path, _seg, id) {
  if (id) return renderLeadDetail(id);
  const open = db.leads.filter(crm.isOpen);
  const hot = open.filter(l => crm.scoreLead(l).band === 'hot').length;
  const od = crm.overdueFollowUps().length;
  onMount(() => {
    document.getElementById('btnNewLead').onclick = () => openLeadForm();
    document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { leadView = b.dataset.view; refresh(); });
    if (leadView === 'board') return mountBoard('#leadsArea', db.leads);
    smartTable('#leadsArea', {
      rows: () => db.leads,
      exportName: 'leads',
      noun: ['lead', 'leads'],
      search: { placeholder: 'Search name, company, email, phone…', keys: ['name', 'company', 'email', 'phone', 'id', 'city', 'requirement'] },
      filters: [
        { key: 'stage', label: 'Stage', options: LEAD_STAGES },
        { key: 'source', label: 'Source', options: LEAD_SOURCES },
        { key: 'owner', label: 'Owner', options: SALES_REPS },
        { key: 'band', label: 'Score', options: [{ value: 'hot', label: 'Hot (70+)' }, { value: 'warm', label: 'Warm (45–69)' }, { value: 'cold', label: 'Cold (<45)' }], match: (r, v) => r.stage !== 'Lost' && crm.scoreLead(r).band === v },
        { key: 'fu', label: 'Follow-up', options: [{ value: 'overdue', label: 'Overdue' }, { value: 'today', label: 'Due today' }, { value: 'none', label: 'Not scheduled' }], match: (r, v) => { if (!crm.isOpen(r)) return false; const f = crm.nextFollowUp(r.id); return v === 'none' ? !f : f && crm.followUpState(f) === v; } },
      ],
      dateFilter: { key: 'created', label: 'Created' },
      initialSort: { key: 'created', dir: 'desc' },
      rowClick: r => navigate(`crm/leads/${r.id}`),
      columns: [
        { label: 'Lead', key: 'company', render: r => `<div class="cell-title truncate" style="max-width:240px">${esc(r.company || r.name)}</div><div class="cell-sub truncate" style="max-width:240px">${esc(r.name)}${r.phone ? ' · ' + esc(r.phone) : ''}</div>`, csv: r => r.company },
        { label: 'Contact', key: 'name', csv: r => r.name, render: r => `<div class="text-sm truncate" style="max-width:180px">${esc(r.name)}</div><div class="cell-sub truncate" style="max-width:180px">${esc(r.email || r.title || '')}</div>` },
        { label: 'Source', key: 'source', render: r => `<div class="text-sm">${esc(r.source)}</div>${r.campaignId ? `<div class="cell-sub truncate" style="max-width:150px">${esc(campaignName(r.campaignId))}</div>` : ''}` },
        { label: 'Stage', key: 'stage', render: r => stageChip(r.stage), sort: r => crm.stageIndex(r.stage) },
        { label: 'Score', key: 'score', render: r => scoreBadge(r, false), sort: r => r.stage === 'Lost' ? -1 : crm.scoreLead(r).total, csv: r => crm.scoreLead(r).total },
        { label: 'Value', key: 'value', align: 'right', render: r => fmtCurrencyINR(r.value), csv: r => r.value },
        { label: 'Owner', key: 'owner', render: r => `<span class="person">${avatar(r.owner)}<span class="text-sm">${esc(r.owner.split(' ')[0])}</span></span>`, csv: r => r.owner },
        { label: 'Next follow-up', key: 'nextfu', render: followUpCell, sort: r => crm.nextFollowUp(r.id)?.due || 'z', csv: r => crm.nextFollowUp(r.id)?.due || '' },
        { label: 'Created', key: 'created', render: r => `<span class="text-sm text-muted">${fmtDate(r.created)}</span>`, csv: r => r.created?.slice(0, 10) },
      ],
      rowActions: r => [
        { label: 'Open lead', icon: 'eye', onClick: () => navigate(`crm/leads/${r.id}`) },
        { label: 'Log activity', icon: 'edit', onClick: () => openActivityForm(r.id) },
        { label: 'Schedule follow-up', icon: 'calendar-check', onClick: () => openFollowUpForm({ leadId: r.id }) },
        { label: 'Edit details', icon: 'edit', onClick: () => openLeadForm(r) },
        'sep',
        { label: 'Delete lead', icon: 'trash', danger: true, onClick: () => confirmDelete(r) },
      ],
      selectable: { actions: [
        { label: 'Assign owner', icon: 'user-check', onClick: rows => bulkAssign(rows) },
        { label: 'Delete', icon: 'trash', onClick: rows => bulkDelete(rows) },
      ] },
      empty: { title: 'No leads yet', desc: 'Capture your first enquiry with “New lead” or share the lead capture form.', icon: 'target' },
    });
  });
  return `
    ${pageHeader({
      title: 'Leads',
      subtitle: `${open.length} open · ${hot} hot · ${od ? `<span class="text-critical">${od} follow-ups overdue</span>` : 'no overdue follow-ups'}`,
      actions: `
        <div class="segmented" role="group" aria-label="View">
          <button data-view="table" class="${leadView === 'table' ? 'active' : ''}">${icon('list', 14)} List</button>
          <button data-view="board" class="${leadView === 'board' ? 'active' : ''}">${icon('columns', 14)} Board</button>
        </div>
        <a class="btn btn-secondary" href="#/crm/capture">${icon('link', 15)} Capture form</a>
        <button class="btn btn-primary" id="btnNewLead">${icon('plus', 15)} New lead</button>`,
    })}
    <div id="leadsArea"></div>`;
}

async function confirmDelete(l) {
  const ok = await confirmDialog({ title: `Delete ${esc(l.company || l.name)}?`, message: 'The lead, its activity history and follow-ups will be removed. This cannot be undone.', confirmText: 'Delete lead', variant: 'danger' });
  if (!ok) return;
  crm.deleteLead(l.id);
  toast('Lead deleted', l.company || l.name, 'success');
  if (location.hash.includes(l.id)) navigate('crm/leads'); else refresh();
}
function bulkAssign(rows) {
  formModal({
    title: `Assign ${rows.length} lead${rows.length > 1 ? 's' : ''}`, submitLabel: 'Assign',
    fields: [{ name: 'owner', label: 'New owner', type: 'select', required: true, options: SALES_REPS }],
    onSubmit: d => { crm.assignLeads(rows.map(r => r.id), d.owner); toast('Leads assigned', `${rows.length} → ${d.owner}`, 'success'); refresh(); },
  });
}
async function bulkDelete(rows) {
  const ok = await confirmDialog({ title: `Delete ${rows.length} leads?`, message: 'Their activity history and follow-ups will also be removed.', confirmText: 'Delete', variant: 'danger' });
  if (!ok) return;
  rows.forEach(r => crm.deleteLead(r.id));
  toast('Leads deleted', `${rows.length} removed`, 'success'); refresh();
}

/* ============================================================
   KANBAN BOARD (used by Leads board view and Pipeline)
   ============================================================ */
const STAGE_COLOR = { New: 'var(--chart-muted)', Contacted: 'var(--chart-2)', Qualified: 'var(--chart-1)', Proposal: 'var(--chart-2)', Negotiation: 'var(--chart-3)', Won: 'var(--success)', Lost: 'var(--critical)' };
function mountBoard(sel, leads, { stages = LEAD_STAGES, filterOwner = '', filterSource = '' } = {}) {
  const host = document.querySelector(sel); if (!host) return;
  const list = leads.filter(l => (!filterOwner || l.owner === filterOwner) && (!filterSource || l.source === filterSource));
  host.innerHTML = `<div class="kanban" id="kanban">${stages.map(stage => {
    const cards = list.filter(l => l.stage === stage).sort((a, b) => crm.scoreLead(b).total - crm.scoreLead(a).total);
    const sum = cards.reduce((s, l) => s + (l.value || 0), 0);
    return `
      <section class="kanban-col" data-stage="${stage}" aria-label="${stage} column">
        <div class="kanban-col-header"><span>${stage} <span class="kanban-col-count">${cards.length}</span></span><span class="sum">${fmtCurrencyINR(sum)}</span></div>
        <div class="kanban-col-bar" style="background:${STAGE_COLOR[stage]}"></div>
        ${cards.length ? cards.slice(0, 40).map(l => kanbanCard(l, stages)).join('') : `<div class="kanban-empty">Drop a card here</div>`}
        ${cards.length > 40 ? `<div class="kanban-empty">+${cards.length - 40} more — use the list view</div>` : ''}
      </section>`;
  }).join('')}</div>`;
  bindBoard(host, stages);
}
function kanbanCard(l, stages) {
  const f = crm.nextFollowUp(l.id);
  const st = f ? crm.followUpState(f) : null;
  return `
    <article class="kanban-card" draggable="true" data-id="${l.id}" tabindex="0" aria-label="${esc(l.company || l.name)}, ${l.stage}">
      <div class="flex justify-between items-start gap-2"><div class="title">${esc(l.company || l.name)}</div>${scoreBadge(l, false)}</div>
      <div class="sub">${esc(l.name)} · ${esc(l.source)}</div>
      <div class="meta"><b>${fmtCurrencyINR(l.value)}</b>
        ${crm.isOpen(l) ? (f ? `<span class="${st === 'overdue' ? 'text-critical' : ''}">${icon('calendar', 12)} ${relDay(f.due, { past: 'overdue' })}</span>` : '<span class="text-warning">No follow-up</span>') : `<span>${fmtDate(l.closedOn)}</span>`}
        ${avatar(l.owner)}
      </div>
      <select class="select move-select input-sm" data-move="${l.id}" aria-label="Move to stage" data-native>${stages.map(s => `<option ${s === l.stage ? 'selected' : ''}>${s}</option>`).join('')}</select>
    </article>`;
}
function bindBoard(host) {
  let dragId = null;
  host.querySelectorAll('.kanban-card').forEach(c => {
    c.addEventListener('dragstart', e => { dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
    c.addEventListener('dragend', () => { c.classList.remove('dragging'); host.querySelectorAll('.drag-over').forEach(x => x.classList.remove('drag-over')); });
    c.addEventListener('click', e => { if (e.target.closest('select')) return; navigate(`crm/leads/${c.dataset.id}`); });
    c.addEventListener('keydown', e => { if (e.key === 'Enter') navigate(`crm/leads/${c.dataset.id}`); });
  });
  host.querySelectorAll('.kanban-col').forEach(col => {
    col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('drag-over'); });
    col.addEventListener('drop', e => { e.preventDefault(); col.classList.remove('drag-over'); const id = dragId || e.dataTransfer.getData('text/plain'); if (id) requestStageChange(id, col.dataset.stage); });
  });
  host.querySelectorAll('[data-move]').forEach(s => s.addEventListener('change', () => requestStageChange(s.dataset.move, s.value)));
}

/* Moving to Won / Lost asks for the extra information those stages need */
export function requestStageChange(id, stage, after = refresh) {
  const l = crm.leadById(id); if (!l || l.stage === stage) { after(); return; }
  if (stage === 'Lost') {
    formModal({
      title: `Mark ${esc(l.company || l.name)} as lost`, submitLabel: 'Mark as lost',
      intro: 'Recording why deals are lost powers the lost-reason analysis in Conversion insights.',
      fields: [{ name: 'reason', label: 'Reason', type: 'select', required: true, options: LOST_REASONS }, { name: 'note', label: 'Note (optional)', type: 'textarea', placeholder: 'e.g. Competitor quoted 8% lower with 60-day credit' }],
      onSubmit: d => { crm.moveLeadStage(id, 'Lost', { lostReason: d.reason + (d.note ? ` — ${d.note}` : '') }); toast('Marked as lost', l.company || l.name, 'info'); after(); },
    });
    after(); return;
  }
  if (stage === 'Won') {
    const m = openModal({
      title: `Mark ${esc(l.company || l.name)} as won`, size: '480px',
      body: `<p class="text-sm text-muted" style="margin-top:0">${fmtCurrencyINR(l.value)} will move to won revenue. Open follow-ups for this lead will be closed.</p>
        <label class="checkbox mb-3"><input type="checkbox" id="wonCust" checked ${l.customerId ? 'disabled' : ''}> ${l.customerId ? 'Already linked to customer ' + esc(l.customerId) : 'Create a customer record from this lead'}</label><br>
        <label class="checkbox"><input type="checkbox" id="wonQuote"> Create a draft quotation for ${fmtCurrencyINR(l.value)}</label>`,
      footer: `<button class="btn btn-secondary" data-c>Cancel</button><button class="btn btn-success" data-ok>${icon('check', 14)} Mark as won</button>`,
    });
    m.el.querySelector('[data-c]').onclick = () => { m.close(); after(); };
    m.el.querySelector('[data-ok]').onclick = () => {
      const mk = m.el.querySelector('#wonCust').checked || l.customerId;
      const q = m.el.querySelector('#wonQuote').checked;
      let res = null;
      if (mk || q) res = crm.convertLead(id, { createQuote: q });
      crm.moveLeadStage(id, 'Won');
      m.close();
      toast('Deal won', `${l.company || l.name}${res?.customer ? ' · customer ' + res.customer.id : ''}${res?.quotation ? ' · quote ' + res.quotation.id : ''}`, 'success', 4000);
      after();
    };
    return;
  }
  crm.moveLeadStage(id, stage);
  toast('Stage updated', `${l.company || l.name} → ${stage}`, 'success', 1600);
  after();
}

/* ============================================================
   LEAD DETAIL
   ============================================================ */
let detailTab = 'activity';
let activityFilter = 'all';
function renderLeadDetail(id) {
  const l = crm.leadById(id);
  if (!l) return `${pageHeader({ title: 'Lead not found', back: { path: 'crm/leads', label: 'Leads' } })}${emptyState({ title: 'This lead no longer exists', desc: 'It may have been deleted. Go back to the leads list.', action: '<a class="btn btn-primary" href="#/crm/leads">All leads</a>' })}`;
  setCrumb(l.company || l.name);
  const sc = crm.scoreLead(l);
  const nf = crm.nextFollowUp(l.id);
  const fus = crm.followUpsFor(l.id).sort((a, b) => b.due.localeCompare(a.due));
  const quotes = db.quotations.filter(q => q.leadId === l.id || (l.customerId && q.customerId === l.customerId));
  const camp = db.campaigns.find(c => c.id === l.campaignId);
  const acts = l.activities.filter(a => activityFilter === 'all' || a.type === activityFilter);
  const si = crm.stageIndex(l.stage);

  onMount(root => {
    initTabs(root, t => { detailTab = t; });
    root.querySelector('#btnLog').onclick = () => openActivityForm(l.id);
    root.querySelector('#btnFU').onclick = () => openFollowUpForm({ leadId: l.id });
    root.querySelector('#btnEdit').onclick = () => openLeadForm(l);
    root.querySelector('#btnMore').onclick = e => menu(e.currentTarget, [
      { label: l.customerId ? 'Open customer' : 'Convert to customer', icon: 'user-check', onClick: () => l.customerId ? navigate(`sales/customers/${l.customerId}`) : doConvert(l, false) },
      { label: 'Create quotation', icon: 'file-text', onClick: () => doConvert(l, true) },
      'sep',
      { label: 'Mark as won', icon: 'check-circle', onClick: () => requestStageChange(l.id, 'Won') },
      { label: 'Mark as lost', icon: 'x-circle', onClick: () => requestStageChange(l.id, 'Lost') },
      'sep',
      { label: 'Delete lead', icon: 'trash', danger: true, onClick: () => confirmDelete(l) },
    ]);
    root.querySelectorAll('[data-stage-go]').forEach(b => b.onclick = () => requestStageChange(l.id, b.dataset.stageGo));
    root.querySelectorAll('[data-afilter]').forEach(b => b.onclick = () => { activityFilter = b.dataset.afilter; refresh(); });
    // quick composer
    let ctype = 'call';
    root.querySelectorAll('[data-ctype]').forEach(b => b.onclick = () => { ctype = b.dataset.ctype; root.querySelectorAll('[data-ctype]').forEach(x => x.classList.toggle('active', x === b)); root.querySelector('#cOutcomeWrap').classList.toggle('hidden', ctype !== 'call'); root.querySelector('#cBody').placeholder = PLACEHOLDER[ctype]; });
    root.querySelector('#cSave').onclick = () => {
      const body = root.querySelector('#cBody').value.trim();
      if (!body) { root.querySelector('#cBody').focus(); root.querySelector('#cErr').textContent = 'Write a short summary before saving.'; return; }
      crm.addActivity(l.id, { type: ctype, subject: { call: 'Call', email: 'Email', meeting: 'Meeting', whatsapp: 'WhatsApp message', note: 'Note' }[ctype], body, outcome: ctype === 'call' ? root.querySelector('#cOutcome').value : '' });
      toast('Activity logged', `${crm.ACTIVITY_TYPES[ctype]} added to timeline`, 'success', 1600);
      refresh();
    };
    root.querySelectorAll('[data-fu-done]').forEach(b => b.onclick = () => completeFlow(b.dataset.fuDone));
    root.querySelectorAll('[data-fu-move]').forEach(b => b.onclick = () => rescheduleFlow(b.dataset.fuMove));
    root.querySelectorAll('[data-fu-del]').forEach(b => b.onclick = async () => { if (await confirmDialog({ title: 'Delete follow-up?', message: 'It will be removed from the calendar.', confirmText: 'Delete', variant: 'danger' })) { crm.deleteFollowUp(b.dataset.fuDel); refresh(); } });
    root.querySelector('[data-wa]')?.addEventListener('click', () => toast('Opening WhatsApp', 'Messages sent there are not tracked automatically — log a summary here afterwards.', 'info', 4500));
  });

  const PLACEHOLDER = { call: 'What was discussed? Next steps?', email: 'Paste or summarise the email…', meeting: 'Who attended, what was agreed…', whatsapp: 'Summarise the WhatsApp conversation…', note: 'Internal note for the team…' };
  const tel = (l.phone || '').replace(/[^\d+]/g, '');
  const wa = tel.replace(/^\+/, '');

  return `
    ${pageHeader({
      back: { path: 'crm/leads', label: 'All leads' },
      title: esc(l.company || l.name),
      subtitle: `${esc(l.name)}${l.title ? ' · ' + esc(l.title) : ''}${l.city ? ' · ' + esc(l.city) : ''} · <span class="mono">${l.id}</span>`,
      actions: `
        <button class="btn btn-secondary" id="btnLog">${icon('edit', 15)} Log activity</button>
        <button class="btn btn-secondary" id="btnFU">${icon('calendar-check', 15)} Schedule follow-up</button>
        <button class="btn btn-secondary" id="btnEdit">${icon('edit', 15)} Edit</button>
        <button class="btn btn-secondary btn-icon" id="btnMore" aria-label="More actions" style="width:34px;height:34px">${icon('more-horizontal', 16)}</button>`,
    })}
    <div class="stage-path" role="group" aria-label="Lead stage">
      ${LEAD_STAGES.filter(s => s !== 'Lost' || l.stage === 'Lost').map((s, i) => `<button data-stage-go="${s}" class="${l.stage === 'Lost' && s === 'Lost' ? 'lost' : s === l.stage ? 'current' : (i < si && l.stage !== 'Lost') || (l.stage === 'Lost' && i <= (l.reached || 0)) ? 'done' : ''}" title="Move to ${s}" aria-pressed="${s === l.stage}">${s}</button>`).join('')}
      ${l.stage !== 'Lost' ? `<button data-stage-go="Lost" style="flex:0 0 auto;min-width:72px" title="Mark as lost">Lost</button>` : ''}
    </div>
    ${l.stage === 'Lost' ? `<div class="notice warning">${icon('alert-triangle', 16)}<div><b>Lost on ${fmtDate(l.closedOn)}.</b> ${esc(l.lostReason)}. Move it back to any stage to reopen.</div></div>` : ''}
    ${l.stage === 'Won' ? `<div class="notice">${icon('check-circle', 16)}<div><b>Won on ${fmtDate(l.closedOn)}.</b> ${l.customerId ? `Customer record <a href="#/sales/customers/${l.customerId}">${l.customerId}</a>.` : 'Not yet linked to a customer — use “Convert to customer”.'}</div></div>` : ''}

    <div class="grid grid-main-side">
      <div class="stack">
        <div class="card">
          <div class="card-body" style="padding-bottom:6px">
            <div class="tabs">
              <button class="tab ${detailTab === 'activity' ? 'active' : ''}" data-tab="activity">Activity <span class="count-badge">${l.activities.length}</span></button>
              <button class="tab ${detailTab === 'followups' ? 'active' : ''}" data-tab="followups">Follow-ups <span class="count-badge">${fus.filter(f => !f.done).length}</span></button>
              <button class="tab ${detailTab === 'details' ? 'active' : ''}" data-tab="details">Details</button>
              <button class="tab ${detailTab === 'quotes' ? 'active' : ''}" data-tab="quotes">Quotations <span class="count-badge">${quotes.length}</span></button>
            </div>

            <div class="tab-panel ${detailTab === 'activity' ? 'active' : ''}" data-panel="activity">
              <div style="border:1px solid var(--border);border-radius:var(--radius-md);padding:12px;margin-bottom:18px;background:var(--surface-alt)">
                <div class="segmented mb-2" role="group" aria-label="Activity type">
                  ${[['call', 'phone', 'Call'], ['email', 'mail', 'Email'], ['meeting', 'users', 'Meeting'], ['whatsapp', 'message-circle', 'WhatsApp'], ['note', 'edit', 'Note']].map(([k, ic, lb], i) => `<button data-ctype="${k}" class="${i === 0 ? 'active' : ''}">${icon(ic, 13)} ${lb}</button>`).join('')}
                </div>
                <textarea class="textarea" id="cBody" rows="2" placeholder="${PLACEHOLDER.call}" aria-label="Activity summary"></textarea>
                <div class="flex items-center gap-2 mt-2 flex-wrap">
                  <span id="cOutcomeWrap"><select class="select input-sm" id="cOutcome" style="width:auto" aria-label="Call outcome"><option>Connected</option><option>No answer</option><option>Left voicemail</option><option>Wrong number</option></select></span>
                  <span class="text-xs text-critical" id="cErr"></span><span class="flex-1"></span>
                  <button class="btn btn-primary btn-sm" id="cSave">Log activity</button>
                </div>
              </div>
              <div class="flex gap-2 flex-wrap mb-3">
                ${[['all', 'All'], ['call', 'Calls'], ['email', 'Emails'], ['meeting', 'Meetings'], ['whatsapp', 'WhatsApp'], ['note', 'Notes'], ['status', 'Changes']].map(([k, lb]) => `<button class="btn btn-sm ${activityFilter === k ? 'btn-secondary' : 'btn-ghost'}" data-afilter="${k}">${lb} ${k === 'all' ? '' : `<span class="count-badge">${l.activities.filter(a => a.type === k).length}</span>`}</button>`).join('')}
              </div>
              ${acts.length ? `<div class="timeline">${acts.map(a => `
                <div class="tl-item">
                  <span class="icon-tile ${a.type === 'status' ? '' : 'brand'}">${icon(crm.ACTIVITY_ICONS[a.type] || 'info', 15)}</span>
                  <div><div class="tl-head"><b>${esc(a.subject)}</b>${a.outcome ? `<span class="tag">${esc(a.outcome)}</span>` : ''}${a.type === 'whatsapp' ? '<span class="demo-badge" title="WhatsApp is not connected; this was logged manually">Logged manually</span>' : ''}<span class="tl-time">${fmtDateTime(a.date)} · ${esc(a.by)}</span></div>
                  ${a.body ? `<div class="tl-body">${esc(a.body)}</div>` : ''}</div>
                </div>`).join('')}</div>` : emptyState({ title: 'No activity of this type', desc: 'Log calls, emails and meetings above to build the history.', iconName: 'activity' })}
            </div>

            <div class="tab-panel ${detailTab === 'followups' ? 'active' : ''}" data-panel="followups">
              ${fus.length ? `<div class="list">${fus.map(f => followUpRow(f, false)).join('')}</div>` : emptyState({ title: 'No follow-ups yet', desc: 'Schedule the next call or meeting so this lead does not go cold.', iconName: 'calendar', action: '<button class="btn btn-primary btn-sm" onclick="document.getElementById(\'btnFU\').click()">Schedule follow-up</button>' })}
            </div>

            <div class="tab-panel ${detailTab === 'details' ? 'active' : ''}" data-panel="details">
              <dl class="dl" style="margin-bottom:16px">
                <dt>Requirement</dt><dd>${esc(l.requirement) || '—'}</dd>
                <dt>Industry</dt><dd>${esc(l.industry) || '—'}</dd>
                <dt>Priority</dt><dd>${esc(l.priority)}</dd>
                <dt>Captured via</dt><dd>${esc(l.captureChannel || 'Imported (demo data)')}</dd>
                <dt>Created</dt><dd>${fmtDateTime(l.created)}</dd>
                <dt>Tags</dt><dd>${l.tags?.length ? l.tags.map(t => `<span class="tag">${esc(t)}</span>`).join(' ') : '—'}</dd>
                ${l.lostReason ? `<dt>Lost reason</dt><dd>${esc(l.lostReason)}</dd>` : ''}
              </dl>
            </div>

            <div class="tab-panel ${detailTab === 'quotes' ? 'active' : ''}" data-panel="quotes">
              ${quotes.length ? `<div class="list">${quotes.map(q => `<a class="list-row clickable" href="#/sales/quotations/${q.id}" style="color:inherit;padding:10px 8px"><span class="icon-tile">${icon('file-text', 15)}</span><div class="grow"><div class="title">${q.id} · ${fmtCurrencyINR(q.value)}</div><div class="sub">${fmtDate(q.date)} · valid until ${fmtDate(q.expiry)}</div></div>${autoChip(q.status)}</a>`).join('')}</div>`
                : emptyState({ title: 'No quotations yet', desc: 'Create a quotation to move this lead to the Proposal stage.', iconName: 'file-text', action: `<button class="btn btn-primary btn-sm" id="btnQuoteEmpty">Create quotation</button>` })}
            </div>
          </div>
        </div>
      </div>

      <div class="stack">
        <div class="card">
          <div class="card-header"><div class="card-title">Next follow-up</div></div>
          <div class="card-body">
            ${nf ? `
              <div class="flex gap-3 items-start">
                <span class="icon-tile ${crm.followUpState(nf) === 'overdue' ? 'critical' : 'brand'}">${icon(crm.ACTIVITY_ICONS[nf.type] || 'calendar', 16)}</span>
                <div class="flex-1"><div class="fw-600 text-sm">${esc(nf.title)}</div>
                  <div class="text-xs ${crm.followUpState(nf) === 'overdue' ? 'text-critical' : 'text-muted'}">${esc(nf.type)} · ${fmtDateTime(nf.due)} · ${relDay(nf.due, { past: 'overdue' })}</div></div>
              </div>
              <div class="flex gap-2 mt-3"><button class="btn btn-primary btn-sm" data-fu-done="${nf.id}">${icon('check', 13)} Mark done</button><button class="btn btn-secondary btn-sm" data-fu-move="${nf.id}">Reschedule</button></div>`
              : crm.isOpen(l) ? `<div class="text-sm text-warning mb-3">${icon('alert-triangle', 14)} Nothing scheduled — this lead may go cold.</div><button class="btn btn-primary btn-sm" onclick="document.getElementById('btnFU').click()">Schedule follow-up</button>` : '<div class="text-sm text-muted">Lead is closed.</div>'}
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Lead score</div>${scoreBadge(l)}</div>
          <div class="card-body">
            ${sc.parts.map(p => `<div class="mb-3"><div class="flex justify-between text-xs mb-2"><span>${p.label} <span class="text-faint">· ${esc(p.why)}</span></span><b class="tnum">${p.points}/${p.max}</b></div><div class="score-bar"><span style="width:${(p.points / p.max) * 100}%"></span></div></div>`).join('')}
            <div class="text-xs text-faint">Rule-based score (0–100). Hot ≥ 70, warm 45–69. Rules are listed in Settings → CRM.</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Deal</div>${stageChip(l.stage)}</div>
          <div class="card-body">
            <dl class="dl">
              <dt>Expected value</dt><dd class="tnum">${fmtCurrencyINR(l.value, false)}</dd>
              <dt>Win probability</dt><dd>${crm.STAGE_PROB[l.stage]}% <span class="text-faint text-xs">(by stage)</span></dd>
              <dt>Expected close</dt><dd>${fmtDate(l.expectedClose || l.closedOn)}</dd>
              <dt>Owner</dt><dd><span class="person">${avatar(l.owner)} ${esc(l.owner)}</span></dd>
              <dt>Source</dt><dd>${esc(l.source)}</dd>
              <dt>Campaign</dt><dd>${camp ? `<a href="#/crm/campaigns">${esc(camp.name)}</a>` : '—'}</dd>
              <dt>Customer</dt><dd>${l.customerId ? `<a href="#/sales/customers/${l.customerId}">${l.customerId}</a>` : '—'}</dd>
            </dl>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Contact</div></div>
          <div class="card-body">
            <div class="flex items-center gap-3 mb-3">${avatar(l.name, 'md')}<div><div class="fw-600 text-sm">${esc(l.name)}</div><div class="text-xs text-muted">${esc(l.title || '')}</div></div></div>
            <div class="list">
              <div class="list-row"><span class="icon-tile">${icon('phone', 14)}</span><div class="grow text-sm">${esc(l.phone) || '—'}</div>${tel ? `<a class="btn btn-ghost btn-sm" href="tel:${tel}">Call</a>` : ''}</div>
              <div class="list-row"><span class="icon-tile">${icon('mail', 14)}</span><div class="grow text-sm truncate">${esc(l.email) || '—'}</div>${l.email ? `<a class="btn btn-ghost btn-sm" href="mailto:${esc(l.email)}">Email</a>` : ''}</div>
              <div class="list-row"><span class="icon-tile">${icon('message-circle', 14)}</span><div class="grow text-sm">WhatsApp</div>${wa ? `<a class="btn btn-ghost btn-sm" data-wa href="https://wa.me/${wa}" target="_blank" rel="noopener">Open</a>` : ''}</div>
            </div>
            <div class="text-xs text-faint mt-2">Call, email and WhatsApp open your device's apps. They are not connected to the ERP yet, so log the outcome in the activity box.</div>
          </div>
        </div>
      </div>
    </div>`;
}
onMountDelegates();
function onMountDelegates() {
  document.addEventListener('click', e => {
    if (e.target.id === 'btnQuoteEmpty') { const id = location.hash.split('/').pop(); const l = crm.leadById(id); if (l) doConvert(l, true); }
  });
}
function doConvert(l, withQuote) {
  const { customer, quotation } = crm.convertLead(l.id, { createQuote: withQuote });
  toast(withQuote ? 'Quotation drafted' : 'Converted to customer', withQuote ? `${quotation.id} for ${customer.name}` : `${customer.name} (${customer.id})`, 'success');
  if (withQuote) navigate(`sales/quotations/${quotation.id}`); else refresh();
}

/* ============================================================
   ACTIVITY + FOLLOW-UP FORMS
   ============================================================ */
const leadOptions = () => db.leads.filter(crm.isOpen).map(l => ({ value: l.id, label: `${l.company || l.name} — ${l.name}` }));
export function openActivityForm(leadId) {
  formModal({
    title: 'Log activity', submitLabel: 'Log activity',
    fields: [
      ...(leadId ? [] : [{ name: 'leadId', label: 'Lead', type: 'select', required: true, options: leadOptions(), searchable: true }]),
      { name: 'type', label: 'Type', type: 'select', required: true, value: 'call', options: [{ value: 'call', label: 'Call' }, { value: 'email', label: 'Email' }, { value: 'meeting', label: 'Meeting' }, { value: 'whatsapp', label: 'WhatsApp (logged manually)' }, { value: 'note', label: 'Note' }] },
      { name: 'subject', label: 'Subject', placeholder: 'e.g. Discussed revised pricing' },
      { name: 'date', label: 'When', type: 'datetime-local', required: true, value: toLocalInput(new Date()) },
      { name: 'body', label: 'Summary', type: 'textarea', required: true, placeholder: 'What happened and what are the next steps?' },
    ],
    onSubmit: d => { crm.addActivity(leadId || d.leadId, d); toast('Activity logged', '', 'success', 1500); refresh(); },
  });
}
export function openFollowUpForm({ leadId } = {}) {
  formModal({
    title: 'Schedule follow-up', submitLabel: 'Schedule',
    fields: [
      ...(leadId ? [] : [{ name: 'leadId', label: 'Lead', type: 'select', required: true, options: leadOptions(), searchable: true }]),
      { name: 'type', label: 'Type', type: 'select', required: true, value: 'Call', options: ['Call', 'Meeting', 'Email', 'WhatsApp', 'Task'] },
      { name: 'title', label: 'Next action', required: true, placeholder: 'e.g. Send revised quotation' },
      { name: 'due', label: 'Due', type: 'datetime-local', required: true, value: toLocalInput(new Date(Date.now() + 864e5).setHours(11, 0, 0, 0)), validate: v => new Date(v) < new Date(Date.now() - 6e4) ? 'Pick a time in the future' : '' },
      { name: 'owner', label: 'Assigned to', type: 'select', required: true, value: (leadId && crm.leadById(leadId)?.owner) || window.__session?.name, options: [...new Set([...SALES_REPS, window.__session?.name].filter(Boolean))] },
      { name: 'note', label: 'Note', type: 'textarea' },
    ],
    onSubmit: d => { crm.addFollowUp({ ...d, leadId: leadId || d.leadId }); toast('Follow-up scheduled', `${d.type} · ${fmtDateTime(d.due)}`, 'success'); refresh(); },
  });
}
function completeFlow(id) {
  const f = db.followUps.find(x => x.id === id);
  formModal({
    title: 'Complete follow-up', submitLabel: 'Mark done',
    intro: esc(f?.title || ''),
    fields: [
      { name: 'outcome', label: 'Outcome', type: 'textarea', required: true, placeholder: 'e.g. Customer confirmed site visit on Friday' },
      { name: 'next', label: 'Schedule the next follow-up', type: 'checkbox', value: true },
    ],
    onSubmit: d => {
      crm.completeFollowUp(id, d.outcome);
      toast('Follow-up done', 'Added to the activity timeline', 'success', 1600);
      if (d.next && crm.isOpen(crm.leadById(f.leadId))) { setTimeout(() => openFollowUpForm({ leadId: f.leadId }), 50); }
      refresh();
    },
  });
}
function rescheduleFlow(id) {
  const f = db.followUps.find(x => x.id === id);
  formModal({
    title: 'Reschedule follow-up', submitLabel: 'Reschedule',
    fields: [{ name: 'due', label: 'New date & time', type: 'datetime-local', required: true, value: toLocalInput(new Date(Math.max(Date.now() + 864e5, new Date(f.due).getTime()))) }],
    onSubmit: d => { crm.rescheduleFollowUp(id, d.due); toast('Rescheduled', fmtDateTime(d.due), 'success', 1500); refresh(); },
  });
}
function followUpRow(f, showLead = true) {
  const l = crm.leadById(f.leadId);
  const st = crm.followUpState(f);
  return `
    <div class="list-row" style="padding:10px 4px">
      <span class="icon-tile ${st === 'overdue' ? 'critical' : st === 'done' ? 'success' : st === 'today' ? 'attention' : 'brand'}">${icon(st === 'done' ? 'check' : crm.ACTIVITY_ICONS[f.type] || 'calendar', 15)}</span>
      <div class="grow">
        <div class="title">${esc(f.title)} ${showLead && l ? `· <a href="#/crm/leads/${l.id}">${esc(l.company || l.name)}</a>` : ''}</div>
        <div class="sub ${st === 'overdue' ? 'text-critical' : ''}">${esc(f.type)} · ${fmtDateTime(f.due)} · ${st === 'done' ? 'Done' + (f.note ? ' — ' + esc(f.note) : '') : relDay(f.due, { past: 'overdue' })} · ${esc(f.owner)}</div>
      </div>
      ${st !== 'done' ? `<button class="btn btn-secondary btn-sm" data-fu-done="${f.id}">${icon('check', 13)} Done</button><button class="btn btn-ghost btn-sm" data-fu-move="${f.id}">Reschedule</button>` : ''}
      <button class="btn-icon btn-sm" data-fu-del="${f.id}" aria-label="Delete follow-up">${icon('trash', 14)}</button>
    </div>`;
}

/* ============================================================
   PIPELINE
   ============================================================ */
let pipeOwner = '', pipeSource = '';
function renderPipeline() {
  const open = db.leads.filter(crm.isOpen).filter(l => (!pipeOwner || l.owner === pipeOwner) && (!pipeSource || l.source === pipeSource));
  const total = open.reduce((s, l) => s + l.value, 0);
  const weighted = open.reduce((s, l) => s + l.value * crm.STAGE_PROB[l.stage] / 100, 0);
  const wonQ = db.leads.filter(l => l.stage === 'Won' && l.closedOn && (Date.now() - new Date(l.closedOn)) < 90 * 864e5 && (!pipeOwner || l.owner === pipeOwner));
  onMount(() => {
    mountBoard('#board', db.leads, { filterOwner: pipeOwner, filterSource: pipeSource });
    document.getElementById('pOwner').onchange = e => { pipeOwner = e.target.value; refresh(); };
    document.getElementById('pSource').onchange = e => { pipeSource = e.target.value; refresh(); };
    document.getElementById('btnNewDeal').onclick = () => openLeadForm();
  });
  return `
    ${pageHeader({ title: 'Sales pipeline', subtitle: 'Drag a card to move it between stages. On phones, use the stage menu on each card.', actions: `<button class="btn btn-primary" id="btnNewDeal">${icon('plus', 15)} New lead</button>` })}
    <div class="grid grid-kpi mb-4">
      <div class="kpi"><div class="kpi-label">Open pipeline</div><div class="kpi-value">${fmtCurrencyINR(total)}</div><div class="kpi-sub">${open.length} open leads & opportunities</div></div>
      <div class="kpi"><div class="kpi-label">Weighted forecast</div><div class="kpi-value">${fmtCurrencyINR(weighted)}</div><div class="kpi-sub">Value × stage probability</div></div>
      <div class="kpi"><div class="kpi-label">Won · last 90 days</div><div class="kpi-value">${fmtCurrencyINR(wonQ.reduce((s, l) => s + l.value, 0))}</div><div class="kpi-sub">${wonQ.length} deals closed</div></div>
      <div class="kpi"><div class="kpi-label">Average deal size</div><div class="kpi-value">${fmtCurrencyINR(open.length ? total / open.length : 0)}</div><div class="kpi-sub">Across open pipeline</div></div>
    </div>
    <div class="table-toolbar">
      <select class="select" id="pOwner" aria-label="Owner" style="width:auto"><option value="">All owners</option>${SALES_REPS.map(r => `<option ${r === pipeOwner ? 'selected' : ''}>${r}</option>`).join('')}</select>
      <select class="select" id="pSource" aria-label="Source" style="width:auto"><option value="">All sources</option>${LEAD_SOURCES.map(r => `<option ${r === pipeSource ? 'selected' : ''}>${r}</option>`).join('')}</select>
      <span class="spacer"></span><span class="table-meta">Cards sorted by lead score · Won and Lost show all-time</span>
    </div>
    <div id="board"></div>`;
}

/* ============================================================
   OPPORTUNITIES — qualified leads with money attached
   ============================================================ */
function renderOpportunities() {
  const opps = db.leads.filter(crm.isOpportunity);
  const total = opps.reduce((s, l) => s + l.value, 0);
  const weighted = opps.reduce((s, l) => s + l.value * crm.STAGE_PROB[l.stage] / 100, 0);
  const closing30 = opps.filter(l => l.expectedClose && (new Date(l.expectedClose) - Date.now()) < 30 * 864e5);
  onMount(() => smartTable('#oppTable', {
    rows: () => db.leads.filter(l => crm.isOpportunity(l) || ['Won', 'Lost'].includes(l.stage) && l.reached >= 2),
    exportName: 'opportunities', noun: ['opportunity', 'opportunities'],
    search: { keys: ['company', 'name', 'requirement', 'id'] },
    filters: [
      { key: 'stage', label: 'Stage', value: '', options: ['Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] },
      { key: 'owner', label: 'Owner', options: SALES_REPS },
      { key: 'state', label: 'Status', value: 'open', options: [{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }], match: (r, v) => v === 'open' ? crm.isOpen(r) : !crm.isOpen(r) },
    ],
    initialSort: { key: 'weighted', dir: 'desc' },
    rowClick: r => navigate(`crm/leads/${r.id}`),
    columns: [
      { label: 'Opportunity', key: 'company', render: r => `<div class="cell-title">${esc(r.company)}</div><div class="cell-sub truncate" style="max-width:260px">${esc(r.requirement || '')}</div>` },
      { label: 'Stage', key: 'stage', render: r => stageChip(r.stage), sort: r => crm.stageIndex(r.stage) },
      { label: 'Value', key: 'value', align: 'right', render: r => fmtCurrencyINR(r.value) },
      { label: 'Probability', key: 'prob', align: 'right', render: r => `${crm.STAGE_PROB[r.stage]}%`, sort: r => crm.STAGE_PROB[r.stage] },
      { label: 'Weighted', key: 'weighted', align: 'right', render: r => fmtCurrencyINR(r.value * crm.STAGE_PROB[r.stage] / 100), sort: r => r.value * crm.STAGE_PROB[r.stage] / 100, csv: r => Math.round(r.value * crm.STAGE_PROB[r.stage] / 100) },
      { label: 'Expected close', key: 'expectedClose', render: r => r.expectedClose ? `<span class="${new Date(r.expectedClose) < new Date() && crm.isOpen(r) ? 'text-critical' : ''}">${fmtDate(r.expectedClose)}</span>` : fmtDate(r.closedOn) },
      { label: 'Owner', key: 'owner', render: r => person(r.owner) },
      { label: 'Score', key: 'score', render: r => scoreBadge(r, false), sort: r => crm.scoreLead(r).total },
    ],
    rowActions: r => [
      { label: 'Open', icon: 'eye', onClick: () => navigate(`crm/leads/${r.id}`) },
      { label: 'Create quotation', icon: 'file-text', onClick: () => doConvert(r, true) },
      { label: 'Move to Proposal', icon: 'arrow-right', onClick: () => requestStageChange(r.id, 'Proposal'), disabled: r.stage === 'Proposal' },
      { label: 'Move to Negotiation', icon: 'arrow-right', onClick: () => requestStageChange(r.id, 'Negotiation'), disabled: r.stage === 'Negotiation' },
      { label: 'Mark as won', icon: 'check-circle', onClick: () => requestStageChange(r.id, 'Won') },
      { label: 'Mark as lost', icon: 'x-circle', onClick: () => requestStageChange(r.id, 'Lost') },
    ],
  }));
  return `
    ${pageHeader({ title: 'Opportunities', subtitle: 'Qualified leads with a deal value — Qualified, Proposal and Negotiation stages.', actions: `<a class="btn btn-secondary" href="#/crm/pipeline">${icon('columns', 15)} Pipeline board</a>` })}
    <div class="grid grid-kpi mb-4">
      <div class="kpi"><div class="kpi-label">Open opportunities</div><div class="kpi-value">${opps.length}</div><div class="kpi-sub">${fmtCurrencyINR(total)} total value</div></div>
      <div class="kpi"><div class="kpi-label">Weighted forecast</div><div class="kpi-value">${fmtCurrencyINR(weighted)}</div><div class="kpi-sub">Qualified 25% · Proposal 50% · Negotiation 75%</div></div>
      <div class="kpi"><div class="kpi-label">Closing in 30 days</div><div class="kpi-value">${closing30.length}</div><div class="kpi-sub">${fmtCurrencyINR(closing30.reduce((s, l) => s + l.value, 0))}</div></div>
      <div class="kpi"><div class="kpi-label">Win rate (all time)</div><div class="kpi-value">${crm.rate(db.leads.filter(l => l.stage === 'Won').length, db.leads.filter(l => ['Won', 'Lost'].includes(l.stage)).length)}%</div><div class="kpi-sub">Won ÷ (won + lost)</div></div>
    </div>
    <div id="oppTable"></div>`;
}

/* ============================================================
   FOLLOW-UPS — list tabs + month calendar
   ============================================================ */
let fuView = 'list', fuTab = 'overdue', calMonth = null;
function renderFollowUps() {
  const all = db.followUps;
  const counts = { overdue: 0, today: 0, upcoming: 0, done: 0 };
  all.forEach(f => counts[crm.followUpState(f)]++);
  const mine = all.filter(f => f.owner === window.__session?.name && crm.followUpState(f) !== 'done').length;
  onMount(root => {
    root.querySelectorAll('[data-fuview]').forEach(b => b.onclick = () => { fuView = b.dataset.fuview; refresh(); });
    root.querySelector('#btnNewFU').onclick = () => openFollowUpForm();
    if (fuView === 'list') {
      root.querySelectorAll('[data-futab]').forEach(b => b.onclick = () => { fuTab = b.dataset.futab; refresh(); });
      smartTable('#fuTable', {
        rows: () => db.followUps.filter(f => crm.followUpState(f) === fuTab),
        noun: ['follow-up', 'follow-ups'], exportName: 'follow-ups',
        search: { keys: [r => crm.leadById(r.leadId)?.company, 'title', 'owner', 'type'] },
        filters: [{ key: 'owner', label: 'Owner', options: SALES_REPS }, { key: 'type', label: 'Type', options: ['Call', 'Meeting', 'Email', 'WhatsApp', 'Task'] }],
        initialSort: { key: 'due', dir: fuTab === 'done' ? 'desc' : 'asc' },
        pageSize: 25,
        columns: [
          { label: 'Due', key: 'due', render: r => `<div class="cell-title ${crm.followUpState(r) === 'overdue' ? 'text-critical' : ''}">${relDay(r.due, { past: 'overdue' })}</div><div class="cell-sub">${fmtDateTime(r.due)}</div>` },
          { label: 'Action', key: 'title', render: r => `<span class="person">${icon(crm.ACTIVITY_ICONS[r.type] || 'calendar', 14)} <span><div class="cell-title">${esc(r.title)}</div><div class="cell-sub">${esc(r.type)}</div></span></span>` },
          { label: 'Lead', key: 'lead', render: r => { const l = crm.leadById(r.leadId); return l ? `<a href="#/crm/leads/${l.id}">${esc(l.company || l.name)}</a><div class="cell-sub">${esc(l.name)} · ${esc(l.phone || '')}</div>` : '—'; }, sort: r => crm.leadById(r.leadId)?.company, csv: r => crm.leadById(r.leadId)?.company },
          { label: 'Score', key: 'score', render: r => { const l = crm.leadById(r.leadId); return l ? scoreBadge(l, false) : ''; }, sort: r => crm.leadById(r.leadId) ? crm.scoreLead(crm.leadById(r.leadId)).total : 0 },
          { label: 'Owner', key: 'owner', render: r => person(r.owner) },
          { label: '', key: 'act', sort: false, csv: false, render: r => crm.followUpState(r) === 'done' ? `<span class="text-xs text-muted">${esc(r.note || 'Done')}</span>` : `<div class="flex gap-1 justify-end"><button class="btn btn-secondary btn-sm" data-fu-done="${r.id}">${icon('check', 13)} Done</button><button class="btn btn-ghost btn-sm" data-fu-move="${r.id}">Reschedule</button></div>` },
        ],
        empty: { title: fuTab === 'overdue' ? 'Nothing overdue' : 'No follow-ups here', desc: fuTab === 'overdue' ? 'Every lead has been contacted on time.' : 'Schedule follow-ups from a lead page or with “Schedule follow-up”.', icon: 'calendar-check' },
      });
    } else mountCalendar(root);
    root.addEventListener('click', e => {
      const d = e.target.closest('[data-fu-done]'); if (d) { e.stopPropagation(); completeFlow(d.dataset.fuDone); }
      const mv = e.target.closest('[data-fu-move]'); if (mv) { e.stopPropagation(); rescheduleFlow(mv.dataset.fuMove); }
    });
  });
  return `
    ${pageHeader({
      title: 'Follow-ups',
      subtitle: `${counts.overdue ? `<span class="text-critical">${counts.overdue} overdue</span> · ` : ''}${counts.today} due today · ${counts.upcoming} upcoming${mine ? ` · ${mine} assigned to you` : ''}`,
      actions: `<div class="segmented"><button data-fuview="list" class="${fuView === 'list' ? 'active' : ''}">${icon('list', 14)} List</button><button data-fuview="calendar" class="${fuView === 'calendar' ? 'active' : ''}">${icon('calendar', 14)} Calendar</button></div>
        <button class="btn btn-primary" id="btnNewFU">${icon('plus', 15)} Schedule follow-up</button>`,
    })}
    ${fuView === 'list' ? `
      <div class="tabs">
        ${[['overdue', 'Overdue'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['done', 'Completed']].map(([k, lb]) => `<button class="tab ${fuTab === k ? 'active' : ''}" data-futab="${k}">${lb} <span class="count-badge ${k === 'overdue' && counts.overdue ? 'alert' : ''}">${counts[k]}</span></button>`).join('')}
      </div>
      <div id="fuTable"></div>` : `<div class="card"><div class="card-body" id="calHost"></div></div>`}`;
}
function mountCalendar(root) {
  const host = root.querySelector('#calHost');
  const now = new Date();
  if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const draw = () => {
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    const start = new Date(y, m, 1); const offset = (start.getDay() + 6) % 7; // Monday first
    const gridStart = new Date(y, m, 1 - offset);
    const cells = [];
    for (let i = 0; i < 42; i++) cells.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
    const key = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const byDay = {};
    db.followUps.forEach(f => { const d = new Date(f.due); (byDay[key(d)] = byDay[key(d)] || []).push(f); });
    const tk = key(now);
    host.innerHTML = `
      <div class="cal-head">
        <button class="btn btn-secondary btn-icon" data-cal="-1" aria-label="Previous month">${icon('chevron-left', 16)}</button>
        <button class="btn btn-secondary btn-icon" data-cal="1" aria-label="Next month">${icon('chevron-right', 16)}</button>
        <div class="cal-title">${calMonth.toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</div>
        <button class="btn btn-ghost btn-sm" data-cal="0">Today</button>
        <span class="flex-1"></span>
        <span class="legend" style="margin:0"><span><i style="background:var(--brand-primary)"></i>Scheduled</span><span><i style="background:var(--critical)"></i>Overdue</span><span><i style="background:var(--chart-muted)"></i>Done</span></span>
      </div>
      <div class="cal-grid" role="grid">
        ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="cal-dow" role="columnheader">${d}</div>`).join('')}
        ${cells.map(d => { const evs = (byDay[key(d)] || []).sort((a, b) => a.due.localeCompare(b.due)); return `
          <div class="cal-cell ${d.getMonth() !== m ? 'other' : ''} ${key(d) === tk ? 'today' : ''}" role="gridcell">
            <span class="cal-day">${d.getDate()}</span>
            ${evs.slice(0, 3).map(f => { const st = crm.followUpState(f); const l = crm.leadById(f.leadId); return `<div class="cal-ev ${st === 'overdue' ? 'overdue' : st === 'done' ? 'done' : ''}" data-ev="${f.id}" title="${esc(f.title)} — ${esc(l?.company || '')}">${new Date(f.due).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} ${esc(l?.company || f.title)}</div>`; }).join('')}
            ${evs.length > 3 ? `<button class="cal-more link-btn" data-day="${d.toISOString()}">+${evs.length - 3} more</button>` : ''}
          </div>`; }).join('')}
      </div>`;
  };
  draw();
  host.addEventListener('click', e => {
    const c = e.target.closest('[data-cal]');
    if (c) { const v = Number(c.dataset.cal); calMonth = v === 0 ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(calMonth.getFullYear(), calMonth.getMonth() + v, 1); draw(); return; }
    const ev = e.target.closest('[data-ev]');
    if (ev) { showFollowUpDrawer([db.followUps.find(f => f.id === ev.dataset.ev)]); return; }
    const more = e.target.closest('[data-day]');
    if (more) { const d = new Date(more.dataset.day); showFollowUpDrawer(db.followUps.filter(f => new Date(f.due).toDateString() === d.toDateString())); }
  });
}
function showFollowUpDrawer(list) {
  const d = openDrawer({ title: list.length === 1 ? 'Follow-up' : `${list.length} follow-ups · ${fmtDate(list[0].due)}`, body: `<div class="list">${list.map(f => followUpRow(f)).join('')}</div>` });
  d.el.addEventListener('click', e => {
    const done = e.target.closest('[data-fu-done]'); if (done) { d.close(); completeFlow(done.dataset.fuDone); }
    const mv = e.target.closest('[data-fu-move]'); if (mv) { d.close(); rescheduleFlow(mv.dataset.fuMove); }
    const del = e.target.closest('[data-fu-del]'); if (del) { crm.deleteFollowUp(del.dataset.fuDel); d.close(); refresh(); }
    if (e.target.closest('a')) d.close();
  });
}

/* ============================================================
   CONTACTS
   ============================================================ */
function contactForm(c = null) {
  formModal({
    title: c ? `Edit ${c.name}` : 'New contact', submitLabel: c ? 'Save changes' : 'Add contact', columns: 2,
    fields: [
      { name: 'name', label: 'Full name', required: true, value: c?.name },
      { name: 'title', label: 'Job title', value: c?.title },
      { name: 'company', label: 'Company', required: true, value: c?.company },
      { name: 'customerId', label: 'Linked customer', type: 'select', value: c?.customerId, placeholder: 'Not a customer yet', options: db.customers.map(x => ({ value: x.id, label: x.name })) },
      { name: 'email', label: 'Email', type: 'email', value: c?.email },
      { name: 'phone', label: 'Phone', type: 'tel', value: c?.phone, validate: (v, d) => !v && !d.email ? 'Add a phone number or an email' : '' },
      { name: 'city', label: 'City', value: c?.city },
    ],
    secondary: c ? { label: 'Delete contact', onClick: async () => { if (!await confirmDialog({ title: `Delete ${esc(c.name)}?`, message: 'This removes the contact only — leads and customers are kept.', confirmText: 'Delete', variant: 'danger' })) return false; db.contacts.splice(db.contacts.indexOf(c), 1); logContract({ method: 'DELETE', path: `/api/crm/contacts/${c.id}`, role: window.__session?.role }); toast('Contact deleted', c.name, 'success'); refresh(); } } : null,
    onSubmit: d => {
      const type = d.customerId ? 'Customer' : 'Prospect';
      if (c) { Object.assign(c, d, { type }); logContract({ method: 'PATCH', path: `/api/crm/contacts/${c.id}`, body: d, role: window.__session?.role }); toast('Contact saved', d.name, 'success'); }
      else { const id = `CT-${1000 + db.contacts.length + 1 + Math.floor(Math.random() * 90)}`; db.contacts.unshift({ id, leadId: '', ...d, type }); logContract({ method: 'POST', path: '/api/crm/contacts', body: d, response: { id }, role: window.__session?.role }); toast('Contact added', d.name, 'success'); }
      refresh();
    },
  });
}
function renderContacts() {
  onMount(() => {
    document.getElementById('btnNewContact').onclick = () => contactForm();
    smartTable('#contactsTable', {
      rows: () => db.contacts, exportName: 'contacts', noun: ['contact', 'contacts'],
      search: { keys: ['name', 'company', 'email', 'phone', 'city', 'title'] },
      filters: [{ key: 'type', label: 'Type', options: ['Customer', 'Prospect'] }, { key: 'city', label: 'City' }],
      initialSort: { key: 'name', dir: 'asc' },
      rowClick: r => contactForm(r),
      columns: [
        { label: 'Name', key: 'name', render: r => person(r.name, r.title) },
        { label: 'Company', key: 'company', render: r => r.customerId ? `<a href="#/sales/customers/${r.customerId}">${esc(r.company)}</a>` : r.leadId ? `<a href="#/crm/leads/${r.leadId}">${esc(r.company)}</a>` : esc(r.company) },
        { label: 'Email', key: 'email', render: r => r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : '—' },
        { label: 'Phone', key: 'phone' },
        { label: 'City', key: 'city' },
        { label: 'Type', key: 'type', render: r => statusChip(r.type === 'Customer' ? 'success' : 'info', r.type) },
      ],
      rowActions: r => [
        { label: 'Edit', icon: 'edit', onClick: () => contactForm(r) },
        r.leadId ? { label: 'Open lead', icon: 'target', onClick: () => navigate(`crm/leads/${r.leadId}`) } : null,
        r.customerId ? { label: 'Open customer', icon: 'building', onClick: () => navigate(`sales/customers/${r.customerId}`) } : { label: 'Create lead from contact', icon: 'user-plus', onClick: () => openLeadForm(null, { name: r.name, company: r.company, email: r.email, phone: r.phone, city: r.city, title: r.title }) },
      ],
    });
  });
  return `${pageHeader({ title: 'Contacts', subtitle: 'People at your customers and prospects.', actions: `<button class="btn btn-primary" id="btnNewContact">${icon('plus', 15)} New contact</button>` })}<div id="contactsTable"></div>`;
}

/* ============================================================
   CAMPAIGNS
   ============================================================ */
function campaignForm(c = null) {
  formModal({
    title: c ? `Edit campaign` : 'New campaign', submitLabel: c ? 'Save changes' : 'Create campaign', columns: 2,
    secondary: c ? { label: 'Delete campaign', onClick: async () => { const n = db.leads.filter(l => l.campaignId === c.id).length; if (!await confirmDialog({ title: `Delete ${esc(c.name)}?`, message: n ? `${n} lead(s) are linked to this campaign. They will be kept, without a campaign.` : 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return false; db.leads.forEach(l => { if (l.campaignId === c.id) l.campaignId = ''; }); db.campaigns.splice(db.campaigns.indexOf(c), 1); logContract({ method: 'DELETE', path: `/api/crm/campaigns/${c.id}`, role: window.__session?.role }); toast('Campaign deleted', c.name, 'success'); refresh(); } } : null,
    fields: [
      { name: 'name', label: 'Campaign name', required: true, value: c?.name, span: 2 },
      { name: 'channel', label: 'Channel (lead source)', type: 'select', required: true, value: c?.channel, options: LEAD_SOURCES },
      { name: 'status', label: 'Status', type: 'select', required: true, value: c?.status || 'Active', options: ['Planned', 'Active', 'Completed'] },
      { name: 'start', label: 'Start date', type: 'date', required: true, value: c?.start },
      { name: 'end', label: 'End date', type: 'date', value: c?.end, validate: (v, d) => v && d.start && v < d.start ? 'End date must be after the start date' : '' },
      { name: 'budget', label: 'Budget (₹)', type: 'number', min: 0, required: true, value: c?.budget },
      { name: 'spend', label: 'Spent so far (₹)', type: 'number', min: 0, value: c?.spend ?? 0 },
    ],
    onSubmit: d => {
      d.budget = Number(d.budget); d.spend = Number(d.spend) || 0;
      if (c) Object.assign(c, d); else db.campaigns.push({ id: `CMP-${String(db.campaigns.length + 1).padStart(2, '0')}${Math.floor(Math.random() * 9)}`, ...d });
      logContract({ method: c ? 'PATCH' : 'POST', path: c ? `/api/crm/campaigns/${c.id}` : '/api/crm/campaigns', body: d, role: window.__session?.role });
      toast(c ? 'Campaign saved' : 'Campaign created', d.name, 'success'); refresh();
    },
  });
}
function renderCampaigns() {
  const stats = crm.campaignStats();
  const spend = stats.reduce((s, c) => s + c.spend, 0), leads = stats.reduce((s, c) => s + c.leads, 0), rev = stats.reduce((s, c) => s + c.revenue, 0);
  onMount(() => {
    document.getElementById('btnNewCamp').onclick = () => campaignForm();
    smartTable('#campTable', {
      rows: () => crm.campaignStats(), exportName: 'campaigns', noun: ['campaign', 'campaigns'], search: { keys: ['name', 'channel'] },
      filters: [{ key: 'status', label: 'Status', options: ['Planned', 'Active', 'Completed'] }, { key: 'channel', label: 'Channel', options: LEAD_SOURCES }],
      initialSort: { key: 'leads', dir: 'desc' },
      rowClick: r => campaignForm(db.campaigns.find(c => c.id === r.id)),
      columns: [
        { label: 'Campaign', key: 'name', render: r => `<div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${esc(r.channel)} · ${fmtDate(r.start)} – ${fmtDate(r.end)}</div>` },
        { label: 'Status', key: 'status', render: r => autoChip(r.status) },
        { label: 'Spend / budget', key: 'spend', align: 'right', render: r => `${fmtCurrencyINR(r.spend)}<div class="cell-sub">of ${fmtCurrencyINR(r.budget)}</div>` },
        { label: 'Leads', key: 'leads', align: 'right' },
        { label: 'Qualified', key: 'qualified', align: 'right' },
        { label: 'Won', key: 'won', align: 'right' },
        { label: 'Cost per lead', key: 'cpl', align: 'right', render: r => r.cpl ? fmtCurrencyINR(r.cpl) : '—' },
        { label: 'Won revenue', key: 'revenue', align: 'right', render: r => fmtCurrencyINR(r.revenue) },
        { label: 'ROI', key: 'roi', align: 'right', render: r => r.roi == null ? '—' : `<span class="${r.roi >= 0 ? 'text-success' : 'text-critical'}">${r.roi > 0 ? '+' : ''}${fmtNumber(r.roi)}%</span>` },
      ],
      rowActions: r => [{ label: 'Edit', icon: 'edit', onClick: () => campaignForm(db.campaigns.find(c => c.id === r.id)) }, { label: 'View leads', icon: 'target', onClick: () => navigate('crm/leads') }, 'sep', { label: 'Delete', icon: 'trash', danger: true, onClick: async () => { const c = db.campaigns.find(x => x.id === r.id); if (!await confirmDialog({ title: `Delete ${esc(c.name)}?`, message: 'Linked leads are kept, without a campaign.', confirmText: 'Delete', variant: 'danger' })) return; db.leads.forEach(l => { if (l.campaignId === c.id) l.campaignId = ''; }); db.campaigns.splice(db.campaigns.indexOf(c), 1); toast('Campaign deleted', c.name, 'success'); refresh(); } }],
    });
  });
  return `
    ${pageHeader({ title: 'Campaigns', subtitle: 'Marketing spend against the leads and revenue each campaign produced.', actions: `<button class="btn btn-primary" id="btnNewCamp">${icon('plus', 15)} New campaign</button>` })}
    ${demoNotice('Spend figures are entered manually. Connecting Google Ads or Meta would import spend automatically — that integration is not configured.')}
    <div class="grid grid-kpi mb-4">
      <div class="kpi"><div class="kpi-label">Total spend</div><div class="kpi-value">${fmtCurrencyINR(spend)}</div></div>
      <div class="kpi"><div class="kpi-label">Leads from campaigns</div><div class="kpi-value">${leads}</div></div>
      <div class="kpi"><div class="kpi-label">Blended cost per lead</div><div class="kpi-value">${fmtCurrencyINR(leads ? spend / leads : 0)}</div></div>
      <div class="kpi"><div class="kpi-label">Won revenue</div><div class="kpi-value">${fmtCurrencyINR(rev)}</div><div class="kpi-sub">${spend ? `${(rev / spend).toFixed(1)}× return on spend` : ''}</div></div>
    </div>
    <div id="campTable"></div>`;
}

/* ============================================================
   LEAD CAPTURE FORM
   ============================================================ */
let captureChannel = 'Website enquiry';
function renderCapture() {
  const CH = { 'Website enquiry': 'Website', 'Contact form': 'Website', 'Sales representative': 'Cold Calling', 'Marketing campaign': 'Email Campaign', 'Event / walk-in': 'Walk-in' };
  const recent = db.leads.filter(l => l.captureChannel && l.captureChannel !== 'Manual entry').slice(0, 6);
  onMount(root => {
    const form = root.querySelector('#capForm');
    root.querySelector('#capChannel').onchange = e => { captureChannel = e.target.value; refresh(); };
    form.addEventListener('submit', e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(form).entries());
      let bad = null;
      const req = { name: 'Your name', phone: 'Phone' };
      form.querySelectorAll('.field').forEach(f => f.classList.remove('has-error'));
      const err = (n, msg) => { const f = form.querySelector(`[name="${n}"]`).closest('.field'); f.classList.add('has-error'); f.querySelector('.error-msg').textContent = msg; bad = bad || f; };
      Object.keys(req).forEach(k => { if (!fd[k]?.trim()) err(k, `${req[k]} is required`); });
      if (fd.email && !/^\S+@\S+\.\S+$/.test(fd.email)) err('email', 'Enter a valid email address');
      if (fd.phone && fd.phone.replace(/\D/g, '').length < 10) err('phone', 'Enter a 10-digit mobile number');
      if (!fd.consent) err('consent', 'Please agree to be contacted');
      if (bad) { bad.querySelector('input,select,textarea')?.focus(); return; }
      const owner = SALES_REPS[db.leads.length % SALES_REPS.length]; // round-robin assignment
      const l = crm.createLead({
        name: fd.name, company: fd.company, email: fd.email, phone: fd.phone, city: fd.city, requirement: [fd.product, fd.message].filter(Boolean).join(' — '),
        source: fd.source || CH[captureChannel], campaignId: fd.campaignId, owner, value: Number(fd.budget) || 0, captureChannel,
        followUpDate: new Date(Date.now() + 2 * 3600e3).toISOString(), followUpType: 'Call', followUpTitle: 'Call back new enquiry',
      });
      toast('Enquiry received', `Lead ${l.id} created and assigned to ${owner}. A call-back is scheduled in 2 hours.`, 'success', 5000);
      refresh();
    });
    root.querySelector('#copyEmbed').onclick = () => { navigator.clipboard?.writeText(root.querySelector('#embedCode').textContent).then(() => toast('Copied', 'Embed snippet copied', 'success', 1500), () => toast('Copy not allowed', 'Select the text and copy it manually', 'warning')); };
  });
  const showSource = captureChannel === 'Sales representative' || captureChannel === 'Event / walk-in';
  return `
    ${pageHeader({ title: 'Lead capture form', subtitle: 'One form for website enquiries, contact pages, sales reps in the field and campaign landing pages. Every submission becomes a lead with an owner and a call-back task.' })}
    <div class="grid grid-main-side">
      <div class="card">
        <div class="card-header"><div><div class="card-title">Form preview</div><div class="card-subtitle">Submitting creates a real lead in this demo</div></div>
          <select class="select" id="capChannel" style="width:auto" aria-label="Capture channel">${Object.keys(CH).map(c => `<option ${c === captureChannel ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="card-body" style="max-width:640px">
          <h2 style="font-size:20px;margin-bottom:4px">${captureChannel === 'Sales representative' ? 'Log a new enquiry' : captureChannel === 'Event / walk-in' ? 'Visitor registration' : 'Tell us what you need'}</h2>
          <p class="text-muted text-sm">${captureChannel === 'Sales representative' ? 'For field reps: capture the enquiry while you are with the customer.' : 'Our team will call you back within 2 working hours.'}</p>
          <form id="capForm" class="form-grid" novalidate>
            <div class="field"><label>Your name<span class="req">*</span></label><input class="input" name="name" autocomplete="name"><span class="error-msg"></span></div>
            <div class="field"><label>Company</label><input class="input" name="company" autocomplete="organization"><span class="error-msg"></span></div>
            <div class="field"><label>Phone<span class="req">*</span></label><input class="input" name="phone" type="tel" placeholder="10-digit mobile" autocomplete="tel"><span class="error-msg"></span></div>
            <div class="field"><label>Email</label><input class="input" name="email" type="email" autocomplete="email"><span class="error-msg"></span></div>
            <div class="field"><label>City</label><input class="input" name="city"><span class="error-msg"></span></div>
            <div class="field"><label>Interested in</label><select class="select" name="product"><option value="">Choose a product…</option>${db.items.filter(i => i.sellable).map(i => `<option>${esc(i.name)}</option>`).join('')}</select><span class="error-msg"></span></div>
            ${showSource ? `<div class="field"><label>How did they hear about us?</label><select class="select" name="source">${LEAD_SOURCES.map(s => `<option ${s === CH[captureChannel] ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="error-msg"></span></div>` : ''}
            ${captureChannel === 'Marketing campaign' ? `<div class="field"><label>Campaign</label><select class="select" name="campaignId">${db.campaigns.filter(c => c.status === 'Active').map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><span class="error-msg"></span></div>` : ''}
            <div class="field"><label>Approx. budget (₹)</label><input class="input" name="budget" type="number" min="0" placeholder="Optional"><span class="error-msg"></span></div>
            <div class="field span-2"><label>Message</label><textarea class="textarea" name="message" rows="3" placeholder="Quantities, timelines, site location…"></textarea><span class="error-msg"></span></div>
            <div class="field span-2"><label class="checkbox"><input type="checkbox" name="consent" value="1"> I agree to be contacted by phone, email or WhatsApp about this enquiry.</label><span class="error-msg"></span></div>
            <div class="span-2"><button class="btn btn-primary btn-lg" type="submit">${captureChannel === 'Sales representative' ? 'Save enquiry' : 'Request a call-back'}</button></div>
          </form>
        </div>
      </div>
      <div class="stack">
        <div class="card"><div class="card-header"><div class="card-title">What happens on submit</div></div>
          <div class="card-body"><div class="list">
            ${[['user-plus', 'Lead created', `Source: ${CH[captureChannel]}, captured via “${captureChannel}”`], ['user-check', 'Owner assigned', 'Round-robin across the sales team'], ['calendar-check', 'Call-back scheduled', 'Follow-up due in 2 hours'], ['gauge', 'Lead scored', 'Score updates as the team engages']].map(([ic, t, d]) => `<div class="list-row"><span class="icon-tile brand">${icon(ic, 15)}</span><div class="grow"><div class="title">${t}</div><div class="sub">${d}</div></div></div>`).join('')}
          </div></div></div>
        <div class="card"><div class="card-header"><div class="card-title">Embed on your website</div><button class="btn btn-ghost btn-sm" id="copyEmbed">${icon('copy', 13)} Copy</button></div>
          <div class="card-body">
            <pre id="embedCode" style="margin:0;font-size:11px;white-space:pre-wrap;background:var(--surface-sunken);padding:10px;border-radius:6px;overflow:auto">&lt;form action="https://YOUR-ERP-DOMAIN/api/public/leads" method="post"&gt;
  &lt;input name="name" required&gt; &lt;input name="phone" required&gt;
  &lt;input type="hidden" name="source" value="Website"&gt;
  …
&lt;/form&gt;</pre>
            <div class="text-xs text-faint mt-2">Needs the backend endpoint <span class="mono">POST /api/public/leads</span> (with spam protection). It does not work yet in this frontend-only demo.</div>
          </div></div>
        <div class="card"><div class="card-header"><div class="card-title">Recent submissions</div></div>
          <div class="card-body" style="padding-top:6px">${recent.length ? `<div class="list">${recent.map(l => `<a class="list-row clickable" href="#/crm/leads/${l.id}" style="color:inherit;padding:8px"><div class="grow"><div class="title">${esc(l.company || l.name)}</div><div class="sub">${esc(l.captureChannel)} · ${fmtDateTime(l.created)} · ${esc(l.owner)}</div></div>${stageChip(l.stage)}</a>`).join('')}</div>` : '<div class="text-sm text-muted">Submit the form to see captured leads here.</div>'}</div></div>
      </div>
    </div>`;
}
