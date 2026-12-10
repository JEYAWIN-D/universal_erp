# Implementation Gap Report (`01-implementation-gap-report.md`)

**Date:** 2026-12-10
**Scope:** Full audit of `D:\dasa\projects\custom_erp\custom_erp` against the **Universal ERP – Complete Enterprise Software Development Master Prompt (Parts 1–16)**.

---

## 1. Repository & Stack Baseline

- **Monorepo:** `pnpm` + Turborepo (`apps/api`, `apps/worker`, `apps/web`, `packages/db`, `packages/shared-types`, `packages/validation`, `packages/configuration`, `packages/ui`, `packages/api-client`).
- **Database & Security:** PostgreSQL 16 (`platform`, `app`, `audit`, `reporting` schemas), Prisma 6, 9 RLS/trigger migrations (`0001`–`0009`), Argon2id + JWT + rotating refresh with reuse detection, `PolicyService` deny-by-default RBAC, `dependency-cruiser` (85 modules, 0 violations).
- **Current Test Status:** `30/30` unit/service tests passing, `5/5` tenant-isolation fuzz tests passing, `1/1` live PostgreSQL RLS/trigger integration test written (`pnpm test:pg`).

---

## 2. Module-by-Module Gap Assessment (Modules 1–21)

| Module | Status | Implemented in Repo | Gaps vs. Master Prompt |
| :--- | :--- | :--- | :--- |
| **1. Founder Control Panel** | **Partial** | Tenant CRUD, `ACTIVE`/`SUSPENDED`, module toggles + dependency check, `ConfigVersion` draft/publish/rollback/diff, 4h Break-Glass, `#6D28D9` Platform Mode UI. | Missing full 30-field Client Form, Submodule/Feature-level tree builder, Branding/Logo configurator, Subscription/Billing plan CRUD, Platform Audit Log viewer. |
| **2. Organization & Master Data** | **Partial** | `Company`, `Branch`, `Department`, `Designation`, `CostCentre`, `FiscalYear`, `AccountingPeriod`, `ExchangeRate`, `UomConversion`, `Item`, `Party`, `NumberSeries`. | Missing dedicated UI CRUD screens for Department, Designation, Cost/Profit Centre, Zone/Rack/Bin, Holiday Calendar, Payment/Delivery Terms, and Master Impact Analysis before delete. |
| **3. User Management & Security** | **Partial** | `User`, `Role`, `RolePermission`, `UserRole`, `DeviceSession`, Auth Login/Refresh/Logout, `PolicyService` (scope + approval limit + maker-checker). | Missing User Management UI (`Create/Edit User`, Role Assignment, Field/Record Permission Matrix UI, Session Revocation UI, Access Delegation UI). |
| **4. Procurement & Purchase** | **Partial** | `PurchaseRequisition`, `RequestForQuotation`, `VendorQuotation` (revisions + compare), `PurchaseOrder` (full workflow + UI), `GoodsReceipt`, `VendorInvoice` (3-way match), `VendorPayment`. | Missing UI screens for PR, RFQ/Comparison, GRN, Vendor Invoice, Purchase Return, Supplier Ledger, and 5-section Print/PDF layout. |
| **5. Sales & CRM** | **Partial** | `CrmLead`, `SalesQuotation` (revisions), `SalesOrder` (credit check), `SalesInvoice`, `CustomerReceipt`, `CreditNote`, `TaxEngine`, Sales Invoice UI. | Missing CRM Lead/Opportunity UI, Sales Quotation UI, Sales Order Create UI, Sales Return, Customer Ledger, and Delivery Planning. |
| **6. Inventory & Warehouse** | **Partial** | `Warehouse`, `StockBalance` (row-locked), `StockLedgerEntry` (immutable), `IN_TRANSIT` transfers, reconciliation, Inventory UI. | Missing Stock Adjustment, Physical Stock Count UI, Batch/Expiry alerts UI, Zones/Racks/Bins, and FEFO/FIFO lot selector. |
| **7. Production & Manufacturing** | **Partial** | `BomVersion`, `BomLine`, `ProductionOrder` (backflush + WIP costing + QUARANTINE receipt). | Missing Routing, Work Centres, Machines, MRP, Operation-level tracking UI, Subcontracting, and Production Order Create/Complete UI. |
| **8. Quality Control** | **Partial** | `QcInspection` (`QUARANTINE` → `AVAILABLE` / `REJECTED` + CAPA note). | Missing Inspection Templates, Sampling Plans, Parameter tolerances, Rework Order, Quality Certificate PDF, and QC UI. |
| **9. Packing & Labelling** | **Partial** | `PackingContainer` (carton/pallet hierarchy, unique serial, ZPL/PDF format, audited reprint). | Missing Packing Plan, Weight/Dimensions, Barcode/QR template preview & print history UI. |
| **10. Dispatch & Logistics** | **Partial** | `DispatchShipment` (`PICKED` → `PACKED` → `QC_PASSED` → `GATE_PASS` → `DISPATCHED` → `DELIVERED` / `FAILED_RESCHEDULED`, E-Way bill, POD). | Missing Vehicle/Driver/Transporter masters, Freight calculation, and interactive Dispatch Gate Pass / POD UI. |
| **11. Finance & Accounting** | **Partial** | `Account`, `PostingService`, Manual Journals, Reversals, Period Lock/Close, Trial Balance, P&L, Balance Sheet, Bank Rec, Fixed Assets, Budgets, Finance UI. | Missing Payment/Receipt/Contra Vouchers UI, AP/AR Ageing reports, Cash Flow statement, Bank Rec UI, Fixed Assets & Budgets UI. |
| **12. Billing, GST & Taxation** | **Partial** | `TaxEngineService` (country-pack effective-dated rules), Sandbox E-Invoice IRN generation, Sales Invoices & Credit Notes. | Missing Debit Notes, Proforma/Export/Recurring Invoices, GSTIN/HSN/Place-of-Supply UI, and PDF/A4 Invoice Print template. |
| **13. HRMS, Wages & Payroll** | **Partial** | `EmployeeCategory`, `PayScheme` (daily/weekly/monthly/hourly/piece-rate), `FormulaEngine`, `AttendanceLog`, `PieceRateRecord`, `EmployeeAdvance`, `PayrollRun` locking, restricted-read logs. | Missing Employee Registration/Directory UI, Attendance Entry & Biometric Import UI, Wage Rule Builder UI, Loan Disbursement UI, and Payslip PDF. |
| **14. Leave & Performance** | **Not Started** | None yet. | Need `LeaveType`, `LeavePolicy`, `LeaveBalance`, `LeaveApplication`, `PerformanceReview` / `KPI` / `Appraisal` models, APIs, and UI. |
| **15. Expense Management** | **Not Started** | None yet. | Need `ExpenseCategory`, `ExpenseClaim`, `ExpenseApproval`, `Reimbursement` models, APIs (posting to Finance), and UI. |
| **16. Project & Task Management** | **Not Started** | None yet. | Need `Project`, `ProjectTask`, `Milestone`, `Timesheet`, `ProjectExpense` models, APIs, and UI. |
| **17. Maintenance & Asset Mgmt** | **Partial** | `FixedAsset` (cost, depreciation) exists in Finance. | Need `MaintenancePlan`, `MaintenanceWorkOrder`, `BreakdownEntry`, `SparePartsIssue`, `DowntimeEntry` models, APIs, and UI. |
| **18. Document Management** | **Partial** | `FileObject` (two-step S3 upload, SHA-256, AV status). | Need `DocumentRegister`, `DocumentCategory`, `DocumentVersion`, `DocumentExpiry`, and Document Management UI. |
| **19. Notifications & Comm.** | **Partial** | `NotificationService` (PII scrub), `InAppNotification` model & API, Bell icon. | Need Email/SMS template management, Escalation/Reminder rules, and Notification Centre drawer UI. |
| **20. Audit & Compliance** | **Done / Partial** | Hash-chained `audit_events`, `restricted_read_logs`, `document_links`, `AuditEngagement`, `AuditFinding`, S1/S2 sign-off gate, Auditor UI. | Need Audit Checklist, Transaction Sampling, and Re-audit / Management Response UI. |
| **21. Reporting & BI** | **Partial** | Curated Report Builder (`ReportingService` + `ReportsWorkspace` CSV export), `DashboardWorkspace` KPIs. | Need Recharts visualizations, Scheduled Reports, Saved Templates, PDF/Excel export, and Module-specific report packs. |
| **Universal Capabilities** | **Partial** | `CustomFieldDefinition`/`Value`, `DynamicCustomFields`, `DocumentLink` chain. | Need **Universal Global Search API** (`GET /api/v1/search?q=`), **Print / PDF Template Engine** (A4/A5/Thermal), and **Playwright E2E + Axe QA Suite**. |

---

## 3. Recommended Phased Continuation Plan

Per Part 13 & Part 16, rather than modifying everything at once, we propose closing the remaining gaps in **4 controlled phases**, stopping at each gate for your verification:

1. **Gap Phase G1 — New Modules (Modules 14–18):** Leave & Performance (`hrms`), Expense Management (`finance`/`expenses`), Project & Task Management (`projects`), Maintenance & Asset Work Orders (`maintenance`), and Document Register/Versioning (`documents`), with Prisma schema, RLS migration `0010`, APIs, and unit tests.
2. **Gap Phase G2 — Universal Search, Print/PDF Engine & User/Master Admin UIs:** Global Search (`GET /api/v1/search?q=`), A4/Thermal Print/PDF layout engine, User & Role Permission Matrix UI, and Organization Master CRUD UIs.
3. **Gap Phase G3 — Full 5-Section Forms & Missing Sub-Screen UIs:** Complete the interactive UIs for Procurement (PR, RFQ, GRN, Vendor Invoice), Sales/CRM (Leads, Quotes, Orders), Inventory (Counts, Adjustments), Production/QC/Dispatch, and HRMS (Employee Registration, Attendance, Payslip PDF).
4. **Gap Phase G4 — Playwright E2E, Accessibility (`axe`) & Form-by-Form QA:** Automated browser E2E suite across desktop/mobile breakpoints + Part 12.2 Form-by-Form QA evidence report.
