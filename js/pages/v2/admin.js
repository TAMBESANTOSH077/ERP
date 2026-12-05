/* ============================================================
   ADMIN (v2) — honest Integrations catalogue + demo notices on
   scripted v1 screens (AI copilot, insights).
   ============================================================ */
import { icon, esc, toast, openModal, pageHeader, statusChip, demoNotice, smartTable } from '../../components.js';
import { fmtDateTime } from '../../format.js';
import { onMount } from '../../router.js';
import { db } from '../../state.js';
import { logContract } from '../../api-contract.js';

export function register(route) { route('admin/integrations', renderIntegrations); route('admin/audit', renderAudit); }

const short = v => v == null ? '—' : typeof v === 'object' ? JSON.stringify(v).replace(/[{}"]/g, '').replace(/,/g, ', ').slice(0, 70) : String(v).slice(0, 70);
function renderAudit() {
  onMount(() => smartTable('#auditTable', {
    rows: () => db.auditLog, exportName: 'audit-trail', noun: ['entry', 'entries'], pageSize: 25,
    search: { keys: ['user', 'entity', 'entityId', 'action', 'reason', r => short(r.next)] },
    filters: [{ key: 'user', label: 'User' }, { key: 'action', label: 'Action' }, { key: 'entity', label: 'Record type' }],
    dateFilter: { key: 'ts', label: 'When' }, initialSort: { key: 'ts', dir: 'desc' },
    columns: [
      { label: 'When', key: 'ts', render: r => fmtDateTime(r.ts) },
      { label: 'User', key: 'user' },
      { label: 'Action', key: 'action', render: r => `<span class="tag">${esc(r.action)}</span>` },
      { label: 'Record', key: 'entity', render: r => `${esc(r.entity)} <span class="mono">${esc(r.entityId || '')}</span>` },
      { label: 'Before', key: 'prev', render: r => `<span class="text-muted truncate" style="display:inline-block;max-width:200px" title="${esc(short(r.prev))}">${esc(short(r.prev))}</span>`, csv: r => short(r.prev) },
      { label: 'After', key: 'next', render: r => `<span class="truncate" style="display:inline-block;max-width:260px" title="${esc(short(r.next))}">${esc(short(r.next))}</span>`, csv: r => short(r.next) },
      { label: 'Reason', key: 'reason', render: r => esc(r.reason || '—') },
    ],
    empty: { title: 'No activity yet', desc: 'Every create, edit, approval and deletion is recorded here.' },
  }));
  return `${pageHeader({ title: 'Audit trail', subtitle: `Who changed what and when · ${db.auditLog.length} entries. In production this log must be written by the server and be read-only.` })}<div id="auditTable"></div>`;
}

export const INTEGRATIONS = [
  { id: 'web-form', area: 'Lead generation', name: 'Website lead form', icon: 'globe', does: 'Turns website enquiries into leads with source, owner and a call-back task.', needs: ['Public endpoint POST /api/public/leads', 'Spam protection (reCAPTCHA / rate limiting)', 'Round-robin assignment on the server'], api: 'POST /api/public/leads' },
  { id: 'indiamart', area: 'Lead generation', name: 'IndiaMART / TradeIndia', icon: 'download', does: 'Pulls buy-leads from B2B marketplaces into CRM every few minutes.', needs: ['Marketplace CRM API key', 'Scheduled job on the server', 'Duplicate check by phone / email'], api: 'POST /api/integrations/indiamart/sync' },
  { id: 'ads', area: 'Lead generation', name: 'Google Ads & Meta lead forms', icon: 'megaphone', does: 'Imports ad leads and campaign spend so cost per lead is automatic.', needs: ['Google Ads and Meta business accounts', 'OAuth app credentials', 'Webhook receiver for lead forms'], api: 'POST /api/integrations/ads/webhook' },
  { id: 'whatsapp', area: 'Communication', name: 'WhatsApp Business', icon: 'message-circle', does: 'Send quotes and follow-ups on WhatsApp and log replies on the lead timeline.', needs: ['WhatsApp Business API provider (e.g. Meta Cloud API, Gupshup)', 'Approved message templates', 'Webhook for incoming messages'], api: 'POST /api/integrations/whatsapp/send' },
  { id: 'email', area: 'Communication', name: 'Email (Gmail / Outlook / SMTP)', icon: 'mail', does: 'Send quotations, invoices and payment reminders; track replies on the lead.', needs: ['SMTP or Gmail / Microsoft 365 OAuth', 'Sending domain with SPF / DKIM', 'Inbound email parsing for replies'], api: 'POST /api/integrations/email/send' },
  { id: 'telephony', area: 'Communication', name: 'Click-to-call (Exotel / Knowlarity)', icon: 'phone', does: 'Call leads from the browser and log call duration and recordings automatically.', needs: ['Cloud telephony account and virtual number', 'Call-status webhook', 'Recording storage'], api: 'POST /api/integrations/telephony/call' },
  { id: 'tally', area: 'Finance', name: 'Tally Prime', icon: 'book', does: 'Export vouchers (sales, purchase, receipts) to Tally for statutory books.', needs: ['Tally ODBC / XML server enabled', 'Ledger mapping table', 'Export job on the server'], api: 'POST /api/integrations/tally/export' },
  { id: 'gst', area: 'Finance', name: 'GST e-invoice & e-way bill', icon: 'file-text', does: 'Generate IRN and QR code on invoices and e-way bills for dispatches.', needs: ['GSP / ASP account (IRP access)', 'Inter-state IGST logic on the server', 'Retry and cancellation handling'], api: 'POST /api/integrations/gst/irn' },
  { id: 'razorpay', area: 'Finance', name: 'Razorpay payment links', icon: 'credit-card', does: 'Add a “Pay now” link to invoices and mark them paid automatically.', needs: ['Razorpay key ID and secret', 'Payment webhook', 'Reconciliation with invoices'], api: 'POST /api/integrations/razorpay/payment-link' },
  { id: 'bank', area: 'Finance', name: 'Bank statement feed', icon: 'building', does: 'Import bank transactions daily for reconciliation.', needs: ['Bank API / account aggregator consent, or statement upload', 'Matching rules engine'], api: 'POST /api/integrations/bank/import' },
  { id: 'biometric', area: 'HR', name: 'Biometric attendance (ZKTeco)', icon: 'scan', does: 'Sync punch-in and punch-out times into attendance.', needs: ['Device network access or cloud connector', 'Employee ID mapping', 'Scheduled sync job'], api: 'POST /api/integrations/biometric/sync' },
  { id: 'storage', area: 'Platform', name: 'Document storage (AWS S3)', icon: 'database', does: 'Store receipts, signed quotations and attachments.', needs: ['S3 bucket and IAM credentials', 'Upload endpoint with virus scan'], api: 'POST /api/files' },
];

let area = '';
function renderIntegrations() {
  const areas = [...new Set(INTEGRATIONS.map(i => i.area))];
  const list = INTEGRATIONS.filter(i => !area || i.area === area);
  onMount(root => {
    root.querySelectorAll('[data-area]').forEach(b => b.onclick = () => { area = b.dataset.area; root.querySelectorAll('[data-area]').forEach(x => x.classList.toggle('active', x === b)); root.querySelectorAll('[data-int-area]').forEach(c => c.style.display = !area || c.dataset.intArea === area ? '' : 'none'); });
    root.querySelectorAll('[data-int]').forEach(b => b.onclick = () => {
      const it = INTEGRATIONS.find(x => x.id === b.dataset.int);
      const m = openModal({
        title: it.name, size: '520px',
        body: `<p class="text-sm" style="margin-top:0">${esc(it.does)}</p>
          <div class="notice warning">${icon('alert-triangle', 16)}<div><b>Not configured.</b> This demo has no backend, so this integration cannot be switched on here.</div></div>
          <div class="fw-600 text-sm mb-2">What the development team needs</div>
          <ul class="text-sm" style="margin:0 0 12px;padding-left:18px">${it.needs.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
          <div class="text-xs text-muted">Backend endpoint: <span class="mono">${esc(it.api)}</span></div>`,
        footer: `<button class="btn btn-secondary" data-x>Close</button><button class="btn btn-primary" data-req>Add to development backlog</button>`,
      });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-req]').onclick = () => {
        db.integrationRequests = db.integrationRequests || [];
        if (!db.integrationRequests.includes(it.id)) db.integrationRequests.push(it.id);
        logContract({ method: 'POST', path: '/api/admin/integration-requests', body: { integration: it.id }, role: window.__session?.role });
        m.close(); toast('Added to backlog', `${it.name} is marked as requested. It is listed in DEV_HANDOFF.md.`, 'success', 4000);
        root.querySelector(`[data-req-badge="${it.id}"]`)?.classList.remove('hidden');
      };
    });
  });
  const req = db.integrationRequests || [];
  return `
    ${pageHeader({ title: 'Integrations', subtitle: 'Connections to outside systems. None are live in this frontend demo — each card lists what the backend needs.' })}
    ${demoNotice('Statuses are shown honestly: every integration is <b>Not configured</b>. Screens that would use them (WhatsApp, email reminders, click-to-call, cost per lead) work with manually entered data today.')}
    <div class="segmented mb-4" role="group" aria-label="Filter by area"><button class="active" data-area="">All</button>${areas.map(a => `<button data-area="${a}">${a}</button>`).join('')}</div>
    <div class="grid grid-3">${list.map(i => `
      <div class="card" data-int-area="${i.area}"><div class="card-body">
        <div class="flex items-center gap-3 mb-3"><span class="icon-tile brand">${icon(i.icon, 16)}</span><div class="flex-1"><div class="fw-600 text-sm">${esc(i.name)}</div><div class="text-xs text-muted">${esc(i.area)}</div></div></div>
        <div class="text-sm text-muted mb-4" style="min-height:40px">${esc(i.does)}</div>
        <div class="flex items-center justify-between gap-2">${statusChip('neutral', 'Not configured')}<span class="tag ${req.includes(i.id) ? '' : 'hidden'}" data-req-badge="${i.id}">In backlog</span><button class="btn btn-secondary btn-sm" data-int="${i.id}">Set-up details</button></div>
      </div></div>`).join('')}</div>`;
}

/* Honest labelling on scripted v1 screens */
document.addEventListener('route-rendered', e => {
  const p = e.detail.path;
  const notes = {
    'ai/copilot': 'The copilot replies from a fixed script for demonstration. No AI model is connected — answering from live ERP data needs the backend (see DEV_HANDOFF.md).',
    'ai/insights': 'Insights are pre-written examples. Generating them from your data needs the analytics backend.',
    'ai/alerts': 'Alerts are rule-based demo signals, not output from a live AI model.',
    'supply-chain/forecast': 'Forecast figures are demo data; “Retrain model” does not run a model.',
  };
  if (!notes[p]) return;
  const host = document.querySelector('#content-area .content-inner');
  const head = host?.querySelector('.page-header');
  if (head && !host.querySelector('.notice.demo')) head.insertAdjacentHTML('afterend', demoNotice(notes[p]));
});
