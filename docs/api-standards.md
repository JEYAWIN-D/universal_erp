# API Standards (`api-standards.md`)

All endpoints are mobile-ready, versioned, and documented via OpenAPI at `/api/docs`.

## 1. URLs, Verbs & Serialization

- **Base Path:** `/api/v1` (platform endpoints under `/api/v1/platform/...`).
- **Paths:** Plural nouns, `kebab-case` (e.g., `/api/v1/purchase-orders`, `/api/v1/sales-invoices`).
- **JSON Keys:** `camelCase`; IDs are UUID v7 strings; timestamps are ISO-8601 UTC (`2026-12-09T15:30:00.000Z`).
- **Money Format (D-7):** Always serialized as string amount + currency code:
  ```json
  { "amount": "1234.5000", "currency": "INR" }
  ```
- **Quantities:** Serialized as decimal strings (up to 6 decimal places) with `uomCode`.

## 2. Standard Response & Error Envelopes

### Success Envelope
```json
{
  "data": { ... },
  "meta": {
    "requestId": "req_019...",
    "cursor": { "next": "...", "hasMore": true }
  }
}
```

### Error Envelope (RFC 9457 `application/problem+json`)
```json
{
  "type": "https://api.custom-erp.local/errors/version-conflict",
  "title": "Document Version Conflict",
  "status": 409,
  "code": "CONFLICT_VERSION_MISMATCH",
  "detail": "This Purchase Order was modified by another user. Reload the latest version (v3) and reapply your changes.",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "currentVersion": 3,
  "fieldErrors": [
    { "field": "lines[0].quantity", "code": "INVALID_RANGE", "message": "Quantity must be greater than 0." }
  ]
}
```
- **Tenant Isolation Rule:** Cross-tenant resource access **always** returns `404 Not Found`, never `403 Forbidden`, so record existence is never leaked.

## 3. Pagination, Filtering, Sorting & Search

- **Cursor Pagination:** `?limit=25&cursor=<opaque>` (max `limit` capped at `100`).
- **Filtering:** `?filter[status]=APPROVED&filter[companyId]=...`
- **Sorting:** `?sort=-createdAt,documentNumber` (`-` prefix for descending).
- **Full-Text Search:** `?q=cardamom` (routed to tenant-scoped PostgreSQL FTS + `pg_trgm`).

## 4. Workflow Action Endpoints

Status is **never** mutated via `PATCH`. Every state transition has an explicit `POST` action endpoint routed through `WorkflowService`:
- `POST /api/v1/purchase-orders/{id}/submit`
- `POST /api/v1/purchase-orders/{id}/approve`
- `POST /api/v1/purchase-orders/{id}/reject` (requires `reason`)
- `POST /api/v1/purchase-orders/{id}/post`
- `POST /api/v1/purchase-orders/{id}/cancel`
- `POST /api/v1/purchase-orders/{id}/reverse` (requires `reason`)

## 5. Concurrency, Idempotency & Layering

- **Idempotency:** `Idempotency-Key` header required on `POST` create, post, and payment endpoints. Keys are scoped by `(tenantId, endpoint, key)` and return the original response on retry.
- **Optimistic Locking:** `GET` returns `ETag: "v<version>"`; `PUT`/`PATCH` requires `If-Match: "v<version>"`. Mismatches return `409 Conflict` with `currentVersion`.
- **Architecture Layers:** `Controller (thin, Zod/DTO validation)` → `Service (PolicyService, WorkflowService, business logic)` → `Repository (Prisma + RLS)` → `DTO Mapper`. Entities are never returned directly.

## 6. Files, Mobile Readiness & Operations

- **Two-Step File Upload:**
  1. `POST /api/v1/files/upload-intent` (validates MIME, size, extension) → returns S3 pre-signed PUT URL + `fileId`.
  2. `POST /api/v1/files/{id}/confirm` (verifies object existence, checksum, triggers AV scan).
- **Mobile-Ready Endpoints:**
  - `POST /api/v1/devices/register` (device metadata + push token).
  - `GET /api/v1/{resource}/delta?updatedSince=<iso>` returning `upserts[]` and `tombstones[]` (deleted IDs).
- **Operational Headers & Endpoints:**
  - `X-Request-Id`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
  - `GET /health` (liveness) and `GET /ready` (DB + Redis readiness).
  - `Sunset` header with >= 12 months notice for deprecated endpoints; `oasdiff` CI gate blocks breaking changes.
- **WebSockets:** Authenticated via JWT; server verifies `tenantId` before joining `tenant:{tenantId}:...` rooms.
