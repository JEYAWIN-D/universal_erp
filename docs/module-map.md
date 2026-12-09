# Module Map (`module-map.md`)

All backend modules live under `apps/api/src/modules/` and map 1:1 to frontend feature folders under `apps/web/src/features/`.

## 1. Release Phasing & Module Matrix

| Module | Code | Release | Responsibility | Public Service / Events |
| :--- | :--- | :--- | :--- | :--- |
| **Platform & Founder** | `platform` | R1 | Tenants, ERP instances, plans, module toggles, config versions, break-glass grants, usage metering. | `PlatformConfigService`, `BreakGlassService` |
| **Identity & Access** | `iam` | R1 | Auth (Argon2id, JWT, rotating refresh, TOTP MFA, device sessions), RBAC `PolicyService`, delegations, maker-checker. | `PolicyService`, `AuthService` |
| **Organization & Master Data** | `org` | R1 | Companies, branches, departments, warehouses, UoMs & conversions, currencies & FX rates, items, parties (vendors/customers), COA templates. | `OrgLookupService`, `CurrencyService`, `UomService` |
| **Configuration & Custom Fields** | `config` | R1 | Tier 2 form/label/visibility/validation rules, Tier 3 `custom_field_definition` & typed values, number series. | `ConfigService`, `NumberSeriesService` |
| **Workflow & Approvals** | `workflow` | R1 (basic), R2 (advanced) | Configurable state machines, approval instances/steps, inbox, escalation, delegation. | `WorkflowService`, `workflow.approved` |
| **Audit & Document Links** | `audit` | R1 | Append-only hash-chained `audit_event`, restricted-read logs, `document_link` chain. | `AuditService`, `DocumentLinkService` |
| **Finance Core** | `finance` | R1 | Chart of accounts, fiscal years, accounting periods, `PostingService`, journals, bank reconciliation, trial balance, P&L, balance sheet. | `PostingService`, `PeriodService` |
| **Procurement** | `procurement` | R1 | Requisitions, RFQs, quotation comparisons (immutable revisions), POs, GRNs, 3-way match, vendor invoices, payments. | `ProcurementService`, `po.posted`, `grn.posted` |
| **Inventory & Warehouse** | `inventory` | R1 | `StockBalance`, `StockLedgerEntry` (FIFO/Weighted Avg/FEFO), batches/serials, stock status, transfers (in-transit), physical counts. | `InventoryService`, `StockReservationService` |
| **Sales & Billing** | `sales` | R1 | Quotations, sales orders, credit-limit checks, stock reservations, deliveries, sales invoices, credit/debit notes, receipts, `TaxEngine`. | `SalesService`, `TaxEngine`, `invoice.posted` |
| **HRMS & Payroll** | `hrms` | R1 | Employee categories, pay schemes, attendance (manual/biometric/API), piece-rate/weight records, `FormulaEngine`, payroll runs, advances/loans, statutory packs. | `PayrollService`, `AttendanceService` |
| **Reporting & Dashboards** | `reporting` | R1 (core), R2 (builder) | Report registry, role dashboards, async exports (PDF/Excel/CSV) with signed URLs, curated views (R2). | `ReportingService`, `ExportService` |
| **Files & Imports** | `files` | R1 | Two-step S3 signed uploads, MIME/checksum/AV hook, `ImportBatch` with dry-run & rollback. | `FileService`, `ImportService` |
| **Notifications** | `notifications` | R1 (in-app/email), R2 (SMS/WA/push) | In-app, email, push, SMS, WhatsApp adapters; tenant templates; daily digest. | `NotificationService` |
| **Production** | `production` | R2 | BOM versions, production orders, manual/backflush issue, scrap/yield/rework, WIP costing. | `ProductionService` |
| **Quality Control** | `qc` | R2 | Inspection templates, sampling plans, tolerances, auto stock-status transition, CAPA. | `QcService` |
| **Packing & Labelling** | `packing` | R2 | Carton/pallet hierarchy, unique serialized labels (PDF/ZPL), logged reprints. | `PackingService` |
| **Dispatch & Logistics** | `dispatch` | R2 | Pick → pack → QC → gate pass → e-way bill → delivery → POD, failed/rescheduled delivery. | `DispatchService` |
| **E-Invoicing & Integrations** | `integrations` | R2 | Provider-adapter for GST e-invoice/e-way bill (sandbox + prod), HMAC outbound webhooks. | `EInvoiceAdapter`, `WebhookService` |
| **Fixed Assets & Budgets** | `assets` | R2 | Asset register, depreciation schedules, cost-center budgets & variance. | `AssetService`, `BudgetService` |
| **Auditor Workspace & SSO** | `governance` | R3 | Audit planning, checklists, sampling, findings/CAPA sign-off, OIDC/SAML SSO, analytics. | `AuditorWorkspaceService`, `SsoService` |

---

## 2. Dependency Rules (Enforced by `dependency-cruiser`)

```text
platform ──► (no tenant domain imports)
iam, config, audit, files ──► foundational (may be imported by all domain modules)
workflow ──► iam, audit, notifications
finance ──► org, config, audit
inventory ──► org, config, audit, finance (PostingService only)
procurement ──► org, config, workflow, inventory, finance (PostingService), audit
sales ──► org, config, workflow, inventory, finance (PostingService), audit
hrms ──► org, config, workflow, finance (PostingService), audit
reporting ──► reads reporting.* views or read-only query services (never mutates domain tables)
```

No circular dependencies are permitted between modules.
