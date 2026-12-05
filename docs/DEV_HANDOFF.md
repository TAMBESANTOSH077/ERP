# Development team handoff

This document turns the v2 frontend into a backend build plan. **Part A** lists what the UI
already does (completed). **Part B** is the backend work, screen by screen. **Part C** lists
entities. **Part D** is the suggested build order.

How the frontend talks to data today:

* Screens never touch storage directly — they call functions in `js/services/crm.js`,
  `js/services/sales.js`, `js/state.js` and small helpers inside `js/pages/v2/*.js`.
* Every mutation calls `logContract({ method, path, body, response })`. Turn on
  **Settings → Preferences → Developer API log** and click through the app to see the exact
  request each action expects. Replacing a service function's body with a `fetch()` to that
  path is the integration point.
* `js/store.js` persists the whole demo database to `localStorage`; remove it once the API exists.
* Business rules currently computed in the browser (scores, totals, ageing, balances) are
  marked **Server must own** below — the backend must recompute them; the UI values are for display.

Priority: **High** = needed for a pilot customer, **Medium** = needed for general release,
**Low** = later / nice to have.

---

## Part A — Completed UI/UX (frontend, demo data)

| Module | Completed screens |
|---|---|
| Shell | Sidebar (accordion, rail, mobile drawer), breadcrumbs, Ctrl K search, quick create, notifications drawer, user menu, role switch, dark mode, density, keyboard support |
| Dashboard | Role focus panel, 8 KPIs, 3 charts, inventory status, tasks, activity, alerts |
| CRM | Lead dashboard, Leads list/board, Lead detail, Pipeline, Opportunities, Follow-ups list/calendar, Contacts, Campaigns, Lead capture form, Conversion insights |
| Sales | Customers + profile, Products & services, Quotation/Order/Invoice list + editor + view/print, Payments on invoices, Sales returns |
| Inventory | Products + detail, Categories, Stock levels, Warehouses, Movements, Suppliers, Valuation |
| Finance | Overview, Income, Expenses, Payments, Receivables, Payables (+ v1 GL, bank recon, cash flow, assets, tax) |
| HR | Employees directory + profile, Departments, Attendance, Leave (+ v1 payroll, performance, recruitment, training) |
| Reports | 7 configurable reports with CSV/print |
| Admin | Settings (6 sections), Audit trail table, Integrations catalogue (+ v1 users, roles, permissions) |
| Shared UI kit | `smartTable`, `formModal` (validation), `combobox`, `openModal`, `openDrawer`, `menu`, `toast`, `kpiCard`, `hbarList`, chart wrappers |

---

## Part B — Backend work by screen

### Platform

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Sign-in | Authentication | Email + password | Hashed passwords, lockout, password reset, optional SSO; JWT or session cookie | `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/me/password` | User, Session | High |
| All screens | Authorisation | Buttons disabled per role | Enforce the role matrix (`js/permissions.js`) **on the server** for every endpoint, including approval thresholds | middleware | Role, Permission | High |
| Ctrl K search | Global search | Type to find records | Indexed search across leads, customers, contacts, products, suppliers, employees, invoices, quotes, orders, POs, expenses; respect permissions | `GET /api/search?q=` | all | Medium |
| Notifications | In-app alerts | Bell, drawer, mark read | Generate alerts for overdue follow-ups, low stock, overdue invoices, pending approvals; per-user read state; honour preferences | `GET /api/notifications`, `POST /api/notifications/read-all`, `PATCH /api/me/notification-settings` | Notification, NotificationPreference | Medium |
| Audit trail | Change log | Search / filter / export | Server-written, append-only; who, when, before, after, reason, IP | `GET /api/audit?from&to&user&entity` | AuditEntry | High |
| Settings › Company | Company profile | Edit and save | Single tenant record; used on PDFs | `PUT /api/settings/company` | Company | High |
| Settings › Profile | My profile | Edit name/phone | Update own user | `PATCH /api/me` | User | Medium |

### Dashboard

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Dashboard | KPIs & charts | Click tile → module | Server aggregates: 12-month revenue/expenses (from GL), pending receivables, customers, leads, open opportunities, stock value, low stock; role-specific “focus” counts | `GET /api/dashboard?role=` | aggregates | High |
| Dashboard | Tasks & activity | Click → record | Upcoming follow-ups + pending approvals for the user; recent activity feed | `GET /api/me/tasks`, `GET /api/activity?limit=` | FollowUp, Approval, AuditEntry | Medium |

### CRM

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Leads | List / board | Search, filter (stage, source, owner, score band, follow-up state, created), sort, paginate, export, bulk assign/delete | Server-side filtering and paging; export respects filters | `GET /api/crm/leads?…`, `POST /api/crm/leads/bulk-assign`, `DELETE /api/crm/leads/{id}` | Lead | High |
| Lead form | Create / edit | Modal with validation (phone or email required) | Duplicate detection by phone/email/company; default owner; optional first follow-up | `POST /api/crm/leads`, `PATCH /api/crm/leads/{id}` | Lead, FollowUp | High |
| Lead detail | Stage change | Stage path, Won/Lost dialogs | Track `reached` (furthest stage) and stage history; Lost requires reason; Won closes open follow-ups; first contact auto-moves New → Contacted | `PATCH /api/crm/leads/{id}/stage` | Lead, LeadStageHistory | High |
| Lead detail | Activities | Log call/email/meeting/WhatsApp/note | Append activity; update `lastContact`; later fed by email/telephony/WhatsApp integrations | `POST /api/crm/leads/{id}/activities`, `GET …/activities` | Activity | High |
| Lead detail | Lead score | Score badge + breakdown | **Server must own.** Rules in `services/crm.js → scoreLead()` (source 20, value 20, engagement 20, recency 15, completeness 15, stage 10). Recompute on change; later replace with a predictive model keeping the same breakdown shape | `GET /api/crm/leads/{id}/score` | LeadScore (cached) | Medium |
| Lead detail | Convert | Convert to customer / create quotation | Create or link Customer + Contact; optional draft Quotation; move to Proposal | `POST /api/crm/leads/{id}/convert` | Lead, Customer, Contact, Quotation | High |
| Follow-ups | Tasks + calendar | Done (with outcome), reschedule, delete | Completion writes an activity; overdue = due < start of today; reminders via notifications/email | `POST /api/crm/leads/{id}/follow-ups`, `PATCH /api/crm/follow-ups/{id}`, `DELETE …` | FollowUp | High |
| Pipeline | Kanban | Drag & drop, filters | Same as stage change; weighted forecast = value × stage probability (configurable per stage) | `GET /api/crm/pipeline?owner&source` | Lead, StageConfig | High |
| Opportunities | Table | Filter, row actions | View over leads in Qualified/Proposal/Negotiation | `GET /api/crm/leads?stage=…` | Lead | Medium |
| Lead capture form | Public form | Submit enquiry | Public endpoint with spam protection; round-robin assignment among active reps; 2-hour call-back follow-up; notify owner | `POST /api/public/leads` | Lead, FollowUp, AssignmentRule | High |
| Contacts | CRUD | Modal | Link to customer and/or lead | `GET/POST/PATCH/DELETE /api/crm/contacts` | Contact | Medium |
| Campaigns | CRUD + metrics | Modal | Leads, qualified, won, revenue, CPL, ROI per campaign (**server must own**) | `GET/POST/PATCH /api/crm/campaigns` | Campaign | Medium |
| Lead dashboard / Insights | Analytics | Period + owner filters | Funnel (reached-based), by source, by rep vs target, stage drop-off, lost reasons, needs-attention ranking — see `services/crm.js` | `GET /api/crm/analytics?from&to&owner` | aggregates, SalesTarget | Medium |
| Settings › CRM | Targets | Edit annual targets | Per-rep annual target | `PUT /api/crm/sales-targets` | SalesTarget | Low |

### Sales

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Customers | List + profile | Filters, credit bar, tabs | Balance = Σ unpaid invoice balances (**server must own**); credit used %; delete only if no documents | `GET/POST/PATCH/DELETE /api/customers` | Customer | High |
| Products & services | Catalogue | Create/edit | Unique code; HSN/SAC; GST rate; services have no stock | `GET/POST/PATCH /api/items` | Item | High |
| Quotation / Order / Invoice editor | Line items | Pick product, qty, rate, discount %, GST %, totals | **Server must own totals**: line net = qty × rate × (1 − disc); tax per line; CGST/SGST split intra-state, **IGST inter-state** (by place of supply — not in UI yet); rounding; numbering series per financial year; credit-limit check (approval above limit) | `POST/PUT /api/sales/quotations`, `/api/sales/orders`, `/api/sales/invoices` | Quotation, SalesOrder, Invoice, DocumentLine | High |
| Document view | Status, print | Status buttons, print/PDF | Status machines: Quote Draft→Sent→Accepted/Rejected/Expired (auto-expire); Order Confirmed→In Progress→Delivered→Invoiced; Invoice status derived from payments + due date. Server-rendered PDF | `PATCH …/{id}` (status), `GET …/{id}/pdf` | as above | High |
| Conversions | Quote → order → invoice | One click | Copy lines; link `fromId`; accepting a quote marks linked lead Won | `POST /api/sales/quotations/{id}/convert`, `POST /api/sales/orders/{id}/invoice` | as above | High |
| Record payment | Payment modal | Amount ≤ balance, date ≤ today, mode, UTR | Allocate to invoice; partial payments; create receipt + journal entry | `POST /api/sales/invoices/{id}/payments` | Payment, Receipt, JournalEntry | High |
| Sales returns | Workflow | Pending inspection → Approved → Credit note issued / Rejected | Qty ≤ invoiced; credit note reduces balance; restock to warehouse with movement | `POST /api/sales/returns`, `PATCH /api/sales/returns/{id}` | SalesReturn, CreditNote, StockMovement | Medium |
| GST e-invoice | IRN / QR | — (not in UI) | Generate IRN via GSP for B2B invoices; e-way bill for dispatch | `POST /api/integrations/gst/irn` | Invoice | Medium |

### Inventory

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Stock levels | By warehouse + alerts | Filters, row actions | On hand per warehouse; status vs safety stock; days of cover = stock ÷ (monthly demand ÷ 30) vs supplier lead time | `GET /api/inventory/stock?warehouse&category&status` | StockBalance | High |
| Stock movement | Receipt, issue, delivery, transfer, adjustment, return | Modal with validation | Cannot go below zero; adjustments require reason (+ approval above threshold, see `approvalThresholds`); every movement writes ledger | `POST /api/inventory/movements` | StockMovement, StockBalance | High |
| Product detail | Stock & history | Adjust / transfer / raise requisition | Requisition pre-filled with reorder qty | `GET /api/items/{code}`, `POST /api/purchasing/requisitions` | Item, PurchaseRequisition | High |
| Warehouses / Categories / Suppliers | CRUD | Modals | Category ↔ GL account mapping; supplier on-time % from GRN dates | `/api/inventory/warehouses`, `/api/inventory/categories`, `/api/vendors` | Warehouse, Category, Vendor | Medium |
| Valuation | ABC | Filters, export | **Server must own**: weighted average or FIFO cost layers from receipts | `GET /api/inventory/valuation?method=` | CostLayer | Medium |

### Finance

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Overview | P&L trend | View | Revenue/expenses from the general ledger (UI uses demo `financeMonthly`) | `GET /api/finance/summary?months=12` | JournalEntry, Account | High |
| Expenses | Claims + approvals | Submit, approve/reject (CFO/CEO), reimburse, bulk | Approval limits by role; receipt upload; GST input credit; post to GL on approval | `GET/POST/PATCH/DELETE /api/finance/expenses`, `POST /api/files` | Expense, Attachment | High |
| Income | Other income | Record / edit | Sales receipts are created only via invoice payments | `/api/finance/income` | Income | Medium |
| Payments | Received / paid | Receive against invoice; pay approved vendor invoice | Vendor payment only if invoice Approved (3-way matched); release by CFO/CEO | `POST /api/purchasing/vendor-invoices/{id}/payments` | Payment | High |
| Receivables | Ageing | Record payment, reminder | Buckets: not due, 1–30, 31–60, 61–90, 90+; DSO; reminder email sending + log | `GET /api/finance/receivables`, `POST /api/finance/receivables/{id}/remind` | Invoice, Reminder | High |
| Payables | Approve / pay | Row actions | Approval writes journal (exists in `state.approveVendorInvoice`) | `POST /api/purchasing/vendor-invoices/{id}/approve` | VendorInvoice | High |

### HR

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Employees | Directory + profile | Cards/table, edit | Unique email; CTC visible only to HR/CFO/CEO (**field-level security on server**) | `/api/hr/employees` | Employee | High |
| Attendance | Daily view + correction | Mark status, bulk present | Store per day; corrections audited; biometric sync; only today is stored in the demo | `GET /api/hr/attendance?date=`, `PUT /api/hr/attendance/{date}/{empId}` | AttendanceRecord | High |
| Leave | Apply / approve | Modal, row actions, bulk | Quotas per type per year (Casual 12, Sick 8, Earned 18 in demo); Sundays excluded (configure holidays); overlap check; balance check | `POST /api/hr/leave-requests`, `POST …/{id}/approve`, `…/reject` | LeaveRequest, LeavePolicy, Holiday | High |
| Departments | CRUD | Modal | Cannot delete with employees | `/api/hr/departments` | Department | Low |

### Reports

| Screen | Feature | User interaction | Expected business logic | API | Entities | Priority |
|---|---|---|---|---|---|---|
| Reports center | 7 reports | Range, group-by, CSV, print | Server aggregation for large data; scheduled email delivery; server PDF | `GET /api/reports/{id}?from&to&groupBy`, `POST /api/reports/{id}/schedule` | ReportSchedule | Medium |

### Integrations (all **Not configured**; see Admin › Integrations for requirements)

| Integration | Used by | API (proposed) | Priority |
|---|---|---|---|
| Website form (public leads) | Lead capture | `POST /api/public/leads` | High |
| Email (SMTP / Gmail / Microsoft 365) | Quotes, invoices, reminders, activity logging | `POST /api/integrations/email/send` | High |
| WhatsApp Business API | Lead detail, reminders | `POST /api/integrations/whatsapp/send` + webhook | Medium |
| GST e-invoice / e-way bill | Invoices | `POST /api/integrations/gst/irn` | Medium |
| IndiaMART / TradeIndia | Leads | `POST /api/integrations/indiamart/sync` | Medium |
| Click-to-call (Exotel / Knowlarity) | Lead detail | `POST /api/integrations/telephony/call` + webhook | Low |
| Google Ads / Meta | Campaign spend, ad leads | webhook + scheduled import | Low |
| Razorpay | Invoice pay links | `POST /api/integrations/razorpay/payment-link` + webhook | Low |
| Bank feed | Bank reconciliation | `POST /api/integrations/bank/import` | Medium |
| Tally Prime | Statutory books export | `POST /api/integrations/tally/export` | Medium |
| Biometric (ZKTeco) | Attendance | `POST /api/integrations/biometric/sync` | Low |
| Document storage (S3) | Expense receipts, attachments | `POST /api/files` | Medium |
| AI copilot / insights | Intelligence screens | `POST /api/ai/copilot` (scripted today) | Low |

---

## Part C — Core entities (fields used by the UI)

| Entity | Key fields |
|---|---|
| **Lead** | id, name, company, title, email, phone, city, industry, source, campaignId, stage, reached, owner, value, requirement, priority, tags[], lostReason, customerId, expectedClose, closedOn, created, lastContact, captureChannel |
| **Activity** | id, leadId, type (call/email/meeting/whatsapp/note/status), subject, body, outcome, date, by |
| **FollowUp** | id, leadId, type, title, due, owner, done, doneOn, note |
| **Campaign** | id, name, channel, start, end, budget, spend, status |
| **Contact** | id, name, title, company, customerId, leadId, email, phone, city, type |
| **Customer** | id, name, gst, contact, phone, email, address, city, industry, owner, creditLimit, paymentTerms, status, since |
| **Item** | code, name, type, category, uom, hsn, rate (cost), salePrice, tax, safety, reorder, demand, leadTime, wh, status, sellable |
| **StockBalance** | itemCode, warehouseId, qty (UI: `item.stockByWh`) |
| **StockMovement** | id, date, itemCode, type, qty, from, to, ref, by, value, note |
| **Warehouse / Category** | id, name, city, address, manager, capacity, bins / id, name, desc, account |
| **Quotation / SalesOrder / Invoice** | id, customerId, date, expiry/delivery/due, status, lines[], notes, ref, owner, fromId, value/amount, paid (invoice), ver (quote) |
| **DocumentLine** | itemCode, desc, qty, rate, disc, tax |
| **Payment** | id, type/direction, refId, party, amount, date, mode, reference, status |
| **SalesReturn** | id, date, invoiceId, itemCode, qty, amount, reason, status |
| **Expense / Income** | id, date, category, payee, amount, gst, paidVia, submittedBy, receipt, status, notes / id, date, source, party, ref, amount, mode |
| **Employee** | id, name, email, phone, dept, designation, manager, joined, type, location, status, ctc |
| **Department / AttendanceRecord / LeaveRequest** | id, name, head, location, budget / empId, date, in, out, hrs, ot, status / id, empId, type, from, to, days, reason, status, appliedOn |
| **SalesTarget** | owner, year, amount |
| **Company settings** | name, legalName, gstin, pan, address, phone, email, fyStart, currency |
| **AuditEntry** | id, ts, user, action, entity, entityId, prev, next, reason, ip |

v1 entities (purchasing, manufacturing, GL, assets, tax, payroll…) are defined in `js/state.js`.

---

## Part D — Suggested build order

1. **Foundation (High):** auth, roles/permissions enforcement, company settings, audit log, customers, items.
2. **CRM core (High):** leads, activities, follow-ups, stage changes, conversion, public lead endpoint + email notifications.
3. **Sales documents (High):** quotations/orders/invoices with server-side GST totals and numbering, payments, PDF.
4. **Inventory movements (High):** stock balances per warehouse, movements, low-stock alerts.
5. **Finance (High/Medium):** expenses with approvals, receivables ageing + reminders, vendor payments, GL postings.
6. **HR (High/Medium):** employees, attendance, leave policies.
7. **Analytics & reports (Medium):** server aggregations, scheduled reports.
8. **Integrations (Medium/Low):** email → WhatsApp → GST e-invoice → marketplace leads → others.

Acceptance: keep `tests/e2e.cjs` green against the real backend — it exercises the same flows.


## v2.1 additions — endpoints the backend must provide

Every CRUD screen calls (and logs in *Settings › Developer › API log*) the same pattern:
`GET /api/<resource>`, `POST /api/<resource>`, `PATCH /api/<resource>/{id}`,
`PATCH /api/<resource>/{id}/status`, `DELETE /api/<resource>/{id}`.

| Resource | Path |
|---|---|
| Training, openings, candidates, payroll, reviews | `/api/hr/trainings`, `/api/hr/job-openings`, `/api/hr/candidates`, `/api/hr/payroll`, `/api/hr/reviews` |
| Users, roles, settings | `/api/admin/users`, `/api/admin/roles`, `/api/admin/settings` |
| Purchasing | `/api/purchasing/requisitions`, `/rfqs` (+ `/{id}/quotes`), `/purchase-orders`, `/goods-receipts`, `/vendor-invoices` |
| Manufacturing | `/api/manufacturing/boms`, `/production-orders`, `/work-centers`, `/routings`, `/machines`, `/quality-checks` |
| Supply chain | `/api/supply-chain/mrp` (+ `/run`), `/replenishment`, `/supplier-performance` |
| Finance | `/api/finance/journals`, `/fixed-assets`, `/tax-filings` |
| Inventory | `/api/inventory/batches`, `/cycle-counts` |
| Automation | `/api/automation/rules` |

**Permissions:** `db.roles[].perms` is `{ module: [view, create, edit, delete, approve, export] }`.
The UI checks it with `allowed(module, action)` in `crud.js`; the server must enforce the same
matrix on every request. Server-side rules to mirror: one active administrator minimum, no
self-deactivation, delete blocked for records in use (see each screen's `canDelete`), PO approval
limits from `/api/admin/settings` (`approvalThresholds`).

**Adding a new screen:** call `crudPage({ module, coll, idPrefix, title, noun, fields, columns, … })`
from a page module and register `route(path, page.render)`. See `js/pages/v2/ops.js` for
examples with workflows (`rowActions`, `setStatus`, `canDelete`, `validateRecord`).

**Permission mode:** `db.settings.system.permissionMode` is `'simple'` (default — `can()` and
`allowed()` return true for any signed-in user, approval limits and pay masking are skipped) or
`'roles'` (the role matrix and approval limits apply). The server should honour the same setting.
