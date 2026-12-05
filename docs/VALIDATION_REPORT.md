# Final validation report

Validated on 27 November 2026 in a Linux environment with Google Chrome (headless, via
Playwright 1.63) against the project served by `python -m http.server`. Windows was not
available for testing; the app uses only standard browser features and the Windows start
script was written for, but not executed on, Windows.

## Status

| Check | Result |
|---|---|
| Project run status | **Runs** — served as static files; no build step; no internet needed (Chart.js and fonts vendored) |
| Build status | **No build required** (vanilla ES modules). `index.html` has no CDN references (checked by smoke test) |
| Smoke test (`node tests/smoke.mjs`) | **Passed** — all 81 menu items map to registered routes; 29 page modules present; vendored assets present |
| Route audit, desktop 1440 px | **118 / 118 routes** rendered content · 0 console errors · 0 blank screens · 0 horizontal overflow |
| Route audit, tablet 900 px | **118 / 118** · 0 errors · 0 overflow |
| Route audit, phone 390 px | **118 / 118** · 0 errors · 0 overflow |
| End-to-end interaction tests (`tests/e2e.cjs`) | **45 / 45 passed** · 0 console errors · 0 unexpected browser dialogs |

The 118 routes = 81 menu destinations + 37 detail, editor, report, settings, redirect and
intentional not-found routes. The original project was also audited before changes: its 61
routes loaded without console errors, but the global search and notification buttons threw
errors when clicked (fixed).

## v2.1 flows added (all passed)

| Flow | What is checked |
|---|---|
| Training | empty title rejected, capacity limit enforced, add with participants, edit, delete |
| Recruitment | salary range validated, opening add / edit, candidate add, move to Offer, hire creates an employee |
| Users | duplicate email rejected, add, sign in as the new user, change role (password kept), deactivate blocks sign-in, delete |
| Roles | create custom role, change a permission and save, delete role, permission check page |
| Purchasing | requisition → approve → purchase order (PR marked *Converted to PO*); sent POs cannot be deleted |
| Manufacturing | production order release → start → complete adds finished-goods stock |
| Finance | journal needs debit **or** credit, post, posted entry cannot be deleted, reverse creates opposite entry |
| Delete options | campaigns and employees have Delete in the row menu |
| Simple mode (default) | a Sales Manager can add on Users and General ledger; Permission check removed from the menu |
| Role-based mode | switching on in System settings disables Add for a Sales Manager; switching back restores full access |

Bugs found and fixed during this round: add forms were pre-filled with `[object Object]`
(shared form engine), editing a user erased the password, a PO created from a requisition
lost the link back to it, search did not cover journal narration, the search box reset after
every save, and the permission table header labels were invisible.

## End-to-end flows covered (all passed)

1. Sign-in rejects invalid email and wrong password; demo sign-in lands on the dashboard
2. Dashboard KPI tiles navigate to their modules
3. Ctrl K search finds a customer and opens it; shows a helpful empty state
4. Notification drawer opens and marks all as read
5. Sidebar accordion follows navigation
6. New lead: required-field errors, invalid email rejected, valid lead created and opened
7. Lead detail: log a call (auto-moves New → Contacted), complete a follow-up with outcome
8. Stage path; marking Lost requires a reason
9. Lead score renders within 0–100
10. Pipeline drag & drop between stages
11. Drop on Won opens the conversion dialog and creates/links a customer
12. Leads table: search, clear, sort, paginate, CSV export
13. Leads board view toggle
14. Follow-ups calendar month navigation
15. Lead capture form validation, creation with round-robin owner, shown in recent submissions
16. Quotation editor: validation, product line, total = ₹1,13,280 for 2 × ₹48,000 + 18% GST
17. Quotation → sales order → invoice
18. Invoice payment: over-payment rejected; partial payment → *Partially Paid*
19. New customer: GSTIN format validated, profile opens
20. Sales return against an invoice
21. Expense submitted and approved as CEO
22. Stock transfer: over-quantity rejected; valid transfer logged as a movement
23. Leave: end date before start date rejected
24. Reports: group-by, custom range inputs, CSV export
25. Settings: developer API log shows and logs requests
26. Data persists after a page reload (new lead and invoice state)
27. Dark mode toggles and charts re-render
28. Role switch to Warehouse Manager changes the dashboard focus panel
29. Integrations show “Not configured” (no false “Connected”)
30. Unknown route shows a recovery page
31. Phone: off-canvas navigation opens, navigates and closes; 12 key pages without overflow
32. Tablet: icon rail fly-out navigation

## Visual inspection

Screenshots of every route at 1440 px, of key pages at 390 px, and of dashboard and
pipeline in dark mode were reviewed. Issues found and fixed during review: lead table rows
wrapping too tall, a disabled-looking “New lead” button for the CEO role, sidebar groups
staying expanded, old indigo/cyan colours in v1 charts, mobile search label wrapping, the
department filter overflowing on phones, unscrollable edge-to-edge tables on phones, and a
stock transfer defaulting to the same source and destination warehouse.

## Known issues and limitations

| Item | Detail |
|---|---|
| Data is per browser | Stored in localStorage; another browser or cleared site data starts from demo data. Use Settings → Data & backup to move data. |
| Pipeline on small laptops | With 7 stages, the Won/Lost columns may be off-screen; Chrome auto-scrolls while dragging, and Won/Lost are also available from the lead page and row menus. |
| v1 screens | Purchasing, manufacturing, supply chain, GL, payroll, performance, recruitment, training and AI screens are restyled but still use v1 static tables (no search/sort/paging). |
| Demo figures | Monthly revenue/expense totals, cash-flow forecast, OEE, demand forecast and AI answers are fixed demo data. Past-day attendance is generated. |
| GST | Totals assume intra-state CGST + SGST; no IGST, e-invoice IRN or rounding rules. |
| Permissions | Role checks run in the browser only; v1 `data-perm` strings use mixed formats, so a few v1 buttons may be enabled or disabled unexpectedly for some roles. |
| Not tested | Windows execution of `start-windows.bat`; Safari; screen-reader walkthrough (keyboard navigation and labels were implemented but not audited with assistive technology). |

## Remaining backend dependencies

Authentication and server-side authorisation; database and multi-user API for every entity
in DEV_HANDOFF Part C; server-owned totals, tax, numbering and PDFs; general ledger and
costing; audit log written by the server; notifications/reminders scheduler; public lead
endpoint; all integrations listed in Admin › Integrations.
