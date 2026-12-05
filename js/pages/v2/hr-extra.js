/* ============================================================
   HR (extra) — Training, Recruitment (+ candidates), Payroll,
   Performance. Full add / view / edit / delete via crud.js.
   ============================================================ */
import { icon, esc, toast, formModal, confirmDialog, statusChip, autoChip, avatar, emptyState } from '../../components.js';
import { refresh, navigate, onMount } from '../../router.js';
import { db, audit, nextId } from '../../state.js';
import { logContract } from '../../api-contract.js';
import { fmtCurrencyINR, fmtDate, fmtNumber, isoDate } from '../../format.js';
import { registerQuickAction } from '../../shell.js';
import { crudPage, money, dateCol, statusCol, statusMenu, allowed } from './crud.js';

const empOpts = () => db.employees.filter(e => e.status !== 'Exited').map(e => ({ value: e.id, label: `${e.name} — ${e.dept}` }));
const empName = id => db.employees.find(e => e.id === id)?.name || id;
const DEPTS = () => (db.departments || []).map(d => d.name);
const canSeePay = () => (window.__db?.settings?.system?.permissionMode || 'simple') !== 'roles' || ['CEO', 'CFO', 'HR Manager', 'Administrator'].includes(window.__session?.role);

/* ============================ TRAINING ============================ */
const TR_STATUS = ['Planned', 'Scheduled', 'Ongoing', 'Completed', 'Cancelled'];
const training = crudPage({
  module: 'hr', coll: 'trainings', idPrefix: 'TRN', entity: 'Training', api: '/api/hr/trainings',
  title: 'Training', noun: ['training', 'trainings'], icon: 'book', label: r => r.title,
  subtitle: rows => `${rows.filter(r => ['Scheduled', 'Planned'].includes(r.status)).length} upcoming · ${rows.filter(r => r.status === 'Ongoing').length} ongoing · ${rows.reduce((s, r) => s + (r.participants?.length || 0), 0)} enrolments`,
  defaults: () => ({ status: 'Scheduled', mode: 'Classroom', durationDays: 1, capacity: 20, start: isoDate(new Date(Date.now() + 7 * 864e5)), participants: [] }),
  fields: [
    { type: 'section', label: 'Programme' },
    { name: 'title', label: 'Training title', required: true, span: 2, validateUnique: true },
    { name: 'cat', label: 'Category', type: 'select', required: true, options: ['Technical', 'Compliance', 'Soft Skills', 'Process', 'Safety', 'Leadership', 'Onboarding'] },
    { name: 'trainer', label: 'Trainer / provider', required: true, placeholder: 'e.g. Internal, Fanuc India' },
    { name: 'mode', label: 'Mode', type: 'select', required: true, options: ['Classroom', 'Workshop', 'Online', 'On-the-job'] },
    { name: 'venue', label: 'Venue / link', placeholder: 'e.g. Pune HQ, Zoom link' },
    { type: 'section', label: 'Schedule' },
    { name: 'start', label: 'Start date', type: 'date', required: true },
    { name: 'durationDays', label: 'Duration (days)', type: 'number', required: true, min: 0.5, max: 60 },
    { name: 'capacity', label: 'Maximum participants', type: 'number', required: true, min: 1, validate: (v, d) => Number(v) < (d.participants?.length || 0) ? 'Capacity is lower than the number enrolled' : '' },
    { name: 'cost', label: 'Total cost (₹)', type: 'number', min: 0, money: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: TR_STATUS },
    { type: 'section', label: 'Participants' },
    { name: 'participants', label: 'Enrol employees', type: 'multiselect', options: empOpts, hideInView: true, validate: (v, d) => d.capacity && v.length > Number(d.capacity) ? `Only ${d.capacity} seats — ${v.length} selected` : '' },
    { name: 'objectives', label: 'Objectives / notes', type: 'textarea' },
  ],
  transform: (o, old) => ({ ...o, enrolled: o.participants.length, dur: `${o.durationDays} day${o.durationDays === 1 ? '' : 's'}`, completed: (old?.completed || []).filter(id => o.participants.includes(id)) }),
  columns: [
    { label: 'Training', key: 'title', render: r => `<div class="cell-title">${esc(r.title)}</div><div class="cell-sub">${esc(r.cat)} · ${esc(r.trainer)}</div>` },
    { label: 'Starts', key: 'start', render: r => `${fmtDate(r.start)}<div class="cell-sub">${r.durationDays || ''} day(s) · ${esc(r.mode || '')}</div>` },
    { label: 'Enrolled', key: 'enrolled', align: 'right', sort: r => r.participants?.length || 0, render: r => { const n = r.participants?.length || 0; return `${n} / ${r.capacity || '—'}${r.capacity && n >= r.capacity ? '<div class="cell-sub text-warning">Full</div>' : ''}`; } },
    { label: 'Completed', key: 'done', align: 'right', sort: r => r.completed?.length || 0, render: r => `${r.completed?.length || 0}` },
    { label: 'Cost', key: 'cost', align: 'right', render: r => r.cost ? fmtCurrencyINR(r.cost) : '—' },
    statusCol(),
  ],
  filters: [{ key: 'status', label: 'Status', options: TR_STATUS }, { key: 'cat', label: 'Category' }, { key: 'mode', label: 'Mode' }],
  dateFilter: { key: 'start', label: 'Start', future: true },
  initialSort: { key: 'start', dir: 'desc' },
  kpis: rows => [
    { label: 'Upcoming programmes', value: rows.filter(r => ['Planned', 'Scheduled'].includes(r.status)).length, icon: 'calendar' },
    { label: 'Employees trained', value: new Set(rows.flatMap(r => r.completed || [])).size, icon: 'award', sub: `of ${db.employees.length} employees` },
    { label: 'Seats filled', display: `${Math.round(rows.reduce((s, r) => s + (r.participants?.length || 0), 0) / Math.max(1, rows.reduce((s, r) => s + (r.capacity || 0), 0)) * 100)}%`, icon: 'users' },
    { label: 'Training spend', value: rows.reduce((s, r) => s + (r.cost || 0), 0), currency: true, icon: 'wallet' },
  ],
  detail: r => `<div class="fw-600 text-sm mb-2">Participants (${r.participants?.length || 0})</div>${(r.participants || []).length ? `<div class="list">${r.participants.map(id => `<div class="list-row" style="padding:6px 0">${avatar(empName(id))}<span class="grow text-sm">${esc(empName(id))}</span>${(r.completed || []).includes(id) ? statusChip('success', 'Completed') : `<button class="btn btn-ghost btn-sm" data-complete="${id}">Mark completed</button>`}</div>`).join('')}</div>` : '<div class="text-sm text-muted">Nobody enrolled yet — use Edit to enrol employees.</div>'}`,
  bindDetail: (d, r, api) => d.el.querySelectorAll('[data-complete]').forEach(b => b.onclick = () => { if (!api.guard('edit')) return; r.completed = [...new Set([...(r.completed || []), b.dataset.complete])]; audit({ action: 'COMPLETE', entity: 'Training', entityId: r.id, next: empName(b.dataset.complete) }); logContract({ method: 'POST', path: `/api/hr/trainings/${r.id}/completions`, body: { empId: b.dataset.complete }, role: window.__session?.role }); b.outerHTML = statusChip('success', 'Completed'); toast('Completion recorded', empName(b.dataset.complete), 'success', 1500); }),
  rowActions: (r, api) => [
    r.status !== 'Completed' && r.status !== 'Cancelled' ? { label: 'Mark completed (all attended)', icon: 'check-circle', onClick: () => api.setStatus(r, 'Completed', { completed: [...(r.participants || [])] }) } : null,
    ...statusMenu(api, r, TR_STATUS.filter(s => s !== 'Completed')),
    { label: 'Duplicate as new session', icon: 'copy', onClick: () => api.openForm(null, { ...r, id: undefined, title: `${r.title} (repeat)`, status: 'Planned', start: isoDate(new Date(Date.now() + 30 * 864e5)), participants: [] }) },
  ],
});

/* ============================ RECRUITMENT ============================ */
const REQ_STATUS = ['Open', 'Screening', 'Interviewing', 'Offer made', 'On hold', 'Closed'];
const CAN_STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
const candCount = id => (db.candidates || []).filter(c => c.reqId === id);
let recView = 'openings';
const openings = crudPage({
  module: 'hr', coll: 'recruitment', idPrefix: 'REQ', entity: 'JobOpening', api: '/api/hr/job-openings',
  title: 'Recruitment', noun: ['job opening', 'job openings'], icon: 'user-plus', label: r => r.title,
  subtitle: rows => `${rows.filter(r => !['Closed', 'On hold'].includes(r.status)).length} open positions · ${rows.reduce((s, r) => s + (r.openings || 0), 0)} seats · ${(db.candidates || []).filter(c => !['Hired', 'Rejected'].includes(c.stage)).length} candidates in process`,
  defaults: () => ({ status: 'Open', priority: 'Medium', openings: 1, type: 'Full-time', posted: isoDate(), closing: isoDate(new Date(Date.now() + 30 * 864e5)) }),
  fields: [
    { type: 'section', label: 'Position' },
    { name: 'title', label: 'Job title', required: true, span: 2 },
    { name: 'dept', label: 'Department', type: 'select', required: true, options: DEPTS },
    { name: 'hiringManager', label: 'Hiring manager', type: 'select', required: true, options: () => db.employees.map(e => e.name) },
    { name: 'location', label: 'Location', type: 'select', options: ['Pune HQ', 'Chakan Plant', 'Bengaluru Depot', 'Remote'] },
    { name: 'type', label: 'Employment type', type: 'select', options: ['Full-time', 'Part-time', 'Contract', 'Intern'] },
    { name: 'openings', label: 'Number of openings', type: 'number', required: true, min: 1, max: 100 },
    { name: 'priority', label: 'Priority', type: 'select', required: true, options: ['High', 'Medium', 'Low'] },
    { type: 'section', label: 'Budget & dates' },
    { name: 'salaryMin', label: 'Salary from (₹/year)', type: 'number', min: 0, money: true },
    { name: 'salaryMax', label: 'Salary to (₹/year)', type: 'number', min: 0, money: true, validate: (v, d) => v && d.salaryMin && Number(v) < Number(d.salaryMin) ? 'Must be more than the starting salary' : '' },
    { name: 'posted', label: 'Posted on', type: 'date', required: true },
    { name: 'closing', label: 'Closing date', type: 'date', validate: (v, d) => v && d.posted && v < d.posted ? 'Closing date must be after the posting date' : '' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: REQ_STATUS },
    { name: 'description', label: 'Job description / skills', type: 'textarea' },
  ],
  transform: (o, old) => ({ ...o, candidates: old ? candCount(old.id).length : 0 }),
  canDelete: r => candCount(r.id).some(c => c.stage === 'Hired') ? 'Someone has been hired for this opening. Close it instead of deleting.' : true,
  deleteMessage: r => `The opening and its ${candCount(r.id).length} candidate(s) will be removed.`,
  afterDelete: r => { db.candidates = (db.candidates || []).filter(c => c.reqId !== r.id); },
  columns: [
    { label: 'Position', key: 'title', render: r => `<div class="cell-title">${esc(r.title)}</div><div class="cell-sub">${r.id} · ${esc(r.dept)} · ${esc(r.location || '')}</div>` },
    { label: 'Openings', key: 'openings', align: 'right' },
    { label: 'Pipeline', key: 'pipe', sort: r => candCount(r.id).length, csv: r => candCount(r.id).length, render: r => { const c = candCount(r.id); return `<div class="text-sm">${c.length} candidates</div><div class="cell-sub">${['Interview', 'Offer', 'Hired'].map(s => `${s}: ${c.filter(x => x.stage === s).length}`).join(' · ')}</div>`; } },
    { label: 'Hiring manager', key: 'hiringManager' },
    { label: 'Priority', key: 'priority', render: r => statusChip(r.priority === 'High' ? 'critical' : r.priority === 'Medium' ? 'warning' : 'neutral', r.priority) },
    { label: 'Closing', key: 'closing', render: r => `<span class="${r.closing && r.closing < isoDate() && !['Closed'].includes(r.status) ? 'text-critical' : ''}">${fmtDate(r.closing)}</span>` },
    statusCol(),
  ],
  filters: [{ key: 'status', label: 'Status', options: REQ_STATUS }, { key: 'dept', label: 'Department', options: DEPTS }, { key: 'priority', label: 'Priority', options: ['High', 'Medium', 'Low'] }],
  initialSort: { key: 'posted', dir: 'desc' },
  kpis: rows => { const c = db.candidates || []; return [
    { label: 'Open positions', value: rows.filter(r => !['Closed', 'On hold'].includes(r.status)).reduce((s, r) => s + (r.openings || 0), 0), icon: 'briefcase' },
    { label: 'Candidates in process', value: c.filter(x => !['Hired', 'Rejected'].includes(x.stage)).length, icon: 'users' },
    { label: 'Interviews scheduled', value: c.filter(x => x.stage === 'Interview').length, icon: 'calendar' },
    { label: 'Hired', value: c.filter(x => x.stage === 'Hired').length, icon: 'user-check', sub: `${c.filter(x => x.stage === 'Offer').length} offers out` },
  ]; },
  headerActions: () => `<div class="segmented"><button data-rv="openings" class="${recView === 'openings' ? 'active' : ''}">${icon('briefcase', 14)} Openings</button><button data-rv="candidates" class="${recView === 'candidates' ? 'active' : ''}">${icon('users', 14)} Candidates</button></div><button class="btn btn-secondary" data-add-cand ${allowed('hr', 'create') ? '' : 'disabled'}>${icon('user-plus', 15)} Add candidate</button>`,
  bindHeader: root => { root.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => { recView = b.dataset.rv; refresh(); }); root.querySelector('[data-add-cand]').onclick = () => candidates.openForm(); },
  detail: r => { const c = candCount(r.id); return `<div class="flex justify-between items-center mb-2"><span class="fw-600 text-sm">Candidates (${c.length})</span><button class="btn btn-secondary btn-sm" data-addc="${r.id}">${icon('user-plus', 13)} Add candidate</button></div>${c.length ? `<div class="list">${c.map(x => `<div class="list-row" style="padding:6px 0">${avatar(x.name)}<div class="grow"><div class="title">${esc(x.name)}</div><div class="sub">${x.experience} yrs · ${esc(x.source)}</div></div>${autoChip(x.stage)}</div>`).join('')}</div>` : '<div class="text-sm text-muted">No candidates yet.</div>'}${r.description ? `<div class="mt-4 text-sm"><b>Description</b><br>${esc(r.description)}</div>` : ''}`; },
  bindDetail: (d, r) => d.el.querySelector('[data-addc]')?.addEventListener('click', () => { d.close(); candidates.openForm(null, { reqId: r.id }); }),
  rowActions: (r, api) => [
    { label: 'Add candidate', icon: 'user-plus', onClick: () => candidates.openForm(null, { reqId: r.id }) },
    { label: 'View candidates', icon: 'users', onClick: () => { recView = 'candidates'; refresh(); } },
    ...statusMenu(api, r, REQ_STATUS),
  ],
});
const SIGN = { Applied: 'neutral', Screening: 'info', Interview: 'info', Offer: 'warning', Hired: 'success', Rejected: 'critical' };
const candidates = crudPage({
  module: 'hr', coll: 'candidates', idPrefix: 'CAN', entity: 'Candidate', api: '/api/hr/candidates',
  title: 'Recruitment', noun: ['candidate', 'candidates'], icon: 'users', statusKey: 'stage', allowCreate: true,
  defaults: () => ({ stage: 'Applied', source: 'Careers page', applied: isoDate(), noticeDays: 30 }),
  fields: [
    { name: 'name', label: 'Full name', required: true },
    { name: 'reqId', label: 'Applying for', type: 'select', required: true, options: () => db.recruitment.filter(r => r.status !== 'Closed').map(r => ({ value: r.id, label: `${r.title} (${r.id})` })), viewOf: r => esc(db.recruitment.find(x => x.id === r.reqId)?.title || r.reqId) },
    { name: 'email', label: 'Email', type: 'email', required: true, validateUnique: true },
    { name: 'phone', label: 'Phone', type: 'tel', required: true },
    { name: 'experience', label: 'Experience (years)', type: 'number', min: 0, max: 50, required: true },
    { name: 'source', label: 'Source', type: 'select', required: true, options: ['Naukri', 'LinkedIn', 'Referral', 'Careers page', 'Consultant', 'Walk-in'] },
    { name: 'currentCtc', label: 'Current CTC (₹)', type: 'number', min: 0, money: true },
    { name: 'expectedCtc', label: 'Expected CTC (₹)', type: 'number', min: 0, money: true },
    { name: 'noticeDays', label: 'Notice period (days)', type: 'number', min: 0, max: 180 },
    { name: 'stage', label: 'Stage', type: 'select', required: true, options: CAN_STAGES },
    { name: 'interviewDate', label: 'Interview date', type: 'date', validate: (v, d) => d.stage === 'Interview' && !v ? 'Set the interview date for candidates in the Interview stage' : '' },
    { name: 'rating', label: 'Interview rating (1–5)', type: 'number', min: 1, max: 5 },
    { name: 'applied', label: 'Applied on', type: 'date', required: true },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  afterSave: () => db.recruitment.forEach(r => r.candidates = candCount(r.id).length),
  afterDelete: () => db.recruitment.forEach(r => r.candidates = candCount(r.id).length),
  label: r => r.name,
  columns: [
    { label: 'Candidate', key: 'name', render: r => `<span class="person">${avatar(r.name)}<span><div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${esc(r.email)}</div></span></span>` },
    { label: 'Position', key: 'reqId', sort: r => db.recruitment.find(x => x.id === r.reqId)?.title, csv: r => db.recruitment.find(x => x.id === r.reqId)?.title, render: r => esc(db.recruitment.find(x => x.id === r.reqId)?.title || r.reqId) },
    { label: 'Exp.', key: 'experience', align: 'right', render: r => `${r.experience} yrs` },
    { label: 'Expected CTC', key: 'expectedCtc', align: 'right', render: r => r.expectedCtc ? fmtCurrencyINR(r.expectedCtc) : '—' },
    { label: 'Source', key: 'source' },
    { label: 'Interview', key: 'interviewDate', render: r => r.interviewDate ? fmtDate(r.interviewDate) : '—' },
    { label: 'Rating', key: 'rating', align: 'right', render: r => r.rating ? `${r.rating} ★` : '—' },
    { label: 'Stage', key: 'stage', render: r => statusChip(SIGN[r.stage] || 'neutral', r.stage) },
  ],
  filters: [{ key: 'stage', label: 'Stage', options: CAN_STAGES }, { key: 'reqId', label: 'Position', options: () => db.recruitment.map(r => ({ value: r.id, label: r.title })) }, { key: 'source', label: 'Source' }],
  initialSort: { key: 'applied', dir: 'desc' },
  headerActions: () => `<div class="segmented"><button data-rv="openings" class="${recView === 'openings' ? 'active' : ''}">${icon('briefcase', 14)} Openings</button><button data-rv="candidates" class="${recView === 'candidates' ? 'active' : ''}">${icon('users', 14)} Candidates</button></div><button class="btn btn-secondary" data-add-open ${allowed('hr', 'create') ? '' : 'disabled'}>${icon('briefcase', 15)} Add job opening</button>`,
  bindHeader: root => { root.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => { recView = b.dataset.rv; refresh(); }); root.querySelector('[data-add-open]').onclick = () => openings.openForm(); },
  kpis: rows => CAN_STAGES.slice(0, 5).map(s => ({ label: s, value: rows.filter(r => r.stage === s).length, icon: s === 'Hired' ? 'user-check' : s === 'Interview' ? 'calendar' : 'users' })),
  rowActions: (r, api) => [
    ...CAN_STAGES.filter(s => s !== r.stage && s !== 'Hired').map(s => ({ label: `Move to ${s}`, icon: s === 'Rejected' ? 'x-circle' : 'arrow-right', onClick: () => s === 'Interview' && !r.interviewDate ? api.openForm(r) : api.setStatus(r, s) })),
    r.stage === 'Offer' ? { label: 'Mark hired & create employee', icon: 'user-check', onClick: () => hire(r, api) } : null,
  ],
});
async function hire(c, api) {
  const req = db.recruitment.find(r => r.id === c.reqId);
  if (!await confirmDialog({ title: `Hire ${esc(c.name)}?`, message: `An employee record will be created in ${esc(req?.dept || '')} as ${esc(req?.title || '')} with status Probation.`, confirmText: 'Hire' })) return;
  const e = { id: nextId('E'), name: c.name, email: c.email.replace(/@.*/, '@acme.com'), phone: c.phone, dept: req?.dept || 'Production', designation: req?.title || '', joined: isoDate(new Date(Date.now() + (c.noticeDays || 30) * 864e5)), status: 'Probation', ctc: c.expectedCtc || 0, manager: req?.hiringManager || '', location: req?.location || 'Pune HQ', type: req?.type || 'Full-time' };
  db.employees.push(e);
  c.employeeId = e.id;
  api.setStatus(c, 'Hired');
  const hired = candCount(c.reqId).filter(x => x.stage === 'Hired').length;
  if (req && hired >= req.openings) { req.status = 'Closed'; toast('Opening filled', `${req.title} is now closed`, 'info'); }
  logContract({ method: 'POST', path: `/api/hr/candidates/${c.id}/hire`, response: { employeeId: e.id }, role: window.__session?.role });
  toast('Employee created', `${e.name} (${e.id}) joins ${fmtDate(e.joined)}`, 'success', 4000);
}

/* ============================ PAYROLL ============================ */
const PAY_STATUS = ['Draft', 'Ready', 'Approved', 'Paid', 'On hold'];
const calcPay = o => { o.gross = (o.basic || 0) + (o.hra || 0) + (o.allow || 0); o.ded = (o.pf || 0) + (o.tds || 0) + (o.pt || 0) + (o.otherDed || 0); o.net = o.gross - o.ded; return o; };
const payroll = crudPage({
  module: 'hr', coll: 'payroll', idPrefix: 'PAY', entity: 'PayrollLine', api: '/api/hr/payroll', title: 'Payroll', noun: ['payslip', 'payslips'], icon: 'wallet',
  label: r => `${r.emp} · ${r.month || ''}`,
  subtitle: rows => `${rows.length} payslips · net payout ${fmtCurrencyINR(rows.filter(r => r.status !== 'On hold').reduce((s, r) => s + (r.net || 0), 0))}`,
  notice: 'Salary components are entered per employee. Statutory calculations (PF ceilings, slab-based TDS, ESI, bank file export) need the payroll backend.',
  defaults: () => ({ month: isoDate().slice(0, 7), status: 'Draft', pt: 200, hra: 0, allow: 0, tds: 0 }),
  fields: [
    { name: 'empId', label: 'Employee', type: 'select', required: true, options: empOpts, searchable: true, viewOf: r => esc(r.emp) },
    { name: 'month', label: 'Pay month', type: 'month', required: true, viewOf: r => r.month },
    { type: 'section', label: 'Earnings (₹ per month)' },
    { name: 'basic', label: 'Basic', type: 'number', required: true, min: 0, money: true },
    { name: 'hra', label: 'HRA', type: 'number', min: 0, money: true },
    { name: 'allow', label: 'Other allowances', type: 'number', min: 0, money: true },
    { type: 'section', label: 'Deductions (₹ per month)' },
    { name: 'pf', label: 'Provident fund (blank = 12% of basic)', type: 'number', min: 0, money: true },
    { name: 'tds', label: 'TDS', type: 'number', min: 0, money: true },
    { name: 'pt', label: 'Professional tax', type: 'number', min: 0, money: true },
    { name: 'otherDed', label: 'Other deductions', type: 'number', min: 0, money: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: PAY_STATUS },
  ],
  validateRecord: (d, old) => db.payroll.some(p => p !== old && p.empId === d.empId && p.month === d.month) ? 'This employee already has a payslip for that month.' : '',
  transform: o => { const e = db.employees.find(x => x.id === o.empId); if (o.pf == null) o.pf = Math.round((o.basic || 0) * 0.12); return calcPay({ ...o, emp: e?.name, dept: e?.dept }); },
  columns: [
    { label: 'Employee', key: 'emp', render: r => `<span class="person">${avatar(r.emp)}<span><div class="cell-title">${esc(r.emp)}</div><div class="cell-sub">${esc(r.dept || '')} · ${esc(r.month || '')}</div></span></span>` },
    { label: 'Gross', key: 'gross', align: 'right', render: r => canSeePay() ? fmtCurrencyINR(r.gross, false) : '••••' },
    { label: 'Deductions', key: 'ded', align: 'right', render: r => canSeePay() ? fmtCurrencyINR(r.ded, false) : '••••' },
    { label: 'Net pay', key: 'net', align: 'right', render: r => canSeePay() ? `<b>${fmtCurrencyINR(r.net, false)}</b>` : '••••' },
    statusCol(),
  ],
  filters: [{ key: 'status', label: 'Status', options: PAY_STATUS }, { key: 'month', label: 'Month' }, { key: 'dept', label: 'Department' }],
  initialSort: { key: 'emp', dir: 'asc' }, pageSize: 25,
  footer: rows => canSeePay() ? `<tr><td></td><td>Total (${rows.length})</td><td class="text-right num">${fmtCurrencyINR(rows.reduce((s, r) => s + r.gross, 0), false)}</td><td class="text-right num">${fmtCurrencyINR(rows.reduce((s, r) => s + r.ded, 0), false)}</td><td class="text-right num">${fmtCurrencyINR(rows.reduce((s, r) => s + r.net, 0), false)}</td><td></td><td></td></tr>` : '',
  kpis: rows => [
    { label: 'Gross payroll', display: canSeePay() ? fmtCurrencyINR(rows.reduce((s, r) => s + (r.gross || 0), 0)) : 'Restricted', icon: 'wallet' },
    { label: 'Net payout', display: canSeePay() ? fmtCurrencyINR(rows.reduce((s, r) => s + (r.net || 0), 0)) : 'Restricted', icon: 'banknote' },
    { label: 'Awaiting approval', value: rows.filter(r => ['Draft', 'Ready'].includes(r.status)).length, icon: 'clock' },
    { label: 'Paid', value: rows.filter(r => r.status === 'Paid').length, icon: 'check-circle' },
  ],
  headerActions: () => `<button class="btn btn-secondary" data-gen ${allowed('hr', 'create') ? '' : 'disabled'}>${icon('refresh-cw', 15)} Generate for all employees</button><button class="btn btn-secondary" data-approve-all ${allowed('hr', 'approve') ? '' : 'disabled'}>${icon('check', 15)} Approve all ready</button>`,
  bindHeader: (root, api) => {
    root.querySelector('[data-gen]').onclick = () => formModal({ title: 'Generate payroll', submitLabel: 'Generate', fields: [{ name: 'month', label: 'Pay month', type: 'month', required: true, value: isoDate().slice(0, 7) }], onSubmit: d => {
      let n = 0;
      db.employees.filter(e => !['Exited'].includes(e.status) && e.ctc && !db.payroll.some(p => p.empId === e.id && p.month === d.month)).forEach(e => { const g = Math.round(e.ctc / 12); const basic = Math.round(g * 0.5), hra = Math.round(g * 0.2); db.payroll.push(calcPay({ id: nextId('PAY'), empId: e.id, emp: e.name, dept: e.dept, month: d.month, basic, hra, allow: g - basic - hra, pf: Math.round(basic * 0.12), tds: Math.round(g * 0.06), pt: 200, otherDed: 0, status: 'Draft' })); n++; });
      logContract({ method: 'POST', path: '/api/hr/payroll/generate', body: d, response: { created: n }, role: window.__session?.role });
      toast(n ? 'Payroll generated' : 'Nothing to generate', n ? `${n} draft payslips for ${d.month}` : 'Every active employee already has a payslip for that month', n ? 'success' : 'info'); refresh();
    } });
    root.querySelector('[data-approve-all]').onclick = async () => { const rs = db.payroll.filter(p => p.status === 'Ready'); if (!rs.length) { toast('Nothing to approve', 'No payslips are in Ready status', 'info'); return; } if (!await confirmDialog({ title: `Approve ${rs.length} payslips?`, message: `Net payout ${fmtCurrencyINR(rs.reduce((s, r) => s + r.net, 0), false)}.`, confirmText: 'Approve' })) return; rs.forEach(r => r.status = 'Approved'); audit({ action: 'APPROVE', entity: 'Payroll', entityId: `${rs.length} payslips` }); logContract({ method: 'POST', path: '/api/hr/payroll/approve', body: { ids: rs.map(r => r.id) }, role: window.__session?.role }); toast('Payroll approved', `${rs.length} payslips`, 'success'); refresh(); };
  },
  detail: r => canSeePay() ? `<table class="data-table"><tbody><tr><td>Gross</td><td class="text-right num">${fmtCurrencyINR(r.gross, false)}</td></tr><tr><td>Deductions</td><td class="text-right num">− ${fmtCurrencyINR(r.ded, false)}</td></tr><tr><td><b>Net pay</b></td><td class="text-right num"><b>${fmtCurrencyINR(r.net, false)}</b></td></tr></tbody></table>` : '<div class="notice">Pay amounts are visible to HR, CFO and CEO only.</div>',
  rowActions: (r, api) => [
    r.status === 'Draft' ? { label: 'Mark ready', icon: 'check', onClick: () => api.setStatus(r, 'Ready') } : null,
    r.status === 'Ready' ? { label: 'Approve', icon: 'check-circle', onClick: () => api.setStatus(r, 'Approved', {}, 'approve') } : null,
    r.status === 'Approved' ? { label: 'Mark paid', icon: 'credit-card', onClick: () => api.setStatus(r, 'Paid', { paidOn: isoDate() }, 'approve') } : null,
    r.status !== 'On hold' && r.status !== 'Paid' ? { label: 'Put on hold', icon: 'pause', onClick: () => api.setStatus(r, 'On hold') } : null,
    { label: 'Print payslip', icon: 'printer', onClick: () => printSlip(r) },
  ],
  canDelete: r => r.status === 'Paid' ? 'Paid payslips cannot be deleted.' : true,
});
function printSlip(r) {
  if (!canSeePay()) { toast('Restricted', 'Only HR, CFO and CEO can print payslips', 'warning'); return; }
  const w = window.open('', '_blank', 'width=720,height=800');
  if (!w) { toast('Pop-up blocked', 'Allow pop-ups to print payslips', 'warning'); return; }
  const co = db.settings?.company || {};
  const row = (a, b) => `<tr><td>${a}</td><td style="text-align:right">${fmtCurrencyINR(b || 0, false)}</td></tr>`;
  w.document.write(`<html><head><title>Payslip ${r.emp} ${r.month}</title><style>body{font-family:Segoe UI,sans-serif;padding:32px;color:#17201C}table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px solid #ddd}h2{margin:0}</style></head><body><h2>${esc(co.name || '')}</h2><div>${esc(co.address || '')}</div><h3>Payslip — ${esc(r.month)}</h3><p><b>${esc(r.emp)}</b> · ${esc(r.dept || '')} · ${esc(r.empId)}</p><table>${row('Basic', r.basic)}${row('HRA', r.hra)}${row('Other allowances', r.allow)}<tr><td><b>Gross</b></td><td style="text-align:right"><b>${fmtCurrencyINR(r.gross, false)}</b></td></tr>${row('Provident fund', r.pf)}${row('TDS', r.tds)}${row('Professional tax', r.pt)}${row('Other deductions', r.otherDed)}<tr><td><b>Net pay</b></td><td style="text-align:right"><b>${fmtCurrencyINR(r.net, false)}</b></td></tr></table><p style="color:#888;font-size:12px">System-generated demo payslip.</p><script>print()</script></body></html>`);
  w.document.close();
}

/* ============================ PERFORMANCE ============================ */
const REV_STATUS = ['Not started', 'Self review', 'Manager review', 'Completed'];
const performance = crudPage({
  module: 'hr', coll: 'performance', idPrefix: 'REV', entity: 'PerformanceReview', api: '/api/hr/reviews', title: 'Performance reviews', noun: ['review', 'reviews'], icon: 'award',
  label: r => `${r.name} · ${r.cycle || ''}`,
  defaults: () => ({ cycle: 'FY26 annual', status: 'Not started', goals: 5, goalsMet: 0 }),
  fields: [
    { name: 'empId', label: 'Employee', type: 'select', required: true, options: empOpts, searchable: true, viewOf: r => esc(r.name) },
    { name: 'cycle', label: 'Review cycle', type: 'select', required: true, options: ['FY26 annual', 'FY26 H1', 'FY27 H1', 'Probation review'] },
    { name: 'mgr', label: 'Reviewer', type: 'select', required: true, options: () => ['Rahul Mehta', ...db.employees.map(e => e.name)] },
    { name: 'status', label: 'Status', type: 'select', required: true, options: REV_STATUS },
    { name: 'goals', label: 'Goals set', type: 'number', min: 0, max: 20, required: true },
    { name: 'goalsMet', label: 'Goals met', type: 'number', min: 0, max: 20, validate: (v, d) => Number(v) > Number(d.goals) ? 'Cannot exceed goals set' : '' },
    { name: 'rating', label: 'Final rating (1–5)', type: 'number', min: 1, max: 5, step: 0.1, validate: (v, d) => d.status === 'Completed' && !v ? 'A completed review needs a rating' : '' },
    { name: 'comments', label: 'Manager comments', type: 'textarea' },
  ],
  validateRecord: (d, old) => db.performance.some(p => p !== old && p.empId === d.empId && p.cycle === d.cycle) ? 'This employee already has a review in that cycle.' : '',
  transform: o => { const e = db.employees.find(x => x.id === o.empId); return { ...o, name: e?.name, dept: e?.dept, self: ['Manager review', 'Completed'].includes(o.status), mgrDone: o.status === 'Completed' }; },
  columns: [
    { label: 'Employee', key: 'name', render: r => `<span class="person">${avatar(r.name)}<span><div class="cell-title">${esc(r.name)}</div><div class="cell-sub">${esc(r.dept || '')} · ${esc(r.cycle || '')}</div></span></span>` },
    { label: 'Reviewer', key: 'mgr' },
    { label: 'Goals', key: 'goalsMet', align: 'right', render: r => `${r.goalsMet ?? 0} / ${r.goals ?? 0}` },
    { label: 'Self review', key: 'self', render: r => r.self ? statusChip('success', 'Done') : statusChip('warning', 'Pending') },
    { label: 'Rating', key: 'rating', align: 'right', render: r => r.rating ? `<b>${r.rating}</b> / 5` : '—' },
    statusCol(),
  ],
  filters: [{ key: 'status', label: 'Status', options: REV_STATUS }, { key: 'cycle', label: 'Cycle' }, { key: 'dept', label: 'Department' }],
  initialSort: { key: 'name', dir: 'asc' },
  kpis: rows => { const done = rows.filter(r => r.rating); return [
    { label: 'Reviews in cycle', value: rows.length, icon: 'clipboard' },
    { label: 'Completed', display: `${Math.round(rows.filter(r => r.status === 'Completed').length / Math.max(1, rows.length) * 100)}%`, icon: 'check-circle' },
    { label: 'Average rating', display: done.length ? (done.reduce((s, r) => s + r.rating, 0) / done.length).toFixed(1) : '—', icon: 'star' },
    { label: 'Goals met', display: `${Math.round(rows.reduce((s, r) => s + (r.goalsMet || 0), 0) / Math.max(1, rows.reduce((s, r) => s + (r.goals || 0), 0)) * 100)}%`, icon: 'target' },
  ]; },
  rowActions: (r, api) => [
    r.status === 'Not started' ? { label: 'Start self review', icon: 'play', onClick: () => api.setStatus(r, 'Self review') } : null,
    r.status === 'Self review' ? { label: 'Submit self review', icon: 'send', onClick: () => api.setStatus(r, 'Manager review', { self: true }) } : null,
    r.status === 'Manager review' ? { label: 'Complete with rating…', icon: 'star', onClick: () => api.openForm(r) } : null,
  ],
});

export function register(route) {
  route('hrms/training', training.render);
  route('hrms/recruitment', (...a) => recView === 'candidates' ? candidates.render(...a) : openings.render(...a));
  route('hrms/payroll', payroll.render);
  route('hrms/performance', performance.render);
  registerQuickAction({ id: 'training', label: 'Schedule training', icon: 'book', run: () => training.openForm() });
  registerQuickAction({ id: 'opening', label: 'New job opening', icon: 'briefcase', run: () => openings.openForm() });
  registerQuickAction({ id: 'candidate', label: 'Add candidate', icon: 'user-plus', run: () => candidates.openForm() });
}
