# Phase 4 Test Report (`phase-4-report.md`)

**Date:** 2026-12-09
**Scope:** Inventory & Warehouse (`Warehouse`, `StockBalance`, immutable `StockLedgerEntry`, transfers) and Procurement (`GoodsReceipt`, `VendorInvoice`, 3-way match).

| Test ID | Module | Scenario | Preconditions | Data | Steps | Expected | Actual | Pass/Fail | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `T-P4-01` | `inventory` | Weighted average cost & stock-to-ledger reconciliation | `wh-1`, `wh-2`, `allowNegativeStock: false` | 10 @ 100 + 10 @ 200 → transfer 15 | `recordMovement` × 2 → `transferStock` → `reconcileStockToLedger` | `reconciled: true`, `wh-1 = 5.000000`, `wh-2 = 15.000000` | Passed | **Pass** | S1 | `apps/api/src/modules/inventory/inventory.service.test.ts` |
| `T-P4-02` | `inventory` | Concurrent stock issue cannot oversell | 20 units available | Two parallel `transferStock` of 15 units | `Promise.allSettled([transfer1, transfer2])` | 1 fulfilled, 1 rejected (`INSUFFICIENT_STOCK`) | Passed | **Pass** | S1 | `apps/api/src/modules/inventory/inventory.service.test.ts` |
| `T-P4-03` | `procurement` | GRN & 3-way match tolerance | Approved PO, GRN value `1000.0000` | Billed `1050` (>2%) & `1015` (<=2%) | `createGrn` → `createVendorInvoice` | `1050` rejected (`THREE_WAY_MATCH_FAILED`); `1015` posted | Passed | **Pass** | S1 | `apps/api/src/modules/procurement/grn-invoice.service.test.ts` |
| `T-P4-04` | `web` | Inventory & Warehouse UI build | Vite + TS | N/A | `tsc --noEmit && vite build` | Clean build | Built (`358.52 kB`) | **Pass** | S3 | `apps/web/src/features/inventory/InventoryWorkspace.tsx` |
