/* ============================================================
   Reusable UI Components (v2)
   - Pure renderers return HTML strings.
   - Interactive widgets (smartTable, combobox, modal, drawer, menu)
     mount imperatively and return a small handle.
   All v1 exports are kept with the same signatures.
   ============================================================ */
import { fmtCurrencyINR, fmtNumber, initials } from './format.js';

/* ---------- HTML escape (always use for user-entered text) ---------- */
export function esc(v) {
  if (v == null) return '';
  return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- Icons (Lucide-style paths, inline — no CDN) ---------- */
const ICONS = {
  'home':'M3 10.5L12 3l9 7.5M5 9v11h5v-6h4v6h5V9',
  'trending-up':'M22 7l-8.5 8.5-5-5L2 17M16 7h6v6',
  'trending-down':'M22 17l-8.5-8.5-5 5L2 7M16 17h6v-6',
  'wallet':'M19 7V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-4M21 9h-6a3 3 0 000 6h6z',
  'banknote':'M2 6h20v12H2zM12 15a3 3 0 100-6 3 3 0 000 6zM6 12h.01M18 12h.01',
  'package':'M21 16V8l-9-5-9 5v8l9 5 9-5zM3.3 7l8.7 5 8.7-5M12 22V12',
  'arrow-down-left':'M17 7L7 17M17 17H7V7',
  'arrow-up-right':'M7 17L17 7M7 7h10v10',
  'arrow-right':'M5 12h14M13 5l7 7-7 7',
  'arrow-left':'M19 12H5M11 19l-7-7 7-7',
  'bell':'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
  'search':'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-3.5-3.5',
  'sun':'M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z',
  'moon':'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  'menu':'M3 6h18M3 12h18M3 18h18',
  'sidebar':'M4 4h16v16H4zM9 4v16',
  'chevron-down':'M6 9l6 6 6-6',
  'chevron-up':'M18 15l-6-6-6 6',
  'chevron-right':'M9 6l6 6-6 6',
  'chevron-left':'M15 6l-6 6 6 6',
  'x':'M18 6L6 18M6 6l12 12',
  'check':'M20 6L9 17l-5-5',
  'alert-circle':'M12 8v4M12 16h.01M12 22a10 10 0 100-20 10 10 0 000 20z',
  'alert-triangle':'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L14.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  'info':'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01',
  'check-circle':'M22 11.1V12a10 10 0 11-5.9-9.1M22 4L12 14l-3-3',
  'x-circle':'M12 22a10 10 0 100-20 10 10 0 000 20zM15 9l-6 6M9 9l6 6',
  'plus':'M12 5v14M5 12h14',
  'minus':'M5 12h14',
  'download':'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3',
  'upload':'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12',
  'filter':'M22 3H2l8 9.5V19l4 2v-8.5L22 3z',
  'refresh-cw':'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15',
  'rotate-ccw':'M1 4v6h6M3.5 15a9 9 0 102.1-9.4L1 10',
  'sparkles':'M12 3l1.9 5.8L20 10.7l-5.4 3.9L16.2 20 12 16.6 7.8 20l1.6-5.4L4 10.7l6.1-1.9z',
  'bot':'M12 2v3M8 5h8a3 3 0 013 3v8a3 3 0 01-3 3H8a3 3 0 01-3-3V8a3 3 0 013-3zM9 12h.01M15 12h.01M9 16h6',
  'send':'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  'settings':'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 11-4 0v-.1A1.7 1.7 0 007 19.4a1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00-1.2-2.9H1a2 2 0 110-4h.1A1.7 1.7 0 002.6 7a1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H7a1.7 1.7 0 001-1.5V1a2 2 0 114 0v.1A1.7 1.7 0 0014 2.6a1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V7a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  'users':'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
  'user':'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  'user-plus':'M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M8.5 11a4 4 0 100-8 4 4 0 000 8zM20 8v6M23 11h-6',
  'user-check':'M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M8.5 11a4 4 0 100-8 4 4 0 000 8zM17 11l2 2 4-4',
  'briefcase':'M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16',
  'factory':'M2 20h20M4 20V8l6 4V8l6 4V4l4 4v12',
  'truck':'M1 3h15v13H1zM16 8h4l3 3v5h-7M5.5 19a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM18.5 19a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  'building':'M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9h.01M9 13h.01M9 17h.01',
  'warehouse':'M22 8.35V20a2 2 0 01-2 2H4a2 2 0 01-2-2V8.35a2 2 0 011.26-1.86l8-3.2a2 2 0 011.48 0l8 3.2A2 2 0 0122 8.35zM6 18h12M6 14h12M6 10h12',
  'dollar-sign':'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
  'indian-rupee':'M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 000-10',
  'clipboard':'M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2M9 2h6a1 1 0 011 1v3H8V3a1 1 0 011-1z',
  'file-text':'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  'receipt':'M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2zM8 8h8M8 12h8M8 16h5',
  'credit-card':'M2 5h20v14H2zM2 10h20M6 15h4',
  'clock':'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  'activity':'M22 12h-4l-3 9L9 3l-3 9H2',
  'log-out':'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  'grid':'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  'columns':'M3 4h18v16H3zM9 4v16M15 4v16',
  'list':'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  'bar-chart':'M12 20V10M18 20V4M6 20v-4',
  'pie-chart':'M21.2 15.9A10 10 0 118.1 2.8M22 12A10 10 0 0012 2v10z',
  'layers':'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  'cpu':'M4 4h16v16H4zM9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3',
  'zap':'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  'eye':'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 100-6 3 3 0 000 6z',
  'edit':'M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4 9.5-9.5z',
  'trash':'M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6',
  'shield':'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  'percent':'M19 5L5 19M6.5 6.5a.5.5 0 100 1 .5.5 0 000-1zM17.5 17.5a.5.5 0 100 1 .5.5 0 000-1z',
  'calendar':'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
  'award':'M12 15a6 6 0 100-12 6 6 0 000 12zM8.2 13.9L7 22l5-3 5 3-1.2-8.1',
  'book':'M4 19.5A2.5 2.5 0 016.5 17H20M4 19.5V6a2 2 0 012-2h14v13H6.5A2.5 2.5 0 004 19.5z',
  'play':'M5 3l14 9-14 9V3z',
  'pause':'M6 4h4v16H6zM14 4h4v16h-4z',
  'target':'M12 22a10 10 0 100-20 10 10 0 000 20zM12 18a6 6 0 100-12 6 6 0 000 12zM12 14a2 2 0 100-4 2 2 0 000 4z',
  'globe':'M12 22a10 10 0 100-20 10 10 0 000 20zM2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20',
  'link':'M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1',
  'flag':'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7',
  'star':'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  'scan':'M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3M7 12h10',
  'database':'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
  'git-branch':'M6 3v12M18 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM18 9a9 9 0 01-9 9',
  'sliders':'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  'phone':'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.4 1.8.7 2.7a2 2 0 01-.5 2.1L8 9.8a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.7.7a2 2 0 011.7 2z',
  'mail':'M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6',
  'message-circle':'M21 11.5a8.4 8.4 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.4 8.4 0 01-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.4 8.4 0 013.8-.9h.5a8.5 8.5 0 018 8v.5z',
  'message-square':'M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z',
  'map-pin':'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0zM12 13a3 3 0 100-6 3 3 0 000 6z',
  'more-horizontal':'M12 13a1 1 0 100-2 1 1 0 000 2zM19 13a1 1 0 100-2 1 1 0 000 2zM5 13a1 1 0 100-2 1 1 0 000 2z',
  'more-vertical':'M12 13a1 1 0 100-2 1 1 0 000 2zM12 6a1 1 0 100-2 1 1 0 000 2zM12 20a1 1 0 100-2 1 1 0 000 2z',
  'printer':'M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z',
  'copy':'M20 9h-9a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-9a2 2 0 00-2-2zM5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1',
  'external-link':'M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3',
  'inbox':'M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.5-6.9A2 2 0 0016.8 4H7.2a2 2 0 00-1.7 1.1z',
  'lock':'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
  'tag':'M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L2 12V2h10l8.6 8.6a2 2 0 010 2.8zM7 7h.01',
  'archive':'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  'corner-up-left':'M9 14L4 9l5-5M20 20v-7a4 4 0 00-4-4H4',
  'funnel':'M3 4h18l-7 8v6l-4 2v-8z',
  'megaphone':'M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zM15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13',
  'calendar-check':'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zM9 16l2 2 4-4',
  'list-checks':'M3 6l2 2 4-4M3 14l2 2 4-4M13 6h8M13 14h8M13 18h8',
  'gauge':'M12 14l4-4M3.3 19a10 10 0 1117.4 0',
  'thermometer':'M14 14.8V4a2 2 0 10-4 0v10.8a4 4 0 104 0z',
  'flame':'M8.5 14.5A2.5 2.5 0 0011 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 11-14 0c0-1.2.4-2.3 1-3.3.3 1.9 1.3 2.8 2.5 2.8z',
  'paperclip':'M21.4 11l-9.2 9.2a6 6 0 01-8.5-8.5l9.2-9.2a4 4 0 015.7 5.7l-9.2 9.2a2 2 0 01-2.8-2.8l8.5-8.5',
  'code':'M16 18l6-6-6-6M8 6l-6 6 6 6',
  'layout':'M3 3h18v18H3zM3 9h18M9 21V9',
  'box':'M21 16V8l-9-5-9 5v8l9 5 9-5zM3.3 7l8.7 5 8.7-5M12 22V12',
};

export function icon(name, size = 18) {
  const d = ICONS[name] || ICONS['info'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

/* ---------- KPI tile ---------- */
export function kpiCard({ label, value, delta, icon: ic = 'activity', currency = true, unit = '', sub = '', href = '', deltaLabel = 'vs last month', invert = false, display }) {
  const good = delta == null ? null : invert ? delta < 0 : delta > 0;
  const deltaClass = delta == null || delta === 0 ? 'flat' : good ? 'up' : 'down';
  const deltaIcon = delta > 0 ? 'trending-up' : delta < 0 ? 'trending-down' : 'activity';
  const displayValue = display != null ? display : currency ? fmtCurrencyINR(value) : fmtNumber(value) + (unit ? ' ' + unit : '');
  return `
    <div class="kpi" ${href ? `data-href="${href}" role="link" tabindex="0"` : ''}>
      <div class="kpi-header">
        <span class="kpi-label">${label}</span>
        <span class="kpi-icon">${icon(ic, 15)}</span>
      </div>
      <div class="kpi-value">${displayValue}</div>
      ${delta != null ? `<div class="kpi-delta ${deltaClass}">${icon(deltaIcon, 12)} ${delta > 0 ? '+' : ''}${delta}% <span class="vs">${deltaLabel}</span></div>` : ''}
      ${sub ? `<div class="kpi-sub">${sub}</div>` : ''}
    </div>`;
}

/* ---------- Status chip ---------- */
export function statusChip(level, label) {
  const iconName = { critical: 'alert-circle', warning: 'alert-triangle', attention: 'clock', info: 'info', success: 'check-circle', neutral: 'info', brand: 'check' }[level] || 'info';
  return `<span class="chip chip-${level}">${icon(iconName, 12)} ${esc(label)}</span>`;
}
export const chip = statusChip;

/* Map any common business status word to a status level */
const STATUS_MAP = {
  success: ['active','paid','approved','completed','delivered','won','posted','filed','passed','matched','present','connected','accepted','received','invoiced','closed won','in stock','done','reimbursed','hired','ok','put-away done','converted','customer','qualified'],
  info: ['sent','confirmed','in progress','open','submitted','interviewing','screening','scheduled','ongoing','contacted','proposal','shipped','partially paid','ready','new','processing','running'],
  warning: ['pending','pending approval','draft','partial','conditional','late','on leave','negotiation','low stock','awaiting invoice','qc in progress','adjustment pending','due soon','invited','half day','planned','maintenance','not configured'],
  critical: ['overdue','rejected','failed','exception','lost','cancelled','out of stock','absent','blocked','unmatched','critical','expired','unqualified'],
};
export function statusLevel(status) {
  const s = String(status || '').toLowerCase();
  for (const [lvl, list] of Object.entries(STATUS_MAP)) if (list.includes(s)) return lvl;
  return 'neutral';
}
export function autoChip(status) { return statusChip(statusLevel(status), status); }

/* ---------- Avatar / person ---------- */
export function avatar(name, size = 'sm') {
  return `<span class="avatar-${size}" title="${esc(name)}">${esc(initials(name))}</span>`;
}
export function person(name, sub = '') {
  return `<span class="person">${avatar(name)}<span class="flex-1"><span class="cell-title truncate" style="display:block">${esc(name)}</span>${sub ? `<span class="cell-sub truncate" style="display:block">${esc(sub)}</span>` : ''}</span></span>`;
}

/* ---------- Empty state ---------- */
export function emptyState({ title = 'Nothing here yet', desc = '', iconName = 'inbox', action = '' } = {}) {
  return `<div class="empty"><div class="empty-icon">${icon(iconName, 22)}</div><div class="empty-title">${title}</div>${desc ? `<div class="empty-desc">${desc}</div>` : ''}${action}</div>`;
}

/* ---------- Page header ---------- */
export function pageHeader({ title, subtitle = '', actions = '', back = null }) {
  return `
    ${back ? `<a class="back-link" href="#/${back.path}">${icon('arrow-left', 14)} ${esc(back.label)}</a>` : ''}
    <div class="page-header">
      <div class="flex-1"><h1 class="page-title">${title}</h1>${subtitle ? `<div class="page-subtitle">${subtitle}</div>` : ''}</div>
      ${actions ? `<div class="page-actions">${actions}</div>` : ''}
    </div>`;
}

export function demoNotice(text) {
  return `<div class="notice demo">${icon('info', 16)}<div>${text}</div></div>`;
}

/* ---------- Simple (static) data table — v1 API ---------- */
export function dataTable({ columns, rows, rowKey = 'id', empty = 'No records yet.' }) {
  if (!rows || rows.length === 0) {
    return `<div class="table-wrap">${emptyState({ title: 'Nothing here yet', desc: empty, iconName: 'file-text' })}</div>`;
  }
  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr>${columns.map(c => `<th class="${c.align === 'right' ? 'text-right' : ''}">${c.label}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.map(r => `<tr data-id="${esc(r[rowKey])}">
            ${columns.map(c => `<td class="${c.align === 'right' ? 'text-right ' : ''}${c.mono ? 'mono ' : ''}${c.num ? 'num' : ''}">${c.render ? c.render(r) : esc(r[c.key] ?? '—')}</td>`).join('')}
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

/* ============================================================
   SMART TABLE — search, filters, date range, sort, pagination,
   row actions, bulk selection, CSV export.
   ============================================================ */
const DATE_PRESETS = [
  ['all', 'All time'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'],
  ['month', 'This month'], ['year', 'This year'], ['future', 'Upcoming'],
];
export function inDateRange(dateStr, preset) {
  if (!preset || preset === 'all') return true;
  if (!dateStr) return false;
  const d = new Date(dateStr); const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  if (preset === 'year') return d.getFullYear() === now.getFullYear();
  if (preset === 'future') return d >= today;
  const from = new Date(today); from.setDate(from.getDate() - Number(preset));
  return d >= from && d <= new Date(today.getTime() + 864e5);
}

function stripHtml(h) { const t = document.createElement('div'); t.innerHTML = h; return (t.textContent || '').trim(); }

export function downloadCSV(filename, columns, rows) {
  const cols = columns.filter(c => c.csv !== false && c.label);
  const cell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [cols.map(c => cell(stripHtml(c.label))).join(',')];
  rows.forEach(r => lines.push(cols.map(c => {
    if (typeof c.csv === 'function') return cell(c.csv(r));
    if (c.key && r[c.key] != null && typeof r[c.key] !== 'object') return cell(r[c.key]);
    return cell(c.render ? stripHtml(c.render(r)) : '');
  }).join(',')));
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename.endsWith('.csv') ? filename : filename + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Export ready', `${rows.length} rows downloaded as CSV`, 'success', 2200);
}

const TABLE_STATE = new Map();
window.addEventListener('hashchange', () => TABLE_STATE.clear()); // a fresh visit starts with a clean table
export function smartTable(target, cfg) {
  const host = typeof target === 'string' ? document.querySelector(target) : target;
  if (!host) return null;
  const st = {
    q: '', filters: {}, date: cfg.dateFilter?.value || 'all',
    sort: cfg.initialSort ? { ...cfg.initialSort } : null,
    page: 1, size: cfg.pageSize || 10, selected: new Set(),
  };
  (cfg.filters || []).forEach(f => { st.filters[f.key] = f.value || ''; });
  // Optional: keep search / filters / sort / page when the same table re-renders after a save
  const saved = cfg.stateKey && TABLE_STATE.get(cfg.stateKey);
  if (saved) Object.assign(st, { q: saved.q, date: saved.date, sort: saved.sort, page: saved.page, filters: { ...st.filters, ...saved.filters } });
  const remember = () => { if (cfg.stateKey) TABLE_STATE.set(cfg.stateKey, { q: st.q, date: st.date, sort: st.sort, page: st.page, filters: { ...st.filters } }); };
  const getRows = () => (typeof cfg.rows === 'function' ? cfg.rows() : cfg.rows) || [];
  const keyOf = r => r[cfg.rowKey || 'id'] ?? r.code;

  const filterOpts = f => {
    const opts = typeof f.options === 'function' ? f.options(getRows()) : f.options
      || [...new Set(getRows().map(r => r[f.key]).filter(Boolean))].sort();
    return opts.map(o => typeof o === 'object' ? o : { value: o, label: o });
  };

  host.innerHTML = `
    <div class="table-toolbar">
      ${cfg.search !== false ? `<div class="input-search">${icon('search', 15)}<input class="input" data-st-q value="${esc(st.q)}" placeholder="${esc(cfg.search?.placeholder || 'Search…')}" aria-label="Search table"></div>` : ''}
      ${(cfg.filters || []).map(f => `<select class="select" data-st-f="${f.key}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: All</option>${filterOpts(f).map(o => `<option value="${esc(o.value)}" ${st.filters[f.key] === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`).join('')}
      ${cfg.dateFilter ? `<select class="select" data-st-date aria-label="${esc(cfg.dateFilter.label || 'Date')}">${DATE_PRESETS.filter(p => p[0] !== 'future' || cfg.dateFilter.future).map(p => `<option value="${p[0]}" ${st.date === p[0] ? 'selected' : ''}>${cfg.dateFilter.label ? esc(cfg.dateFilter.label) + ': ' : ''}${p[1]}</option>`).join('')}</select>` : ''}
      <button class="btn btn-ghost btn-sm hidden" data-st-clear>${icon('x', 13)} Clear</button>
      <span class="spacer"></span>
      <span class="table-meta" data-st-count></span>
      ${cfg.toolbarRight || ''}
      ${cfg.exportName ? `<button class="btn btn-secondary btn-sm" data-st-export title="Export the filtered rows as CSV">${icon('download', 14)} Export</button>` : ''}
    </div>
    <div data-st-bulk></div>
    <div class="table-wrap"><table class="data-table nowrap-cells"><thead></thead><tbody></tbody>${cfg.footer ? '<tfoot></tfoot>' : ''}</table><div data-st-empty></div></div>
    <div class="pagination" data-st-pag></div>`;

  const $ = s => host.querySelector(s);
  const thead = $('thead'), tbody = $('tbody'), tfoot = $('tfoot');

  function computed() {
    let rows = getRows().slice();
    const q = st.q.trim().toLowerCase();
    if (q) {
      const keys = cfg.search?.keys || cfg.columns.filter(c => c.key).map(c => c.key);
      rows = rows.filter(r => keys.some(k => String(typeof k === 'function' ? k(r) : r[k] ?? '').toLowerCase().includes(q)));
    }
    (cfg.filters || []).forEach(f => {
      const v = st.filters[f.key];
      if (v) rows = rows.filter(r => f.match ? f.match(r, v) : String(r[f.key]) === v);
    });
    if (cfg.dateFilter && st.date !== 'all') rows = rows.filter(r => inDateRange(r[cfg.dateFilter.key], st.date));
    if (st.sort) {
      const col = cfg.columns.find(c => (c.key || c.label) === st.sort.key);
      const val = col && typeof col.sort === 'function' ? col.sort : r => r[st.sort.key];
      const dir = st.sort.dir === 'desc' ? -1 : 1;
      rows.sort((a, b) => {
        let x = val(a), y = val(b);
        if (x == null) return 1; if (y == null) return -1;
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
        return String(x).localeCompare(String(y), undefined, { numeric: true }) * dir;
      });
    }
    return rows;
  }

  function renderHead() {
    const sel = cfg.selectable ? `<th style="width:36px"><input type="checkbox" data-st-all aria-label="Select all"></th>` : '';
    thead.innerHTML = `<tr>${sel}${cfg.columns.map(c => {
      const k = c.key || c.label;
      const sortable = c.sort !== false && (c.key || typeof c.sort === 'function');
      const sorted = st.sort && st.sort.key === k;
      return `<th class="${sortable ? 'sortable' : ''} ${sorted ? 'sorted' : ''} ${c.align === 'right' ? 'text-right' : ''}" ${sortable ? `data-st-sort="${esc(k)}" tabindex="0" aria-sort="${sorted ? (st.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"` : ''} ${c.width ? `style="width:${c.width}"` : ''}>${c.label}${sortable ? `<span class="sort-ind">${sorted ? (st.sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>` : ''}</th>`;
    }).join('')}${cfg.rowActions ? '<th class="text-right" style="width:1%"><span class="sr-only">Actions</span></th>' : ''}</tr>`;
  }

  function render() {
    remember();
    const all = computed();
    const pages = Math.max(1, Math.ceil(all.length / st.size));
    if (st.page > pages) st.page = pages;
    const slice = all.slice((st.page - 1) * st.size, st.page * st.size);
    renderHead();
    tbody.innerHTML = slice.map(r => {
      const k = keyOf(r);
      return `<tr data-key="${esc(k)}" class="${cfg.rowClick ? 'clickable' : ''} ${st.selected.has(String(k)) ? 'selected' : ''}">
        ${cfg.selectable ? `<td><input type="checkbox" data-st-sel="${esc(k)}" ${st.selected.has(String(k)) ? 'checked' : ''} aria-label="Select row"></td>` : ''}
        ${cfg.columns.map(c => `<td class="${c.align === 'right' ? 'text-right num ' : ''}${c.mono ? 'mono ' : ''}${c.className || ''}">${c.render ? c.render(r) : esc(r[c.key] ?? '—')}</td>`).join('')}
        ${cfg.rowActions ? `<td class="actions"><button class="btn-icon btn-sm" data-st-act="${esc(k)}" aria-label="Row actions">${icon('more-horizontal', 16)}</button></td>` : ''}
      </tr>`;
    }).join('');
    const emptyEl = $('[data-st-empty]');
    const filtered = st.q || Object.values(st.filters).some(Boolean) || st.date !== 'all';
    emptyEl.innerHTML = all.length ? '' : emptyState(filtered
      ? { title: 'No matching records', desc: 'Try a different search term or clear the filters.', iconName: 'search' }
      : { title: cfg.empty?.title || 'Nothing here yet', desc: cfg.empty?.desc || '', iconName: cfg.empty?.icon || 'inbox', action: cfg.empty?.actionHtml || '' });
    if (tfoot) tfoot.innerHTML = all.length ? cfg.footer(all) : '';
    $('[data-st-count]').textContent = `${all.length} ${all.length === 1 ? (cfg.noun?.[0] || 'record') : (cfg.noun?.[1] || 'records')}`;
    $('[data-st-clear]')?.classList.toggle('hidden', !filtered);

    const from = all.length ? (st.page - 1) * st.size + 1 : 0, to = Math.min(st.page * st.size, all.length);
    const nums = [];
    for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - st.page) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
    $('[data-st-pag]').innerHTML = all.length <= 5 && pages === 1 ? '' : `
      <span>Showing ${from}–${to} of ${all.length}</span>
      <div class="pages">
        <label class="text-xs" style="margin-right:8px">Rows <select data-st-size>${[10, 25, 50].map(n => `<option ${n === st.size ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <button class="page-btn" data-st-page="${st.page - 1}" ${st.page === 1 ? 'disabled' : ''} aria-label="Previous page">${icon('chevron-left', 14)}</button>
        ${nums.map(n => n === '…' ? '<span class="page-btn" style="cursor:default">…</span>' : `<button class="page-btn ${n === st.page ? 'active' : ''}" data-st-page="${n}">${n}</button>`).join('')}
        <button class="page-btn" data-st-page="${st.page + 1}" ${st.page === pages ? 'disabled' : ''} aria-label="Next page">${icon('chevron-right', 14)}</button>
      </div>`;

    const bulk = $('[data-st-bulk]');
    if (cfg.selectable && st.selected.size) {
      bulk.innerHTML = `<div class="bulk-bar">${st.selected.size} selected <span class="flex-1"></span>${cfg.selectable.actions.map((a, i) => `<button class="btn btn-secondary btn-sm" data-st-bulk-act="${i}">${a.icon ? icon(a.icon, 13) : ''} ${a.label}</button>`).join('')}<button class="btn btn-ghost btn-sm" data-st-bulk-clear>Clear selection</button></div>`;
    } else bulk.innerHTML = '';
    const allBox = $('[data-st-all]');
    if (allBox) allBox.checked = slice.length > 0 && slice.every(r => st.selected.has(String(keyOf(r))));
  }

  /* events */
  let t;
  $('[data-st-q]')?.addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; st.page = 1; render(); }, 120); });
  host.querySelectorAll('[data-st-f]').forEach(s => s.addEventListener('change', e => { st.filters[s.dataset.stF] = e.target.value; st.page = 1; render(); }));
  $('[data-st-date]')?.addEventListener('change', e => { st.date = e.target.value; st.page = 1; render(); });
  $('[data-st-clear]')?.addEventListener('click', () => {
    st.q = ''; st.date = 'all'; Object.keys(st.filters).forEach(k => st.filters[k] = '');
    const qi = $('[data-st-q]'); if (qi) qi.value = '';
    host.querySelectorAll('[data-st-f]').forEach(s => s.value = '');
    const ds = $('[data-st-date]'); if (ds) ds.value = 'all';
    render();
  });
  $('[data-st-export]')?.addEventListener('click', () => downloadCSV(`${cfg.exportName}-${new Date().toISOString().slice(0, 10)}`, cfg.columns, computed()));
  host.addEventListener('click', e => {
    const s = e.target.closest('[data-st-sort]');
    if (s) {
      const k = s.dataset.stSort;
      st.sort = st.sort && st.sort.key === k ? { key: k, dir: st.sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'asc' };
      render(); return;
    }
    const p = e.target.closest('[data-st-page]');
    if (p && !p.disabled) { st.page = Number(p.dataset.stPage); render(); return; }
    const a = e.target.closest('[data-st-act]');
    if (a) {
      e.stopPropagation();
      const row = getRows().find(r => String(keyOf(r)) === a.dataset.stAct);
      const items = cfg.rowActions(row).filter(Boolean);
      menu(a, items.map(it => it === 'sep' ? 'sep' : { ...it, onClick: () => it.onClick(row) }));
      return;
    }
    const ba = e.target.closest('[data-st-bulk-act]');
    if (ba) {
      const rows = getRows().filter(r => st.selected.has(String(keyOf(r))));
      cfg.selectable.actions[Number(ba.dataset.stBulkAct)].onClick(rows);
      st.selected.clear(); render(); return;
    }
    if (e.target.closest('[data-st-bulk-clear]')) { st.selected.clear(); render(); return; }
    if (e.target.matches('input[type=checkbox]') || e.target.closest('a,button,select,input,label')) return;
    const tr = e.target.closest('tbody tr[data-key]');
    if (tr && cfg.rowClick) {
      const row = getRows().find(r => String(keyOf(r)) === tr.dataset.key);
      if (row) cfg.rowClick(row);
    }
  });
  host.addEventListener('keydown', e => {
    const s = e.target.closest('[data-st-sort]');
    if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); s.click(); }
  });
  host.addEventListener('change', e => {
    if (e.target.matches('[data-st-size]')) { st.size = Number(e.target.value); st.page = 1; render(); }
    if (e.target.matches('[data-st-sel]')) { const k = e.target.dataset.stSel; e.target.checked ? st.selected.add(k) : st.selected.delete(k); render(); }
    if (e.target.matches('[data-st-all]')) {
      const all = computed().slice((st.page - 1) * st.size, st.page * st.size);
      all.forEach(r => e.target.checked ? st.selected.add(String(keyOf(r))) : st.selected.delete(String(keyOf(r))));
      render();
    }
  });
  enhanceSelects(host.querySelector('.table-toolbar'));
  render();
  return {
    refresh: () => render(),
    setFilter: (k, v) => { st.filters[k] = v; const s = host.querySelector(`[data-st-f="${k}"]`); if (s) { s.value = v; s.dispatchEvent(new Event('sync')); } render(); },
    rows: computed,
  };
}

/* ---------- Toast ---------- */
let toastStack;
export function toast(title, msg = '', type = 'info', duration = 3500) {
  if (!toastStack || !document.body.contains(toastStack)) {
    toastStack = document.getElementById('toast-root') || document.createElement('div');
    toastStack.className = 'toast-stack';
    toastStack.setAttribute('role', 'status');
    toastStack.setAttribute('aria-live', 'polite');
    if (!toastStack.parentNode) document.body.appendChild(toastStack);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const ic = { success: 'check-circle', error: 'alert-circle', warning: 'alert-triangle', info: 'info' }[type] || 'info';
  el.innerHTML = `
    <span style="color:var(--${type === 'error' ? 'critical' : type});flex-shrink:0">${icon(ic, 18)}</span>
    <div style="flex:1;min-width:0">
      <div class="toast-title">${esc(title)}</div>
      ${msg ? `<div class="toast-msg">${esc(msg)}</div>` : ''}
    </div>
    <button class="btn-icon btn-sm" aria-label="Dismiss">${icon('x', 14)}</button>`;
  toastStack.appendChild(el);
  const close = () => { el.classList.add('leaving'); setTimeout(() => el.remove(), 200); };
  el.querySelector('button').addEventListener('click', close);
  setTimeout(close, duration);
}

/* ---------- Modal stack (Esc closes the top-most) ---------- */
const overlayStack = [];
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !overlayStack.length) return;
  if (document.querySelector('.combo-pop')) return; // combobox handles its own Esc
  e.preventDefault();
  overlayStack[overlayStack.length - 1]();
});

/**
 * openModal({ title, body, footer, size, onClose, className }) → { el, body, close }
 * Back-compat: openModal('some-id') toggles a pre-rendered .modal-backdrop by id.
 */
export function openModal(arg) {
  if (typeof arg === 'string') { const m = document.getElementById(arg); if (m) m.classList.add('open'); return { el: m, close: () => m?.classList.remove('open') }; }
  const { title = '', body = '', footer = '', size = '520px', onClose, className = '', header = true } = arg || {};
  const prevFocus = document.activeElement;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop open';
  backdrop.innerHTML = `
    <div class="modal ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}" style="max-width:${size}">
      ${header ? `<div class="modal-header"><span class="modal-title">${title}</span><button class="btn-icon" data-close aria-label="Close">${icon('x', 16)}</button></div>` : ''}
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
    </div>`;
  (document.getElementById('modal-root') || document.body).appendChild(backdrop);
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    const i = overlayStack.indexOf(close); if (i >= 0) overlayStack.splice(i, 1);
    backdrop.remove(); onClose?.(); prevFocus?.focus?.();
  };
  overlayStack.push(close);
  backdrop.querySelector('[data-close]')?.addEventListener('click', close);
  backdrop.addEventListener('mousedown', e => { if (e.target === backdrop) close(); });
  enhanceSelects(backdrop);
  setTimeout(() => (backdrop.querySelector('[autofocus]') || backdrop.querySelector('input:not([type=hidden]), textarea, .combo-btn, select') || backdrop.querySelector('.modal'))?.focus?.(), 30);
  return { el: backdrop, body: backdrop.querySelector('.modal-body'), close };
}
export function closeModal(id) { const m = document.getElementById(id); if (m) m.classList.remove('open'); }

/* ---------- Confirm dialog ---------- */
export function confirmDialog({ title, message, confirmText = 'Confirm', cancelText = 'Cancel', variant = 'primary' }) {
  return new Promise(resolve => {
    let done = false;
    const m = openModal({
      title, size: '440px',
      body: `<p style="margin:0;color:var(--text-muted)">${message}</p>`,
      footer: `<button class="btn btn-secondary" data-cancel>${cancelText}</button><button class="btn btn-${variant}" data-confirm>${confirmText}</button>`,
      onClose: () => { if (!done) resolve(false); },
    });
    m.el.querySelector('[data-confirm]').addEventListener('click', () => { done = true; m.close(); resolve(true); });
    m.el.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    setTimeout(() => m.el.querySelector('[data-confirm]').focus(), 40);
  });
}

/* ---------- Drawer ---------- */
export function openDrawer({ title = '', body = '', footer = '', width = '440px', onClose } = {}) {
  const bd = document.createElement('div'); bd.className = 'drawer-backdrop';
  const dr = document.createElement('aside');
  dr.className = 'drawer'; dr.style.width = width; dr.setAttribute('role', 'dialog'); dr.setAttribute('aria-label', stripHtml(title));
  dr.innerHTML = `<div class="drawer-header"><div class="modal-title">${title}</div><button class="btn-icon" data-close aria-label="Close">${icon('x', 16)}</button></div>
    <div class="drawer-body">${body}</div>${footer ? `<div class="drawer-footer">${footer}</div>` : ''}`;
  document.body.append(bd, dr);
  requestAnimationFrame(() => dr.classList.add('open'));
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    const i = overlayStack.indexOf(close); if (i >= 0) overlayStack.splice(i, 1);
    dr.classList.remove('open'); bd.remove(); setTimeout(() => dr.remove(), 260); onClose?.();
  };
  overlayStack.push(close);
  bd.addEventListener('click', close);
  dr.querySelector('[data-close]').addEventListener('click', close);
  setTimeout(() => dr.querySelector('[data-close]').focus(), 50);
  return { el: dr, body: dr.querySelector('.drawer-body'), close };
}

/* ---------- Dropdown menu ---------- */
let openMenuClose = null;
export function menu(anchor, items, { align = 'right' } = {}) {
  openMenuClose?.();
  const m = document.createElement('div');
  m.className = 'menu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => it === 'sep' ? '<div class="menu-sep"></div>'
    : it.header ? `<div class="menu-label">${esc(it.header)}</div>`
    : `<button class="menu-item ${it.danger ? 'danger' : ''}" role="menuitem" data-i="${i}" ${it.disabled ? 'disabled style="opacity:.45"' : ''}>${it.icon ? icon(it.icon, 15) : ''}<span>${it.label}</span>${it.hint ? `<span class="hint">${esc(it.hint)}</span>` : ''}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  let left = align === 'right' ? r.right - mw : r.left;
  left = Math.max(8, Math.min(left, innerWidth - mw - 8));
  let top = r.bottom + 4; if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 4);
  m.style.left = left + 'px'; m.style.top = top + 'px';
  const close = () => { m.remove(); document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', close); openMenuClose = null; };
  const outside = e => { if (!m.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
  window.addEventListener('resize', close);
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return;
    close(); items[Number(b.dataset.i)].onClick?.();
  });
  m.addEventListener('keydown', e => {
    const btns = [...m.querySelectorAll('.menu-item:not([disabled])')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
    if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus(); }
  });
  m.querySelector('.menu-item')?.focus();
  openMenuClose = close;
  return { close };
}

/* ============================================================
   SEARCHABLE SELECT — progressively enhances <select>.
   Applies to selects with data-searchable or > 7 options.
   The native select stays the source of truth (value + change).
   ============================================================ */
export function enhanceSelects(root = document) {
  if (!root) return;
  root.querySelectorAll('select.select').forEach(sel => {
    if (sel.dataset.enhanced || sel.closest('.combo')) return;
    if (!(sel.hasAttribute('data-searchable') || sel.options.length > 7)) return;
    if (sel.hasAttribute('data-native')) return;
    combobox(sel);
  });
}

export function combobox(sel) {
  sel.dataset.enhanced = '1';
  const wrap = document.createElement('div');
  wrap.className = 'combo';
  if (sel.style.width) wrap.style.width = sel.style.width;
  if (sel.style.maxWidth) wrap.style.maxWidth = sel.style.maxWidth;
  const inToolbar = !!sel.closest('.table-toolbar');
  if (inToolbar) { wrap.style.width = 'auto'; wrap.style.minWidth = '150px'; }
  sel.parentNode.insertBefore(wrap, sel);
  wrap.appendChild(sel);
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'combo-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'));
  wrap.appendChild(btn);
  const label = () => {
    const o = sel.options[sel.selectedIndex];
    btn.textContent = o ? o.textContent.trim() : '';
    btn.classList.toggle('placeholder', !sel.value);
  };
  label();
  sel.addEventListener('change', label);
  sel.addEventListener('sync', label);

  btn.addEventListener('click', () => {
    const pop = document.createElement('div');
    pop.className = 'combo-pop';
    pop.innerHTML = `<input class="input" placeholder="Type to search…" aria-label="Search options"><div class="combo-list" role="listbox"></div>`;
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect();
    pop.style.width = Math.max(r.width, 220) + 'px';
    pop.style.left = Math.min(r.left, innerWidth - Math.max(r.width, 220) - 8) + 'px';
    const below = innerHeight - r.bottom;
    if (below < 300 && r.top > below) pop.style.bottom = (innerHeight - r.top + 4) + 'px'; else pop.style.top = (r.bottom + 4) + 'px';
    const input = pop.querySelector('input'), list = pop.querySelector('.combo-list');
    let active = 0, shown = [];
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      shown = [...sel.options].filter(o => !q || o.textContent.toLowerCase().includes(q));
      if (active >= shown.length) active = Math.max(0, shown.length - 1);
      list.innerHTML = shown.length ? shown.map((o, i) => `<div class="combo-opt ${i === active ? 'active' : ''} ${o.value === sel.value ? 'selected' : ''}" role="option" data-v="${esc(o.value)}" aria-selected="${o.value === sel.value}">${esc(o.textContent.trim())}${o.value === sel.value ? icon('check', 14) : ''}</div>`).join('') : '<div class="combo-empty">No matches</div>';
      list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    };
    const pick = v => { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); close(); btn.focus(); };
    const close = () => { pop.remove(); document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', close); document.querySelector('.content')?.removeEventListener('scroll', close); };
    const outside = e => { if (!pop.contains(e.target) && e.target !== btn) close(); };
    setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
    window.addEventListener('resize', close);
    document.querySelector('.content')?.addEventListener('scroll', close, { once: true });
    input.addEventListener('input', () => { active = 0; draw(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, shown.length - 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) pick(shown[active].value); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); }
      else if (e.key === 'Tab') close();
    });
    list.addEventListener('mousedown', e => { const o = e.target.closest('[data-v]'); if (o) { e.preventDefault(); pick(o.dataset.v); } });
    active = Math.max(0, [...sel.options].findIndex(o => o.value === sel.value));
    draw();
    input.focus();
  });
  return wrap;
}

/* ============================================================
   FORM MODAL — validated form in a modal.
   fields: [{ name, label, type, required, options, value, placeholder,
              hint, min, max, step, span, validate(v, data), searchable }]
   type: text|email|tel|number|date|time|datetime-local|select|textarea|checkbox|section|url
   onSubmit(data) — return false to keep the modal open; throw to show error.
   ============================================================ */
let _formSeq = 0;
export function formModal({ title, fields, submitLabel = 'Save', onSubmit, size, columns, intro = '', secondary }) {
  const id = `fm-${++_formSeq}`;
  const real = fields.filter(f => f.type !== 'section');
  const cols = columns || (real.length > 5 ? 2 : 1);
  const body = `
    ${intro ? `<div class="notice">${icon('info', 16)}<div>${intro}</div></div>` : ''}
    <form id="${id}" novalidate class="${cols === 2 ? 'form-grid' : ''}">
      ${fields.map(f => f.type === 'section'
        ? `<div class="form-section">${esc(f.label)}</div>`
        : `<div class="field ${f.span === 2 || (f.type === 'textarea' || f.type === 'multiselect') && cols === 2 ? 'span-2' : ''}" data-field="${f.name}">
            ${f.type === 'checkbox' ? '' : `<label for="${id}-${f.name}">${esc(f.label)}${f.required ? '<span class="req" aria-hidden="true">*</span>' : ''}</label>`}
            ${renderFormField(f, `${id}-${f.name}`)}
            ${f.hint ? `<span class="hint">${f.hint}</span>` : ''}
            <span class="error-msg" role="alert"></span>
          </div>`).join('')}
    </form>`;
  const m = openModal({
    title, body, size: size || (cols === 2 ? '680px' : '520px'),
    footer: `${secondary ? `<button class="btn btn-danger-ghost left" data-secondary>${secondary.label}</button>` : ''}<button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" data-submit>${submitLabel}</button>`,
  });
  const form = m.el.querySelector('form');
  m.el.querySelector('[data-cancel]').addEventListener('click', m.close);
  if (secondary) m.el.querySelector('[data-secondary]').addEventListener('click', async () => { const r = await secondary.onClick(); if (r !== false) m.close(); });

  const read = () => {
    const data = {};
    real.forEach(f => {
      if (f.type === 'multiselect') { data[f.name] = [...form.querySelectorAll(`[data-multi="${f.name}"] .multi-list input:checked`)].map(i => i.value); return; }
      const el = form.querySelector(`[name="${f.name}"]`);
      data[f.name] = f.type === 'checkbox' ? el.checked : (el.value || '').trim();
    });
    return data;
  };
  const validate = () => {
    const data = read(); let firstBad = null;
    real.forEach(f => {
      const wrap = form.querySelector(`[data-field="${f.name}"]`);
      const v = data[f.name];
      let msg = '';
      if (f.required && (v === '' || v === false || (Array.isArray(v) && !v.length))) msg = f.type === 'multiselect' ? `Choose at least one option for ${f.label.toLowerCase()}` : `${f.label} is required`;
      else if (v !== '' && f.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) msg = 'Enter a valid email address, like name@company.com';
      else if (v !== '' && f.type === 'tel' && (v.replace(/\D/g, '').length < 7 || /[^\d+\-\s()]/.test(v))) msg = 'Enter a valid phone number (digits, spaces, + and - only)';
      else if (v !== '' && f.type === 'number') {
        const n = Number(v);
        if (isNaN(n)) msg = 'Enter a number';
        else if (f.min != null && n < f.min) msg = `Must be at least ${f.min}`;
        else if (f.max != null && n > f.max) msg = `Must be at most ${f.max}`;
      }
      if (!msg && f.validate) msg = f.validate(v, data) || '';
      wrap.classList.toggle('has-error', !!msg);
      wrap.querySelector('.error-msg').textContent = msg;
      if (msg && !firstBad) firstBad = wrap;
    });
    if (firstBad) { (firstBad.querySelector('.combo-btn') || firstBad.querySelector('input,select,textarea'))?.focus(); return null; }
    return data;
  };
  const submit = async () => {
    const data = validate(); if (!data) return;
    try { const r = await onSubmit(data); if (r !== false) m.close(); }
    catch (err) { toast('Could not save', err.message, 'error'); }
  };
  m.el.querySelector('[data-submit]').addEventListener('click', submit);
  form.addEventListener('submit', e => { e.preventDefault(); submit(); });
  form.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); submit(); } });
  form.addEventListener('input', e => {
    const w = e.target.closest('.field.has-error'); if (w) { w.classList.remove('has-error'); }
    if (e.target.matches('[data-multi-q]')) { const q = e.target.value.toLowerCase(); e.target.closest('.multi').querySelectorAll('.multi-opt').forEach(o => o.style.display = o.textContent.toLowerCase().includes(q) ? '' : 'none'); }
  });
  form.addEventListener('click', e => {
    const m = e.target.closest('.multi'); if (!m) return;
    if (e.target.matches('[data-multi-all],[data-multi-none]')) { const on = e.target.matches('[data-multi-all]'); m.querySelectorAll('.multi-opt').forEach(o => { if (o.style.display !== 'none') o.querySelector('input').checked = on; }); }
    m.querySelector('[data-multi-count]').textContent = `${m.querySelectorAll('.multi-list input:checked').length} selected`;
  });
  form.addEventListener('change', e => { const w = e.target.closest('.field.has-error'); if (w) { w.classList.remove('has-error'); } });
  return { el: m.el, close: m.close, form };
}

function renderFormField(f, id) {
  const v = f.value == null ? '' : f.value;
  const common = `id="${id}" name="${f.name}" ${f.required ? 'aria-required="true"' : ''} ${f.readonly ? 'readonly' : ''}`;
  if (f.type === 'select') {
    const opts = (f.options || []).map(o => typeof o === 'object' ? o : { value: o, label: o });
    return `<select class="select" ${common} ${f.searchable ? 'data-searchable' : ''}>
      <option value="">${esc(f.placeholder || 'Select…')}</option>
      ${opts.map(o => `<option value="${esc(o.value)}" ${String(v) === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
    </select>`;
  }
  if (f.type === 'textarea') return `<textarea class="textarea" ${common} placeholder="${esc(f.placeholder || '')}" rows="${f.rows || 3}">${esc(v)}</textarea>`;
  if (f.type === 'checkbox') return `<label class="checkbox"><input type="checkbox" ${common} ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
  if (f.type === 'multiselect') {
    const opts = (f.options || []).map(o => typeof o === 'object' ? o : { value: o, label: o });
    const sel = new Set(Array.isArray(v) ? v.map(String) : []);
    return `<div class="multi" data-multi="${f.name}" id="${id}">
      <div class="flex gap-2 mb-2"><input class="input input-sm" placeholder="Filter…" data-multi-q aria-label="Filter ${esc(f.label)}"><button type="button" class="btn btn-ghost btn-sm" data-multi-all>All</button><button type="button" class="btn btn-ghost btn-sm" data-multi-none>None</button></div>
      <div class="multi-list">${opts.map(o => `<label class="checkbox multi-opt"><input type="checkbox" value="${esc(o.value)}" ${sel.has(String(o.value)) ? 'checked' : ''}> ${esc(o.label)}</label>`).join('')}</div>
      <div class="hint" data-multi-count>${sel.size} selected</div></div>`;
  }
  return `<input class="input" type="${f.type || 'text'}" ${common} value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : f.type === 'number' ? 'step="any"' : ''} ${f.type === 'email' ? 'autocomplete="email"' : ''}>`;
}

/* ---------- Tabs ---------- */
export function initTabs(scope = document, onChange) {
  scope.querySelectorAll('.tabs').forEach(tabsEl => {
    if (tabsEl.dataset.bound) return; tabsEl.dataset.bound = '1';
    tabsEl.setAttribute('role', 'tablist');
    tabsEl.querySelectorAll('.tab').forEach(tab => {
      tab.setAttribute('role', 'tab');
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        tabsEl.querySelectorAll('.tab').forEach(t => { t.classList.toggle('active', t === tab); t.setAttribute('aria-selected', t === tab); });
        const container = tabsEl.parentElement;
        container.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.dataset.panel === target));
        onChange?.(target);
      });
    });
  });
}

/* ---------- Stepper ---------- */
export function stepper(steps, activeIndex) {
  return `<div class="stepper">
    ${steps.map((s, i) => `
      <div class="step ${i < activeIndex ? 'done' : i === activeIndex ? 'active' : ''}">
        <span class="step-dot">${i < activeIndex ? icon('check', 12) : i + 1}</span>
        <span>${s}</span>
      </div>
      ${i < steps.length - 1 ? `<span class="step-sep">${icon('chevron-right', 14)}</span>` : ''}
    `).join('')}
  </div>`;
}

/* ---------- Notification drawer content (v1 export kept) ---------- */
export async function renderNotificationDrawer(notifications) {
  const levels = { critical: 'alert-circle', warning: 'alert-triangle', attention: 'clock', info: 'info', success: 'check-circle' };
  return notifications.map(n => `
    <div class="list-row"><span class="icon-tile ${n.level}">${icon(levels[n.level] || 'info', 16)}</span>
      <div class="grow"><div class="title">${esc(n.title)}</div><div class="sub">${esc(n.msg)}</div></div></div>`).join('');
}

/* ---------- Horizontal bar list (ranked magnitudes) ---------- */
export function hbarList(items, { format = v => fmtNumber(v), color } = {}) {
  const max = Math.max(1, ...items.map(i => i.value));
  return `<div class="hbar-list">${items.map(i => `
    <div class="hbar" title="${esc(i.label)}: ${esc(format(i.value))}">
      <span class="truncate">${esc(i.label)}</span>
      <div class="hbar-track"><div class="hbar-fill" style="width:${(i.value / max) * 100}%;${color || i.color ? `background:${i.color || color}` : ''}"></div></div>
      <span class="val">${format(i.value)}</span>
    </div>`).join('')}</div>`;
}

export { initials };
