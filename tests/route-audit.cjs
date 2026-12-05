// Visits every route, reports blank pages, console errors and horizontal overflow.
// Usage: node tests/route-audit.cjs http://localhost:8000 test-results/routes [routes.json] [--shots] [--width=390]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const base = process.argv[2];
const outDir = process.argv[3];
const routesFile = process.argv[4] && !process.argv[4].startsWith('--') ? process.argv[4] : null;
const shots = process.argv.includes('--shots');
const wArg = process.argv.find(a => a.startsWith('--width='));
const width = wArg ? Number(wArg.split('=')[1]) : 1440;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  let cur = 'boot';
  page.on('console', m => { if (m.type() === 'error') errors.push(`[${cur}] console: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`[${cur}] pageerror: ${e.message}`));
  page.on('requestfailed', r => { const u = r.url(); if (!u.includes('fonts.g')) errors.push(`[${cur}] reqfail: ${u}`); });

  await page.goto(base + '/index.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(600);
  // log in via the form
  if (await page.$('#loginForm')) {
    await page.fill('#email', 'ceo@acme.com');
    await page.fill('#password', 'demo');
    await page.click('#loginForm button[type=submit]');
    await page.waitForTimeout(1200);
  }
  let routes;
  if (routesFile) routes = JSON.parse(fs.readFileSync(routesFile, 'utf8'));
  else routes = await page.evaluate(() => [...document.querySelectorAll('.nav-item[data-path], a[data-path]')].map(a => a.dataset.path));
  routes = [...new Set(routes)];
  const report = [];
  for (const r of routes) {
    cur = r;
    await page.evaluate(p => { location.hash = '#/' + p; }, r);
    await page.waitForTimeout(450);
    const info = await page.evaluate(() => {
      const c = document.getElementById('content-area') || document.querySelector('main');
      const text = (c?.innerText || '').trim();
      const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      const wide = [];
      if (c) c.querySelectorAll('*').forEach(el => {
        const b = el.getBoundingClientRect();
        if (b.right > window.innerWidth + 2 && b.width > 0 && !el.closest('.table-wrap,.kanban,.scroll-x,[data-scroll-x]')) wide.push(el.className || el.tagName);
      });
      return { len: text.length, head: text.slice(0, 80).replace(/\n/g, ' | '), notFound: /Page not found|Error loading page/.test(text), overflowX, wide: wide.slice(0, 3) };
    });
    report.push({ route: r, ...info });
    if (shots) await page.screenshot({ path: path.join(outDir, r.replace(/\//g, '_') + '.png'), fullPage: false });
  }
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ routes: report, errors }, null, 2));
  const bad = report.filter(x => x.len < 40 || x.notFound);
  console.log(`routes=${report.length} blank/notfound=${bad.length} overflow=${report.filter(x => x.overflowX).length} errors=${errors.length}`);
  bad.forEach(b => console.log('  BAD', b.route, b.head));
  report.filter(x => x.overflowX).forEach(b => console.log('  OVERFLOW', b.route, b.wide.join(',')));
  [...new Set(errors)].slice(0, 40).forEach(e => console.log('  ERR', e.slice(0, 220)));
  await browser.close();
})();
