/* ============================================================
   Chart wrappers — Chart.js (vendored in /vendor, no CDN needed)
   - Colors are read from CSS tokens at render time, so charts follow
     the light/dark theme.
   - Every chart registers itself; router calls destroyAllCharts()
     before each page render to avoid leaks.
   - Hover: index-mode crosshair tooltips on line charts, per-bar on bars.
   ============================================================ */
import { fmtCurrencyINR, fmtNumber } from './format.js';

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
export const SERIES = () => [cssVar('--chart-1'), cssVar('--chart-2'), cssVar('--chart-3'), cssVar('--chart-4')];

const registry = new Map();
export function destroyAllCharts() { registry.forEach(c => { try { c.destroy(); } catch {} }); registry.clear(); }

function fmtFor(kind) {
  if (kind === 'inr') return v => fmtCurrencyINR(v);
  if (kind === 'pct') return v => `${fmtNumber(v, v % 1 ? 1 : 0)}%`;
  if (typeof kind === 'function') return kind;
  return v => fmtNumber(v, Math.abs(v) < 10 && v % 1 ? 1 : 0);
}

function baseOpts({ format = 'num', legend = false, stacked = false, horizontal = false, yMax, yMin } = {}) {
  const muted = cssVar('--text-muted'), grid = cssVar('--chart-grid') || cssVar('--border');
  const f = fmtFor(format);
  const valueAxis = { beginAtZero: yMin == null, min: yMin, max: yMax, stacked, grid: { color: grid, drawTicks: false }, border: { display: false }, ticks: { color: muted, font: { family: cssVar('--font-ui'), size: 11 }, padding: 8, callback: v => f(v), maxTicksLimit: 6 } };
  const catAxis = { stacked, grid: { display: false }, border: { color: cssVar('--border') }, ticks: { color: muted, font: { family: cssVar('--font-ui'), size: 11 }, maxRotation: 0, autoSkip: true, autoSkipPadding: 12 } };
  return {
    responsive: true, maintainAspectRatio: false, animation: { duration: 350 },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: legend, position: 'top', align: 'start', labels: { color: muted, font: { family: cssVar('--font-ui'), size: 12 }, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'rectRounded', padding: 14 } },
      tooltip: {
        backgroundColor: cssVar('--surface'), titleColor: cssVar('--text'), bodyColor: cssVar('--text'),
        borderColor: cssVar('--border-strong'), borderWidth: 1, padding: 10, cornerRadius: 8, boxPadding: 4, usePointStyle: true,
        titleFont: { family: cssVar('--font-ui'), weight: '600' }, bodyFont: { family: cssVar('--font-ui') },
        callbacks: { label: c => ` ${c.dataset.label ? c.dataset.label + ': ' : ''}${c.raw == null ? '—' : f(c.raw)}` },
      },
    },
    scales: horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
  };
}

function mount(canvasId, config) {
  const el = document.getElementById(canvasId);
  if (!el || !window.Chart) return null;
  if (registry.has(canvasId)) registry.get(canvasId).destroy();
  const chart = new Chart(el, config);
  registry.set(canvasId, chart);
  return chart;
}

/* Line / area. datasets: [{label, data, color?, fill?, dashed?}] */
export function lineChart(canvasId, { labels, datasets, format = 'num', legend, yMin }) {
  const pal = SERIES();
  return mount(canvasId, {
    type: 'line',
    data: {
      labels,
      datasets: datasets.map((d, i) => {
        const c = d.color || pal[i % pal.length];
        return {
          label: d.label, data: d.data, borderColor: c,
          backgroundColor: d.fill ? hexA(c, 0.12) : c,
          borderWidth: 2, tension: 0.3, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: cssVar('--surface'),
          pointBackgroundColor: c, fill: !!d.fill, spanGaps: true, borderDash: d.dashed ? [5, 4] : [],
        };
      }),
    },
    options: baseOpts({ format, legend: legend ?? datasets.length > 1, yMin }),
  });
}

/* Vertical or horizontal bars. datasets: [{label, data, color?}] */
export function barChart(canvasId, { labels, datasets, horizontal = false, stacked = false, format = 'num', legend, colors }) {
  const pal = SERIES();
  return mount(canvasId, {
    type: 'bar',
    data: {
      labels,
      datasets: datasets.map((d, i) => ({
        label: d.label, data: d.data,
        backgroundColor: d.colors || colors || d.color || pal[i % pal.length],
        borderRadius: stacked ? 2 : 4, borderSkipped: stacked ? false : 'start',
        borderColor: cssVar('--surface'), borderWidth: stacked ? { top: 0, bottom: 0, left: 0, right: 0 } : 0,
        maxBarThickness: d.thickness || 28, categoryPercentage: 0.7, barPercentage: 0.9,
      })),
    },
    options: { ...baseOpts({ format, legend: legend ?? datasets.length > 1, stacked, horizontal }), indexAxis: horizontal ? 'y' : 'x', interaction: { mode: horizontal ? 'nearest' : 'index', axis: horizontal ? 'y' : 'x', intersect: false } },
  });
}

/* Doughnut — keep to ≤ 4 slices; fold the rest into "Other" before calling. */
export function doughnutChart(canvasId, { labels, data, colors, format = 'num' }) {
  const f = fmtFor(format);
  const pal = colors || [...SERIES(), cssVar('--chart-muted')];
  return mount(canvasId, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: pal, borderColor: cssVar('--surface'), borderWidth: 2, hoverOffset: 4 }] },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '68%',
      plugins: {
        legend: { position: 'bottom', labels: { color: cssVar('--text-muted'), font: { family: cssVar('--font-ui'), size: 12 }, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'rectRounded', padding: 12 } },
        tooltip: { ...baseOpts().plugins.tooltip, callbacks: { label: c => ` ${c.label}: ${f(c.raw)}` } },
      },
    },
  });
}

/* Waterfall (cash flow) — kept from v1, now themed */
export function waterfallChart(canvasId, { labels, values }) {
  let cum = 0;
  const base = [], up = [], down = [];
  values.forEach((v, i) => {
    const isTotal = i === 0 || i === values.length - 1;
    if (isTotal) { base.push(0); up.push(v); down.push(0); cum = v; }
    else { if (v >= 0) { base.push(cum); up.push(v); down.push(0); } else { base.push(cum + v); up.push(0); down.push(-v); } cum += v; }
  });
  const o = baseOpts({ format: 'inr', stacked: true });
  o.plugins.tooltip.filter = c => c.dataset.label !== 'base' && c.raw > 0;
  return mount(canvasId, {
    type: 'bar',
    data: { labels, datasets: [
      { label: 'base', data: base, backgroundColor: 'transparent', stack: 'w' },
      { label: 'Inflow', data: up, backgroundColor: cssVar('--chart-1'), stack: 'w', borderRadius: 3, maxBarThickness: 36 },
      { label: 'Outflow', data: down, backgroundColor: cssVar('--critical'), stack: 'w', borderRadius: 3, maxBarThickness: 36 },
    ] },
    options: o,
  });
}

/* Stacked horizontal (capacity) — kept from v1 */
export function stackedBar(canvasId, { labels, datasets }) {
  const o = baseOpts({ format: 'pct', legend: true, stacked: true, horizontal: true, yMax: 100 });
  o.scales.x.max = 100;
  return mount(canvasId, {
    type: 'bar',
    data: { labels, datasets: datasets.map((d, i) => ({ label: d.label, data: d.data, backgroundColor: d.color || SERIES()[i], borderRadius: 2, maxBarThickness: 22, borderColor: cssVar('--surface'), borderWidth: { right: 2 } })) },
    options: { ...o, indexAxis: 'y' },
  });
}

/* Horizontal single-series bars — kept from v1 */
export function hBarChart(canvasId, { labels, data, colors, format = 'num' }) {
  return barChart(canvasId, { labels, datasets: [{ label: '', data, colors }], horizontal: true, format, legend: false });
}

/* Tiny sparkline (no axes) */
export function sparkline(canvasId, data, color) {
  const c = color || cssVar('--chart-1');
  return mount(canvasId, {
    type: 'line',
    data: { labels: data.map((_, i) => i), datasets: [{ data, borderColor: c, borderWidth: 1.6, pointRadius: 0, tension: 0.35, fill: true, backgroundColor: hexA(c, 0.1) }] },
    options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } },
  });
}

export function hexA(hex, a) {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/* Legend HTML (used when a chart's own legend is hidden, or to pair series identity with text) */
export function legendHtml(items) {
  return `<div class="legend">${items.map(i => `<span><i class="${i.style || ''}" style="background:${i.color};border-color:${i.color}"></i>${i.label}</span>`).join('')}</div>`;
}
