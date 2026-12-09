# Phase 1 Test Report (`phase-1-report.md`)

**Date:** 2026-12-09
**Scope:** Monorepo build, shared packages (`shared-types`, `configuration`, `validation`, `db`, `ui`), NestJS API (`iam`, `workflow`, `procurement`), and tenant-isolation fuzz gate.

| Test ID | Module | Scenario | Preconditions | Data | Steps | Expected | Actual | Pass/Fail | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `T-P1-01` | `shared-types` | `Money` decimal precision & currency check | `decimal.js` configured `ROUND_HALF_UP` | `0.1000 + 0.2000`, `INR` vs `USD` | Run `money.test.ts` | Exact `0.3000`; throws on mismatch | 3/3 passed | **Pass** | S1 | `packages/shared-types/src/money.test.ts` |
| `T-P1-02` | `configuration` | Safe formula parser (D-6) | AST parser without `eval` | `ROUND(kg * rate + IF(...), 2)` & `eval(1+1)` | Run `formula-engine.test.ts` | Evaluates valid formula; rejects `eval` | 2/2 passed | **Pass** | S1 | `packages/configuration/src/formula-engine.test.ts` |
| `T-P1-03` | `validation` | Shared Zod schemas | `validation` built | Money & PO line schemas | Run `index.test.ts` | Valid passes; >4 decimals / empty lines fail | 2/2 passed | **Pass** | S2 | `packages/validation/src/index.test.ts` |
| `T-P1-04` | `db` | UUID v7 generator | `uuid` v11 | N/A | Run `index.test.ts` | Matches UUID v7 regex | 1/1 passed | **Pass** | S3 | `packages/db/src/index.test.ts` |
| `T-P1-05` | `iam` | `PolicyService` RBAC, maker-checker, approval limits | Deny-by-default rules | `user-1` vs `user-2`, `150000` vs `100000` | Run `policy.service.test.ts` | Denies missing perm, self-approve, over-limit | 4/4 passed | **Pass** | `apps/api/src/modules/iam/policy.service.test.ts` |
| `T-P1-06` | `procurement` | PO walking skeleton + `If-Match` conflict | In-memory repo harness | Maker + Checker actors | Create → Stale Update → Submit → Approve → Post | `409` on stale version; `PO-2627-00001`; balanced journal + audit + outbox | 1/1 passed | **Pass** | S1 | `apps/api/src/modules/procurement/purchase-order.service.test.ts` |
| `T-P1-07` | `security` | Tenant-isolation fuzz gate (Part 3) | Tenant A PO exists | Tenant B actor with full perms | Call `getById`, `updateDraft`, `submit`, `approve`, `reject`, `post` on Tenant A ID | All return `404 NotFoundException` | 1/1 passed | **Pass** | S1 | `apps/api/src/test/tenant-isolation.fuzz.test.ts` |
| `T-P1-08` | `db` / `postgres` | Live PostgreSQL RLS & trigger verification | Docker daemon running | `0001_phase1_rls_and_triggers/migration.sql` | Apply migration & run Testcontainers | RLS blocks cross-tenant queries | **Not Run** (Docker daemon not running on host) | **Partial** | S2 | Deferred to CI / local Docker start |
