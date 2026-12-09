# Architecture Overview (`architecture-overview.md`)

## 1. Architectural Style (D-1)

The platform is a **Modular Monolith** deployed as two Node.js processes from a single `pnpm` + Turborepo monorepo:

```text
custom_erp/
├── apps/
│   ├── web/                 # React + Vite SPA (Founder Panel + Client ERP Workspace)
│   ├── api/                 # NestJS HTTP + WebSocket API server
│   └── worker/              # BullMQ background job processor & outbox relay
├── packages/
│   ├── shared-types/        # DTOs, Money/Quantity types, enums, error codes
│   ├── validation/          # Zod schemas (single source of truth)
│   ├── api-client/          # OpenAPI-generated typed client for web & mobile
│   ├── ui/                  # Design tokens, shadcn/ui components, Storybook
│   └── configuration/       # Config schema, safe formula parser, tax/payroll pack types
├── prisma/                  # Multi-schema Prisma models + hand-written SQL (RLS, triggers)
└── docs/                    # Architecture, ADRs, DB, API, RBAC, test reports
```

### Module Communication Rules
- **No direct cross-module table joins or repository imports.**
- Modules inside `apps/api` communicate **only** via:
  1. Exported **Public Service Interfaces** (synchronous, within the same DB transaction where needed, e.g., `PostingService`, `NumberSeriesService`, `PolicyService`, `WorkflowService`).
  2. **Transactional Outbox Domain Events** (asynchronous, picked up by `apps/worker` via BullMQ).
- Enforced in CI via `dependency-cruiser` and ESLint boundary rules.

---

## 2. High-Level System Topology

```mermaid
flowchart TB
    Browser["Web Browser / Future Mobile App"] -->|HTTPS / WSS| Gateway["Reverse Proxy / Load Balancer (TLS, HSTS, Rate Limit)"]
    Gateway --> Web["apps/web (Static SPA)"]
    Gateway --> API["apps/api (NestJS Modular Monolith)"]

    API -->|Platform Role (BYPASSRLS / platform schema)| PgBouncer["PgBouncer (Transaction Mode)"]
    API -->|App Role (NO BYPASSRLS, SET LOCAL app.tenant_id)| PgBouncer
    Worker["apps/worker (BullMQ)"] -->|App Role (SET LOCAL app.tenant_id)| PgBouncer

    PgBouncer --> PG["PostgreSQL 16+ (RLS, Triggers, Partitions)"]
    API --> Redis["Redis 7+ (BullMQ, Rate Limit, Cache)"]
    Worker --> Redis
    API -->|Signed URLs| S3["S3-Compatible Object Storage (tenantId/...)"]
    Worker -->|AV Scan / Exports| S3
    API --> KMS["KMS (Per-Tenant Data Encryption Keys)"]
```

---

## 3. Multi-Tenancy & Data Isolation (D-2, D-4)

- **Shared Database, Shared Schema, PostgreSQL RLS:**
  - Every tenant-owned table in `app.*` and `audit.*` has `tenant_id UUID NOT NULL` as the leading column in composite primary/unique keys and indexes.
  - Composite foreign keys `(tenant_id, id)` prevent cross-tenant references at the database constraint level.
  - PostgreSQL `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` are enabled on every tenant table.
  - The `app_runtime` database role does **not** own tables and does **not** have `BYPASSRLS`.
  - A Prisma Client Extension wraps every tenant-scoped query/transaction in `SET LOCAL app.tenant_id = '<uuid>'`.
- **Platform vs. Tenant Separation:**
  - `platform.*` tables are accessed via a separate `platform_runtime` Prisma client/role.
  - Platform staff (Founder/Support) see only metadata and usage by default. Accessing tenant data requires a **Break-Glass Grant** (D-4): written reason, ticket ID, 4-hour default TTL, read-only, client-visible audit log, and restricted fields masked unless explicitly authorized.

---

## 4. Core Cross-Cutting Engines

| Engine | Responsibility | Key Guarantee |
| :--- | :--- | :--- |
| **PolicyService** | Deny-by-default RBAC, field-level read/write, record scope, approval limits, maker-checker, delegations. | Server-side enforcement on every endpoint & export. |
| **WorkflowService** | State machine transitions (`Draft` → `Submitted` → `Approved` → `Posted` / `Rejected` / `Cancelled` / `Reversed`). | Single transition gate; no direct `PATCH` on status. |
| **PostingService** | Writes `journal_entries`/`journal_lines` and `stock_ledger_entries` + `stock_balances`. | Only writer to ledgers; immutable rows; `SUM(debit) = SUM(credit)` deferred constraint trigger. |
| **NumberSeriesService** | Gap-free statutory document numbering per tenant, company, doc type, branch, fiscal year. | Allocated inside posting/approval transaction with `SELECT ... FOR UPDATE`. |
| **ConfigService** | Immutable `config_version` snapshots, Tier 2 form/workflow/layout rules, Tier 3 custom fields. | Open documents keep their `config_version_id`; rollback publishes a new copy. |
| **FormulaEngine** | Restricted AST parser for wage & report formulas with whitelisted functions and `decimal.js`. | Zero `eval`/`Function`; operation & time limits; dry-run test cases. |
| **TaxEngine** | Country tax packs (codes, rates, effective dates, adapters for e-invoice/e-way bill). | No hardcoded GST; sandbox mode + full request/response logging. |
| **AuditService** | Append-only `audit.audit_event` with previous-row SHA-256 hash chain + restricted-read logging. | Tamper-evident; tenant-scoped view for clients; separate platform audit. |
