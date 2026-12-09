# Clickable Screen Plan (`screen-plan.md`)

All screens follow the 5 reusable page patterns (List, Detail, Form, Dashboard, Setup Wizard) across breakpoints `360px`, `768px`, `1024px`, and `1440px`.

## 1. Application Shells

1. **Client ERP Workspace Shell (`/app/*`)**
   - Collapsible left sidebar grouped by enabled modules (permission-filtered).
   - Top bar: Breadcrumbs, Global Search / Command Palette (`Ctrl/Cmd+K`), Quick Create (`+`), Approvals Inbox badge, Notifications, Company/Branch switcher, Density toggle, Profile menu.
2. **Founder Control Panel Shell (`/platform/*`)**
   - Permanent top banner: **"PLATFORM MODE — No Tenant Data Access Without Break-Glass Grant"** with distinct violet accent (`#6D28D9`).

## 2. Phase 1 — Walking Skeleton & Core Auth Screens

| Screen ID | Route | Pattern | Key Actions & Flow |
| :--- | :--- | :--- | :--- |
| `AUTH-01` | `/login` | Auth Form | Email/password + TOTP MFA challenge, device session registration. |
| `PLAT-01` | `/platform/login` | Auth Form | Isolated platform login with mandatory TOTP MFA. |
| `DASH-01` | `/app/dashboard` | Dashboard | Role-based KPIs, "Needs Your Attention" approvals list, quick actions. |
| `PROC-01` | `/app/procurement/purchase-orders` | List | Search, status filter, saved views, export, "+ New Purchase Order". |
| `PROC-02` | `/app/procurement/purchase-orders/new` | Form | Vendor, branch, expected date, keyboard-navigable line-item grid, autosave draft, live estimate totals. |
| `PROC-03` | `/app/procurement/purchase-orders/:id` | Detail | Summary header, Submit / Approve / Reject / Post / Cancel actions, Tabs (Details, Lines, Attachments, Timeline/Audit, Document Chain), Approvals side panel. |
| `APPR-01` | `/app/approvals` | List + Drawer | Unified Approval Inbox with filters and bulk-approve (with maker-checker guard). |

## 3. Phase 2 — Founder Panel Screens

| Screen ID | Route | Pattern | Key Actions & Flow |
| :--- | :--- | :--- | :--- |
| `PLAT-02` | `/platform/tenants` | List | All client tenants, plan, status, usage meters, "+ Create Client". |
| `PLAT-03` | `/platform/tenants/:id` | Detail | Module toggles (with dependency warning), role templates, config version builder & publish, break-glass grant request/revoke. |
| `SETUP-01` | `/app/setup` | Setup Wizard | 6-step new client onboarding: Company Profile → Fiscal Year → COA Template → Modules & Branches → Users & Roles → Opening Balances & Go-Live. |

## 4. Phases 3–6 — R1 Functional Screens

- **Phase 3 (Master & Finance):** Chart of Accounts tree, Fiscal Years & Periods, Journal Entries (List/Form/Detail + Reversal), Bank Reconciliation, Trial Balance / P&L / Balance Sheet reports.
- **Phase 4 (Procurement & Inventory):** Requisitions, RFQs, Quotation Comparison, GRN (from PO), Vendor Invoices (3-way match), Items & Warehouses, Stock Ledger & Balances, Stock Transfers, Physical Count.
- **Phase 5 (Sales & Tax):** Quotations, Sales Orders (credit check + reservation), Deliveries, Sales Invoices, Credit/Debit Notes, Customer Receipts, Tax Codes & Rules.
- **Phase 6 (HRMS & Payroll):** Employee Directory (masked restricted fields), Categories & Pay Schemes, Attendance & Piece-Rate/Weight Entry, Formula Dry-Run Editor, Payroll Run Wizard (`Draft` → `Posted`), Advances & Loans, Payslip PDFs.
