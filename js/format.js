/* ============================================================
   FORMAT — pure formatting helpers. No imports. Breaks circular
   dependency between app.js and components.js.
   ============================================================ */

export function fmtCurrencyINR(v, compact = true) {
  if (v == null || isNaN(v)) return '—';
  if (compact) {
    if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
    if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
    if (Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1)} K`;
  }
  return '₹' + Number(v).toLocaleString('en-IN');
}

export function fmtNumber(v, d = 0) {
  if (v == null || isNaN(v)) return '—';
  return Number(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function initials(name) {
  return (name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
}
export function fmtDateTime(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ', ' + dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

/* "Today", "Tomorrow", "In 3 days", "2 days overdue", "Yesterday" */
export function relDay(d, { past = 'ago' } = {}) {
  if (!d) return '—';
  const now = new Date(); const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const x = new Date(d); const x0 = new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const diff = Math.round((x0 - t0) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return past === 'overdue' ? '1 day overdue' : 'Yesterday';
  if (diff > 1) return `In ${diff} days`;
  return past === 'overdue' ? `${-diff} days overdue` : `${-diff} days ago`;
}

export function toLocalInput(d) {
  const x = new Date(d); const p = n => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
}
export function isoDate(d = new Date()) {
  const x = new Date(d); const p = n => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}
