# Assumptions & Open Questions (`assumptions.md`)

**Date:** 2026-12-09

## 1. Blocking Questions (Max 5)

These questions are surfaced to the Founder at the Phase 0 gate before Phase 1 implementation begins:

1. **Primary Deployment Cloud & KMS Provider:** Which cloud/hosting target should we design Terraform/Docker/KMS adapters for in R1 (e.g., AWS with KMS + S3 + RDS, GCP with Cloud KMS + GCS + Cloud SQL, or self-hosted/Docker Compose + MinIO + HashiCorp Vault)?
2. **Primary Launch Country & Statutory Pack:** Should R1's first reference statutory/tax pack (`seed:reference`) target **India** (INR, Indian GST, PF/ESI/PT/TDS, lakh/crore formatting) as the primary launch market, with generic multi-currency/tax adapters ready for other countries?
3. **Tenancy Routing & Custom Domains:** Will clients access their workspace via tenant subdomains (`{slug}.app.domain.com`) or a single shared domain (`app.domain.com`) with tenant selection/workspace switcher, or both?
4. **Founder Panel Authentication Isolation:** Should Founder Panel users authenticate against a separate identity/route (`/platform/login`) with mandatory TOTP MFA from day one, completely isolated from tenant user login?
5. **R1 Target Industry for Golden-Path Demo:** For the R1 demo & golden-path test fixtures (besides the Phase 1 Purchase Order walking skeleton), which industry profile should be our primary reference configuration (e.g., Manufacturing/Textiles, Agriculture/Plantation with weight-based piece-rate, or Trading & Distribution)?

---

## 2. Reasonable Assumptions (Non-Blocking)

| ID | Area | Assumption | Rationale / Impact |
| :--- | :--- | :--- | :--- |
| A-01 | Monorepo Tooling | Use **pnpm workspaces + Turborepo** with **Vitest** for packages/web and **Jest or Vitest** for NestJS API. | Standard fast TS monorepo setup; NestJS works cleanly with Vitest (`unplugin-swc`) or Jest. |
| A-02 | UUID Strategy | Generate **UUID v7** in the application layer (using `uuid` v11 `uuidv7()`) for all primary keys. | Time-ordered UUIDs prevent B-tree index fragmentation in PostgreSQL 16+ without requiring PG 18's native `uuidv7()`. |
| A-03 | Prisma Multi-Schema | Use Prisma `multiSchema` preview/GA feature (`platform`, `app`, `audit`, `reporting`). | Supported in Prisma 6; keeps platform, tenant, audit, and reporting tables cleanly separated. |
| A-04 | File Storage (Dev) | Use **MinIO** (S3-compatible) in local Docker Compose for development and integration tests. | Identical S3 SDK interface as production cloud object storage (D-13). |
| A-05 | Email / SMS / WhatsApp | Implement a `NotificationAdapter` interface with a **Mailpit/SMTP** adapter for local dev and stubbed/sandboxed SMS & WhatsApp adapters in R1. | Prevents external paid API dependencies during R1 core build while keeping adapters ready. |
| A-06 | Statutory Packs | All tax (GST/VAT) and payroll statutory rules (PF, ESI, PT, TDS) are stored in versioned `seed:reference` configuration packs flagged `needs_legal_review: true`. | Complies with Working Agreement Rule 7 (no invented legal facts). |
| A-07 | Default Currency & TZ | Platform default currency is `INR` (or tenant-selected at setup) and storage timezone is strictly `UTC`, rendered in company timezone. | Aligns with D-7 and D-14. |
| A-08 | Dark Theme | Build semantic CSS variables in `packages/ui` so light theme ships first and dark theme is toggle-ready without refactoring components. | Matches Part 6 ("light theme first, dark theme ready"). |
| A-09 | Dedicated DB Enterprise | Design `TenantConnectionResolver` interface in Phase 1, backed by the shared RLS pool by default; dedicated-DB routing table is wired in R2/R3 when enterprise tenants onboard. | Satisfies D-2 without over-engineering R1 infrastructure. |
| A-10 | Offline Mobile Sync | R1 backend exposes `updatedSince` delta endpoints, `Idempotency-Key`, and `If-Match` ETag conflict responses; native mobile offline SQLite sync engine is built in R3. | Matches Part 1 & Part 5 ("mobile-ready"). |
