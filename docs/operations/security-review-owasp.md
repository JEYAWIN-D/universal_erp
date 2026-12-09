# R1 Security Review & OWASP ASVS Level 2 Checklist (`security-review-owasp.md`)

**Date:** 2026-12-09

| Control Area | Requirement (Part 3 / OWASP ASVS L2) | Implementation Status | Evidence |
| :--- | :--- | :--- | :--- |
| **Password Hashing** | Argon2id | **Implemented** | `apps/api/src/modules/iam/auth.service.ts` |
| **Session & Tokens** | 15m JWT access, rotating refresh, TOTP MFA, device sessions | **Implemented** | `auth.service.ts`, `schema.prisma` (`DeviceSession`) |
| **Authorization** | Deny-by-default `PolicyService`, approval limits, maker-checker | **Implemented & Tested** | `policy.service.ts`, `policy.service.test.ts` |
| **Tenant Isolation** | PostgreSQL `ENABLE` + `FORCE` RLS, composite FKs, `404` on cross-tenant | **Implemented & Tested** | `0001`–`0005` SQL migrations, `tenant-isolation.fuzz.test.ts` (5/5 pass) |
| **Formula Injection** | Zero `eval`/`Function`; AST parser with op caps | **Implemented & Tested** | `packages/configuration/src/formula-engine.ts` |
| **Ledger Immutability** | `UPDATE`/`DELETE` revoked + triggers on ledgers & audit | **Implemented** | `0001_phase1_rls_and_triggers/migration.sql` |
| **Security Headers** | `helmet` (CSP, HSTS, X-Frame-Options), strict CORS allow-list | **Implemented** | `apps/api/src/main.ts` |
| **Restricted Data Audit** | Read access to bank/salary/tax IDs logged | **Implemented & Tested** | `payroll.service.ts` → `audit.restricted_read_logs` |
| **Dependency / Container / ZAP Scan** | CI SAST, Trivy, Gitleaks, OWASP ZAP baseline | **CI Configured / Pending Live Run** | `.github/workflows/ci.yml`; run ZAP against live staging |
