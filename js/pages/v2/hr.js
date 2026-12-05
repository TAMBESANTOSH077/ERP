/* ============================================================
   HR — employee directory + profiles, departments, attendance,
   leave (balances, apply, approve). Payroll, performance,
   recruitment and training remain the v1 screens (restyled).
   ============================================================ */
import { icon, esc, toast, formModal, confirmDialog, smartTable, pageHeader, autoChip, statusChip, emptyState, kpiCard, avatar, person, initTabs, demoNotice } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db, audit, nextId } from '../../state.js';
import { logContract } from '../../api-contract.js';
import { fmtCurrencyINR, fmtDate, fmtNumber, isoDate } from '../../format.js';
import { registerQuickAction, setCrumb } from '../../shell.js';

export function register(route) {
  route('hrms/employees', renderEmployees);
  route('hrms/departments', renderDepartments);
  route('hrms/attendance', renderAttendance);
  route('hrms/leave', renderLeave);
  registerQuickAction({ id: 'employee', label: 'New employee', icon: 'user-plus', run: () => employeeForm() });
  registerQuickAction({ id: 'leave', label: 'Apply for leave', icon: 'calendar', run: () => leaveForm() });
}

const role = () => window.__session?.role;
const canSeePay = () => (window.__db?.settings?.system?.permissionMode || 'simple') !== 'roles' || ['CEO', 'CFO', 'HR Manager'].includes(role());
const canApproveLeave = () => (window.__db?.settings?.system?.permissionMode || 'simple') !== 'roles' || ['CEO', 'HR Manager'].includes(role());
const DEPTS = () => db.departments.map(d => d.name);
const LEAVE_QUOTA = { Casual: 12, Sick: 8, Earned: 18 };
const tenure = j => { const m = Math.floor((Date.now() - new Date(j)) / (30.44 * 864e5)); return m < 12 ? `${m} mo` : `${Math.floor(m / 12)} yr ${m % 12} mo`; };
function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
/* Deterministic demo attendance for past days (only "today" is stored) */
function attendanceOn(emp, dateStr) {
  if (dateStr === isoDate()) return db.attendance.find(a => a.empId === emp.id) || { status: '—' };
  const d = new Date(dateStr); if (d.getDay() === 0) return { status: 'Weekly off', in: '—', out: '—', hrs: 0 };
  if (new Date(emp.joined) > d) return { status: 'Not joined', in: '—', out: '—', hrs: 0 };
  const leave = db.leaveRequests.find(l => l.empId === emp.id && l.status === 'Approved' && l.from <= dateStr && l.to >= dateStr);
  if (leave) return { status: 'On Leave', in: '—', out: '—', hrs: 0 };
  const r = hash(emp.id + dateStr) % 100;
  const status = r < 80 ? 'Present' : r < 90 ? 'Late' : r < 95 ? 'Half Day' : 'Absent';
  return { status, in: status === 'Absent' ? '—' : status === 'Late' ? `09:${30 + r % 25}` : `0${8 + (r % 2)}:${String(40 + r % 20).padStart(2, '0')}`, out: status === 'Absent' ? '—' : status === 'Half Day' ? '13:40' : `18:${String(r % 50).padStart(2, '0')}`, hrs: status === 'Absent' ? 0 : status === 'Half Day' ? 4.5 : 8.8 };
}
function leaveTaken(empId, type) { return db.leaveRequests.filter(l => l.empId === empId && l.type === type && l.status === 'Approved').reduce((s, l) => s + l.days, 0); }
function attendancePct(emp, days = 30) {
  let work = 0, present = 0;
  for (let i = 0; i < days; i++) { const d = isoDate(new Date(Date.now() - i * 864e5)); const a = attendanceOn(emp, d); if (['Weekly off', 'Not joined'].includes(a.status)) continue; work++; if (['Present', 'Late'].includes(a.status)) present++; else if (a.status === 'Half Day') present += 0.5; }
  return work ? Math.round((present / work) * 100) : 0;
}

/* ============================================================
   EMPLOYEES
   ============================================================ */
export function employeeForm(e = null) {
  formModal({
    title: e ? `Edit ${e.name}` : 'New employee', submitLabel: e ? 'Save changes' : 'Add employee', columns: 2,
    secondary: e ? { label: 'Delete employee', onClick: () => deleteEmployee(e) } : null,
    fields: [
      { type: 'section', label: 'Personal' },
      { name: 'name', label: 'Full name', required: true, value: e?.name },
      { name: 'email', label: 'Work email', type: 'email', required: true, value: e?.email, validate: v => db.employees.some(x => x !== e && x.email?.toLowerCase() === v.toLowerCase()) ? 'Another employee already uses this email' : '' },
      { name: 'phone', label: 'Mobile', type: 'tel', value: e?.phone },
      { name: 'location', label: 'Work location', type: 'select', value: e?.location || 'Pune HQ', options: ['Pune HQ', 'Chakan Plant', 'Bengaluru Depot', 'Remote'] },
      { type: 'section', label: 'Job' },
      { name: 'dept', label: 'Department', type: 'select', required: true, value: e?.dept, options: DEPTS() },
      { name: 'designation', label: 'Designation', required: true, value: e?.designation },
      { name: 'manager', label: 'Reports to', type: 'select', value: e?.manager, options: ['Rahul Mehta', ...db.employees.filter(x => x !== e).map(x => x.name)] },
      { name: 'joined', label: 'Date of joining', type: 'date', required: true, value: e?.joined || isoDate() },
      { name: 'type', label: 'Employment type', type: 'select', value: e?.type || 'Full-time', options: ['Full-time', 'Part-time', 'Contract', 'Intern'] },
      { name: 'status', label: 'Status', type: 'select', value: e?.status || 'Probation', options: ['Active', 'Probation', 'On Leave', 'Notice period', 'Exited'] },
      ...(canSeePay() ? [{ name: 'ctc', label: 'Annual CTC (₹)', type: 'number', min: 0, required: true, value: e?.ctc }] : []),
    ],
    onSubmit: d => {
      if (d.ctc != null) d.ctc = Number(d.ctc);
      let x;
      if (e) { Object.assign(e, d); x = e; } else { x = { id: nextId('E'), ctc: 0, ...d }; db.employees.push(x); }
      audit({ action: e ? 'UPDATE' : 'CREATE', entity: 'Employee', entityId: x.id, next: { name: x.name, dept: x.dept } });
      logContract({ method: e ? 'PATCH' : 'POST', path: e ? `/api/hr/employees/${x.id}` : '/api/hr/employees', body: { ...d, ctc: d.ctc != null ? '***' : undefined }, response: { id: x.id }, role: role() });
      toast(e ? 'Employee saved' : 'Employee added', `${x.name} (${x.id})`, 'success');
      if (!e) navigate(`hrms/employees/${x.id}`); else refresh();
    },
  });
}

let empView = 'cards';
function renderEmployees(path, _s, id) {
  if (id) return renderEmployee(id);
  const active = db.employees.filter(e => e.status !== 'Exited');
  const present = db.attendance.filter(a => ['Present', 'Late', 'Half Day'].includes(a.status)).length;
  onMount(root => {
    root.querySelector('#btnNewEmp').onclick = () => employeeForm();
    root.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => { empView = b.dataset.ev; refresh(); });
    if (empView === 'table') {
      smartTable('#empArea', {
        rows: () => db.employees, exportName: 'employees', noun: ['employee', 'employees'],
        search: { keys: ['name', 'id', 'email', 'designation', 'phone'] },
        filters: [{ key: 'dept', label: 'Department', options: DEPTS() }, { key: 'status', label: 'Status' }, { key: 'location', label: 'Location' }],
        initialSort: { key: 'name', dir: 'asc' },
        rowClick: r => navigate(`hrms/employees/${r.id}`),
        columns: [
          { label: 'Employee', key: 'name', render: r => person(r.name, `${r.id} · ${r.email}`) },
          { label: 'Department', key: 'dept' },
          { label: 'Designation', key: 'designation' },
          { label: 'Manager', key: 'manager' },
          { label: 'Joined', key: 'joined', render: r => `${fmtDate(r.joined)}<div class="cell-sub">${tenure(r.joined)}</div>` },
          { label: 'Today', key: 'today', sort: r => db.attendance.find(a => a.empId === r.id)?.status || '', csv: r => db.attendance.find(a => a.empId === r.id)?.status || '', render: r => { const a = db.attendance.find(x => x.empId === r.id); return a ? autoChip(a.status) : '—'; } },
          { label: 'Status', key: 'status', render: r => autoChip(r.status) },
          ...(canSeePay() ? [{ label: 'CTC', key: 'ctc', align: 'right', render: r => fmtCurrencyINR(r.ctc) }] : []),
        ],
        rowActions: r => [{ label: 'Open profile', icon: 'eye', onClick: () => navigate(`hrms/employees/${r.id}`) }, { label: 'Edit', icon: 'edit', onClick: () => employeeForm(r) }, { label: 'Apply leave on behalf', icon: 'calendar', onClick: () => leaveForm(r.id) }, r.status !== 'Exited' ? { label: 'Mark as exited', icon: 'log-out', onClick: () => exitEmployee(r) } : null, 'sep', { label: 'Delete', icon: 'trash', danger: true, onClick: () => deleteEmployee(r) }],
      });
    } else {
      const host = root.querySelector('#empArea');
      let q = '', dept = '';
      const draw = () => {
        const list = db.employees.filter(e => (!dept || e.dept === dept) && (!q || `${e.name} ${e.designation} ${e.email} ${e.id}`.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
        host.querySelector('#dirGrid').innerHTML = list.length ? list.map(e => { const a = db.attendance.find(x => x.empId === e.id); return `
          <div class="dir-card" data-emp="${e.id}" tabindex="0" role="link" aria-label="${esc(e.name)}">
            <div class="top">${avatar(e.name, 'md')}<div class="flex-1" style="min-width:0"><div class="name truncate">${esc(e.name)}</div><div class="role truncate">${esc(e.designation)}</div></div></div>
            <div class="text-xs text-muted">${esc(e.dept)} · ${esc(e.location || '')}</div>
            <div class="foot"><span>${a ? autoChip(a.status) : ''}</span><span>${tenure(e.joined)}</span></div>
          </div>`; }).join('') : emptyState({ title: 'No employees match', iconName: 'search' });
        host.querySelector('#dirCount').textContent = `${list.length} of ${db.employees.length}`;
      };
      host.innerHTML = `<div class="table-toolbar"><div class="input-search">${icon('search', 15)}<input class="input" id="dirQ" placeholder="Search name, role, email…" aria-label="Search employees"></div>
        <div class="segmented" role="group" aria-label="Department"><button class="active" data-dept="">All</button>${DEPTS().map(d => `<button data-dept="${d}">${d}</button>`).join('')}</div><span class="spacer"></span><span class="table-meta" id="dirCount"></span></div><div class="dir-grid" id="dirGrid"></div>`;
      host.querySelector('#dirQ').oninput = e => { q = e.target.value.toLowerCase(); draw(); };
      host.querySelectorAll('[data-dept]').forEach(b => b.onclick = () => { dept = b.dataset.dept; host.querySelectorAll('[data-dept]').forEach(x => x.classList.toggle('active', x === b)); draw(); });
      host.addEventListener('click', e => { const c = e.target.closest('[data-emp]'); if (c) navigate(`hrms/employees/${c.dataset.emp}`); });
      host.addEventListener('keydown', e => { const c = e.target.closest('[data-emp]'); if (c && e.key === 'Enter') navigate(`hrms/employees/${c.dataset.emp}`); });
      draw();
    }
  });
  return `
    ${pageHeader({ title: 'Employees', subtitle: `${active.length} people · ${present} in today · ${db.departments.length} departments`, actions: `<div class="segmented"><button data-ev="cards" class="${empView === 'cards' ? 'active' : ''}">${icon('grid', 14)} Directory</button><button data-ev="table" class="${empView === 'table' ? 'active' : ''}">${icon('list', 14)} Table</button></div><button class="btn btn-primary" id="btnNewEmp">${icon('plus', 15)} New employee</button>` })}
    <div id="empArea"></div>`;
}

let empTab = 'overview';
function renderEmployee(id) {
  const e = db.employees.find(x => x.id === id);
  if (!e) return `${pageHeader({ title: 'Employee not found', back: { path: 'hrms/employees', label: 'Employees' } })}${emptyState({ title: 'No such employee' })}`;
  setCrumb(e.name);
  const leaves = db.leaveRequests.filter(l => l.empId === id);
  const pay = db.payroll.find(p => p.emp === e.name);
  const perf = db.performance.find(p => p.name === e.name);
  const reports = db.employees.filter(x => x.manager === e.name);
  const days = []; for (let i = 0; i < 14; i++) { const d = isoDate(new Date(Date.now() - i * 864e5)); days.push({ d, ...attendanceOn(e, d) }); }
  onMount(root => { initTabs(root, t => empTab = t); root.querySelector('#bEditE').onclick = () => employeeForm(e); root.querySelector('#bLeaveE').onclick = () => leaveForm(e.id); });
  return `
    ${pageHeader({ back: { path: 'hrms/employees', label: 'Employees' }, title: esc(e.name), subtitle: `${esc(e.designation)} · ${esc(e.dept)} · <span class="mono">${e.id}</span> · ${autoChip(e.status)}`, actions: `<button class="btn btn-secondary" id="bLeaveE">${icon('calendar', 15)} Apply leave</button><button class="btn btn-primary" id="bEditE">${icon('edit', 15)} Edit</button>` })}
    <div class="grid grid-kpi mb-4">
      ${kpiCard({ label: 'Tenure', display: tenure(e.joined), icon: 'award', sub: `Joined ${fmtDate(e.joined)}` })}
      ${kpiCard({ label: 'Attendance · 30 days', display: `${attendancePct(e)}%`, icon: 'clock', sub: 'Present, late or half day' })}
      ${kpiCard({ label: 'Leave balance', display: `${Object.keys(LEAVE_QUOTA).reduce((s, t) => s + LEAVE_QUOTA[t] - leaveTaken(id, t), 0)} days`, icon: 'calendar', sub: Object.keys(LEAVE_QUOTA).map(t => `${t[0]} ${LEAVE_QUOTA[t] - leaveTaken(id, t)}`).join(' · ') })}
      ${kpiCard({ label: 'Annual CTC', display: canSeePay() ? fmtCurrencyINR(e.ctc) : 'Restricted', icon: 'lock', sub: canSeePay() ? 'Visible to HR, CFO, CEO' : 'Only HR, CFO and CEO can see pay' })}
    </div>
    <div class="card"><div class="card-body">
      <div class="tabs">${[['overview', 'Overview'], ['attendance', 'Attendance'], ['leave', `Leave <span class="count-badge">${leaves.length}</span>`], ['payroll', 'Payroll'], ['performance', 'Performance']].map(([k, l]) => `<button class="tab ${empTab === k ? 'active' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div class="tab-panel ${empTab === 'overview' ? 'active' : ''}" data-panel="overview"><div class="grid grid-2">
        <dl class="dl"><dt>Email</dt><dd><a href="mailto:${esc(e.email)}">${esc(e.email)}</a></dd><dt>Mobile</dt><dd>${esc(e.phone || '—')}</dd><dt>Location</dt><dd>${esc(e.location || '—')}</dd><dt>Employment</dt><dd>${esc(e.type || 'Full-time')}</dd></dl>
        <dl class="dl"><dt>Department</dt><dd>${esc(e.dept)}</dd><dt>Reports to</dt><dd>${esc(e.manager || '—')}</dd><dt>Direct reports</dt><dd>${reports.length ? reports.map(r => `<a href="#/hrms/employees/${r.id}">${esc(r.name)}</a>`).join(', ') : '—'}</dd></dl>
      </div></div>
      <div class="tab-panel ${empTab === 'attendance' ? 'active' : ''}" data-panel="attendance">${demoNotice('Only today’s attendance is stored; earlier days are generated demo data. Biometric (ZKTeco) sync is not configured.')}<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Status</th><th>In</th><th>Out</th><th class="text-right">Hours</th></tr></thead><tbody>${days.map(a => `<tr><td>${fmtDate(a.d)} <span class="text-xs text-muted">${new Date(a.d).toLocaleDateString('en-IN', { weekday: 'short' })}</span></td><td>${['Weekly off', 'Not joined'].includes(a.status) ? `<span class="text-faint">${a.status}</span>` : autoChip(a.status)}</td><td>${a.in || '—'}</td><td>${a.out || '—'}</td><td class="text-right num">${a.hrs || '—'}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="tab-panel ${empTab === 'leave' ? 'active' : ''}" data-panel="leave">
        <div class="grid grid-3 mb-4">${Object.keys(LEAVE_QUOTA).map(t => { const used = leaveTaken(id, t); return `<div class="kpi"><div class="kpi-label">${t} leave</div><div class="kpi-value">${LEAVE_QUOTA[t] - used}<span class="text-sm text-muted" style="font-weight:400"> / ${LEAVE_QUOTA[t]} left</span></div><div class="progress"><div class="progress-bar" style="width:${(used / LEAVE_QUOTA[t]) * 100}%"></div></div></div>`; }).join('')}</div>
        ${leaves.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Type</th><th>From</th><th>To</th><th class="text-right">Days</th><th>Reason</th><th>Status</th></tr></thead><tbody>${leaves.map(l => `<tr><td>${esc(l.type)}</td><td>${fmtDate(l.from)}</td><td>${fmtDate(l.to)}</td><td class="text-right num">${l.days}</td><td>${esc(l.reason)}</td><td>${autoChip(l.status)}</td></tr>`).join('')}</tbody></table></div>` : emptyState({ title: 'No leave requests' })}</div>
      <div class="tab-panel ${empTab === 'payroll' ? 'active' : ''}" data-panel="payroll">${!canSeePay() ? emptyState({ title: 'Pay details are restricted', desc: 'Only HR, the CFO and the CEO can see salaries.', iconName: 'lock' }) : pay ? `<dl class="dl" style="max-width:420px"><dt>Gross monthly</dt><dd class="tnum">${fmtCurrencyINR(pay.gross, false)}</dd><dt>Deductions</dt><dd class="tnum">${fmtCurrencyINR(pay.ded, false)}</dd><dt>Net pay</dt><dd class="tnum fw-600">${fmtCurrencyINR(pay.net, false)}</dd><dt>Payroll status</dt><dd>${autoChip(pay.status)}</dd></dl><a class="btn btn-secondary btn-sm mt-4" href="#/hrms/payroll">Open payroll run</a>` : `<dl class="dl" style="max-width:420px"><dt>Annual CTC</dt><dd>${fmtCurrencyINR(e.ctc, false)}</dd><dt>Monthly gross (approx.)</dt><dd>${fmtCurrencyINR(Math.round(e.ctc / 12), false)}</dd></dl><div class="text-sm text-muted mt-2">Not in the current payroll run.</div>`}</div>
      <div class="tab-panel ${empTab === 'performance' ? 'active' : ''}" data-panel="performance">${perf ? `<dl class="dl" style="max-width:420px"><dt>Reviewer</dt><dd>${esc(perf.mgr)}</dd><dt>Self review</dt><dd>${perf.self ? 'Submitted' : 'Pending'}</dd><dt>Manager review</dt><dd>${perf.mgrDone ? 'Submitted' : 'Pending'}</dd><dt>Rating</dt><dd>${perf.rating ? `${perf.rating} / 5` : '—'}</dd></dl>` : emptyState({ title: 'Not in the current review cycle', action: '<a class="btn btn-secondary btn-sm" href="#/hrms/performance">Performance reviews</a>' })}</div>
    </div></div>`;
}

async function exitEmployee(e) {
  formModal({ title: `Exit ${esc(e.name)}`, submitLabel: 'Record exit', fields: [{ name: 'date', label: 'Last working day', type: 'date', required: true, value: isoDate() }, { name: 'reason', label: 'Reason', type: 'select', required: true, options: ['Resignation', 'Retirement', 'Termination', 'Contract ended', 'Other'] }], onSubmit: d => { const prev = e.status; e.status = 'Exited'; e.exitDate = d.date; e.exitReason = d.reason; audit({ action: 'EXIT', entity: 'Employee', entityId: e.id, prev, next: 'Exited', reason: d.reason }); logContract({ method: 'POST', path: `/api/hr/employees/${e.id}/exit`, body: d, role: role() }); toast('Exit recorded', `${e.name} · ${d.reason}`, 'success'); refresh(); } });
}
async function deleteEmployee(e) {
  if (!((window.__db?.settings?.system?.permissionMode || 'simple') !== 'roles') && !['CEO', 'HR Manager', 'Administrator'].includes(role())) { toast('Not allowed', 'Only HR, the CEO or an administrator can delete employees.', 'warning'); return false; }
  const hist = db.payroll.some(p => p.empId === e.id && p.status === 'Paid');
  if (hist) { toast('Has payroll history', 'Employees who have been paid cannot be deleted. Use “Mark as exited”.', 'warning', 5000); return false; }
  if (!await confirmDialog({ title: `Delete ${esc(e.name)}?`, message: 'Their leave requests and attendance for today are removed too. Use “Mark as exited” to keep history.', confirmText: 'Delete', variant: 'danger' })) return false;
  db.employees.splice(db.employees.indexOf(e), 1);
  for (const k of ['leaveRequests', 'attendance', 'payroll']) db[k] = db[k].filter(x => x.empId !== e.id);
  audit({ action: 'DELETE', entity: 'Employee', entityId: e.id, prev: e.name }); logContract({ method: 'DELETE', path: `/api/hr/employees/${e.id}`, role: role() });
  toast('Employee deleted', e.name, 'success');
  if (location.hash.includes(e.id)) navigate('hrms/employees'); else refresh();
}

/* ============================================================
   DEPARTMENTS
   ============================================================ */
function deptForm(d = null) {
  formModal({
    title: d ? `Edit ${d.name}` : 'New department', submitLabel: d ? 'Save' : 'Create department',
    fields: [{ name: 'name', label: 'Name', required: true, value: d?.name, validate: v => db.departments.some(x => x !== d && x.name.toLowerCase() === v.toLowerCase()) ? 'Department already exists' : '' }, { name: 'head', label: 'Head of department', type: 'select', value: d?.head, options: db.employees.map(e => e.name) }, { name: 'location', label: 'Location', value: d?.location }, { name: 'budget', label: 'Annual budget (₹)', type: 'number', min: 0, value: d?.budget }],
    secondary: d ? { label: 'Delete', onClick: async () => { if (db.employees.some(e => e.dept === d.name)) { toast('Department has employees', 'Move them to another department first.', 'warning'); return false; } if (!await confirmDialog({ title: `Delete ${esc(d.name)}?`, message: 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return false; db.departments.splice(db.departments.indexOf(d), 1); refresh(); } } : null,
    onSubmit: x => { x.budget = Number(x.budget) || 0; if (d) { const old = d.name; Object.assign(d, x); db.employees.forEach(e => { if (e.dept === old) e.dept = x.name; }); } else db.departments.push({ id: `DEP-${x.name.slice(0, 3).toUpperCase()}`, ...x }); logContract({ method: d ? 'PATCH' : 'POST', path: d ? `/api/hr/departments/${d.id}` : '/api/hr/departments', body: x, role: role() }); toast(d ? 'Department saved' : 'Department created', x.name, 'success'); refresh(); },
  });
}
function renderDepartments() {
  onMount(root => { root.querySelector('#btnNewDept').onclick = () => deptForm(); root.querySelectorAll('[data-dept-edit]').forEach(b => b.onclick = () => deptForm(db.departments.find(d => d.id === b.dataset.deptEdit))); });
  return `
    ${pageHeader({ title: 'Departments', subtitle: 'Teams, their heads, headcount and attendance today.', actions: `<button class="btn btn-primary" id="btnNewDept">${icon('plus', 15)} New department</button>` })}
    <div class="grid grid-3">${db.departments.map(d => { const ppl = db.employees.filter(e => e.dept === d.name && e.status !== 'Exited'); const inToday = db.attendance.filter(a => a.dept === d.name && ['Present', 'Late', 'Half Day'].includes(a.status)).length; return `
      <div class="card"><div class="card-header"><div><div class="card-title">${esc(d.name)}</div><div class="card-subtitle">${esc(d.location || '')}</div></div><button class="btn-icon btn-sm" data-dept-edit="${d.id}" aria-label="Edit ${esc(d.name)}">${icon('edit', 14)}</button></div>
        <div class="card-body">
          <div class="flex items-center gap-3 mb-4">${avatar(d.head || '?', 'md')}<div><div class="text-xs text-muted">Head</div><div class="fw-600 text-sm">${esc(d.head || 'Not set')}</div></div></div>
          <div class="stat-strip mb-3"><div><div class="stat-label">Headcount</div><div class="stat-value">${ppl.length}</div></div><div><div class="stat-label">In today</div><div class="stat-value">${inToday}</div></div>${canSeePay() ? `<div><div class="stat-label">Budget</div><div class="stat-value">${fmtCurrencyINR(d.budget)}</div></div>` : ''}</div>
          <div class="flex gap-1 flex-wrap">${ppl.slice(0, 8).map(p => `<a href="#/hrms/employees/${p.id}" title="${esc(p.name)}">${avatar(p.name)}</a>`).join('')}${ppl.length > 8 ? `<span class="tag">+${ppl.length - 8}</span>` : ''}</div>
        </div></div>`; }).join('')}</div>`;
}

/* ============================================================
   ATTENDANCE
   ============================================================ */
let attDate = null;
function renderAttendance() {
  const date = attDate || isoDate();
  const isToday = date === isoDate();
  const rows = db.employees.filter(e => e.status !== 'Exited').map(e => ({ ...attendanceOn(e, date), empId: e.id, name: e.name, dept: e.dept, emp: e }));
  const count = s => rows.filter(r => r.status === s).length;
  onMount(root => {
    root.querySelector('#attDate').onchange = e => { attDate = e.target.value > isoDate() ? isoDate() : e.target.value; refresh(); };
    smartTable('#attTable', {
      rows: () => rows, rowKey: 'empId', exportName: `attendance-${date}`, noun: ['employee', 'employees'], pageSize: 25,
      search: { keys: ['name', 'dept'] },
      filters: [{ key: 'status', label: 'Status', options: ['Present', 'Late', 'Half Day', 'Absent', 'On Leave', 'Weekly off'] }, { key: 'dept', label: 'Department', options: DEPTS() }],
      initialSort: { key: 'name', dir: 'asc' },
      columns: [
        { label: 'Employee', key: 'name', render: r => `<a href="#/hrms/employees/${r.empId}" class="person">${avatar(r.name)}<span>${esc(r.name)}</span></a>` },
        { label: 'Department', key: 'dept' },
        { label: 'Check-in', key: 'in' }, { label: 'Check-out', key: 'out' },
        { label: 'Hours', key: 'hrs', align: 'right', render: r => r.hrs || '—' },
        { label: 'Overtime', key: 'ot', align: 'right', render: r => r.ot ? `${r.ot} h` : '—' },
        { label: 'Status', key: 'status', render: r => ['Weekly off', 'Not joined'].includes(r.status) ? `<span class="text-faint">${r.status}</span>` : autoChip(r.status) },
      ],
      rowActions: isToday ? r => ['Present', 'Late', 'Half Day', 'Absent', 'On Leave'].filter(s => s !== r.status).map(s => ({ label: `Mark ${s.toLowerCase()}`, icon: s === 'Absent' ? 'x-circle' : 'check', onClick: () => markAttendance(r.empId, s) })) : null,
      selectable: isToday ? { actions: [{ label: 'Mark present', icon: 'check', onClick: rs => rs.forEach(r => markAttendance(r.empId, 'Present', true)) || (toast('Attendance updated', `${rs.length} marked present`, 'success'), refresh()) }] } : null,
    });
  });
  return `
    ${pageHeader({ title: 'Attendance', subtitle: isToday ? 'Today’s check-ins. Mark corrections from the row menu.' : `Attendance for ${fmtDate(date)} (read-only)`, actions: `<label class="text-sm text-muted" for="attDate">Date</label><input class="input" type="date" id="attDate" value="${date}" max="${isoDate()}" style="width:auto">` })}
    ${demoNotice(isToday ? 'Check-in times are demo data. Connecting the biometric device (ZKTeco) needs backend integration — see Integrations.' : 'Past days are generated demo data for illustration.')}
    <div class="grid grid-kpi mb-4">
      ${kpiCard({ label: 'Present', value: count('Present'), currency: false, icon: 'check-circle', sub: `${Math.round(((count('Present') + count('Late') + count('Half Day')) / rows.length) * 100)}% attendance` })}
      ${kpiCard({ label: 'Late', value: count('Late'), currency: false, icon: 'clock' })}
      ${kpiCard({ label: 'Half day', value: count('Half Day'), currency: false, icon: 'activity' })}
      ${kpiCard({ label: 'Absent', value: count('Absent'), currency: false, icon: 'x-circle' })}
      ${kpiCard({ label: 'On leave', value: count('On Leave'), currency: false, icon: 'calendar', href: 'hrms/leave' })}
    </div>
    <div id="attTable"></div>`;
}
function markAttendance(empId, status, silent) {
  let a = db.attendance.find(x => x.empId === empId);
  const e = db.employees.find(x => x.id === empId);
  if (!a) { a = { id: `AT-${db.attendance.length + 1}`, empId, name: e.name, dept: e.dept, date: isoDate() }; db.attendance.push(a); }
  const prev = a.status; a.status = status;
  if (['Absent', 'On Leave'].includes(status)) Object.assign(a, { in: '—', out: '—', hrs: 0, ot: 0 });
  else if (a.in === '—' || !a.in) Object.assign(a, { in: status === 'Late' ? '09:40' : '09:00', out: '—', hrs: 0 });
  audit({ action: 'ATTENDANCE', entity: 'Employee', entityId: empId, prev, next: status, reason: 'Manual correction' });
  logContract({ method: 'PUT', path: `/api/hr/attendance/${isoDate()}/${empId}`, body: { status }, role: role() });
  if (!silent) { toast('Attendance updated', `${e.name}: ${status}`, 'success', 1500); refresh(); }
}

/* ============================================================
   LEAVE
   ============================================================ */
function leaveDays(from, to) { let n = 0; const d = new Date(from); const end = new Date(to); while (d <= end) { if (d.getDay() !== 0) n++; d.setDate(d.getDate() + 1); } return n; }
export function leaveForm(empId = '') {
  const me = db.employees.find(e => e.email === window.__session?.email || e.name === window.__session?.name);
  formModal({
    title: 'Apply for leave', submitLabel: 'Submit request',
    fields: [
      { name: 'empId', label: 'Employee', type: 'select', required: true, searchable: true, value: empId || me?.id, options: db.employees.map(e => ({ value: e.id, label: `${e.name} — ${e.dept}` })) },
      { name: 'type', label: 'Leave type', type: 'select', required: true, value: 'Casual', options: Object.keys(LEAVE_QUOTA), validate: (v, d) => { if (!d.empId || !d.from || !d.to) return ''; const left = LEAVE_QUOTA[v] - leaveTaken(d.empId, v); const need = leaveDays(d.from, d.to); return need > left ? `Only ${left} ${v.toLowerCase()} days left; this request needs ${need}` : ''; } },
      { name: 'from', label: 'From', type: 'date', required: true, value: isoDate(new Date(Date.now() + 864e5)) },
      { name: 'to', label: 'To', type: 'date', required: true, value: isoDate(new Date(Date.now() + 864e5)), validate: (v, d) => v < d.from ? 'End date must be on or after the start date' : '' },
      { name: 'reason', label: 'Reason', type: 'textarea', required: true },
    ],
    onSubmit: d => {
      const e = db.employees.find(x => x.id === d.empId);
      const days = leaveDays(d.from, d.to);
      const overlap = db.leaveRequests.some(l => l.empId === d.empId && l.status !== 'Rejected' && l.from <= d.to && l.to >= d.from);
      if (overlap) { toast('Overlapping request', `${e.name} already has leave on some of these dates.`, 'warning', 5000); return false; }
      const lr = { id: nextId('LV'), empId: e.id, emp: e.name, type: d.type, from: d.from, to: d.to, days, reason: d.reason, status: 'Pending', appliedOn: isoDate() };
      db.leaveRequests.unshift(lr);
      audit({ action: 'CREATE', entity: 'LeaveRequest', entityId: lr.id, next: lr });
      logContract({ method: 'POST', path: '/api/hr/leave-requests', body: d, response: { id: lr.id, days }, role: role() });
      toast('Leave requested', `${e.name} · ${days} day${days > 1 ? 's' : ''} ${d.type.toLowerCase()} — awaiting approval`, 'success');
      if (location.hash.includes('hrms/leave') || location.hash.includes('hrms/employees')) refresh(); else navigate('hrms/leave');
    },
  });
}
function setLeave(rows, status) {
  if (!canApproveLeave()) { toast('Approval needed', 'Only the HR Manager or CEO can approve leave. Switch role from the user menu to try it.', 'warning', 5000); return; }
  rows.forEach(l => { const prev = l.status; l.status = status; audit({ action: status === 'Approved' ? 'APPROVE' : 'REJECT', entity: 'LeaveRequest', entityId: l.id, prev, next: status }); logContract({ method: 'POST', path: `/api/hr/leave-requests/${l.id}/${status === 'Approved' ? 'approve' : 'reject'}`, role: role() }); });
  toast(`Leave ${status.toLowerCase()}`, `${rows.length} request${rows.length > 1 ? 's' : ''}`, 'success'); refresh();
}
function editLeave(l) {
  formModal({ title: `Edit leave — ${esc(l.emp)}`, submitLabel: 'Save changes', fields: [
    { name: 'type', label: 'Leave type', type: 'select', required: true, value: l.type, options: Object.keys(LEAVE_QUOTA) },
    { name: 'from', label: 'From', type: 'date', required: true, value: l.from },
    { name: 'to', label: 'To', type: 'date', required: true, value: l.to, validate: (v, d) => v < d.from ? 'End date must be on or after the start date' : '' },
    { name: 'reason', label: 'Reason', type: 'textarea', required: true, value: l.reason }],
    onSubmit: d => { const days = leaveDays(d.from, d.to); const left = LEAVE_QUOTA[d.type] - leaveTaken(l.empId, d.type); if (days > left) { toast('Not enough balance', `Only ${left} ${d.type.toLowerCase()} days left`, 'warning'); return false; } Object.assign(l, d, { days }); audit({ action: 'UPDATE', entity: 'LeaveRequest', entityId: l.id, next: d }); logContract({ method: 'PATCH', path: `/api/hr/leave-requests/${l.id}`, body: d, role: role() }); toast('Leave updated', `${days} day(s)`, 'success'); refresh(); } });
}
function renderLeave() {
  const pend = db.leaveRequests.filter(l => l.status === 'Pending');
  const today = isoDate();
  const onLeave = db.leaveRequests.filter(l => l.status === 'Approved' && l.from <= today && l.to >= today);
  const upcoming = db.leaveRequests.filter(l => l.status === 'Approved' && l.from > today);
  onMount(() => {
    document.getElementById('btnLeave').onclick = () => leaveForm();
    smartTable('#leaveTable', {
      rows: () => db.leaveRequests, exportName: 'leave-requests', noun: ['request', 'requests'],
      search: { keys: ['emp', 'reason', 'id'] },
      filters: [{ key: 'status', label: 'Status', value: pend.length ? 'Pending' : '', options: ['Pending', 'Approved', 'Rejected', 'Cancelled'] }, { key: 'type', label: 'Type', options: Object.keys(LEAVE_QUOTA) }],
      initialSort: { key: 'from', dir: 'desc' },
      columns: [
        { label: 'Employee', key: 'emp', render: r => `<a href="#/hrms/employees/${r.empId}" class="person">${avatar(r.emp)}<span>${esc(r.emp)}</span></a>` },
        { label: 'Type', key: 'type' },
        { label: 'Dates', key: 'from', render: r => `${fmtDate(r.from)}${r.to !== r.from ? ` – ${fmtDate(r.to)}` : ''}` },
        { label: 'Days', key: 'days', align: 'right' },
        { label: 'Balance after', key: 'bal', align: 'right', sort: false, csv: false, render: r => { const left = LEAVE_QUOTA[r.type] - leaveTaken(r.empId, r.type) - (r.status === 'Pending' ? r.days : 0); return `<span class="${left < 0 ? 'text-critical' : ''}">${left}</span>`; } },
        { label: 'Reason', key: 'reason' },
        { label: 'Applied', key: 'appliedOn', render: r => fmtDate(r.appliedOn) },
        { label: 'Status', key: 'status', render: r => autoChip(r.status) },
      ],
      rowActions: r => [
        ...(r.status === 'Pending' ? [{ label: 'Approve', icon: 'check', onClick: () => setLeave([r], 'Approved') }, { label: 'Reject', icon: 'x-circle', onClick: () => setLeave([r], 'Rejected') }, { label: 'Edit request', icon: 'edit', onClick: () => editLeave(r) }] : []),
        { label: 'Open employee', icon: 'user', onClick: () => navigate(`hrms/employees/${r.empId}`) },
        r.status !== 'Cancelled' && r.to >= isoDate() ? { label: 'Cancel leave', icon: 'x-circle', onClick: async () => { if (!await confirmDialog({ title: 'Cancel this leave?', message: `${esc(r.emp)} · ${fmtDate(r.from)} – ${fmtDate(r.to)}. Approved days return to the balance.`, confirmText: 'Cancel leave' })) return; const prev = r.status; r.status = 'Cancelled'; audit({ action: 'CANCEL', entity: 'LeaveRequest', entityId: r.id, prev, next: 'Cancelled' }); logContract({ method: 'POST', path: `/api/hr/leave-requests/${r.id}/cancel`, role: role() }); toast('Leave cancelled', r.emp, 'success'); refresh(); } } : null,
        'sep', { label: 'Delete', icon: 'trash', danger: true, onClick: async () => { if (r.status === 'Approved' && r.from <= isoDate()) { toast('Cannot delete', 'Leave already taken stays on record. Cancel instead if it was not taken.', 'warning', 5000); return; } if (!await confirmDialog({ title: 'Delete leave request?', message: 'This cannot be undone.', confirmText: 'Delete', variant: 'danger' })) return; db.leaveRequests.splice(db.leaveRequests.indexOf(r), 1); logContract({ method: 'DELETE', path: `/api/hr/leave-requests/${r.id}`, role: role() }); toast('Deleted', r.id, 'success'); refresh(); } },
      ].filter(Boolean),
      selectable: { actions: [{ label: 'Approve', icon: 'check', onClick: rs => setLeave(rs.filter(r => r.status === 'Pending'), 'Approved') }, { label: 'Reject', icon: 'x-circle', onClick: rs => setLeave(rs.filter(r => r.status === 'Pending'), 'Rejected') }] },
    });
  });
  return `
    ${pageHeader({ title: 'Leave', subtitle: `Annual quota: Casual ${LEAVE_QUOTA.Casual} · Sick ${LEAVE_QUOTA.Sick} · Earned ${LEAVE_QUOTA.Earned} days. Sundays are not counted.`, actions: `<button class="btn btn-primary" id="btnLeave">${icon('plus', 15)} Apply for leave</button>` })}
    ${!canApproveLeave() && pend.length ? `<div class="notice">${icon('info', 16)}<div>Approving leave needs the <b>HR Manager</b> or <b>CEO</b> role.</div></div>` : ''}
    <div class="grid grid-kpi mb-4">
      ${kpiCard({ label: 'Awaiting approval', value: pend.length, currency: false, icon: 'clock' })}
      ${kpiCard({ label: 'On leave today', value: onLeave.length, currency: false, icon: 'calendar', sub: onLeave.map(l => l.emp).join(', ') || 'Nobody' })}
      ${kpiCard({ label: 'Upcoming approved', value: upcoming.length, currency: false, icon: 'calendar-check', sub: `${upcoming.reduce((s, l) => s + l.days, 0)} days in total` })}
    </div>
    <div id="leaveTable"></div>`;
}
