/* ============================================================
   SETTINGS — profile, company, preferences, notifications,
   CRM configuration, data (backup / restore / reset).
   ============================================================ */
import { icon, esc, toast, confirmDialog, pageHeader, demoNotice, avatar } from '../../components.js';
import { onMount, navigate, refresh } from '../../router.js';
import { db, setSession, audit } from '../../state.js';
import { logContract, setDevConsoleVisible } from '../../api-contract.js';
import { fmtCurrencyINR } from '../../format.js';
import { exportBackup, importBackup, resetDemoData, storageInfo, persistNow } from '../../store.js';
import { renderShell, allNavItems } from '../../shell.js';
import * as crm from '../../services/crm.js';

export function register(route) { route('settings', render); }

const TABS = [['profile', 'My profile', 'user'], ['company', 'Company', 'building'], ['preferences', 'Preferences', 'sliders'], ['notifications', 'Notifications', 'bell'], ['crm', 'CRM & sales', 'target'], ['data', 'Data & backup', 'database']];

function field(label, inner, hint = '') { return `<div class="field"><label>${label}</label>${inner}${hint ? `<span class="hint">${hint}</span>` : ''}<span class="error-msg"></span></div>`; }
function row(title, desc, control) { return `<div class="list-row" style="padding:14px 0;align-items:flex-start"><div class="grow"><div class="title">${title}</div><div class="sub">${desc}</div></div>${control}</div>`; }
const sw = (id, on) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span></span></label>`;

function render(path, tab = 'profile') {
  if (!TABS.find(t => t[0] === tab)) tab = 'profile';
  const s = window.__session || {};
  const st = db.settings;
  onMount(root => {
    const $ = q => root.querySelector(q);
    if (tab === 'profile') {
      $('#pSave').onclick = () => {
        const name = $('#pName').value.trim(), phone = $('#pPhone').value.trim();
        $('#pName').closest('.field').classList.toggle('has-error', !name); if (!name) { $('#pName').closest('.field').querySelector('.error-msg').textContent = 'Name is required'; return; }
        const u = { ...s, name, phone }; setSession(u); localStorage.setItem('erp-session', JSON.stringify(u));
        logContract({ method: 'PATCH', path: '/api/me', body: { name, phone }, role: s.role }); renderShell(); refresh(); toast('Profile saved', name, 'success');
      };
      $('#pPw').onclick = () => {
        const a = $('#pw1').value, b = $('#pw2').value; const f = $('#pw2').closest('.field');
        f.classList.remove('has-error');
        if (a.length < 8 || !/\d/.test(a) || !/[A-Za-z]/.test(a)) { f.classList.add('has-error'); f.querySelector('.error-msg').textContent = 'Use at least 8 characters with letters and a number'; return; }
        if (a !== b) { f.classList.add('has-error'); f.querySelector('.error-msg').textContent = 'The two passwords do not match'; return; }
        logContract({ method: 'POST', path: '/api/me/password', body: { newPassword: '***' }, role: s.role });
        $('#pw1').value = $('#pw2').value = ''; toast('Not saved — demo mode', 'Password changes need the authentication backend. The request it would send is in the API log.', 'info', 5000);
      };
    }
    if (tab === 'company') {
      $('#cSave').onclick = () => {
        const v = k => $(`#c_${k}`).value.trim();
        const gst = v('gstin'); const f = $('#c_gstin').closest('.field');
        if (gst && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i.test(gst)) { f.classList.add('has-error'); f.querySelector('.error-msg').textContent = 'GSTIN should be 15 characters, e.g. 27AAACA1234B1Z5'; return; }
        f.classList.remove('has-error');
        ['name', 'legalName', 'gstin', 'pan', 'address', 'phone', 'email', 'fyStart'].forEach(k => st.company[k] = v(k));
        audit({ action: 'UPDATE', entity: 'Settings', entityId: 'company' });
        logContract({ method: 'PUT', path: '/api/settings/company', body: st.company, role: s.role });
        renderShell(); refresh(); toast('Company details saved', 'Used on quotations, invoices and reports', 'success');
      };
    }
    if (tab === 'preferences') {
      $('#prTheme').onchange = e => { document.getElementById('themeToggleTop')?.click(); };
      root.querySelectorAll('[name=density]').forEach(r => r.onchange = () => { st.prefs.density = r.value; document.documentElement.setAttribute('data-density', r.value); toast('Table density', r.value === 'compact' ? 'Compact rows' : 'Comfortable rows', 'success', 1200); });
      $('#prDev').onchange = e => { st.prefs.devLog = e.target.checked; setDevConsoleVisible(e.target.checked); toast(e.target.checked ? 'API log shown' : 'API log hidden', e.target.checked ? 'Use the “API log” button at the bottom right' : '', 'info', 2000); };
      $('#prSide').onchange = e => { localStorage.setItem('erp-sidebar', e.target.checked ? 'collapsed' : 'open'); document.getElementById('app').classList.toggle('sidebar-collapsed', e.target.checked); };
      $('#prLanding').onchange = e => { st.prefs.landing = e.target.value; toast('Start page saved', '', 'success', 1200); };
    }
    if (tab === 'notifications') root.querySelectorAll('[data-n]').forEach(c => c.onchange = () => { st.notify[c.dataset.n] = c.checked; logContract({ method: 'PATCH', path: '/api/me/notification-settings', body: { [c.dataset.n]: c.checked }, role: s.role }); toast('Saved', '', 'success', 900); });
    if (tab === 'crm') {
      $('#tSave').onclick = () => {
        let bad = false;
        root.querySelectorAll('[data-target]').forEach(i => { const n = Number(i.value); const f = i.closest('td'); if (!(n >= 0)) { bad = true; i.style.borderColor = 'var(--critical)'; } else { i.style.borderColor = ''; db.salesTargets[i.dataset.target] = n; } });
        if (bad) { toast('Check the targets', 'Targets must be zero or a positive number', 'warning'); return; }
        logContract({ method: 'PUT', path: '/api/crm/sales-targets', body: db.salesTargets, role: s.role }); toast('Targets saved', 'Used in Conversion insights', 'success');
      };
    }
    if (tab === 'data') {
      $('#dExport').onclick = () => { persistNow(); exportBackup(db); toast('Backup downloaded', 'Keep the .json file to restore this data later', 'success'); };
      $('#dImport').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { await importBackup(f); toast('Backup restored', 'Reloading…', 'success'); setTimeout(() => location.reload(), 600); } catch (err) { toast('Could not restore', err.message, 'error', 5000); } };
      $('#dReset').onclick = async () => { if (await confirmDialog({ title: 'Reset all demo data?', message: 'Every lead, invoice, expense and other record you added or changed in this browser will be replaced with the original demo data. Download a backup first if you want to keep it.', confirmText: 'Reset demo data', variant: 'danger' })) resetDemoData(); };
    }
  });

  const info = storageInfo();
  const body = {
    profile: `
      <div class="card"><div class="card-header"><div class="card-title">My profile</div></div><div class="card-body" style="max-width:560px">
        <div class="flex items-center gap-4 mb-4">${avatar(s.name, 'lg')}<div><div class="fw-600">${esc(s.name)}</div><div class="text-sm text-muted">${esc(s.role)} · ${esc(s.email)}</div></div></div>
        <div class="form-grid">${field('Full name', `<input class="input" id="pName" value="${esc(s.name)}">`)}${field('Phone', `<input class="input" id="pPhone" type="tel" value="${esc(s.phone || '')}">`)}${field('Email', `<input class="input" value="${esc(s.email)}" readonly>`, 'Managed by your administrator')}${field('Role', `<input class="input" value="${esc(s.role)}" readonly>`, 'Switch demo roles from the user menu')}</div>
        <button class="btn btn-primary" id="pSave">Save profile</button>
      </div></div>
      <div class="card mt-4"><div class="card-header"><div class="card-title">Change password</div></div><div class="card-body" style="max-width:560px">
        <div class="form-grid">${field('New password', '<input class="input" id="pw1" type="password" autocomplete="new-password">')}${field('Confirm new password', '<input class="input" id="pw2" type="password" autocomplete="new-password">')}</div>
        <button class="btn btn-secondary" id="pPw">Update password</button>
        <div class="text-xs text-faint mt-2">Demo accounts use the password “demo”. Real password changes need the authentication backend.</div>
      </div></div>`,
    company: `
      <div class="card"><div class="card-header"><div><div class="card-title">Company details</div><div class="card-subtitle">Printed on quotations, invoices and reports</div></div></div><div class="card-body" style="max-width:760px">
        <div class="form-grid">
          ${field('Trading name', `<input class="input" id="c_name" value="${esc(st.company.name)}">`)}${field('Legal name', `<input class="input" id="c_legalName" value="${esc(st.company.legalName)}">`)}
          ${field('GSTIN', `<input class="input" id="c_gstin" value="${esc(st.company.gstin)}">`)}${field('PAN', `<input class="input" id="c_pan" value="${esc(st.company.pan)}">`)}
          <div class="span-2">${field('Registered address', `<textarea class="textarea" id="c_address" rows="2">${esc(st.company.address)}</textarea>`)}</div>
          ${field('Phone', `<input class="input" id="c_phone" value="${esc(st.company.phone)}">`)}${field('Accounts email', `<input class="input" id="c_email" type="email" value="${esc(st.company.email)}">`)}
          ${field('Financial year starts', `<select class="select" id="c_fyStart" data-native>${['April', 'January'].map(m => `<option ${st.company.fyStart === m ? 'selected' : ''}>${m}</option>`).join('')}</select>`)}${field('Currency', `<input class="input" value="${esc(st.company.currency)}" readonly>`, 'Multi-currency needs backend support')}
        </div>
        <button class="btn btn-primary" id="cSave">Save company details</button>
      </div></div>`,
    preferences: `
      <div class="card"><div class="card-header"><div class="card-title">Preferences</div></div><div class="card-body" style="max-width:720px;padding-top:4px"><div class="list">
        ${row('Dark mode', 'Easier on the eyes in low light. Charts follow the theme.', sw('prTheme', document.documentElement.getAttribute('data-theme') === 'dark'))}
        ${row('Table density', 'Compact fits more rows on screen.', `<div class="segmented"><label style="display:contents"><input type="radio" name="density" value="comfortable" class="sr-only" ${st.prefs.density !== 'compact' ? 'checked' : ''}><button type="button" class="${st.prefs.density !== 'compact' ? 'active' : ''}" onclick="this.previousElementSibling.click();this.parentElement.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('active'));this.classList.add('active')">Comfortable</button></label><label style="display:contents"><input type="radio" name="density" value="compact" class="sr-only" ${st.prefs.density === 'compact' ? 'checked' : ''}><button type="button" class="${st.prefs.density === 'compact' ? 'active' : ''}" onclick="this.previousElementSibling.click();this.parentElement.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('active'));this.classList.add('active')">Compact</button></label></div>`)}
        ${row('Collapse sidebar', 'Show navigation as an icon rail on desktop.', sw('prSide', localStorage.getItem('erp-sidebar') === 'collapsed'))}
        ${row('Start page', 'Where you land after signing in.', `<select class="select" id="prLanding" style="width:220px" data-native>${allNavItems().map(i => `<option value="${i.path}" ${st.prefs.landing === i.path ? 'selected' : ''}>${i.group ? i.group + ' › ' : ''}${i.label}</option>`).join('')}</select>`)}
        ${row('Developer API log', 'For the development team: shows the API request each action would send to the backend.', sw('prDev', st.prefs.devLog))}
      </div></div></div>`,
    notifications: `
      <div class="card"><div class="card-header"><div class="card-title">Notifications</div></div><div class="card-body" style="max-width:720px;padding-top:4px">
        ${demoNotice('These preferences control in-app alerts. Email, SMS and WhatsApp delivery need messaging integrations that are not configured.')}
        <div class="list">
        ${row('Overdue follow-ups', 'Alert when a lead follow-up passes its due time.', `<label class="switch"><input type="checkbox" data-n="overdueFollowUps" ${st.notify.overdueFollowUps ? 'checked' : ''}><span></span></label>`)}
        ${row('New leads', 'Alert when a lead is captured from a form and assigned to you.', `<label class="switch"><input type="checkbox" data-n="newLeads" ${st.notify.newLeads ? 'checked' : ''}><span></span></label>`)}
        ${row('Low stock', 'Alert when an item falls below safety stock.', `<label class="switch"><input type="checkbox" data-n="lowStock" ${st.notify.lowStock ? 'checked' : ''}><span></span></label>`)}
        ${row('Approvals', 'Alert when expenses, leave or purchase orders need your approval.', `<label class="switch"><input type="checkbox" data-n="approvals" ${st.notify.approvals ? 'checked' : ''}><span></span></label>`)}
        ${row('Daily digest email', 'A morning summary of tasks and KPIs (needs email integration).', `<label class="switch"><input type="checkbox" data-n="dailyDigest" ${st.notify.dailyDigest ? 'checked' : ''}><span></span></label>`)}
      </div></div></div>`,
    crm: `
      <div class="grid grid-2">
        <div class="card"><div class="card-header"><div class="card-title">Pipeline stages</div></div><div class="card-body flush"><table class="data-table"><thead><tr><th>Stage</th><th class="text-right">Win probability</th><th>Meaning</th></tr></thead><tbody>
          ${[['New', 'Captured, not yet contacted'], ['Contacted', 'First conversation happened'], ['Qualified', 'Need, budget and timeline confirmed'], ['Proposal', 'Quotation sent'], ['Negotiation', 'Discussing price and terms'], ['Won', 'Order received'], ['Lost', 'Closed without an order — reason recorded']].map(([k, d]) => `<tr><td class="fw-600">${k}</td><td class="text-right num">${crm.STAGE_PROB[k]}%</td><td class="text-sm text-muted">${d}</td></tr>`).join('')}
        </tbody></table></div></div>
        <div class="card"><div class="card-header"><div class="card-title">Lead scoring rules</div><span class="text-xs text-muted">0–100 · Hot ≥ 70 · Warm 45–69</span></div><div class="card-body flush"><table class="data-table"><thead><tr><th>Factor</th><th class="text-right">Max</th><th>How points are given</th></tr></thead><tbody>
          <tr><td>Lead source</td><td class="text-right">20</td><td class="text-sm">Referral 20 · Partner 18 · Website 15 · Walk-in 14 · Google Ads / Email 11 · Social / Other 7 · Cold calling 5</td></tr>
          <tr><td>Deal size</td><td class="text-right">20</td><td class="text-sm">≥ ₹30 L 20 · ≥ ₹15 L 16 · ≥ ₹5 L 12 · ≥ ₹2 L 8 · else 4</td></tr>
          <tr><td>Engagement</td><td class="text-right">20</td><td class="text-sm">5 per call, email, meeting or message in the last 30 days</td></tr>
          <tr><td>Recency</td><td class="text-right">15</td><td class="text-sm">Last contact ≤ 3 days 15 · ≤ 7 12 · ≤ 14 8 · ≤ 30 4</td></tr>
          <tr><td>Profile completeness</td><td class="text-right">15</td><td class="text-sm">3 each for email, phone, job title, company, requirement</td></tr>
          <tr><td>Stage progress</td><td class="text-right">10</td><td class="text-sm">2 per stage reached</td></tr>
        </tbody></table><div class="text-xs text-faint" style="padding:10px 14px">Editing weights and predictive (ML) scoring need the backend.</div></div></div>
      </div>
      <div class="grid grid-2 mt-4">
        <div class="card"><div class="card-header"><div class="card-title">Lead sources</div></div><div class="card-body"><div class="flex gap-2 flex-wrap">${crm.LEAD_SOURCES.map(x => `<span class="tag" style="height:26px;font-size:12px">${x} · ${db.leads.filter(l => l.source === x).length}</span>`).join('')}</div><div class="text-xs text-faint mt-3">Lost reasons: ${crm.LOST_REASONS.join(' · ')}</div></div></div>
        <div class="card"><div class="card-header"><div class="card-title">Annual sales targets</div><button class="btn btn-primary btn-sm" id="tSave">Save targets</button></div><div class="card-body flush"><table class="data-table"><tbody>${crm.SALES_REPS.map(r => `<tr><td>${esc(r)}</td><td class="text-right" style="width:200px"><input class="input input-sm text-right" type="number" min="0" data-target="${esc(r)}" value="${db.salesTargets[r] || 0}" aria-label="Target for ${esc(r)}"></td><td class="text-xs text-muted" style="width:90px">${fmtCurrencyINR(db.salesTargets[r] || 0)}</td></tr>`).join('')}</tbody></table></div></div>
      </div>`,
    data: `
      <div class="card"><div class="card-header"><div class="card-title">Data & backup</div></div><div class="card-body" style="max-width:720px;padding-top:4px">
        ${demoNotice(`This is a frontend-only demo. Your changes are saved in this browser (${info.kb} KB used). Clearing browser data or using another browser starts from the demo data again.`)}
        <div class="list">
          ${row('Download a backup', 'Save every record as a .json file you can restore later or share with the development team.', `<button class="btn btn-secondary" id="dExport">${icon('download', 14)} Download backup</button>`)}
          ${row('Restore from backup', 'Replace the data in this browser with a backup file.', `<label class="btn btn-secondary">${icon('upload', 14)} Choose file<input type="file" id="dImport" accept="application/json,.json" class="sr-only"></label>`)}
          ${row('Reset demo data', 'Go back to the original demo data. Useful before a client presentation.', `<button class="btn btn-danger-ghost" id="dReset">${icon('rotate-ccw', 14)} Reset</button>`)}
        </div>
        <div class="stat-strip mt-4">${[['Leads', db.leads.length], ['Customers', db.customers.length], ['Invoices', db.customerInvoices.length], ['Products', db.items.length], ['Employees', db.employees.length], ['Audit entries', db.auditLog.length]].map(([k, v]) => `<div><div class="stat-label">${k}</div><div class="stat-value">${v}</div></div>`).join('')}</div>
      </div></div>`,
  }[tab];

  return `
    ${pageHeader({ title: 'Settings', subtitle: 'Your profile, company details, preferences and demo data.' })}
    <div class="grid grid-side-main">
      <nav class="card" aria-label="Settings sections"><div class="card-body" style="padding:8px">${TABS.map(([k, l, ic]) => `<a class="list-row clickable" href="#/settings/${k}" style="padding:9px 10px;color:inherit;${tab === k ? 'background:var(--brand-primary-soft);' : ''}" ${tab === k ? 'aria-current="page"' : ''}><span style="color:${tab === k ? 'var(--brand-primary)' : 'var(--text-muted)'}">${icon(ic, 16)}</span><span class="title">${l}</span></a>`).join('')}</div></nav>
      <div>${body}</div>
    </div>`;
}
