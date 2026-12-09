# Phase 6 Test Report (`phase-6-report.md`)

**Date:** 2026-12-09
**Scope:** HRMS & Payroll (`EmployeeCategory`, `PayScheme`, `AttendanceLog`, `PieceRateRecord`, `EmployeeAdvance`, `PayrollRun`, `PayrollItem`, restricted-read logging).
**Accountant Sign-Off:** Golden cases marked `needs_accountant_signoff: true`.

| Test ID | Module | Scenario | Preconditions | Data | Steps | Expected | Actual | Pass/Fail | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `T-P6-01` | `hrms` | Daily-wage + half-day + overtime + 50% loan recovery cap | `cat-daily`, `500/day`, `1000` advance | 1 present + 1 half-day + 2h OT | `calculatePayrollRun` | Base `750.0000`, OT `187.5000`, Loan `468.7500`, Net `468.7500` | Passed | **Pass** | S1 | `apps/api/src/modules/hrms/payroll.service.test.ts` |
| `T-P6-02` | `hrms` | Piece-rate weight-based harvest plucking | `cat-piece` | `45.5 kg @ 22.0000` | `calculatePayrollRun` | Base `1001.0000`, Net `1001.0000` | Passed | **Pass** | S1 | `apps/api/src/modules/hrms/payroll.service.test.ts` |
| `T-P6-03` | `hrms` | Monthly salaried + 12% statutory deduction | `cat-monthly`, `IN_STATUTORY_V1` | `30000.0000` | `calculatePayrollRun` | Deduction `3600.0000`, Net `26400.0000` | Passed | **Pass** | S1 | `apps/api/src/modules/hrms/payroll.service.test.ts` |
| `T-P6-04` | `hrms` | Duplicate run prevention, maker-checker, & lock immutability | `2026-12` REGULAR run | Second REGULAR run, self-approve, recalc after LOCKED | `createPayrollRun` × 2 → `REVIEWED` → `APPROVED` → `LOCKED` → `calculate` | Duplicate, self-approve, & post-lock recalc all rejected | Passed | **Pass** | S1 | `apps/api/src/modules/hrms/payroll.service.test.ts` |
| `T-P6-05` | `hrms` | Restricted-field read audit logging | `read_restricted` perm | `emp-daily` | `getEmployeeRestrictedDetails` | Returns encrypted fields & writes `restricted_read_logs` | Passed | **Pass** | S1 | `apps/api/src/modules/hrms/payroll.service.test.ts` |
| `T-P6-06` | `security` | Cross-tenant restricted employee read returns `404` | Tenant B HR actor | Tenant A employee ID | `getEmployeeRestrictedDetails` | Throws `NotFoundException` (`404`) | 5/5 passed | **Pass** | S1 | `apps/api/src/test/tenant-isolation.fuzz.test.ts` |
| `T-P6-07` | `web` | HRMS & Payroll UI build | Vite + TS | N/A | `tsc --noEmit && vite build` | Clean build | Built (`364.02 kB`) | **Pass** | S3 | `apps/web/src/features/hrms/HrmsWorkspace.tsx` |
