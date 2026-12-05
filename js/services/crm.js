/* ============================================================
   CRM SERVICE — leads, pipeline, activities, follow-ups, analytics.
   Every mutation: updates db → writes audit → logs the API contract
   the backend must implement (visible in the developer API log).
   ============================================================ */
import { db, audit, nextId, createCustomer } from '../state.js';
import { logContract } from '../api-contract.js';
import { LEAD_STAGES, LEAD_SOURCES, SALES_REPS, LOST_REASONS } from '../seed.js';

export { LEAD_STAGES, LEAD_SOURCES, SALES_REPS, LOST_REASONS };
export const OPEN_STAGES = ['New', 'Contacted', 'Qualified', 'Proposal', 'Negotiation'];
export const OPP_STAGES = ['Qualified', 'Proposal', 'Negotiation'];
export const ACTIVITY_TYPES = { call: 'Call', email: 'Email', meeting: 'Meeting', whatsapp: 'WhatsApp', note: 'Note', status: 'Status change' };
export const ACTIVITY_ICONS = { call: 'phone', email: 'mail', meeting: 'users', whatsapp: 'message-circle', note: 'edit', status: 'flag', Call: 'phone', Email: 'mail', Meeting: 'users', WhatsApp: 'message-circle', Task: 'list-checks' };
/* Default win probability per stage (used for weighted pipeline) */
export const STAGE_PROB = { New: 5, Contacted: 10, Qualified: 25, Proposal: 50, Negotiation: 75, Won: 100, Lost: 0 };

const role = () => window.__session?.role;
const me = () => window.__session?.name || 'System';
const nowIso = () => new Date().toISOString();
const DAY = 864e5;
const daysSince = iso => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / DAY) : Infinity;

export const leadById = id => db.leads.find(l => l.id === id);
export const stageIndex = s => LEAD_STAGES.indexOf(s);
export const isOpen = l => OPEN_STAGES.includes(l.stage);
export const isOpportunity = l => OPP_STAGES.includes(l.stage);

/* ---------------- Lead scoring (rule-based, explainable) ----------------
   0–100 = source (20) + deal size (20) + engagement (20) + recency (15)
           + profile completeness (15) + stage progress (10).
   A backend can replace this with a predictive model; keep the
   breakdown shape so the UI still explains the score. */
const SOURCE_POINTS = { 'Referral': 20, 'Partner': 18, 'Website': 15, 'Walk-in': 14, 'Email Campaign': 11, 'Google Ads': 11, 'Other': 7, 'Social Media': 7, 'Cold Calling': 5 };
export function scoreLead(l) {
  const v = Number(l.value) || 0;
  const recent = (l.activities || []).filter(a => a.type !== 'status' && daysSince(a.date) <= 30).length;
  const last = daysSince(l.lastContact);
  const completeness = ['email', 'phone', 'title', 'company', 'requirement'].filter(k => l[k]).length;
  const reached = Math.max(stageIndex(l.stage) >= 0 && l.stage !== 'Lost' ? stageIndex(l.stage) : 0, l.reached || 0);
  const parts = [
    { label: 'Lead source', max: 20, points: SOURCE_POINTS[l.source] ?? 7, why: l.source },
    { label: 'Deal size', max: 20, points: v >= 3e6 ? 20 : v >= 1.5e6 ? 16 : v >= 5e5 ? 12 : v >= 2e5 ? 8 : 4, why: v ? `₹${(v / 1e5).toFixed(1)} L expected` : 'No value entered' },
    { label: 'Engagement (30 days)', max: 20, points: Math.min(20, recent * 5), why: `${recent} interaction${recent === 1 ? '' : 's'}` },
    { label: 'Recency', max: 15, points: last <= 3 ? 15 : last <= 7 ? 12 : last <= 14 ? 8 : last <= 30 ? 4 : 0, why: last === Infinity ? 'Never contacted' : `Last contact ${last} day${last === 1 ? '' : 's'} ago` },
    { label: 'Profile completeness', max: 15, points: completeness * 3, why: `${completeness} of 5 key fields` },
    { label: 'Stage progress', max: 10, points: Math.min(10, reached * 2), why: `Reached ${LEAD_STAGES[Math.min(reached, 5)]}` },
  ];
  const total = parts.reduce((s, p) => s + p.points, 0);
  return { total, band: total >= 70 ? 'hot' : total >= 45 ? 'warm' : 'cold', parts };
}
export const bandLabel = b => ({ hot: 'Hot', warm: 'Warm', cold: 'Cold' }[b]);

/* ---------------- Follow-ups ---------------- */
export const followUpsFor = leadId => db.followUps.filter(f => f.leadId === leadId);
export function nextFollowUp(leadId) {
  return db.followUps.filter(f => f.leadId === leadId && !f.done).sort((a, b) => a.due.localeCompare(b.due))[0] || null;
}
export function followUpState(f) {
  if (f.done) return 'done';
  const d = new Date(f.due); const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (d < t0) return 'overdue';
  if (d < new Date(t0.getTime() + DAY)) return 'today';
  return 'upcoming';
}
export const overdueFollowUps = () => db.followUps.filter(f => followUpState(f) === 'overdue');

export function addFollowUp({ leadId, type = 'Call', title, due, owner, note = '' }) {
  const f = { id: nextId('FU'), leadId, type, title: title || `${type} follow-up`, due: new Date(due).toISOString(), owner: owner || me(), done: false, note };
  db.followUps.push(f);
  audit({ action: 'CREATE', entity: 'FollowUp', entityId: f.id, next: f });
  logContract({ method: 'POST', path: `/api/crm/leads/${leadId}/follow-ups`, body: { type, title: f.title, due: f.due, owner: f.owner }, response: { id: f.id }, role: role() });
  return f;
}
export function completeFollowUp(id, outcome = '') {
  const f = db.followUps.find(x => x.id === id); if (!f) throw new Error('Follow-up not found');
  f.done = true; f.doneOn = new Date().toISOString().slice(0, 10); f.note = outcome || f.note;
  const typeMap = { Call: 'call', Email: 'email', Meeting: 'meeting', WhatsApp: 'whatsapp', Task: 'note' };
  addActivity(f.leadId, { type: typeMap[f.type] || 'note', subject: `${f.title} — done`, body: outcome || 'Follow-up completed.', silent: true });
  audit({ action: 'COMPLETE', entity: 'FollowUp', entityId: id, next: 'done' });
  logContract({ method: 'PATCH', path: `/api/crm/follow-ups/${id}`, body: { done: true, outcome }, response: { id, done: true }, role: role() });
  return f;
}
export function rescheduleFollowUp(id, due) {
  const f = db.followUps.find(x => x.id === id); if (!f) throw new Error('Follow-up not found');
  const prev = f.due; f.due = new Date(due).toISOString();
  audit({ action: 'RESCHEDULE', entity: 'FollowUp', entityId: id, prev, next: f.due });
  logContract({ method: 'PATCH', path: `/api/crm/follow-ups/${id}`, body: { due: f.due }, response: { id }, role: role() });
  return f;
}
export function deleteFollowUp(id) {
  const i = db.followUps.findIndex(x => x.id === id); if (i < 0) return;
  db.followUps.splice(i, 1);
  audit({ action: 'DELETE', entity: 'FollowUp', entityId: id });
  logContract({ method: 'DELETE', path: `/api/crm/follow-ups/${id}`, role: role() });
}

/* ---------------- Activities ---------------- */
export function addActivity(leadId, { type, subject, body = '', outcome = '', date, silent }) {
  const l = leadById(leadId); if (!l) throw new Error('Lead not found');
  const a = { id: nextId('ACT'), type, subject: subject || ACTIVITY_TYPES[type], body, outcome, date: date ? new Date(date).toISOString() : nowIso(), by: me() };
  l.activities.unshift(a);
  l.activities.sort((x, y) => y.date.localeCompare(x.date));
  if (type !== 'status') l.lastContact = l.activities.find(x => x.type !== 'status')?.date || l.lastContact;
  if (l.stage === 'New' && ['call', 'email', 'meeting', 'whatsapp'].includes(type)) moveLeadStage(leadId, 'Contacted', { silentActivity: false, auto: true });
  if (!silent) logContract({ method: 'POST', path: `/api/crm/leads/${leadId}/activities`, body: { type, subject: a.subject, body, outcome, date: a.date }, response: { id: a.id }, role: role() });
  return a;
}

/* ---------------- Leads CRUD ---------------- */
export function createLead(data) {
  const l = {
    id: nextId('L'), name: data.name, company: data.company || '', title: data.title || '', email: data.email || '', phone: data.phone || '',
    city: data.city || '', industry: data.industry || '', source: data.source || 'Other', campaignId: data.campaignId || '',
    stage: 'New', reached: 0, owner: data.owner || me(), value: Number(data.value) || 0, requirement: data.requirement || '',
    created: nowIso(), priority: data.priority || (Number(data.value) > 1500000 ? 'High' : Number(data.value) > 500000 ? 'Medium' : 'Low'),
    tags: [], lostReason: '', customerId: '', closedOn: '', expectedClose: data.expectedClose || '', activities: [], lastContact: '',
    captureChannel: data.captureChannel || 'Manual entry',
  };
  l.activities.push({ id: nextId('ACT'), type: 'status', subject: 'Lead created', body: `Captured via ${l.captureChannel} · source: ${l.source}`, date: l.created, by: data.captureChannel && data.captureChannel !== 'Manual entry' ? 'Web form' : me() });
  db.leads.unshift(l);
  if (data.followUpDate) addFollowUp({ leadId: l.id, type: data.followUpType || 'Call', title: data.followUpTitle || 'First contact', due: data.followUpDate, owner: l.owner });
  audit({ action: 'CREATE', entity: 'Lead', entityId: l.id, next: { name: l.name, company: l.company, source: l.source } });
  logContract({ method: 'POST', path: '/api/crm/leads', body: { ...data }, response: { id: l.id, stage: 'New', score: scoreLead(l).total }, role: role() });
  return l;
}
export function updateLead(id, patch) {
  const l = leadById(id); if (!l) throw new Error('Lead not found');
  const prev = {}; Object.keys(patch).forEach(k => { prev[k] = l[k]; });
  if (patch.value != null) patch.value = Number(patch.value) || 0;
  Object.assign(l, patch);
  if (patch.owner && patch.owner !== prev.owner) l.activities.unshift({ id: nextId('ACT'), type: 'status', subject: `Assigned to ${patch.owner}`, body: prev.owner ? `Previously owned by ${prev.owner}` : '', date: nowIso(), by: me() });
  audit({ action: 'UPDATE', entity: 'Lead', entityId: id, prev, next: patch });
  logContract({ method: 'PATCH', path: `/api/crm/leads/${id}`, body: patch, response: { id }, role: role() });
  return l;
}
export function deleteLead(id) {
  const i = db.leads.findIndex(l => l.id === id); if (i < 0) return;
  const [l] = db.leads.splice(i, 1);
  for (let k = db.followUps.length - 1; k >= 0; k--) if (db.followUps[k].leadId === id) db.followUps.splice(k, 1);
  audit({ action: 'DELETE', entity: 'Lead', entityId: id, prev: { name: l.name, company: l.company } });
  logContract({ method: 'DELETE', path: `/api/crm/leads/${id}`, role: role() });
}
export function assignLeads(ids, owner) {
  ids.forEach(id => { const l = leadById(id); if (l && l.owner !== owner) updateLead(id, { owner }); });
}

export function moveLeadStage(id, stage, { lostReason = '', auto = false } = {}) {
  const l = leadById(id); if (!l) throw new Error('Lead not found');
  if (l.stage === stage) return l;
  const prev = l.stage;
  l.stage = stage;
  const si = stageIndex(stage);
  if (stage !== 'Lost') l.reached = Math.max(l.reached || 0, si);
  if (stage === 'Won' || stage === 'Lost') l.closedOn = new Date().toISOString().slice(0, 10); else l.closedOn = '';
  if (stage === 'Lost') l.lostReason = lostReason || l.lostReason || 'Not specified'; else l.lostReason = '';
  l.activities.unshift({ id: nextId('ACT'), type: 'status', subject: `Stage: ${prev} → ${stage}`, body: stage === 'Lost' ? `Reason: ${l.lostReason}` : auto ? 'Moved automatically after first contact' : '', date: nowIso(), by: me() });
  if (stage === 'Won' || stage === 'Lost') db.followUps.filter(f => f.leadId === id && !f.done).forEach(f => { f.done = true; f.doneOn = l.closedOn; f.note = `Closed — lead ${stage.toLowerCase()}`; });
  audit({ action: 'MOVE', entity: 'Lead', entityId: id, prev, next: stage, reason: lostReason });
  logContract({ method: 'PATCH', path: `/api/crm/leads/${id}/stage`, body: { stage, lostReason: lostReason || undefined }, response: { id, stage, probability: STAGE_PROB[stage] }, role: role() });
  return l;
}

/* Convert a lead into a customer (and optionally a draft quotation). */
export function convertLead(id, { createQuote = false } = {}) {
  const l = leadById(id); if (!l) throw new Error('Lead not found');
  let customer = l.customerId ? db.customers.find(c => c.id === l.customerId) : db.customers.find(c => c.name.toLowerCase() === (l.company || '').toLowerCase());
  if (!customer) {
    customer = createCustomer({ name: l.company || l.name, contact: l.name, phone: l.phone, email: l.email, gst: '', creditLimit: 1000000 });
    Object.assign(customer, { city: l.city, industry: l.industry, owner: l.owner, since: new Date().toISOString().slice(0, 10), fromLead: l.id });
  }
  l.customerId = customer.id;
  if (!db.contacts.find(c => c.leadId === l.id || (c.customerId === customer.id && c.name === l.name))) {
    db.contacts.unshift({ id: nextId('CT'), name: l.name, company: customer.name, customerId: customer.id, leadId: l.id, title: l.title, email: l.email, phone: l.phone, city: l.city, type: 'Customer' });
  }
  let quotation = null;
  if (createQuote) {
    quotation = { id: nextId('Q'), customerId: customer.id, customer: customer.name, value: l.value, date: new Date().toISOString().slice(0, 10), expiry: new Date(Date.now() + 21 * DAY).toISOString().slice(0, 10), ver: 'v1', status: 'Draft', lines: [{ itemCode: '', desc: l.requirement || 'As discussed', qty: 1, rate: Math.round(l.value / 1.18), disc: 0, tax: 18 }], owner: l.owner, leadId: l.id };
    db.quotations.unshift(quotation);
    if (stageIndex(l.stage) < 3) moveLeadStage(id, 'Proposal');
  }
  l.activities.unshift({ id: nextId('ACT'), type: 'status', subject: `Converted to customer ${customer.id}`, body: quotation ? `Draft quotation ${quotation.id} created` : '', date: nowIso(), by: me() });
  audit({ action: 'CONVERT', entity: 'Lead', entityId: id, next: { customerId: customer.id, quotationId: quotation?.id } });
  logContract({ method: 'POST', path: `/api/crm/leads/${id}/convert`, body: { createQuotation: createQuote }, response: { customerId: customer.id, quotationId: quotation?.id || null }, role: role() });
  return { customer, quotation };
}

/* ---------------- Analytics ---------------- */
export function funnel(leads = db.leads) {
  const total = leads.length;
  const qualified = leads.filter(l => (l.reached || 0) >= 2 || l.stage === 'Won').length;
  const opportunity = leads.filter(l => (l.reached || 0) >= 3 || l.stage === 'Won').length;
  const won = leads.filter(l => l.stage === 'Won').length;
  const lost = leads.filter(l => l.stage === 'Lost').length;
  return { total, qualified, opportunity, won, lost };
}
export function rate(n, d) { return d ? Math.round((n / d) * 1000) / 10 : 0; }

export function groupStats(leads, keyFn, keys) {
  const map = new Map((keys || []).map(k => [k, []]));
  leads.forEach(l => { const k = keyFn(l) || 'Unassigned'; if (!map.has(k)) map.set(k, []); map.get(k).push(l); });
  return [...map.entries()].map(([key, ls]) => {
    const won = ls.filter(l => l.stage === 'Won'), lost = ls.filter(l => l.stage === 'Lost');
    return {
      key, leads: ls.length,
      qualified: ls.filter(l => (l.reached || 0) >= 2 || l.stage === 'Won').length,
      open: ls.filter(isOpen).length,
      won: won.length, lost: lost.length,
      wonValue: won.reduce((s, l) => s + (l.value || 0), 0),
      pipeline: ls.filter(isOpen).reduce((s, l) => s + (l.value || 0), 0),
      conversion: rate(won.length, ls.length),
      winRate: rate(won.length, won.length + lost.length),
      avgDays: won.length ? Math.round(won.reduce((s, l) => s + Math.max(1, (new Date(l.closedOn) - new Date(l.created)) / DAY), 0) / won.length) : null,
    };
  });
}

/* Stage-to-stage drop-off: of leads that reached stage i, how many reached i+1 */
export function stageDropOff(leads = db.leads) {
  const reachedIdx = l => l.stage === 'Won' ? 5 : (l.reached || 0);
  const rows = [];
  for (let i = 0; i < 5; i++) {
    const at = leads.filter(l => reachedIdx(l) >= i).length;
    const next = leads.filter(l => reachedIdx(l) >= i + 1).length;
    rows.push({ from: LEAD_STAGES[i], to: LEAD_STAGES[i + 1], at, next, drop: at - next, dropPct: rate(at - next, at) });
  }
  return rows;
}

/* Leads that need a salesperson's attention now, with the reason */
export function needsAttention(leads = db.leads) {
  const out = [];
  leads.filter(isOpen).forEach(l => {
    const nf = nextFollowUp(l.id);
    const s = scoreLead(l);
    if (nf && followUpState(nf) === 'overdue') out.push({ lead: l, reason: `Follow-up overdue by ${Math.max(1, daysSince(nf.due))} day(s)`, level: 'critical', score: s.total, rank: 3 });
    else if (!nf) out.push({ lead: l, reason: 'No follow-up scheduled', level: 'warning', score: s.total, rank: 2 });
    else if (s.band === 'hot' && daysSince(l.lastContact) > 5) out.push({ lead: l, reason: `Hot lead, no contact for ${daysSince(l.lastContact)} days`, level: 'attention', score: s.total, rank: 1 });
  });
  return out.sort((a, b) => b.rank - a.rank || b.score - a.score);
}

export function campaignStats() {
  return db.campaigns.map(c => {
    const ls = db.leads.filter(l => l.campaignId === c.id);
    const won = ls.filter(l => l.stage === 'Won');
    const revenue = won.reduce((s, l) => s + (l.value || 0), 0);
    return { ...c, leads: ls.length, qualified: ls.filter(l => (l.reached || 0) >= 2 || l.stage === 'Won').length, won: won.length, revenue, cpl: ls.length ? Math.round(c.spend / ls.length) : null, roi: c.spend ? Math.round(((revenue - c.spend) / c.spend) * 100) : null };
  });
}
