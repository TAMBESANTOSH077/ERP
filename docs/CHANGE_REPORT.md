# ERP UI/UX change report — v1 → v2

## Summary

The uploaded project (vanilla HTML/CSS/JS + Chart.js, hash-routed SPA, ~60 screens, in-memory
mock data) was upgraded **in place** — same stack, same architecture, no build step, no new
runtime dependencies. All v1 modules and routes still work. The work added a full CRM, a
business dashboard, reworked Sales / Inventory / Finance / HR screens, a Reports center and
Settings, a new design system, and browser persistence; it also fixed several defects.

| | v1 | v2 |
|---|---|---|
| Menu items | 61 (flat, 11 groups, duplicates like “Bank Recon Live”) | 81 in 11 collapsible groups + accordion, no duplicates |
| Lead management | None (4 static deals on a board) | 46 leads with sources, campaigns, scores, activities, follow-ups |
| Tables | Static, no sort/filter/paging | Search, filters, date range, sort, pagination, bulk actions, CSV export |
| Data after reload | Lost | Saved in browser; backup / restore / reset |
| Runs offline | No (Chart.js and fonts from CDN) | Yes (vendored) |
| Global search / notifications | **Broken** (threw an error) | Command palette (Ctrl K) and notification drawer |
| Dark mode charts | Kept light colours | Follow the theme |
| Phone layout | Basic | Off-canvas nav, stage selector on kanban cards, no horizontal overflow on 118 routes |

## Defects fixed in existing code

| Defect | Cause | Fix |
|---|---|---|
| Ctrl K search and the bell icon crashed | `openModal()` was called with an object but only accepted an element id | `openModal` supports both forms; search and notifications rebuilt |
| Duplicate keyboard listeners after role switch | `renderShell()` re-bound document listeners each time | Global listeners bound once |
| Duplicate IDs after persistence | ID counters reset on reload | Collision-safe `nextId()` with counters stored in data |
| Original *Cash Flow* page showed an empty chart | Waterfall drawn before canvas existed | Menu points to the working cash-flow screen; old path redirects |
| Receivables KPIs were hard-coded (₹1.80 Cr etc.) | Static HTML | Computed from invoices with ageing buckets |
| Integrations claimed Tally, Zoho, Razorpay etc. were “Connected” | Demo data | All shown as **Not configured** with set-up requirements |
| `js/smoke.js` referenced a non-existent `nav.js` | Stale file | Replaced by `tests/smoke.mjs` |
| README described files that didn't exist (`api.js`, `nav.js`, `pages/`) | Stale docs | README rewritten |
| Hard-coded indigo/cyan chart colours | Inline hex | Mapped to the validated palette |

## Design system

* **Identity:** ledger-green primary (#0B6B55), dark green-ink sidebar, cool paper neutrals,
  saffron used only for the active-page marker and “hot” leads. Replaces the generic
  indigo/cyan gradient.
* **Type:** IBM Plex Sans (vendored), tabular figures for money and IDs, sentence-case labels.
* **Hierarchy:** controls 6 px radius, cards 10 px, sheets 14 px; shadows only on floating layers.
* **Charts:** 4-slot categorical palette validated for colour-blind separation and contrast
  in light and dark mode; status colours reserved and always paired with icon + text; one axis per chart.
* **Accessibility:** visible keyboard focus, Esc closes overlays, arrow-key navigation in menus,
  dropdowns and search, aria labels on icon buttons, reduced-motion respected.

## New modules and screens

### CRM (new)
| Screen | Why | Business problem |
|---|---|---|
| Lead dashboard | Leads generated, qualified, conversion, lost, cost per lead, follow-up on-time %, weekly trend, funnel, by source / campaign, needs-attention list | Owners can't see if marketing is working |
| Leads (list + board) | One place for every enquiry; filters by stage, source, owner, score, follow-up state; bulk assign | Leads scattered across phones and inboxes |
| Lead detail | Stage path, activity composer (call/email/meeting/WhatsApp/note), timeline, follow-ups, score breakdown, deal card, quick call/email/WhatsApp | No history when a rep changes |
| Sales pipeline | Drag & drop; Won converts to customer (+ optional quote); Lost requires a reason | No forecast, no learning from losses |
| Opportunities | Qualified → Negotiation with probability and weighted value | Unreliable revenue forecast |
| Follow-ups | Overdue / today / upcoming / done tabs + month calendar | Leads go cold |
| Contacts, Campaigns | People at customers/prospects; spend vs leads vs revenue (CPL, ROI) | Marketing ROI unknown |
| Lead capture form | Website / contact form / field rep / campaign / walk-in variants; round-robin owner + 2-hour call-back | Slow first response |
| Conversion insights | Conversion by source, rep leaderboard vs target, stage drop-off, lost reasons, call-now list | Don't know which channels and people convert |

### Sales (reworked)
Customers list + profile (balances, credit used, documents, payments, opportunities);
Products & services; **document editor** for quotations, orders and invoices with line items,
discounts, GST (CGST/SGST), credit-limit warning, print/PDF; quote → order → invoice in one
click; payments with over-payment protection; sales returns with inspection → credit note → restock.

### Inventory (reworked)
Product catalogue + detail (stock by warehouse, cover days, movements); categories; stock
levels with low-stock and out-of-stock alerts and lead-time warning; editable warehouses with
utilisation; stock movements (receipt, issue, delivery, transfer, adjustment with mandatory
reason, return); suppliers; valuation with ABC classes.

### Finance (reworked)
Overview (P&L trend, margin, ageing, spend by category); income; expenses with approval
rules by role and bulk approve; payments (receive against invoices, pay approved vendor
invoices only); receivables ageing with prefilled email reminders; payables.

### HR (reworked)
Directory (cards + table) and employee profiles (tenure, attendance %, leave balances, pay
restricted to HR/CFO/CEO, reviews); departments; attendance with corrections; leave with
quotas, overlap and balance checks, approvals.

### Reports (new)
Sales, lead conversion, revenue & profit, customers, inventory, expenses, employees — each
with date presets or custom range, group-by, KPIs, chart, sortable table, totals, CSV, print.

### Shell and platform
Grouped collapsible sidebar (accordion; icon rail with fly-outs on tablets; drawer on phones),
breadcrumbs, Ctrl K command palette (pages, records, actions), quick-create menu, notification
drawer with live alerts, user menu with demo role switch, keyboard shortcuts, dark mode,
density, start page, developer API log toggle, data backup/restore/reset.

## Kept from v1 (restyled automatically)
Purchasing (requisitions, RFQ comparison, POs, GRN, vendor invoices, 3-way match),
Manufacturing (BOM, production orders, work centers, capacity, routing, machines, QC, OEE),
Supply chain (forecast, MRP, replenishment, lead time), GL, bank reconciliation, fixed assets,
tax, payroll, performance, recruitment, training, AI copilot / alerts / automation / insights,
users, roles matrix, permission check, all 360° views. Scripted AI screens now carry a notice
that no AI model is connected.

## Frontend-only vs needs backend

| Works fully in the browser today | Needs backend to be real |
|---|---|
| All CRUD on leads, follow-ups, contacts, campaigns, customers, products, documents, expenses, income, employees, departments, leave, stock movements | Multi-user data, authentication, authorisation enforcement |
| Lead score, funnel, insights, weighted forecast, ageing, ABC, report aggregations | Server-side totals and tax (GST, IGST, rounding, e-invoice IRN) |
| Role-based button states and approval rules (demo) | Audit trail written by the server (tamper-proof) |
| Print / save as PDF, CSV export | Email/WhatsApp/SMS sending, telephony, marketplace lead sync, ad-spend import |
| Backup / restore of demo data | Bank feeds, payment gateway, biometric sync, Tally export |
| | Accounting engine (GL postings, P&L from ledger), costing (FIFO / weighted average) |
| | Scheduled jobs: reminders, overdue alerts, report emails, predictive scoring |

See **DEV_HANDOFF.md** for screen-by-screen endpoints and entities.


## v2.1 — Add / Edit / Delete in every section, Administration rebuilt

| Area | Before (v2.0) | Now (v2.1) |
|---|---|---|
| HR › Training | List only; “Schedule training” did nothing | Add / edit / delete / duplicate; enrol employees with seat limit; mark completed |
| HR › Recruitment | List only | Openings and candidates with add / edit / delete; move stages; hire creates the employee and closes the opening when filled |
| HR › Payroll, Performance | Read-only | Generate payroll for a month, approve, pay, hold, print payslip; reviews with goals and rating rules |
| Employees, Leave | Add / edit only | + delete, mark as exited; leave edit and cancel |
| Purchasing (PR, RFQ, PO, GRN, vendor invoice) | Read-only tables | Full CRUD with approvals, approval limits, conversions PR → RFQ/PO → GRN → invoice |
| Manufacturing (BOM, production, work centers, routing, machines, QC) | Read-only | Full CRUD; production completion adds stock; maintenance logging; yield calculated |
| Supply chain (MRP, replenishment, lead time) | Read-only | Run MRP, raise requisitions, edit rules and supplier performance |
| Finance (GL, assets, tax) | Read-only | Journal entries with post / reverse, asset register with depreciation and disposal, tax filing tracker |
| Inventory (batches, cycle counts) | Read-only | Add batches with expiry tracking; cycle counts post stock adjustments with approval limit |
| Automation rules | Read-only | Add / edit / pause / delete |
| Campaigns, warehouses, suppliers | No delete | Delete with in-use checks |
| Administration › Users | Read-only list | Add / edit / change role / reset password / deactivate / delete; new users can sign in |
| Administration › Roles | Fixed matrix | Editable roles and per-module View / Create / Edit / Delete / Approve / Export permissions |
| Administration › Permission check, System settings | Static | Live check for any user; editable approval limits, numbering and security settings |

Technical: one shared engine (`js/pages/v2/crud.js`) gives every screen the same table,
form, detail panel, validation, audit trail entry, API-contract log and permission gating.
