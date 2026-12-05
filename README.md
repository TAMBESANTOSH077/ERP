# ERP Platform — Frontend (v2.0)

A runnable, professional ERP frontend for demos, stakeholder validation and as a
specification for backend development. Plain **HTML + CSS + JavaScript (ES modules)**
with **Chart.js**. No build step, no framework, no internet connection needed.

> **Demo mode.** All data is realistic demo data for an Indian manufacturing
> business. Anything you add, edit or delete is saved in your browser
> (localStorage). There is no backend: integrations (WhatsApp, email, telephony,
> Tally, GST e-invoice, payment gateway, bank feeds) are shown as **Not configured**.

---

## Run it on Windows

The app must be opened through a small local web server (browsers block
JavaScript modules when you double-click `index.html`).

### Easiest: double-click

1. Right-click the ZIP → **Extract All…** → choose a folder.
2. Open the extracted `BUSINESS_ERP` folder.
3. Double-click **`start-windows.bat`**.
   It uses Python if installed, otherwise Node.js, and opens
   **http://localhost:8000** in your browser.
4. Keep the black window open while you use the app. Close it (or press
   **Ctrl + C**) to stop.

If it says neither Python nor Node.js was found, install **Node.js LTS** from
https://nodejs.org (keep “Add to PATH” ticked) and double-click the file again.

### Using a terminal (PowerShell or Command Prompt)

```powershell
cd path\to\BUSINESS_ERP

# Option A — Node.js (downloads a tiny server the first time)
npm start

# Option B — Python 3
python -m http.server 8000
```

Then open **http://localhost:8000** in Chrome, Edge or Firefox.

> If port 8000 is busy, use another one, e.g. `python -m http.server 8080`
> and open http://localhost:8080.

### macOS / Linux

```bash
cd BUSINESS_ERP && python3 -m http.server 8000   # or: npm start
```

---

## Simple mode (default) — everyone has full access

Every signed-in user can add, edit, delete, approve and reject anywhere — no permission setup needed.
Delete still asks for confirmation, and posted accounting entries (journals, paid payslips) are
reversed or cancelled instead of deleted. When more people use the system, open
**Administration › System settings › Who can do what** and choose **Role-based** to limit each role
using *Roles & permissions*. You can switch back any time.

## What's new in v2.1 — Add / Edit / Delete everywhere

* **Every list screen now has Add, Edit, Delete and workflow actions** (row ⋯ menu, row click opens a detail panel, bulk actions on selected rows). New full CRUD screens: Training, Recruitment (openings + candidates → hire creates the employee), Payroll, Performance, Purchase requisitions, RFQs (add quotes, award), Purchase orders (approval limits), Goods receipts (QC), Vendor invoices (duplicate check, 3-way match), BOMs, Production orders (release → start → complete adds stock), Work centers, Routings, Machines, Quality control, MRP, Replenishment rules, Supplier lead time, General ledger (post / reverse), Fixed assets (depreciation, disposal), Tax & GST filings, Batch tracking, Cycle counts (post adjustment), Automation rules.
* Delete added to Campaigns, Warehouses, Suppliers, Employees (plus *Mark as exited*) and Leave (plus edit / cancel).
* **Administration rebuilt:** Users (add / edit / change role / reset password / deactivate / delete, with safeguards), **Roles & permissions** editor (create, rename, duplicate, delete roles; tick View / Create / Edit / Delete / Approve / Export per module), Permission check, System settings (approval limits, numbering, security).
* Optional role-based control: in Role-based mode buttons respect the role's permissions and a disabled button explains why.
* Safety rules: records in use cannot be deleted (e.g. a supplier with POs, a posted journal, a paid payslip); the system always keeps at least one active administrator; you cannot deactivate yourself.
* Demo data version 5: browsers that opened an older version reset the demo data once.

## Sign in

Click any account on the sign-in screen (password for all: **`demo`**). The list shows every **active** user from *Administration › Users*, so users you add there can sign in too (with the temporary password you set).

| Account | Role | What changes |
|---|---|---|
| ceo@acme.com | CEO | Full view; can approve expenses, leave, vendor invoices |
| cfo@acme.com | CFO | Finance focus; can approve and pay suppliers |
| sales@acme.com | Sales Manager | CRM focus: follow-ups, hot leads, quotes |
| purchase@acme.com | Purchase Manager | Requisitions, POs, low stock |
| purch-exec@acme.com | Purchase Executive | Limited purchasing |
| warehouse@acme.com | Warehouse Manager | Stock alerts, cycle counts |
| production@acme.com | Production Manager | Production orders, QC |
| hr@acme.com | HR Manager | Attendance, leave approvals, pay visibility |
| admin@acme.com | Administrator | Everything, including users, roles & permissions and system settings |

Switch roles any time: user menu (top right) → **Switch demo role…**

## Presenting to clients — checklist

1. **Settings → Data & backup → Reset demo data** for a clean start.
2. Suggested path (≈10 min): Dashboard → CRM › Lead dashboard → Leads →
   open a lead (score, timeline, follow-up) → Sales pipeline (drag a card to
   *Won*) → Quotation → convert to order → invoice → record payment →
   Finance › Receivables → Reports.
3. Press **Ctrl + K** anywhere to search records, pages and actions.
4. Dark mode: moon icon in the top bar.

---

## What's inside

| Area | Screens |
|---|---|
| Dashboard | Role-aware focus panel, 8 KPIs, revenue vs expenses, sales vs target, pipeline, lead sources, inventory status, tasks, activity, alerts |
| CRM | Lead dashboard, Leads (list + board), Lead detail, Sales pipeline (drag & drop), Opportunities, Follow-ups (list + calendar), Contacts, Campaigns, Lead capture form, Conversion insights |
| Sales | Customers (+ profile), Products & services, Quotations / Sales orders / Invoices (editor with GST, print/PDF, conversions, payments), Sales returns, Customer 360° |
| Purchasing | Requisitions, RFQ comparison, POs, Goods receipt, Vendor invoices, 3-way match, Vendor 360° (v1 screens) |
| Inventory | Products (+ detail), Categories, Stock levels & alerts, Warehouses, Stock movements, Suppliers, Valuation (ABC), Batch & serial, Cycle count, Barcode scanner, Item 360° |
| Manufacturing, Supply chain | v1 screens, restyled |
| Finance | Overview, Income, Expenses (approvals), Payments, Receivables (ageing), Payables, GL, Bank reconciliation, Cash flow, Fixed assets, Tax & GST |
| HR | Employee directory (+ profile), Departments, Attendance, Leave (balances), Payroll, Performance, Recruitment, Training, Employee 360° |
| Reports | 7 reports with date ranges, grouping, chart, table, CSV export, print |
| Admin | Settings, Users, Roles & permissions, Audit trail, Integrations |

## Project structure

```
BUSINESS_ERP/
├── index.html              entry point (no CDN links)
├── start-windows.bat       one-click start on Windows
├── package.json            npm start / test scripts (optional)
├── css/                    tokens.css (design system), base, components, layout, responsive
├── vendor/                 Chart.js 4.4.1 and IBM Plex Sans (licences included)
├── js/
│   ├── app.js              boot: data → session → shell → routes
│   ├── router.js           hash router (route, onMount, refresh)
│   ├── shell.js            sidebar, top bar, Ctrl K search, notifications, menus
│   ├── components.js       UI kit: smartTable, formModal, combobox, drawer, menu, toast…
│   ├── charts.js           themed Chart.js wrappers
│   ├── state.js            v1 in-memory DB + mutations (kept)
│   ├── seed.js             v2 demo data (CRM, finance, inventory, HR)
│   ├── store.js            localStorage persistence, backup/restore/reset
│   ├── api-contract.js     developer API log (Settings → Preferences)
│   ├── services/           crm.js, sales.js — business rules for new modules
│   └── pages/              v1 screens  ·  pages/v2/ upgraded & new screens
├── docs/                   competitor analysis, change report, dev handoff, validation
├── reference/pages/        original static HTML mock-ups (unchanged)
└── tests/                  smoke.mjs, route-audit.cjs, e2e.cjs
```

## Tests

```powershell
node tests\smoke.mjs                      # no install needed
npm install && npx playwright install chromium
npm start                                 # in one terminal
npm run test:routes                       # every route: blank pages, console errors, overflow
npm run test:e2e                          # 45 user flows (create lead, quote→invoice, payments…)
```

## For developers

* **docs/DEV_HANDOFF.md** — every screen with its business rules, API endpoints, entities and priority.
* **Settings → Preferences → Developer API log** — shows the exact REST call each button would make.
* Replace demo data by swapping the functions in `js/services/*` and `js/state.js` for API calls; screens only call those functions.
