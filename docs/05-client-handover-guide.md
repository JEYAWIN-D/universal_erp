# Universal ERP — Client Handover & Operations Guide (`05-client-handover-guide.md`)

**Platform:** Configurable Multi-Tenant Universal ERP SaaS  
**Architecture:** NestJS + Prisma + PostgreSQL 16 (RLS) + Redis + S3 + React/Vite/Tailwind (`pnpm` Monorepo)

---

## 1. Infrastructure & Services (`docker-compose.yml`)
- **PostgreSQL 16 (`localhost:5433`):** Schemas `platform`, `app`, `audit`, `reporting` with Row-Level Security (`tenant_isolation`) enforced on all tenant tables.
- **Redis (`localhost:6379`):** BullMQ background jobs & outbox workers (`apps/worker`).
- **S3-Compatible Object Storage (`localhost:9000`):** SeaweedFS S3 for two-step signed file uploads.
- **Mailpit (`localhost:8025` / SMTP `1025`):** Local development email capture.

## 2. Environment & Database Initialization
```powershell
cd D:\dasa\projects\custom_erp\custom_erp
docker compose up -d
pnpm db:generate
pnpm db:push
Get-ChildItem packages\db\prisma\migrations\*\migration.sql | Sort-Object FullName | ForEach-Object {
  Get-Content $_.FullName -Raw | docker exec -i custom_erp_postgres psql -U erp_owner -d custom_erp
}
pnpm db:seed:reference
pnpm db:seed:dev
```

## 3. Running the Platform
- **Backend API (`http://localhost:3000`, Swagger at `/api/docs`):** `pnpm --filter @custom-erp/api dev`
- **Frontend Web (`http://localhost:5173`):** `pnpm --filter @custom-erp/web dev`
- **Background Worker:** `pnpm --filter @custom-erp/worker dev`

## 4. Seeded Demo Credentials (`seed:dev` Only — Never Run in Production)
- **Client ERP (`nilgiri-estates`):** `admin@nilgiri.example.com` / `Password123!`
- **Founder Control Panel:** `founder@custom-erp.local` / `Founder@12345`

## 5. Verification & Release Gate Commands
- `pnpm exec depcruise --config .dependency-cruiser.cjs apps/api/src` (Module boundary enforcement)
- `pnpm -r --workspace-concurrency=1 build` (Full monorepo build)
- `pnpm -r --if-present test` (Unit & service tests)
- `pnpm test:isolation` (Cross-tenant isolation fuzz tests)
- `pnpm test:pg` (Live PostgreSQL RLS & ledger immutability integration tests)
- `pnpm --filter @custom-erp/web test:e2e` (Playwright desktop/mobile E2E & `axe` accessibility)
