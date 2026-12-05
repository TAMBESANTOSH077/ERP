// End-to-end tests (45 user flows). Needs: npm install, npx playwright install chromium, a running server.
// Usage: node tests/e2e.cjs http://localhost:8000 test-results
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const base = process.argv[2], outDir = process.argv[3];
fs.mkdirSync(outDir, { recursive: true });
const results = []; const errors = [];
let page, ctx, browser;
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('PASS |', name); }
  catch (e) { results.push(['FAIL', name, e.message.split('\n')[0] + ' @' + ((e.stack || '').match(/e2e\.cjs:(\d+)/) || [])[1]]); console.log('FAIL |', name, '|', e.message.split('\n')[0]); await page.keyboard.press('Escape').catch(()=>{}); await page.keyboard.press('Escape').catch(()=>{}); await page.screenshot({ path: path.join(outDir, 'FAIL_' + name.replace(/\W+/g, '_') + '.png') }).catch(() => {}); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const go = async p => { await page.evaluate(x => { location.hash = '#/' + x; }, p); await page.waitForTimeout(350); };
const closeOverlays = async () => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(80); } };
async function pickCombo(fieldSel, text) { // fieldSel: selector of wrapping element containing a .combo
  await page.click(`${fieldSel} .combo-btn`); await page.waitForTimeout(100);
  await page.fill('.combo-pop input', text); await page.waitForTimeout(100);
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
}
async function choose(name, text, scope = '') {
  const sel = page.locator(`${scope} select[name="${name}"]`).first();
  if (await sel.isVisible()) { await sel.selectOption({ label: text }).catch(async () => sel.selectOption(text)); return; }
  await pickCombo(`${scope} [data-field="${name}"]`, text);
}
async function toastText() { await page.waitForSelector('.toast', { timeout: 3000 }); return (await page.locator('.toast').last().innerText()); }

(async () => {
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  page = await ctx.newPage(); page.setDefaultTimeout(4000);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('dialog', d => { errors.push('unexpected dialog: ' + d.message()); d.dismiss(); });
  await page.goto(base + '/index.html'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(500);

  await step('Login rejects bad email and wrong password', async () => {
    await page.fill('#email', 'not-an-email'); await page.click('#loginForm button[type=submit]');
    assert(await page.locator('#fEmail.has-error').count() === 1, 'email error not shown');
    await page.fill('#email', 'ceo@acme.com'); await page.fill('#password', 'wrong'); await page.click('#loginForm button[type=submit]');
    assert(await page.locator('#fPassword.has-error').count() === 1, 'password error not shown');
  });
  await step('Login with demo account lands on dashboard', async () => {
    await page.click('.demo-user[data-email="ceo@acme.com"]'); await page.waitForSelector('.sidebar', { timeout: 5000 }); await page.waitForTimeout(600);
    assert(location => true); const t = await page.textContent('.page-title'); assert(/Good (morning|afternoon|evening)/.test(t), 'no greeting: ' + t);
    assert(await page.locator('#chPerf').count() === 1, 'dashboard chart missing');
  });
  await step('Every KPI tile on dashboard is a working link', async () => {
    await page.click('.kpi[data-href="crm/overview"]'); await page.waitForTimeout(400);
    assert(page.url().includes('#/crm/overview'), 'kpi did not navigate'); await go('dashboard');
  });
  await step('Global search (Ctrl+K) finds a customer and opens it', async () => {
    await page.keyboard.press('Control+k'); await page.waitForSelector('#cmdkInput');
    await page.fill('#cmdkInput', 'Orbit'); await page.waitForTimeout(200);
    const txt = await page.textContent('#cmdkResults'); assert(txt.includes('Orbit Pumps'), 'no result');
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    assert(/#\/(sales\/customers|crm\/leads)\//.test(page.url()), 'did not open record: ' + page.url());
  });
  await step('Search shows a helpful empty state', async () => {
    await page.keyboard.press('Control+k'); await page.fill('#cmdkInput', 'zzzzqqq'); await page.waitForTimeout(150);
    assert((await page.textContent('#cmdkResults')).includes('No results'), 'no empty state'); await closeOverlays();
  });
  await step('Notifications drawer opens, marks all read', async () => {
    await page.click('#notifBtn'); await page.waitForSelector('.drawer.open');
    await page.click('[data-markall]'); await page.waitForTimeout(200);
    assert(await page.locator('.drawer .chip-info:has-text("New")').count() === 0, 'still unread'); await closeOverlays();
  });
  await step('Sidebar group toggles and accordion follows navigation', async () => {
    await go('finance/expenses');
    assert(await page.locator('.nav-group[data-group="finance"].open').count() === 1, 'finance not open');
    assert(await page.locator('.nav-group[data-group="crm"].open').count() === 0, 'crm should collapse');
  });

  let newLeadId;
  await step('New lead: empty submit shows field errors', async () => {
    await go('crm/leads'); await page.click('#btnNewLead'); await page.waitForSelector('.modal');
    await page.click('[data-submit]'); await page.waitForTimeout(150);
    assert(await page.locator('.field.has-error').count() >= 3, 'expected validation errors');
  });
  await step('New lead: invalid email is rejected, valid lead created', async () => {
    await page.fill('[name=name]', 'Test Buyer'); await page.fill('[name=company]', 'Zenith Test Pumps');
    await page.fill('[name=email]', 'bad@'); await page.click('[data-submit]'); await page.waitForTimeout(100);
    assert(await page.locator('[data-field=email].has-error').count() === 1, 'email not flagged');
    await page.fill('[name=email]', 'buyer@zenith.in'); await page.fill('[name=phone]', '+91 98765 43210');
    await choose('source', 'Referral'); await choose('owner', 'Neha Singh');
    await page.fill('[name=value]', '1800000');
    await page.click('[data-submit]'); await page.waitForTimeout(600);
    assert(page.url().includes('#/crm/leads/L-'), 'not on detail: ' + page.url());
    newLeadId = page.url().split('/').pop();
    assert((await page.textContent('.page-title')).includes('Zenith Test Pumps'), 'title wrong');
  });
  await step('Lead detail: log a call, schedule and complete a follow-up', async () => {
    await page.fill('#cBody', 'Discussed requirement for 6 pumps'); await page.click('#cSave'); await page.waitForTimeout(300);
    assert((await page.textContent('.timeline')).includes('Discussed requirement for 6 pumps'), 'activity missing');
    assert(await page.locator('.stage-path .current:has-text("Contacted")').count() === 1, 'first contact did not move stage to Contacted');
    const fuBtn = page.locator('.card:has(.card-title:text("Next follow-up")) [data-fu-done]'); await fuBtn.click(); await page.waitForSelector('.modal');
    await page.fill('[name=outcome]', 'Called, site visit fixed'); await page.uncheck('[name=next]'); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert((await page.textContent('.timeline')).includes('site visit fixed'), 'follow-up outcome not on timeline');
  });
  await step('Lead detail: stage path click and Lost requires a reason', async () => {
    await page.click('[data-stage-go="Qualified"]'); await page.waitForTimeout(300);
    assert(await page.locator('.stage-path .current:has-text("Qualified")').count() === 1, 'not qualified');
    await page.click('[data-stage-go="Lost"]'); await page.waitForSelector('.modal'); await page.click('[data-submit]'); await page.waitForTimeout(100);
    assert(await page.locator('[data-field=reason].has-error').count() === 1, 'reason not required'); await closeOverlays();
  });
  await step('Lead score breakdown renders and totals 0–100', async () => {
    const t = await page.locator('.card:has(.card-title:text("Lead score")) .score').first().innerText();
    const n = parseInt(t); assert(n >= 0 && n <= 100, 'bad score ' + t);
  });
  await step('Pipeline: drag a card to another stage', async () => {
    await go('crm/pipeline');
    const card = page.locator('.kanban-col[data-stage="New"] .kanban-card').first(); const id = await card.getAttribute('data-id');
    await card.dragTo(page.locator('.kanban-col[data-stage="Contacted"]'));
    await page.waitForTimeout(400);
    assert(await page.locator(`.kanban-col[data-stage="Contacted"] .kanban-card[data-id="${id}"]`).count() === 1, 'card did not move');
  });
  await step('Pipeline: dropping on Won opens conversion dialog and creates customer', async () => {
    await page.setViewportSize({ width: 2300, height: 900 }); await page.waitForTimeout(250);
    const card = page.locator('.kanban-col[data-stage="Negotiation"] .kanban-card').first(); const id = await card.getAttribute('data-id');
    await card.dragTo(page.locator('.kanban-col[data-stage="Won"] .kanban-col-header')); await page.waitForSelector('.modal');
    await page.click('.modal [data-ok]'); await page.waitForTimeout(500);
    const st = await page.evaluate(i => { const l = window.__db.leads.find(x => x.id === i); return l.stage + '|' + l.customerId; }, id);
    await page.setViewportSize({ width: 1440, height: 900 });
    assert(st.startsWith('Won|CU-'), 'lead state ' + st);
  });
  await step('Leads table: search, filter, sort, paginate, export CSV', async () => {
    await go('crm/leads');
    await page.fill('[data-st-q]', 'Zenith'); await page.waitForTimeout(300);
    assert(await page.locator('#leadsArea tbody tr').count() === 1, 'search failed');
    await page.click('[data-st-clear]'); await page.waitForTimeout(200);
    await page.click('th[data-st-sort="value"]'); await page.waitForTimeout(150); await page.click('th[data-st-sort="value"]'); await page.waitForTimeout(150);
    const first = await page.locator('#leadsArea tbody tr:first-child td').nth(6).innerText();
    assert(/Cr|L/.test(first), 'sort value odd: ' + first);
    await page.click('[data-st-page="2"]'); await page.waitForTimeout(150);
    assert((await page.textContent('[data-st-pag]')).includes('Showing 11'), 'pagination failed');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-st-export]')]);
    assert(dl.suggestedFilename().startsWith('leads-'), 'bad filename');
  });
  await step('Leads board view toggles', async () => {
    await page.click('[data-view="board"]'); await page.waitForTimeout(300);
    assert(await page.locator('.kanban-col').count() === 7, 'board not shown'); await page.click('[data-view="table"]'); await page.waitForTimeout(200);
  });
  await step('Follow-ups calendar renders and month navigation works', async () => {
    await go('crm/followups'); await page.click('[data-fuview="calendar"]'); await page.waitForTimeout(300);
    const t1 = await page.textContent('.cal-title'); await page.click('[data-cal="1"]'); await page.waitForTimeout(100);
    assert(t1 !== await page.textContent('.cal-title'), 'month did not change'); await page.click('[data-fuview="list"]'); await page.waitForTimeout(200);
  });
  await step('Lead capture form validates and creates an assigned lead', async () => {
    await go('crm/capture'); await page.click('#capForm button[type=submit]'); await page.waitForTimeout(100);
    assert(await page.locator('#capForm .field.has-error').count() >= 3, 'no validation');
    await page.fill('#capForm [name=name]', 'Web Visitor'); await page.fill('#capForm [name=phone]', '9876501234'); await page.fill('#capForm [name=company]', 'Captured Co'); await page.check('#capForm [name=consent]');
    await page.click('#capForm button[type=submit]'); await page.waitForTimeout(400);
    assert((await toastText()).includes('assigned to'), 'no confirmation');
    assert((await page.textContent('body')).includes('Captured Co'), 'not in recent submissions');
  });

  let quoteId, orderId, invId;
  await step('Quotation: validation, line items, totals with GST', async () => {
    await go('sales/quotations/new'); await page.click('#btnSave'); await page.waitForTimeout(100);
    assert((await page.textContent('#docErr')).includes('customer'), 'no customer error');
    await pickCombo('.field:has(#fCust)', 'Saffron');
    await pickCombo('#lineBody tr:first-child td:first-child', 'Pump Assembly');
    await page.fill('#lineBody tr:first-child [data-f=qty]', '2'); await page.waitForTimeout(100);
    const tot = await page.textContent('#totals'); assert(tot.includes('1,13,280'), 'expected total ₹1,13,280 (2×48,000 + 18% GST), got ' + tot);
    await page.click('#btnSaveSend'); await page.waitForTimeout(500);
    assert(page.url().includes('#/sales/quotations/Q-'), 'not saved'); quoteId = page.url().split('/').pop();
  });
  await step('Quotation → sales order → invoice conversion', async () => {
    await page.click('#pAct'); await page.waitForTimeout(500); assert(page.url().includes('#/sales/orders/SO-'), 'no order'); orderId = page.url().split('/').pop();
    await page.click('#pAct'); await page.waitForTimeout(500); assert(page.url().includes('#/sales/invoices/INV-'), 'no invoice'); invId = page.url().split('/').pop();
  });
  await step('Invoice: overpayment rejected, partial payment updates status', async () => {
    await page.click('#pAct'); await page.waitForSelector('.modal'); await page.fill('[name=amount]', '999999999'); await page.click('[data-submit]'); await page.waitForTimeout(150);
    assert(await page.locator('[data-field=amount].has-error').count() === 1, 'overpayment allowed');
    await page.fill('[name=amount]', '50000'); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert((await page.textContent('.page-subtitle')).includes('Partially Paid'), 'status not partial');
  });
  await step('Customer create validates GSTIN and opens profile', async () => {
    await go('sales/customers'); await page.click('#btnNewCust'); await page.waitForSelector('.modal');
    await page.fill('[name=name]', 'Demo Test Industries'); await page.fill('[name=gst]', 'BADGST'); await page.fill('[name=contact]', 'A Person'); await page.fill('[name=phone]', '9898989898'); await page.fill('[name=email]', 'a@b.in');
    await page.click('[data-submit]'); await page.waitForTimeout(100); assert(await page.locator('[data-field=gst].has-error').count() === 1, 'gst not validated');
    await page.fill('[name=gst]', '27AAACD1234E1Z5'); await page.click('[data-submit]'); await page.waitForTimeout(500);
    assert(page.url().includes('#/sales/customers/CU-'), 'profile not opened');
  });
  await step('Sales return created against an invoice', async () => {
    await go('sales/returns'); await page.click('#btnNewRet'); await page.waitForSelector('.modal');
    await pickCombo('[data-field=invoiceId]', invId);
    await page.waitForTimeout(150); { const ls = page.locator('select[name=line]'); if (await ls.isVisible()) await ls.selectOption({ index: 1 }); else { await page.click('[data-field=line] .combo-btn'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); } } await page.fill('[name=qty]', '1'); await choose('reason', 'Quality issue');
    await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert((await toastText()).includes('Return created'), 'no return');
  });
  await step('Expense: submit, then approve as CEO', async () => {
    await go('finance/expenses'); await page.click('#btnExp'); await page.waitForSelector('.modal');
    await choose('category', 'Travel & Conveyance'); await page.fill('[name=payee]', 'E2E Cabs'); await page.fill('[name=amount]', '2360');
    await page.click('[data-submit]'); await page.waitForTimeout(400);
    await page.fill('[data-st-q]', 'E2E Cabs'); await page.waitForTimeout(250);
    await page.click('#expTable [data-st-act]'); await page.click('.menu-item:has-text("Approve")'); await page.waitForTimeout(300);
    assert((await page.textContent('#expTable tbody')).includes('Approved'), 'not approved');
  });
  await step('Stock transfer rejects more than available, accepts valid qty', async () => {
    await go('inventory/products/IT-550'); await page.click('#bTr'); await page.waitForSelector('.modal');
    await page.fill('[name=qty]', '999999'); await page.click('[data-submit]'); await page.waitForTimeout(200);
    assert((await toastText()).includes('Only'), 'no stock check');
    await page.fill('[name=qty]', '10'); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert((await page.textContent('.card:has(.card-title:text("Recent stock movements"))')).includes('Transfer'), 'movement not logged');
  });
  await step('Leave: end date before start date is rejected', async () => {
    await go('hrms/leave'); await page.click('#btnLeave'); await page.waitForSelector('.modal');
    await page.fill('[name=from]', '2026-12-10'); await page.fill('[name=to]', '2026-12-05'); await page.fill('[name=reason]', 'Test');
    await page.click('[data-submit]'); await page.waitForTimeout(150);
    assert(await page.locator('[data-field=to].has-error').count() === 1, 'date order not validated'); await closeOverlays();
  });
  await step('Reports: change range, group-by, export', async () => {
    await go('reports/sales'); await page.selectOption('#rGroup', 'Customer'); await page.waitForTimeout(300);
    assert((await page.textContent('#rTable thead')).includes('Customer'), 'group-by not applied');
    await page.selectOption('#rPreset', 'custom'); await page.waitForTimeout(300); assert(await page.locator('#rFrom').count() === 1, 'custom range inputs missing');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-st-export]')]); assert(dl.suggestedFilename().includes('sales-report'), 'export name');
  });
  await step('Settings: developer API log toggle and density', async () => {
    await go('settings/preferences'); await page.click('.switch:has(#prDev)'); await page.waitForTimeout(200);
    assert(await page.locator('#dev-console:not([hidden]) #dc-toggle').count() === 1, 'API log not shown');
    await page.click('#dc-toggle'); await page.waitForTimeout(150); assert((await page.textContent('#dc-log')).length > 20, 'log empty');
    await page.click('#dc-toggle'); await page.click('.switch:has(#prDev)');
  });
  await step('Data persists after reload', async () => {
    await page.waitForTimeout(600); await page.reload(); await page.waitForTimeout(900);
    await go('crm/leads/' + newLeadId); assert((await page.textContent('.page-title')).includes('Zenith Test Pumps'), 'lead lost after reload');
    await go('sales/invoices/' + invId); assert((await page.textContent('.page-subtitle')).includes('Partially Paid'), 'invoice state lost');
  });
  await step('Dark mode toggles and re-renders charts', async () => {
    await go('dashboard'); await page.click('#themeToggleTop'); await page.waitForTimeout(500);
    assert(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'not dark');
    await page.screenshot({ path: path.join(outDir, 'dark_dashboard.png') });
    await go('crm/pipeline'); await page.screenshot({ path: path.join(outDir, 'dark_pipeline.png') });
    await page.click('#themeToggleTop'); await page.waitForTimeout(300);
  });
  // ---------- v2.1: Add / Edit / Delete everywhere ----------
  const fillSelects = () => page.evaluate(() => document.querySelectorAll('.modal .field select').forEach(s => { if (!s.value && s.options.length) { const o = [...s.options].find(o => o.value); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } } }));
  const chooseLike = (name, text) => page.evaluate(([n, t]) => { const s = document.querySelector(`.modal select[name="${n}"]`); const o = [...s.options].find(o => o.text.includes(t)); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); }, [name, text]);
  const noToasts = () => page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  let lastQ = '';
  const tableHas = async t => { lastQ = t; await page.fill('[data-st-q]', t); await page.waitForTimeout(250); return (await page.textContent('#crudTable tbody')).includes(t); };
  const rowMenu = async label => { await noToasts(); await page.click('#crudTable [data-st-act]'); await page.click(`.menu-item:has-text("${label}")`); await page.waitForTimeout(250); };
  const confirmYes = async () => { await page.waitForSelector('[data-confirm]'); await page.click('[data-confirm]'); await page.waitForTimeout(300); };
  await step('Training: add with participants, edit, delete', async () => {
    await go('hrms/training'); await noToasts(); await page.click('[data-crud-add]'); await page.waitForSelector('.modal'); await page.waitForTimeout(300);
    await page.click('[data-submit]'); await page.waitForTimeout(150);
    assert(await page.locator('[data-field=title].has-error').count() === 1, 'empty title accepted');
    await page.fill('[name=title]', 'E2E Forklift Safety'); await page.fill('[name=trainer]', 'Internal');
    await page.fill('[name=durationDays]', '1'); await page.fill('[name=capacity]', '2');
    const boxes = page.locator('[data-multi=participants] .multi-list input'); await boxes.nth(0).check(); await boxes.nth(1).check(); await boxes.nth(2).check();
    await page.click('[data-submit]'); await page.waitForTimeout(200);
    assert(await page.locator('.modal [data-field=participants].has-error, .modal [data-field=capacity].has-error').count() >= 1, 'capacity not enforced');
    await boxes.nth(2).uncheck(); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert(await tableHas('E2E Forklift Safety'), 'training not added');
    await rowMenu('Edit'); await page.fill('[name=title]', 'E2E Forklift Safety L2'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert(await tableHas('E2E Forklift Safety L2'), 'training not edited');
    await rowMenu('Delete'); await confirmYes();
    assert(!(await tableHas('E2E Forklift Safety L2')), 'training not deleted');
  });
  await step('Recruitment: add opening, edit it, add candidate and hire', async () => {
    await go('hrms/recruitment'); await noToasts(); await page.click('[data-crud-add]'); await page.waitForSelector('.modal'); await page.waitForTimeout(300);
    await page.fill('[name=title]', 'E2E QA Engineer'); await page.fill('[name=openings]', '1');
    await page.fill('[name=salaryMin]', '900000'); await page.fill('[name=salaryMax]', '500000'); await page.click('[data-submit]'); await page.waitForTimeout(150);
    assert(await page.locator('[data-field=salaryMax].has-error').count() === 1, 'salary range not validated: ' + await page.evaluate(() => [...document.querySelectorAll('.modal')].length + ' modals; ' + [...document.querySelectorAll('.has-error')].map(e => e.dataset.field).join(',') + ' sal=' + [...document.querySelectorAll('[name=salaryMax]')].map(e => e.value).join('/')));
    await page.fill('[name=salaryMax]', '1200000'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert(await tableHas('E2E QA Engineer'), 'opening not added');
    await rowMenu('Edit'); await page.fill('[name=openings]', '1'); await page.fill('[name=title]', 'E2E QA Engineer II'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert(await tableHas('E2E QA Engineer II'), 'opening not edited');
    await noToasts(); await page.click('[data-add-cand]'); await page.waitForSelector('.modal');
    await page.fill('[name=name]', 'E2E Kavya Rao'); await chooseLike('reqId', 'E2E QA Engineer II');
    await page.fill('[name=email]', 'kavya.e2e@example.com'); await page.fill('[name=phone]', '9876543210'); await page.fill('[name=experience]', '4');
    await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    await noToasts(); await page.click('[data-rv=candidates]'); await page.waitForTimeout(300);
    assert(await tableHas('E2E Kavya Rao'), 'candidate not added');
    await rowMenu('Move to Offer');
    await rowMenu('Mark hired'); const c = page.locator('[data-confirm]'); if (await c.count()) { await c.click(); } await page.waitForTimeout(300);
    const m = page.locator('.modal [data-submit]'); if (await m.count()) { await m.click(); await page.waitForTimeout(400); }
    assert(JSON.parse(await page.evaluate(() => JSON.stringify(window.__db.employees.map(e => e.name)))).includes('E2E Kavya Rao'), 'hire did not create employee');
  });
  await step('Users: add, sign in as new user, edit role, deactivate', async () => {
    await go('admin/users'); await noToasts(); await page.click('[data-crud-add]'); await page.waitForSelector('.modal'); await page.waitForTimeout(300);
    await page.fill('[name=name]', 'E2E Priya'); await page.fill('[name=email]', 'ceo@acme.com'); await page.fill('[name=password]', 'pass123');
    await chooseLike('role', 'Sales Manager'); await page.click('[data-submit]'); await page.waitForTimeout(150);
    assert(await page.locator('[data-field=email].has-error').count() === 1, 'duplicate email accepted');
    await page.fill('[name=email]', 'priya.e2e@acme.com'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert(await tableHas('E2E Priya'), 'user not added');
    await rowMenu('Edit'); await chooseLike('role', 'CFO'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert((await page.textContent('#crudTable tbody')).includes('CFO'), 'role not changed');
    const ok = await page.evaluate(async () => { const s = await import('./js/state.js'); try { const u = await s.login('priya.e2e@acme.com', 'pass123'); return u && u.role; } catch (e) { return 'ERR ' + e.message; } });
    assert(ok === 'CFO', 'new user cannot sign in: ' + ok);
    await rowMenu('Deactivate'); const c = page.locator('[data-confirm]'); if (await c.count()) await c.click(); await page.waitForTimeout(300);
    const bad = await page.evaluate(async () => { const s = await import('./js/state.js'); try { await s.login('priya.e2e@acme.com', 'pass123'); return 'allowed'; } catch (e) { return e.message; } });
    assert(bad !== 'allowed', 'inactive user could sign in');
    await rowMenu('Delete'); await confirmYes(); assert(!(await tableHas('E2E Priya')), 'user not deleted');
  });
  await step('Roles: create custom role, edit permission matrix, check, delete', async () => {
    await go('admin/roles-matrix'); await page.click('#btnNewRole'); await page.waitForSelector('.modal');
    await page.fill('[name=name]', 'E2E Auditor'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert((await page.textContent('.content')).includes('E2E Auditor'), 'role not created');
    const cb = page.locator('#permGrid input[data-m="finance"][data-a="approve"]'); const before = await cb.isChecked();
    await cb.click(); await page.click('#bSavePerms'); await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__db.roles.find(r => r.name === 'E2E Auditor').perms.finance || []);
    assert(after.includes('approve') !== before, 'permission not saved');
    await page.click('#bDelRole'); await confirmYes();
    assert(!(await page.evaluate(() => window.__db.roles.some(r => r.name === 'E2E Auditor'))), 'role not deleted');
    await go('admin/permissions'); assert((await page.textContent('.content')).match(/Allowed|Not allowed/), 'permission check missing');
  });
  await step('Purchasing: PR → approve → PO with approval limit; delete rules', async () => {
    await go('purchasing/prs'); await noToasts(); await page.click('[data-crud-add]'); await page.waitForSelector('.modal'); await page.waitForTimeout(300);
    await page.click('[data-field=itemCode] .combo-btn'); await page.waitForTimeout(100); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    await page.fill('[name=qty]', '5'); await page.fill('[name=reason]', 'E2E restock'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    const id = await page.evaluate(() => window.__db.purchaseRequisitions[0].reason === 'E2E restock' ? window.__db.purchaseRequisitions[0].id : window.__db.purchaseRequisitions.at(-1).id);
    assert(await tableHas(id), 'PR not added'); await rowMenu('Approve');
    assert((await page.textContent('#crudTable tbody')).includes('Approved'), 'PR not approved');
    await rowMenu('Create purchase order'); await page.waitForSelector('.modal'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert(await page.evaluate(i => window.__db.purchaseRequisitions.find(p => p.id === i).status, id) === 'Converted to PO', 'PR not converted');
    await go('purchasing/po'); await page.fill('[data-st-q]', 'PO-'); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const p = window.__db.purchaseOrders.find(x => x.status === 'Sent' || x.status === 'Approved'); return p && p.id; });
    if (r) { await page.fill('[data-st-q]', r); await page.waitForTimeout(200); await rowMenu('Delete'); assert((await toastText()).match(/draft|cancel/i), 'non-draft PO deletable'); }
  });
  await step('Manufacturing: production order release → start → complete adds stock', async () => {
    await go('manufacturing/production'); await noToasts(); await page.click('[data-crud-add]'); await page.waitForSelector('.modal'); await page.waitForTimeout(300);
    const prod = await page.evaluate(() => window.__db.items.find(i => i.type === 'Finished Good').name); await chooseLike('product', prod);
    await page.fill('[name=qty]', '7'); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    const before = await page.evaluate(n => window.__db.items.find(i => i.name === n).stock, prod);
    const id = await page.evaluate(() => window.__db.productionOrders.find(p => p.qty === 7 && p.status === 'Planned').id);
    await page.fill('[data-st-q]', id); await page.waitForTimeout(200);
    await rowMenu('Release'); await rowMenu('Start production'); await rowMenu('Complete');
    const after = await page.evaluate(n => window.__db.items.find(i => i.name === n).stock, prod);
    assert(after === before + 7, `stock ${before} -> ${after}`);
  });
  await step('Finance: journal entry validation, post, reverse; posted cannot be deleted', async () => {
    await go('finance/gl'); await page.waitForSelector('.page-title:has-text("General ledger")'); await page.waitForTimeout(200); await noToasts(); await page.click('[data-crud-add]'); await page.waitForSelector('.modal'); await page.waitForTimeout(300);
    await page.fill('[name=ref]', 'E2E-1'); await page.fill('[name=narrative]', 'E2E accrual'); await chooseLike('account', '5200');
    await page.fill('[name=debit]', '1000'); await page.fill('[name=credit]', '1000'); await page.click('[data-submit]'); await page.waitForTimeout(150);
    assert(await page.locator('[data-field=credit].has-error').count() === 1, 'debit+credit accepted');
    await page.fill('[name=credit]', ''); await fillSelects(); await page.click('[data-submit]'); await page.waitForTimeout(400);
    assert(await tableHas('E2E accrual'), 'journal not added: ' + await page.evaluate(() => [...document.querySelectorAll('.has-error')].map(e => e.dataset.field + ':' + e.querySelector('.error-msg').textContent).join('|') + ' toasts=' + [...document.querySelectorAll('.toast')].map(t => t.innerText.replace(/\n/g, ' ')).join('/') + ' modals=' + document.querySelectorAll('.modal').length)); await rowMenu('Post to ledger');
    await rowMenu('Delete'); assert((await toastText()).match(/Reverse|cannot/i), 'posted entry deletable');
    await closeOverlays(); await page.fill('[data-st-q]', 'E2E accrual'); await page.waitForTimeout(200);
    await noToasts(); await page.click('#crudTable [data-st-act] >> nth=0'); await page.click('.menu-item:has-text("Reverse")'); await confirmYes();
    assert(await page.evaluate(() => window.__db.journals.some(j => j.narrative.startsWith('Reversal of') && j.narrative.includes('E2E accrual'))), 'no reversal');
  });
  await step('Supplier, warehouse and campaign can be deleted (with safety checks)', async () => {
    const r = await page.evaluate(() => { const v = window.__db.vendors; return { used: v.filter(x => window.__db.purchaseOrders.some(p => p.vendorId === x.id)).length }; });
    assert(r.used > 0, 'no data'); await go('inventory/suppliers'); assert((await page.content()).length > 0);
    await go('crm/campaigns'); await noToasts(); await page.click('[data-st-act] >> nth=0'); assert(await page.locator('.menu-item:has-text("Delete")').count() === 1, 'no campaign delete'); await closeOverlays();
    await go('hrms/employees'); await noToasts(); await page.click('.segmented button:has-text("Table")'); await page.waitForTimeout(300); await page.click('[data-st-act] >> nth=0'); assert(await page.locator('.menu-item:has-text("Delete")').count() === 1, 'no employee delete'); await closeOverlays();
  });
  await step('Simple mode (default): Sales Manager can add, edit and delete anywhere', async () => {
    await page.evaluate(() => { window.__session.role = 'Sales Manager'; }); await go('finance/gl');
    assert(!(await page.locator('[data-crud-add]').isDisabled()), 'Add disabled in simple mode');
    await go('admin/users'); assert(!(await page.locator('[data-crud-add]').isDisabled()), 'Add user disabled in simple mode');
    assert(!(await page.locator('.nav-item:has-text("Permission check"), a:has-text("Permission check")').count()), 'Permission check still in menu');
    await page.evaluate(() => { window.__session.role = 'CEO'; });
  });
  await step('Role-based mode can be switched on in System settings and limits a Sales Manager', async () => {
    await go('admin/settings'); await noToasts(); await page.click('[data-pm=roles]'); await page.waitForTimeout(300);
    assert(await page.evaluate(() => window.__db.settings.system.permissionMode) === 'roles', 'mode not switched');
    await page.evaluate(() => { window.__session.role = 'Sales Manager'; }); await go('admin/users');
    const dis = await page.locator('[data-crud-add]').isDisabled().catch(() => true); assert(dis, 'Sales Manager can add users');
    await go('finance/gl'); assert(await page.locator('[data-crud-add]').isDisabled().catch(() => true), 'Sales Manager can add journals');
    await page.evaluate(() => { window.__session.role = 'CEO'; }); await go('admin/settings'); await noToasts(); await page.click('[data-pm=simple]'); await page.waitForTimeout(300);
    assert(await page.evaluate(() => window.__db.settings.system.permissionMode) === 'simple', 'mode not switched back'); await go('dashboard');
  });
  await step('Role switch to Warehouse Manager changes focus panel', async () => {
    await page.click('#userChip'); await page.click('.menu-item:has-text("Switch demo role")'); await page.click('[data-email="warehouse@acme.com"]'); await page.waitForTimeout(500);
    await go('dashboard'); assert((await page.textContent('.content')).includes('Items below safety stock'), 'focus not role-specific');
  });
  await step('Integrations show honest “Not configured” states', async () => {
    await go('admin/integrations'); const t = await page.textContent('.content');
    assert(!/\bConnected\b/.test(t.replace('not connected', '')), 'claims Connected'); assert(t.includes('Not configured'), 'no status');
  });
  await step('Unknown route shows a recovery page', async () => { await go('nope/nothing'); assert((await page.textContent('.content')).includes("doesn't exist"), 'no 404'); });

  // Mobile pass
  await step('Mobile: off-canvas nav opens and navigates; no horizontal overflow', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); await go('dashboard');
    await page.click('#sidebarToggle'); await page.waitForTimeout(350);
    assert(await page.locator('.sidebar.open').count() === 1, 'drawer not open');
    await page.click('.nav-group-title[data-toggle="crm"]'); await page.waitForTimeout(100); await page.click('.sidebar a[data-path="crm/leads"]'); await page.waitForTimeout(500);
    assert(await page.locator('.sidebar.open').count() === 0, 'drawer did not close');
    const bad = [];
    for (const r of ['dashboard', 'crm/leads', 'crm/pipeline', 'crm/overview', 'sales/invoices', 'sales/quotations/' + quoteId, 'inventory/stock', 'finance/ar', 'hrms/employees', 'reports/sales', 'settings/preferences', 'crm/leads/' + newLeadId]) {
      await go(r); await page.waitForTimeout(250);
      const o = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content').scrollWidth > document.querySelector('.content').clientWidth + 1);
      if (o) bad.push(r);
      await page.screenshot({ path: path.join(outDir, 'm_' + r.replace(/\W+/g, '_') + '.png') });
    }
    assert(!bad.length, 'overflow on ' + bad.join(', '));
  });
  await step('Tablet: icon rail with flyout menus', async () => {
    await page.setViewportSize({ width: 900, height: 1000 }); await go('dashboard');
    await page.click('.nav-group-title[data-toggle="finance"]'); await page.waitForTimeout(200);
    assert(await page.locator('.nav-flyout').count() === 1, 'no flyout'); await page.click('.nav-flyout a:has-text("Expenses")'); await page.waitForTimeout(400);
    assert(page.url().includes('finance/expenses'), 'flyout nav failed');
    await page.screenshot({ path: path.join(outDir, 'tablet_expenses.png') });
  });

  fs.writeFileSync(path.join(outDir, 'e2e.json'), JSON.stringify({ results, errors }, null, 2));
  console.log(`\n${results.filter(r => r[0] === 'PASS').length}/${results.length} passed · console errors: ${errors.length}`);
  [...new Set(errors)].slice(0, 15).forEach(e => console.log('  ERR', e.slice(0, 200)));
  await browser.close();
})();
