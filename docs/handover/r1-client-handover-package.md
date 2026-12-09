# R1 Client Handover Package (`r1-client-handover-package.md`)

**Release:** R1 — Sellable Core
**Date:** 2026-12-09

## 1. Platform Ownership & Architecture
- The Founder retains ownership and control of the shared multi-tenant platform (`platform` schema, `/platform/*` Founder Control Panel).
- Client data is strictly isolated in `app` and `audit` schemas via PostgreSQL Row-Level Security (`tenant_id`).
- Client data ownership, export, retention, and offboarding follow the commercial agreement and [backup-restore-runbook.md](file:///D:/dasa/projects/custom_erp/custom_erp/docs/operations/backup-restore-runbook.md).

## 2. Enabled R1 Modules & Workflows
- **Platform & Founder Panel:** Tenant provisioning, plan limits, immutable `ConfigVersion` publish/rollback, module dependency checks, 4-hour audited Break-Glass access.
- **Organization & Setup:** 6-step Setup Wizard, Companies, Branches, Fiscal Years, Accounting Periods, Exchange Rates, UoM Conversions, Items, Parties.
- **Finance Core:** Chart of Accounts, `PostingService` (double-entry), Period Lock/Close, Manual Journals & Reversals, Ledger-Derived Trial Balance.
- **Procurement & Inventory:** Purchase Orders (`DRAFT → SUBMITTED → APPROVED → POSTED`), GRNs, 3-Way Match Vendor Invoices, Row-Locked `StockBalance`, Immutable `StockLedgerEntry`, `IN_TRANSIT` Transfers.
- **Sales & Billing:** Country-Pack `TaxEngine`, Sales Orders (credit-limit check), Sales Invoices, Customer Receipts, Credit Notes.
- **HRMS & Payroll:** Data-driven `EmployeeCategory` & `PayScheme` (daily, monthly, hourly, piece-rate/weight harvest), Safe `FormulaEngine`, `PayrollRun` locking, Advance/Loan recovery caps, Restricted-field read logging.

## 3. Role & Permission Matrix
See [permission-matrix.md](file:///D:/dasa/projects/custom_erp/custom_erp/docs/permission-matrix.md) for all role templates (`TENANT_ADMIN`, `PURCHASE_OFFICER`, `PURCHASE_MANAGER`, `ACCOUNTANT`, `HR_OFFICER`, etc.).

## 4. API & Documentation Links
- **OpenAPI / Swagger UI:** `GET /api/docs` (when `apps/api` is running)
- **API Standards:** [api-standards.md](file:///D:/dasa/projects/custom_erp/custom_erp/docs/api-standards.md)
- **Database Design:** [database-design.md](file:///D:/dasa/projects/custom_erp/custom_erp/docs/database-design.md)
- **Glossary:** [glossary.md](file:///D:/dasa/projects/custom_erp/custom_erp/docs/glossary.md)

## 5. Known Limitations & R2/R3 Roadmap
- **R1 Environment Items:** Live PostgreSQL RLS integration tests, `k6` load test execution, and OWASP ZAP scan must be run against a live Docker/staging environment before production go-live.
- **Statutory Packs:** India COA, GST, and Payroll statutory packs are configuration data marked `needs_legal_review: true` / `needs_accountant_signoff: true`.
- **R2 Scope (Next):** Production (BOM/WIP), Quality Control, Packing & Labelling, Dispatch & Logistics, Advanced Workflow Engine, E-Invoicing/E-Way Bill Adapters, Custom Report Builder, Fixed Assets & Budgets.
- **R3 Scope:** Auditor Workspace, Advanced Analytics, OIDC/SAML SSO, Native Android & iOS Applications.
