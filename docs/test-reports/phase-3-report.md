# Phase 3 Test Report (`phase-3-report.md`)

**Date:** 2026-12-09
**Scope:** Organization Master Data (`org`) and Finance Core (`finance`: COA, Period Lock/Close, Manual Journals, Reversals, Ledger-Derived Trial Balance).

| Test ID | Module | Scenario | Preconditions | Data | Steps | Expected | Actual | Pass/Fail | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `T-P3-01` | `finance` | Unbalanced journal rejection | `PostingService` + `decimal.js` | Debit `1000` vs Credit `900` | Call `postManualJournal` | Throws `UNBALANCED_JOURNAL` | Passed | **Pass** | S1 | `apps/api/src/modules/finance/finance.service.test.ts` |
| `T-P3-02` | `finance` | Trial balance reconciliation & journal reversal | Posted `2500.0000` journal | `acc-5000` & `acc-1000` | `getTrialBalance` → `reverseJournal` → `getTrialBalance` | `isBalanced: true`, `debitTotal == creditTotal`, net balances `0.0000` after reversal | Passed | **Pass** | S1 | `apps/api/src/modules/finance/finance.service.test.ts` |
| `T-P3-03` | `finance` | Closed period guard | Period set to `CLOSED` | Reopen attempt + late journal | `setPeriodStatus(OPEN)` & `postManualJournal` | Both rejected (`PERIOD_CLOSED`, `PERIOD_NOT_OPEN`) | Passed | **Pass** | S1 | `apps/api/src/modules/finance/finance.service.test.ts` |
| `T-P3-04` | `security` | Cross-tenant journal reversal returns `404` | Tenant B actor | Tenant A journal ID | Call `reverseJournal` | Throws `NotFoundException` (`404`) | 3/3 passed | **Pass** | S1 | `apps/api/src/test/tenant-isolation.fuzz.test.ts` |
| `T-P3-05` | `web` | Finance & Trial Balance UI build | Vite + TS | N/A | `tsc --noEmit && vite build` | Clean build | Built (`355.80 kB`) | **Pass** | S3 | `apps/web/src/features/finance/FinanceWorkspace.tsx` |
