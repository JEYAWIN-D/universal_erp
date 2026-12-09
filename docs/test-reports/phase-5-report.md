# Phase 5 Test Report (`phase-5-report.md`)

**Date:** 2026-12-09
**Scope:** Country-Pack `TaxEngine`, Sales Orders (credit-limit check), Sales Invoices, Credit Notes, and Customer Receipts.

| Test ID | Module | Scenario | Preconditions | Data | Steps | Expected | Actual | Pass/Fail | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `T-P5-01` | `sales` | Country-pack `TaxEngine` (CGST 9% + SGST 9%) & discount calculation | `tax-gst-18` rule effective | `10 * 200`, `10%` discount | `createSalesOrder` | Subtotal `1800.0000`, Tax `324.0000`, Total `2124.0000` | Passed | **Pass** | S1 | `apps/api/src/modules/sales/sales.service.test.ts` |
| `T-P5-02` | `sales` | Customer credit-limit enforcement | Credit limit `5000.0000` | Order total `11800.0000` | `createSalesOrder` | Rejected (`CREDIT_LIMIT_EXCEEDED`) | Passed | **Pass** | S1 | `apps/api/src/modules/sales/sales.service.test.ts` |
| `T-P5-03` | `sales` | Invoice-to-Receipt flow & overpayment guard | Approved SO `2124.0000` | Partial `1000`, Overpay `1500`, Final `1124` | `createSalesInvoice` → `createCustomerReceipt` × 3 | Partial leaves `1124.0000`; `1500` rejected; `1124` settles to `0.0000` | Passed | **Pass** | S1 | `apps/api/src/modules/sales/sales.service.test.ts` |
| `T-P5-04` | `security` | Cross-tenant receipt on Tenant A Sales Invoice returns `404` | Tenant B actor | Tenant A invoice ID | `createCustomerReceipt` | Throws `NotFoundException` (`404`) | 4/4 passed | **Pass** | S1 | `apps/api/src/test/tenant-isolation.fuzz.test.ts` |
| `T-P5-05` | `web` | Sales & Billing UI build | Vite + TS | N/A | `tsc --noEmit && vite build` | Clean build | Built (`361.36 kB`) | **Pass** | S3 | `apps/web/src/features/sales/SalesWorkspace.tsx` |
