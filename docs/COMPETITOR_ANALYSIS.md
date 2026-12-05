# Competitor analysis — ERP UI/UX and features

Prepared November 2026 for the ERP Platform v2 frontend. Sources are public product
documentation (listed at the end). Where a capability could not be confirmed from an
official source it is marked **not verified** rather than assumed.

## 1. Who we compared

| Product | Positioning | Strength to learn from |
|---|---|---|
| **Odoo** (CRM, Sales, Inventory…) | Modular open-core suite | CRM pipeline with kanban, predictive lead scoring, automatic lead assignment |
| **ERPNext** (Frappe) | Open-source ERP | Lead → Opportunity → Quotation → Customer chain; lead sources and campaigns; CRM reports |
| **Zoho CRM** (+ Zoho Books / Inventory) | SaaS suite | Configurable scoring rules, AI score (Zia), workflow rules, web-to-lead forms |
| **SAP Business One** | SME ERP from SAP | Opportunity stages with pipeline and stage analysis; sales analysis dashboard |
| **TallyPrime** | Accounting-first, India | GST returns, bills receivable/payable ageing, stock summary, payroll |

## 2. What each verifiably does (relevant to this project)

**Odoo CRM** — The CRM app can automatically assign leads/opportunities to teams and
salespeople, and predictive lead scoring is always active; it uses a naive Bayes model
trained on won/lost history, and probability rises as an opportunity moves stage.
Rule-based automatic assignment can be scheduled to repeat.

**ERPNext** — Records are linked so a salesperson can go Lead → Opportunity → Quotation
and onward without retyping. *Lead Source* is a configurable list of channels, and
*Campaign* tracks marketing initiatives; the docs advise comparing sources and campaigns
by qualified opportunities rather than raw enquiries. CRM reports include lost-opportunity
analysis and campaign efficiency. **Important:** ERPNext's own documentation states the
CRM module is scheduled for removal in version 17, with Frappe CRM recommended instead.

**Zoho CRM** — Scoring rules qualify prospects on behaviour and attributes, and multiple
rule sets are supported because scoring varies by business. Zia scoring adds a 0–100
AI score usable in filters, workflows and Blueprint. Workflow rules can trigger when a
lead's score increases.

**SAP Business One** — Tracks sales opportunities and lead activities from first contact
to close, with opportunity stages, a pipeline view and reports for won/lost, stage analysis
and forecasts. Its Sales Analysis dashboard shows monthly sales, last year's sales, quota and
opportunity win rate.

**TallyPrime** — Complete support for GSTR-1, GSTR-2 and GSTR-3B; bills receivable and
payable are managed automatically while saving invoices, with ageing analysis of pending
bills; stock groups/categories, batches and stock summary; payroll. No CRM / lead
management module was found in official material (**not verified as absent**, but not
part of its positioning).

## 3. Area-by-area comparison

| Area | Odoo | ERPNext | Zoho | SAP B1 | Tally | **ERP Platform v2 (this build)** |
|---|---|---|---|---|---|---|
| Dashboard | Per-app reporting | Workspaces | Dashboards | Analytics dashboards | Reports | Role-aware focus panel + 8 KPIs, revenue/expense, sales vs target, pipeline, inventory, tasks |
| CRM leads | ✔ kanban + list | ✔ (being moved to Frappe CRM) | ✔ | ✔ opportunities | — | ✔ list + board, detail page, timeline, follow-ups |
| Lead scoring | Predictive (ML) | not verified | Rules + AI (Zia) | not verified | — | **Explainable rule score** with per-factor breakdown (ML-ready) |
| Sources / campaigns | not verified in sources read | ✔ | not verified | ✔ campaign mgmt | — | ✔ 9 sources, campaigns with cost per lead and ROI |
| Pipeline | ✔ | ✔ | ✔ | ✔ stages | — | ✔ drag & drop, weighted forecast, Won/Lost dialogs |
| Conversion insights | Probabilities | Reports | Reports | Stage analysis | — | ✔ by source, by rep, stage drop-off, lost reasons, "call now" list |
| Lead capture | not verified | Email / web | Web forms | not verified | — | ✔ one form for website / rep / campaign / walk-in with round-robin + call-back task |
| Sales docs | ✔ | ✔ | Books | ✔ | ✔ vouchers | ✔ quote → order → invoice, GST lines, print/PDF, payments, returns |
| Inventory | ✔ | ✔ | Inventory | ✔ | ✔ | ✔ stock by warehouse, alerts, movements, valuation (ABC) |
| Finance | ✔ | ✔ | Books | ✔ | ✔ GST | ✔ income, expenses with approvals, payments, AR ageing, AP (demo figures) |
| HR | ✔ | ✔ | People | — (partner) | Payroll | ✔ directory, profiles, departments, attendance, leave balances |
| Reports | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ 7 reports: date range, group-by, chart, CSV, print |
| UX | Clean, app launcher | Desk UI | Polished SaaS | Dense, desktop | Keyboard-first | Grouped sidebar, Ctrl K command palette, dark mode, mobile layouts |
| Automation | ✔ | ✔ | ✔ workflows | ✔ alerts | — | v1 rule list kept; reminders and alerts shown in-app (backend needed to execute) |

## 4. Feature decisions

Legend — **Now**: built in this frontend. **Later**: needs backend or is lower value.

| Feature | What it does | Business problem solved | Similar capability (verified) | Include? | When |
|---|---|---|---|---|---|
| Lead list + board | All enquiries in one place, two views | Leads lost in WhatsApp, notebooks, inboxes | Odoo, ERPNext, Zoho, SAP B1 | Yes | Now |
| Lead detail with timeline | Calls, emails, meetings, notes on one page | New rep can't see history | Odoo, SAP B1 (activities) | Yes | Now |
| Lead source + campaign | Where each lead came from | Marketing spend can't be justified | ERPNext | Yes | Now |
| Explainable lead score | 0–100 score with reasons | Reps chase the wrong leads | Zoho rules; Odoo predictive | Yes (rules) | Now; ML model Later |
| Follow-up tasks + calendar + overdue alerts | Next action with a due time | Leads go cold | ERPNext follow-up reminders | Yes | Now; email/SMS reminders Later |
| Visual pipeline with Won/Lost capture | Drag deals through stages, record lost reason | No forecast, no learning from losses | Odoo, SAP B1 | Yes | Now |
| Weighted forecast | Value × stage probability | Unreliable revenue forecast | Odoo probabilities, SAP B1 forecast | Yes | Now |
| Conversion insights | Best sources/reps, drop-off, lost reasons | Don't know what works | ERPNext reports, SAP B1 stage analysis | Yes | Now |
| Lead capture form + round-robin | Every enquiry becomes an owned lead with a call-back | Slow first response | Zoho web forms; Odoo assignment | Yes | UI Now; public endpoint Later |
| Campaign cost per lead / ROI | Spend vs leads vs revenue | Wasted ad budget | ERPNext campaign efficiency | Yes | Manual spend Now; ad APIs Later |
| WhatsApp / email / click-to-call | Contact from the lead page | Context switching, no logging | Not verified per product | Yes | Links Now (honestly labelled); integration Later |
| Quote → order → invoice with GST | One chain, no retyping | Errors and delays in billing | ERPNext chain; Tally GST | Yes | Now (totals); e-invoice IRN Later |
| Receivables ageing + reminders | Who owes what, how late | Cash stuck with customers | Tally ageing | Yes | Now; auto-email Later |
| Expense approvals | Submit → approve → reimburse | Untracked spending | Common in all suites | Yes | Now |
| Stock alerts, movements, ABC valuation | Know what to reorder and where money sits | Stock-outs, overstock | Tally stock summary; Odoo/ERPNext inventory | Yes | Now; FIFO costing Later |
| Employee directory, attendance, leave balances | People data in one place | Spreadsheets, disputes on leave | Tally payroll; Odoo/ERPNext HR | Yes | Now; biometric sync Later |
| Predictive (ML) scoring | Probability learned from history | Rules miss patterns | Odoo, Zoho Zia | Later | Needs data + backend |
| Marketplace lead sync (IndiaMART etc.) | Auto-import B2B leads | Manual copy-paste | not verified | Later | Backend |
| Multi-currency, inter-state IGST | International / inter-state billing | Compliance | Tally, SAP B1 | Later | Backend tax engine |

## 5. Design principles we took (and didn't)

* **Took:** pipeline kanban and stage-based probability (Odoo, SAP B1); the lead →
  opportunity → quotation chain without retyping (ERPNext); explainable rule scoring
  (Zoho); ageing and GST-first finance views (Tally).
* **Did differently:** one lead record that moves through stages instead of separate
  Lead and Opportunity objects (simpler for SMEs; "Opportunities" is a filtered view);
  every score shows *why*; integrations are labelled *Not configured* instead of mock
  "Connected" badges; an original visual identity (ledger-green, green-ink sidebar) rather
  than copying any competitor's look.

## Sources

* Odoo — Assign leads with predictive lead scoring: https://www.odoo.com/documentation/master/applications/sales/crm/track_leads/lead_scoring.html
* ERPNext — Introduction to CRM: https://docs.frappe.io/erpnext/CRM ; Lead Source: https://docs.frappe.io/erpnext/lead_source ; Campaign: https://docs.frappe.io/erpnext/campaign ; CRM Reports: https://docs.frappe.io/erpnext/crm_reports ; Opportunity: https://docs.frappe.io/erpnext/opportunity
* Zoho CRM — Scoring rules: https://help.zoho.com/portal/en/kb/crm/articles/set-scoring-rules ; Zia scoring announcement (Zoho community): https://help.zoho.com/portal/fr/community/topic/introducing-zia-scoring-28-2-2023
* SAP Business One — Features: https://www.sap.com/products/erp/business-one/features.html ; Sales Analysis dashboard: https://help.sap.com/saphelp_sbo92/helpdata/en/ab/42e9da9a7741bab15d586d79b1497b/content.htm
* TallyPrime — Features: https://tallysolutions.com/erp-software/tally-erp-software-features/ ; Accounting software: https://tallysolutions.com/gst/accounting-software-india/
