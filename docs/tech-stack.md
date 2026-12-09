# Pinned Technology Stack (`tech-stack.md`)

Per **D-16**, all technology choices are pinned below. Exact lockfile versions will be recorded upon Phase 1 dependency installation.

## 1. Runtime & Monorepo

| Layer | Technology | Version / Target | Notes |
| :--- | :--- | :--- | :--- |
| Runtime | Node.js | `24.x` LTS (`v24.17.0` installed) | TypeScript strict mode (`"strict": true`) |
| Package Manager | pnpm | `9.11.0` | Workspaces enabled |
| Monorepo Orchestrator | Turborepo | `2.x` | Remote/local caching, task pipelines |
| Language | TypeScript | `5.x` | `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` |

## 2. Backend (`apps/api`, `apps/worker`)

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| API Framework | NestJS (`10.x` / `11.x`) | Modular monolith, OpenAPI (`@nestjs/swagger`) |
| ORM / DB Access | Prisma (`6.x`) | `multiSchema` (`platform`, `app`, `audit`, `reporting`), client extension for RLS |
| Database | PostgreSQL `16+` | RLS (`ENABLE` + `FORCE`), `pg_trgm`, monthly range partitioning |
| Pooling | PgBouncer | Transaction pooling mode in staging/prod |
| Queue / Cache | Redis `7+` + BullMQ | Transactional outbox relay, idempotent jobs, DLQ |
| Validation | Zod (`packages/validation`) | Single source of truth shared with frontend |
| Decimal Arithmetic | `decimal.js` | Wrapped in `Money` and `Quantity` value objects; no floats |
| Auth / Crypto | `argon2` (Argon2id), `jose` / `@nestjs/jwt`, `otplib` (TOTP) | Rotating refresh tokens, per-tenant KMS envelope encryption |
| Logging & Telemetry | Pino (`nestjs-pino`), OpenTelemetry, Sentry | Structured JSON logs with `tenantId` and `traceId`, PII redacted |

## 3. Frontend (`apps/web`, `packages/ui`)

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| Framework | React `19.x` + Vite `6.x` | Route-level code splitting |
| Styling | Tailwind CSS `4.x` (or `3.4.x` with shadcn/ui) | Design tokens in `packages/ui` |
| Component Primitives | shadcn/ui on Radix UI | WCAG 2.2 AA accessible |
| Icons | `lucide-react` | Consistent stroke width |
| Server State | TanStack Query (`@tanstack/react-query`) | Caching, optimistic updates, invalidation |
| Tables & Virtualization | TanStack Table + TanStack Virtual | Sticky headers, 100k+ row virtual scrolling |
| Forms | React Hook Form + `@hookform/resolvers/zod` | Shared Zod schemas from `packages/validation` |
| Client UI State | Zustand | UI state only (sidebar, density, active filters) |
| Charts | Recharts | Max 2 charts per dashboard row |
| i18n & Dates | `i18next` / `react-i18next`, `date-fns` (`@date-fns/tz`) | English default; Tamil & Hindi ready |
| API Client | Generated from OpenAPI (`openapi-typescript` / `orval`) | Lives in `packages/api-client` |

## 4. Testing, Quality & DevOps

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| Unit & Integration Tests | Vitest (or Jest for NestJS) + Testcontainers | Real PostgreSQL 16+ & Redis in integration tests |
| E2E & Accessibility | Playwright + `@axe-core/playwright` | Responsive breakpoints + WCAG 2.2 AA |
| Load Testing | `k6` | 50+ tenants, 500 concurrent users, 1M ledger rows |
| Boundary Enforcement | `dependency-cruiser` + ESLint | Enforces module boundaries in `apps/api` |
| API Compatibility | `oasdiff` | CI gate failing on breaking OpenAPI changes |
| Security & CI/CD | GitHub Actions, Docker, Trivy/Snyk, Gitleaks, OWASP ZAP | SAST, dependency scan, secret scan |
