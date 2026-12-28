# Universal Manufacturing ERP — Complete Audit & Production Validation Report (Phase 15)

**Date:** 2026-12-28  
**Environment:** Local Enterprise Staging (`apps/api` on `:3000`, `apps/web` on `:5173` / `:4173`, PostgreSQL 16 on `:5433`, Redis 7 on `:6379`)

---

## A. Application Audit & Critical Root Causes Fixed

| Defect / Gap | Severity | Root Cause Found | Resolution Applied |
|---|---|---|---|
| **Purchase Order, GRN, Sales Order & Journal Posting `500` Crash** | Critical | `PurchaseOrderService`, `GrnInvoiceService`, `SalesService`, and `PostingService` passed `tenantId` inside Prisma 6.19 nested `lines: { create: [...] }` payloads, causing `Unknown argument 'tenantId'` at runtime. | Removed `tenantId` from nested `lines.create` objects in `purchase-order.service.ts`, `grn-invoice.service.ts`, `sales.service.ts`, and `posting.service.ts` (Prisma inherits `tenantId` from parent relation). |
| **Missing `NumberSeries` `500` Crash on Sales/GRN/Production** | Critical | `NumberSeriesService.allocateNext` threw an unhandled `Error` (`500`) whenever a company/fiscal year lacked a pre-seeded series row (e.g. `SALES_ORDER`, `SALES_INVOICE`, `GOODS_RECEIPT`). | Updated `NumberSeriesService.allocateNext` to auto-provision a default gap-free series (`ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE`) inside the active transaction. |
| **GRN -> QC Stock Status Mismatch** | High | `GrnInvoiceService` placed received stock into `QC_PENDING`, while `OperationsService.recordQcInspection` deducted from `QUARANTINE`, blocking QC release (`409 INSUFFICIENT_STOCK`). | Standardized `GrnInvoiceService` to use `QUARANTINE` (matching `stockStatusSchema`). |
| **Tablet (`768×1024`) & Mobile (`360×800`, `390×844`) Horizontal Overflow** | High | Fixed `w-64` sidebar at `768px` and 12 unwrapped raw `<table>` elements caused `scrollWidth > clientWidth` on mobile/tablet. | Converted sidebar to a `lg:` (`1024px`) slide-over drawer with backdrop in `App.tsx`; wrapped all 12 tables in `overflow-x-auto`. |
| **Dark Theme Surface Inconsistency** | Medium | Hardcoded `bg-white`, `text-slate-900`, `border-slate-200` classes ignored `theme === 'dark'`. | Added `.dark` CSS variable + surface/border/input rules in `apps/web/src/index.css` and `document.documentElement.classList.toggle('dark')`. |
| **Limited Role Dashboards** | Medium | Only 5 role dashboards existed (`Executive`, `Purchase`, `Production`, `Warehouse`, `HR`). | Expanded `DashboardWorkspace.tsx` to **10 live DB-backed role dashboards** (`MD/Executive`, `CFO/Finance`, `Sales & CRM`, `Purchase`, `Production`, `Warehouse`, `QC & Maint`, `HR & Payroll`, `Security & Front Office`, `Employee ESS`). |

---

## B. UI/UX & Responsive Validation (`Playwright` + `axe-core`)

Verified via `pnpm --filter @custom-erp/web test:e2e` (**14/14 passed in 30.6s** across `desktop-chromium` and `mobile-chromium`):
- **Accessibility:** Zero `critical` or `serious` WCAG 2.0/2.1 AA violations (`axe-core`).
- **Viewports Tested (Zero Horizontal Overflow):**
  - Desktop `1920 × 1080`: **PASS**
  - Laptop `1366 × 768`: **PASS**
  - Tablet `768 × 1024`: **PASS**
  - Mobile `390 × 844`: **PASS**
  - Small Mobile `360 × 800`: **PASS**
- **Interactive Flows:** Single-tenant sign-in, role dashboard tab switching, dark/light theme toggle, and mobile navigation drawer all verified.

---

## C. Live End-to-End Business Use Case & RBAC Validation

Seeded realistic manufacturing dataset via `pnpm --filter @custom-erp/db seed:manufacturing` (2 factories `FACTORY-01`/`FACTORY-02`, 3 warehouses `RM-WH-01`/`FG-WH-01`/`QC-QUAR-01` with bins, 8 departments, 9 designations, 9 employees, `RM-STEEL-01`/`RM-BOLT-01`/`FG-PUMP-500`, BOM `V1.0`, `WorkCentre`, `Machine`, `GST-18` tax rule, `TEST-VEND-01`, `TEST-CUST-01`, `SECURITY_GUARD` & `approver.test` users) and executed **22 live HTTP API + DB checks** (**22/22 passed**):

| Check ID | Scenario | Result |
|---|---|---|
| `SEC-01` | Unauthenticated PO list blocked (`401`) | **PASS** (`401`) |
| `RBAC-01` | `SECURITY_GUARD` denied HRMS Payroll (`403`) | **PASS** (`403`) |
| `RBAC-02` | `SECURITY_GUARD` denied Finance Journals (`403`) | **PASS** (`403`) |
| `RBAC-03` | `SECURITY_GUARD` allowed Security Gate Passes (`200`) | **PASS** (`200`) |
| `RBAC-04` | Segregation of Duties blocks self-approval on PO (`403`) | **PASS** (`403`) |
| `VAL-01` | Negative PO quantity (`-5`) rejected by backend Zod validation | **PASS** (`422`) |
| `UC1-01` | HRMS Payroll Run create & calculate | **PASS** (`201` / `200`) |
| `UC2-01..02` | CRM Lead & Sales Order creation | **PASS** (`201`) |
| `UC3-01..03` | PO -> Submit -> Second-User Approve -> Post -> GRN (`GRN-00008`) | **PASS** (`201`) |
| `UC6-01` | QC Inspection releases material from `QUARANTINE` to `AVAILABLE` | **PASS** (`201`) |
| `UC4-01` | Production Order create & complete (`FG-PUMP-500`) | **PASS** (`201`) |
| `UC7-01` | Sales Invoice without `taxCodeId` computes `0` tax (GST optional) | **PASS** (`201`, total `29000`) |
| `UC8-01` | Double-Entry Trial Balance reconciled (`Debit === Credit`) | **PASS** (`DR=171200.00`, `CR=171200.00`) |
| `UC9-01..02` | Visitor Gate Pass check-in/out & Reception double-booking conflict (`409`) | **PASS** (`201` / `409`) |

---

## D. Database Integrity & Automated Regression Summary

- **PostgreSQL Reconciliation:**
  - `app.journal_lines`: `32` rows, `sum(debit_base) = 171200.0000`, `sum(credit_base) = 171200.0000` (`0.0000` variance).
  - `app.stock_balances`: `11` lots, `1496.000000` total units, `0` negative balances.
  - `audit.audit_events`: `101` immutable audit log records.
- **Typecheck & Architecture Boundaries:** `pnpm -r --if-present typecheck` + `dependency-cruiser` passed (`130` modules, `459` dependencies, `0` violations).
- **Unit & Service Tests:** `pnpm -r --if-present test` passed (`45/45`: `9` across `packages/*`, `36` across `26` test files in `apps/api`).
- **Hardware & Offline Note:** Hardware peripherals (weighbridges, barcode/QR scanners, biometric devices) and full offline network-disconnect sync remain validated via simulated/local-queue API contracts (`offline/syncDb.ts`, `WeighmentService`) rather than physical USB/COM-port hardware.

---

## E. Production-Readiness Verdict

**Status:** **READY FOR STAGING / CONTROLLED PRODUCTION** (core ERP workflows, RBAC, Segregation of Duties, double-entry accounting, stock ledger, responsive UI, and automated regression suites verified).  
**Remaining Operational Pre-Flight:** Configure production `.env` secrets, HTTPS/Nginx reverse proxy, automated PostgreSQL backups per [backup-restore-runbook.md](operations/backup-restore-runbook.md), and physical edge-agent pairing if connecting serial weighbridges or biometric terminals.
