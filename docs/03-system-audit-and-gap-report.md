# Universal ERP — Phase 1 Complete System Audit & Gap Report (`03-system-audit-and-gap-report.md`)

**Date:** 2026-12-10
**Scope:** Full audit of `D:\dasa\projects\custom_erp\custom_erp` against the **Universal ERP – Complete Functionality Recovery, Master Data Fix & Total UI/UX Redesign** specification.

---

## 1. Root Cause Analysis: Critical Master Record Creation (Client, Customer, Buyer, Vendor)

| Master | Current State | Exact Root Cause Identified |
|---|---|---|
| **1. Client Master (`Tenant`)** | **PARTIALLY WORKING** | `POST /api/v1/platform/tenants` exists and creates `Tenant` + `ConfigVersion`, **but** `FounderPanel.tsx` lacks full Client Master fields (Legal vs Display Name, Industry, Business Type, Registration/Tax numbers, Website, Logo, Primary Contact, Phone, Email, Address, Financial Year, Timezone, Language, Date/Number Format, Start/Expiry Dates), lacks Edit Client (`PATCH`), Client Detail workspace, and Client User/Subscription/Activity/Documents tabs. |
| **2. Customer Master** | **PARTIALLY WORKING** | `POST /api/v1/org/parties` was just added with `code`, `name`, `partyType`, `currency`, `creditLimit`, **but** lacks normalized `PartyContact`, `PartyAddress`, `PartyBankAccount`, `PartyTaxRegistration`, `PartyDocument`, `CustomerProfile` (payment terms, credit days, receivable account, price list, salesperson, GSTIN/PAN), Edit (`PATCH`), Deactivate, Customer Ledger, and tabbed Customer Detail workspace. |
| **3. Buyer Master** | **DATABASE MISSING / API MISSING** | No `BuyerProfile` or buyer-to-customer organization link exists (`Party` only has `CUSTOMER`, `VENDOR`, `BOTH`). Cannot create a Buyer linked to an existing Customer organization, assign multiple buyer contacts, or manage buyer purchase requirements without duplicating organizations. |
| **4. Vendor Master** | **PARTIALLY WORKING** | `POST /api/v1/org/parties` supports `VENDOR`, **but** lacks `VendorProfile` (category, GSTIN/PAN, payment terms, credit days, payable account, preferred vendor, minimum order value, delivery period, quality rating), `PartyBankAccount` (bank name, holder, account #, IFSC/SWIFT, branch), `PartyAddress` (registered/office/billing), `PartyContact`, `PartyDocument`, Edit (`PATCH`), Vendor Ledger, and tabbed Vendor Detail workspace. |

---

## 2. Full 30-Module Classification Matrix

| # | Module | Classification | What Exists Today | What Is Missing / Broken |
|---|---|---|---|---|
| **1** | **Founder Control Panel** | **PARTIALLY WORKING** | Tenant list/create/suspend/activate, module toggles, config version publish/rollback/diff, break-glass grant. | Rich Founder Dashboard KPIs, Client Edit, Subscription Plan CRUD, Platform Audit Log viewer, Feature-level config tree. |
| **2** | **Client Management** | **PARTIALLY WORKING** | Basic `Tenant` create & status toggle. | Full 4-section Client Master form, Edit Client, Client Detail workspace (Users, Subscription, Activity, Documents, Config). |
| **3** | **Organization & Master Data** | **PARTIALLY WORKING** | `Company`, `Branch`, `Department`, `Designation`, `CostCentre`, `FiscalYear`, `AccountingPeriod`, `ExchangeRate`, `UomConversion`, `Item`, `Party`, `NumberSeries` models + basic APIs & `SetupWizard`. | Dedicated UI CRUD screens for Branches, Departments, Designations, Cost/Profit Centres, Fiscal Years, Tax Codes, Items, UOMs, and Holiday Calendar. |
| **4** | **User Management & Security** | **PARTIALLY WORKING** | Argon2id login, rotating refresh tokens, `PolicyService`, `UsersAndRolesWorkspace.tsx`, `GET/POST /api/v1/iam/users`, `GET /api/v1/iam/roles`, session revoke. | Edit User, Role Permission Matrix editor UI, Field/Record-level permission UI, Access Delegation & Temporary Permission forms. |
| **5** | **Procurement & Purchase** | **PARTIALLY WORKING** | PO full workflow (Create, Submit, Approve, Reject, Post, Print), PR, RFQ & comparison, GRN, 3-Way Match Vendor Invoice, Vendor Payment. | Edit PO/PR, Purchase Return, Supplier Credit/Debit Notes, Supplier Ledger, Vendor Performance, full 2-column sticky-bar forms & tabbed detail pages. |
| **6** | **CRM & Sales** | **PARTIALLY WORKING** | CRM Leads, Immutable Quotations, Sales Orders (credit check + TaxEngine), Sales Invoices (`PrintLayout`), Customer Receipts, Credit Notes. | Lead conversion to Customer/Quote, Sales Return, Customer Debit Note, Delivery Planning, Salesperson Performance, tabbed Detail workspaces. |
| **7** | **Customer Management** | **PARTIALLY WORKING** | Basic `Party` (`CUSTOMER`) list & create. | Full normalized Customer Master (Contacts, Multiple Addresses, Credit Mgmt, Documents, Transactions, Ledger, Outstanding). |
| **8** | **Buyer Management** | **NOT IMPLEMENTED** | None (only `Party.partyType = CUSTOMER`). | `BuyerProfile` DB model, Buyer APIs, Buyer List/Create/Edit/Detail UI, Buyer-to-Customer organization linking. |
| **9** | **Vendor Management** | **PARTIALLY WORKING** | Basic `Party` (`VENDOR`) list & create. | Full normalized Vendor Master (Contacts, Addresses, Bank Details, Documents, PO/Invoice/Payment/Ledger/Performance tabs). |
| **10** | **Inventory & Warehouse** | **PARTIALLY WORKING** | Warehouses, `StockBalance` (row-locked), `StockLedgerEntry` (immutable), Transfers (`IN_TRANSIT`), Adjustments, Ledger Reconciliation. | Item Master CRUD UI, Zones/Racks/Bins, Batch/Expiry alerts, Stock Reservation UI, Min/Max reorder alerts. |
| **11** | **Production & Manufacturing** | **PARTIALLY WORKING** | `BomVersion`, `BomLine`, `ProductionOrder` create & complete (backflush + WIP + QUARANTINE). | BOM Builder UI, Work Centres, Machines, Routing, MRP, Scrap/Rework/Subcontracting UIs. |
| **12** | **Quality Control** | **PARTIALLY WORKING** | `QcInspection` (`QUARANTINE` → `AVAILABLE` / `REJECTED` + CAPA note) + Operations UI card. | Inspection Templates, Sampling Plans, Parameter tolerances, Quality Certificate Print/PDF. |
| **13** | **Packing & Labelling** | **PARTIALLY WORKING** | `PackingContainer` (Carton/Pallet, ZPL/PDF, audited reprint). | Packing Orders/Plans, Weight & Dimensions, Barcode/QR preview & print history UI. |
| **14** | **Dispatch & Logistics** | **PARTIALLY WORKING** | `DispatchShipment` (`PICKED` → `PACKED` → `QC_PASSED` → `GATE_PASS` → `DISPATCHED` → `DELIVERED`, E-Way Bill, POD). | Vehicle/Driver/Transporter masters, Freight calculation, Gate Pass Print/PDF. |
| **15** | **Finance & Accounting** | **PARTIALLY WORKING** | COA, `PostingService` (double-entry), Journal Entries + Reversals, Period Lock/Close, Trial Balance, P&L, Balance Sheet, Bank Rec, Fixed Assets, Budgets. | Payment/Receipt/Contra Vouchers UI, AP/AR Ageing reports, Cash Flow statement, Bank Rec & Fixed Asset UIs. |
| **16** | **Billing & GST** | **PARTIALLY WORKING** | `TaxEngineService` (effective-dated country rules), Sales Invoices, Credit Notes, Sandbox E-Invoice IRN. | Tax Master UI, Debit Notes, Proforma/Recurring Invoices, GSTIN/HSN/Place-of-Supply fields on UI. |
| **17** | **HRMS** | **PARTIALLY WORKING** | `EmployeeCategory`, `Employee` directory & registration, restricted field read logging (`RestrictedReadLog`). | Edit Employee, Designation/Department/Shift assignment UI, Documents & Bank details masked UI. |
| **18** | **Attendance** | **PARTIALLY WORKING** | `AttendanceLog` create & list (`PRESENT`, `HALF_DAY`, `ABSENT`, `HOLIDAY`, `WEEKLY_OFF`, hours, OT). | Bulk/Shift attendance grid, Attendance correction & supervisor approval workflow. |
| **19** | **Wage Management** | **PARTIALLY WORKING** | `PayScheme` (daily/weekly/monthly/hourly/piece-rate), `FormulaEngine` (safe AST parser), `PieceRateRecord`. | Wage Rule & Formula Builder UI with dry-run test preview, Piece-rate entry UI. |
| **20** | **Payroll** | **PARTIALLY WORKING** | `PayrollRun` create, calculate, approve/lock, `PayrollItem` payslips with `PrintLayout` PDF. | Bank payment advice export, Payroll register report, Accounting auto-post integration UI. |
| **21** | **Leave Management** | **PARTIALLY WORKING** | `LeaveType`, `LeaveBalance`, `LeaveApplication` + `WorkspaceModulesG1.tsx`. | Leave Policy rules, Leave Balance accrual UI, Calendar view, Leave Approval inbox integration. |
| **22** | **Employee Advances & Loans** | **PARTIALLY WORKING** | `EmployeeAdvance` model + payroll loan recovery deduction in `PayrollService`. | Advance/Loan request, approval, disbursement & employee ledger UI. |
| **23** | **Expense Management** | **PARTIALLY WORKING** | `ExpenseClaim` create & approve-post (`expense.controller.ts` + `WorkspaceModulesG1.tsx`). | Expense Categories, Receipt attachment upload, Reimbursement payment UI. |
| **24** | **Project Management** | **PARTIALLY WORKING** | `Project`, `ProjectTask`, Timesheet hours (`projects.controller.ts` + `WorkspaceModulesG1.tsx`). | Milestone tracking, Project Expense & Billing, Kanban/Gantt task view. |
| **25** | **Maintenance & Assets** | **PARTIALLY WORKING** | `FixedAsset` (Finance) + `MaintenanceWorkOrder` (`maintenance-docs.controller.ts` + `WorkspaceModulesG1.tsx`). | Preventive Maintenance Plans, Breakdown log, Spare Parts issue, Downtime tracking. |
| **26** | **Document Management** | **PARTIALLY WORKING** | `FileObject` (S3 2-step upload) + `DocumentRecord` (`maintenance-docs.controller.ts` + `WorkspaceModulesG1.tsx`). | Document Categories, Versioning, Expiry alerts, Entity attachment picker. |
| **27** | **Notifications** | **PARTIALLY WORKING** | `InAppNotification` model, `NotificationService` (PII scrub), Bell badge in top bar. | Notification Centre drawer UI, Mark-as-read, Email/SMS template settings. |
| **28** | **Audit & Compliance** | **FULLY WORKING** | Hash-chained `AuditEvent`, `RestrictedReadLog`, `DocumentLink`, `AuditEngagement`, `AuditFinding`, S1/S2 sign-off, `AuditorWorkspace.tsx`. | Minor: Audit sampling & management response UI. |
| **29** | **Reports & BI** | **PARTIALLY WORKING** | `ReportingService` dataset runner, CSV export, `ReportsWorkspace.tsx`, `DashboardWorkspace.tsx`. | Recharts interactive charts, Scheduled reports, Saved report templates, PDF/Excel export. |
| **30** | **Workflow & Approval Engine** | **PARTIALLY WORKING** | `ApprovalInstance`, `ApprovalStep`, `ApprovalInbox.tsx` (approve/reject). | Configurable multi-level Approval Workflow Builder UI (amount thresholds, maker-checker rules). |

---

## 3. UI/UX Redesign Audit Findings

- **Current Shell (`App.tsx`):** Flat single-level sidebar without expandable module groups, favorites, or recently visited pages; no Company/Branch switcher in top bar; no breadcrumbs.
- **Current Dashboards (`DashboardWorkspace.tsx`):** Single generic 4-KPI card grid; no role-based Founder vs Management vs Operational dashboards, no Recharts visualizations.
- **Current Listing Pages:** Basic HTML tables without unified search, date-range/advanced filters, column visibility toggles, bulk selection, pagination/page-size selector, or consistent row action menus.
- **Current Forms & Detail Pages:** Single-column inline cards instead of 2-column sectioned forms with sticky action bars and tabbed detail workspaces (Overview, Contacts, Addresses, Financial, Documents, Transactions, Audit).

---

## 4. Phased Recovery & Redesign Plan (Aligned to Part 8)

1. **Phase 1 (Current — Complete):** System Audit & Gap Report (`03-system-audit-and-gap-report.md`).
2. **Phase 2 — Critical Master Data Repair:** Normalized `PartyContact`, `PartyAddress`, `PartyBankAccount`, `PartyDocument`, `CustomerProfile`, `VendorProfile`, `BuyerProfile`, and extended `Tenant` profile; full CRUD APIs + UIs for **Client**, **Customer**, **Buyer**, and **Vendor** + integration with PO/SO/RFQ/Quotes/Ledgers + 17 acceptance tests.
3. **Phase 3 — Complete UI/UX Redesign:** New enterprise design system, collapsible grouped/searchable sidebar + favorites/recents, top bar with company/branch switcher & breadcrumbs, role-based dashboards with Recharts, upgraded `DataTable` (search, filters, sort, pagination, column visibility, bulk select, export/print), 2-column sticky-bar forms, tabbed detail workspaces.
4. **Phase 4 — Complete Module Development:** Close remaining missing forms/APIs/reports across Org, Procurement, Sales, Inventory, Production/QC/Packing/Dispatch, Finance/GST, HRMS/Attendance/Wages/Payroll/Leave/Loans, Expense, Projects, Maintenance, Docs, Notifications, Workflow Builder.
5. **Phase 5 — Testing & Quality Assurance:** Unit, Integration, API, Playwright E2E, PostgreSQL RLS, Permission, Tenant Isolation, Responsive, OWASP checks.
6. **Phase 6 — Final Verification:** Feature-by-feature completion report.
