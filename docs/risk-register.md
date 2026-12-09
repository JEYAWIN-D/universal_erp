# Risk Register (`risk-register.md`)

| ID | Risk | Category | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| R-01 | **Cross-tenant data leak** via missing `tenant_id` filter or PgBouncer session bleed | Security (S1) | Medium | Critical | PostgreSQL `ENABLE` + `FORCE` RLS; `SET LOCAL app.tenant_id` inside every transaction; composite FKs `(tenant_id, id)`; automated tenant-isolation fuzz test on every PR returning `404`. |
| R-02 | **Floating-point rounding errors** in money, tax, or payroll | Financial (S1) | Medium | Critical | Strict `NUMERIC(19,4)` in DB; `decimal.js` via `Money` value object everywhere; zero JS `number` for money; deferred DB trigger enforcing `SUM(debit) = SUM(credit)`. |
| R-03 | **Stock overselling or duplicate document numbers** under concurrency | Concurrency (S1) | High | High | Pessimistic row locks (`SELECT ... FOR UPDATE`) on `stock_balances` and `number_series`; optimistic locking (`If-Match`) on document updates; `Idempotency-Key` on create/post. |
| R-04 | **Dynamic formula injection / DoS** in custom payroll or report formulas | Security (S1) | Medium | High | Restricted AST expression parser (no `eval` or `Function`); whitelisted functions; step/time execution caps; mandatory dry-run test cases. |
| R-05 | **Statutory & legal non-compliance** (GST, PF/ESI, DPDP/GDPR) | Compliance | Medium | High | Externalize all tax/payroll rules into versioned `seed:reference` packs marked `needs_legal_review`; KMS encryption on restricted fields; anonymization on retention expiry. |
| R-06 | **PostgreSQL table bloat & slow reports** on large ledger/audit tables | Performance | High | Medium | Monthly range partitioning on `journal_lines`, `stock_ledger_entries`, `audit_events`; curated `reporting.*` materialized views; async exports with row limits & timeouts. |
| R-07 | **Prisma `multiSchema` or RLS friction** with migrations | Technical | Medium | Medium | Use Prisma Migrate for table DDL and reviewed hand-written SQL migrations for RLS policies, triggers, and partitions; CI tests migrations on empty DB and previous snapshot. |
| R-08 | **Scope creep** across 11 industries in R1 | Delivery | High | High | Enforce thin vertical slices & phase gates; start with PO walking skeleton; use Tier 2 configuration & Tier 3 custom fields instead of industry-specific code forks. |
