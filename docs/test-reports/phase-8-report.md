# Phase 8 Test Report (`phase-8-report.md`)

**Date:** 2026-12-09
**Scope:** Curated-Dataset Report Builder (`reporting`), Notification Adapter (`notifications`), E-Invoicing Sandbox & HMAC Webhooks (`integrations`).

| Test ID | Module | Scenario | Preconditions | Data | Steps | Expected | Actual | Pass/Fail | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `T-P8-01` | `reporting` | Report Builder blocks unpublished tables/columns & caps row limit | `CURATED_DATASETS` | `users_raw_table`, `passwordHash`, `limit: 5000` | `runCuratedReport` | Rejects raw table & invalid col; caps limit at `1000` | Passed | **Pass** | S1 | `apps/api/src/modules/reporting/reporting.service.test.ts` |
| `T-P8-02` | `notifications` | Restricted-data scrubbing in notifications | `RESTRICTED_KEYS` | `salary`, `bankAccount` | `NotificationService.send` | Scrubbed to `[REDACTED]` | Passed | **Pass** | S1 | `apps/api/src/modules/reporting/reporting.service.test.ts` |
| `T-P8-03` | `integrations` | HMAC-SHA256 outbound webhook signature | Secret `wh-secret` | `{"event":"po.posted"}` | `signWebhookPayload` | Matches `^sha256=[0-9a-f]{64}$` | Passed | **Pass** | S2 | `apps/api/src/modules/reporting/reporting.service.test.ts` |
| `T-P8-04` | `architecture` | `dependency-cruiser` boundary check | 63 modules | N/A | `depcruise apps/api/src` | 0 violations | 0 violations (205 deps) | **Pass** | S2 | `.dependency-cruiser.cjs` |
