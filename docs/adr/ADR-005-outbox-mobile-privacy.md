# ADR-005: Transactional Outbox, Mobile-Ready API, and Privacy-by-Design

- **Status:** Accepted
- **Date:** 2026-12-09
- **References:** D-11, D-12, D-13, D-14, D-15

## Context
The system must support reliable async jobs, future native mobile apps (Android/iOS), multi-language/timezone localization, and DPDP Act 2023 / GDPR compliance.

## Decision
1. **Outbox + BullMQ:** Domain events are written to `app.outbox_events` in the same DB transaction and processed idempotently by `apps/worker` with `tenantId`, `actorId`, and `correlationId`.
2. **Mobile-Ready API:** `/api/v1` with RFC 9457 `problem+json`, cursor pagination, `Idempotency-Key`, `ETag`/`If-Match`, device registration, and `updatedSince` delta endpoints with tombstones.
3. **Files:** S3-compatible private bucket with `tenantId/...` prefixes, two-step signed upload, MIME/checksum validation, and AV hook.
4. **Privacy & Localization:** Field-level classification (`PUBLIC`..`RESTRICTED`), per-tenant KMS encryption for restricted fields, anonymization on retention expiry, UTC storage, `i18next` (EN/TA/HI).

## Consequences
- **Positive:** No lost events on crash; mobile apps can be built in R3 without API rewrites; compliance baked into the schema.
- **Negative:** Slightly higher initial setup for outbox relay and KMS envelope encryption.
