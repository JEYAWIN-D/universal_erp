# ADR-002: Shared-Schema Multi-Tenancy with PostgreSQL Row-Level Security

- **Status:** Accepted
- **Date:** 2026-12-09
- **References:** D-2, D-4, Part 3

## Context
The SaaS serves many isolated companies with varying sizes, requiring ironclad data isolation, low operational overhead, and a future path to dedicated databases for enterprise clients.

## Decision
Use **Shared Database, Shared Schema, PostgreSQL RLS**:
- Every tenant-owned table has `tenant_id UUID NOT NULL` first in composite PKs/UKs/indexes and composite FKs `(tenant_id, id)`.
- `ENABLE` and `FORCE` Row-Level Security on all tenant tables; `app_runtime` role has no `BYPASSRLS` and does not own tables.
- A Prisma Client Extension wraps every tenant query in a transaction executing `SET LOCAL app.tenant_id = '<uuid>'` (safe with PgBouncer transaction pooling).
- Platform operations use a separate `platform_runtime` role; reading tenant data requires an audited Break-Glass Grant (D-4).
- Cross-tenant access attempts return `404 Not Found`.

## Consequences
- **Positive:** Defense-in-depth at the database layer; simple schema upgrades; enterprise dedicated-DB option remains compatible via `TenantConnectionResolver`.
- **Negative:** Every query must run inside a transaction with `SET LOCAL`; mitigated by centralizing this in the Prisma extension and gating every PR with a tenant-isolation fuzz test.
