# Phase 2 Test Report (`phase-2-report.md`)

**Date:** 2026-12-09
**Scope:** Founder Control Panel (`platform`), Configuration Versioning & Module Dependency Checks, Break-Glass Access, and Client Setup Wizard (`org`).

| Test ID | Module | Scenario | Preconditions | Data | Steps | Expected | Actual | Pass/Fail | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `T-P2-01` | `validation` | Tenant slug & break-glass reason validation | Zod schemas built | Invalid slug `Acme_Corp`, short reason | Run `index.test.ts` | Rejects invalid slug & short reason | 3/3 passed | **Pass** | S2 | `packages/validation/src/index.test.ts` |
| `T-P2-02` | `platform` | Tenant provisioning, config publish immutability, dependency conflict, rollback via new version, break-glass grant/revoke | In-memory Prisma mock | Founder & Tenant actors | Provision → Publish v1 → Re-publish (fail) → Disable `finance` (conflict) → Override v2 → Rollback v3 → Break-glass | Immutable v1, conflict on missing dep, v3 created on rollback, grant/revoke succeed | 2/2 passed | **Pass** | S1 | `apps/api/src/modules/platform/platform.service.test.ts` |
| `T-P2-03` | `security` | Tenant actor blocked from `/platform/*` | Tenant B actor | N/A | Call `platformService.listTenants(tenantBActor)` | Throws `ForbiddenException` | 2/2 passed | **Pass** | S1 | `apps/api/src/test/tenant-isolation.fuzz.test.ts` |
| `T-P2-04` | `web` | Founder Panel (`#6D28D9` + Platform Mode banner) & 6-step Setup Wizard | Vite + TS | N/A | `tsc --noEmit && vite build` | Clean build with zero TS errors | Built (`350.54 kB`) | **Pass** | S3 | `apps/web/src/features/platform/FounderPanel.tsx`, `SetupWizard.tsx` |
