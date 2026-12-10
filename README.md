# Universal ERP — Configurable Multi-Tenant ERP SaaS Platform

**Universal ERP** is an enterprise-grade, configurable, multi-tenant ERP SaaS platform built as a modular monolith in a `pnpm` + Turborepo monorepo. It enables a platform founder to provision, configure, version, and publish isolated ERP workspaces for companies across diverse industries (manufacturing, plantations/agriculture, trading, distribution, warehousing, retail, services, and more) from a single codebase.

---

## Key Architectural Principles

- **Strict Multi-Tenant Isolation (PostgreSQL RLS):** Shared database and shared schema with `tenant_id` on every tenant-owned table, composite `(tenant_id, id)` foreign keys, and enforced PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`) scoped per transaction (`SET LOCAL app.tenant_id`).
- **Two Applications in One Platform:**
  - **Founder Control Panel:** Create clients, manage subscription plans & usage, configure industry templates, toggle modules/dependencies, manage immutable configuration versions, and exercise audited break-glass support access.
  - **Client ERP Workspace:** Isolated tenant workspace with role-based dashboards, configurable workflows, and end-to-end business modules.
- **Typed Core & Governed Flexibility:** Fixed typed PostgreSQL tables for financial, stock, and payroll transactions alongside versioned configuration (`ConfigVersion`) and typed custom fields (`custom_field_definition` / `custom_field_value`).
- **Immutable Ledgers & Audit Trail:** Single `PostingService` for journal and stock ledger entries; immutable ledger rows (append + reversal); gap-free document numbering inside posting transactions; full audit log (`audit` schema).
- **Mobile-Ready API-First Design:** Versioned REST API (`/api/v1/*`) with OpenAPI/Swagger documentation (`/api/docs`), Argon2id + JWT/refresh token rotation, RBAC + field-level permissions, and idempotency keys.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend (`apps/web`)** | React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form, Zod, Zustand, Recharts, Lucide Icons, `@custom-erp/ui` |
| **Backend (`apps/api`)** | Node.js (>= 22), TypeScript, NestJS, REST API, OpenAPI / Swagger, Helmet, Argon2id |
| **Worker (`apps/worker`)** | Node.js, TypeScript, BullMQ on Redis (outbox processing, async jobs) |
| **Database & ORM (`packages/db`)** | PostgreSQL 16, Prisma ORM, Row-Level Security (RLS) migrations |
| **Infrastructure (Local)** | Docker Compose (`postgres:16-alpine`, `redis:7-alpine`, `chrislusf/seaweedfs` S3, `axllent/mailpit`) |
| **Testing & Quality** | Vitest (unit & integration), Playwright + `axe-core` (E2E & accessibility), `dependency-cruiser` |

---

## Repository Structure

```text
custom_erp/
├── apps/
│   ├── api/                 # NestJS REST API, Swagger, Auth/RBAC, ERP modules
│   ├── web/                 # React + Vite web application (Client ERP & Founder Panel)
│   └── worker/              # BullMQ background job processor
├── packages/
│   ├── api-client/          # Typed API client utilities
│   ├── configuration/       # Formula engine & configuration helpers
│   ├── db/                  # Prisma schema, SQL/RLS migrations, reference & dev seeds
│   ├── shared-types/        # Shared TypeScript interfaces & Money value object
│   ├── ui/                  # Shared enterprise UI components (DataTable, FormLayout, etc.)
│   └── validation/          # Shared Zod validation schemas
├── docs/                    # Architecture, DB design, ADRs, audits & handover guides
├── infra/                   # Infrastructure & deployment configs
├── docker-compose.yml       # Local PostgreSQL, Redis, S3 (SeaweedFS), and Mailpit
├── package.json             # Root workspace scripts
└── turbo.json               # Turborepo pipeline configuration
```

---

## Implemented Modules

- **Core & Governance:** Authentication (Client & Founder modes, TOTP MFA support), Users & RBAC Matrix, Setup Wizard, Approvals Inbox, Audit & Compliance (`AuditorWorkspace`), Reports & BI.
- **Master Data:** Unified Business Partners (`Customer`, `Vendor`, `Buyer`, multi-contact, multi-address, bank/tax details), Organization & Item Masters (Companies, Branches, Warehouses, Items, UoM, Fiscal Years).
- **Sales & CRM:** CRM Leads, Immutable Quotations, Sales Orders, TaxEngine Invoices, Credit Notes, Customer Receipts.
- **Procurement & Purchase:** Purchase Requisitions, RFQs, Vendor Quotations & Comparisons, Purchase Orders, Goods Receipt Notes (GRN), Purchase Invoices, Supplier Payments & Debit Notes.
- **Inventory & Warehouse:** Stock Balances, Warehouses/Zones/Bins, Stock Inward/Outward/Transfers, Stock Adjustments, Physical Verification & Valuation.
- **Production, QC & Dispatch:** Production Orders, BOMs, Routings, Quality Control Inspections, Packing & Labelling, Dispatch & Logistics, Maintenance.
- **Finance & Accounting:** Chart of Accounts, Journal Entries, General Ledger, Trial Balance, Profit & Loss, Balance Sheet, Expense Claims.
- **HRMS & Payroll:** Employees, Attendance, Leave Management, Wage Structures, Payroll Runs, Payslips, Advances & Performance.
- **Projects & Documents:** Projects, Tasks, Timesheets, Custom Fields, File Attachments & Document Management.
- **Role Dashboards & Theme:** 5 interactive role-based dashboards (`Executive`, `Purchase`, `Production`, `Warehouse`, `HR`) with live KPIs, Recharts visualizations, and Light/Dark mode toggle.

---

## Prerequisites

- **Node.js** `>= 22.0.0`
- **pnpm** `>= 9.0.0` (`corepack enable` or `npm i -g pnpm@9.11.0`)
- **Docker** & **Docker Compose** (or local PostgreSQL 16 + Redis 7)

---

## Getting Started (How to Run Locally)

### 1. Clone the repository

```bash
git clone https://github.com/JEYAWIN-D/universal_erp.git
cd universal_erp
```

### 2. Start infrastructure services

Start PostgreSQL (`localhost:5433`), Redis (`localhost:6379`), S3-compatible storage (`localhost:9000`), and Mailpit (`localhost:8025`):

```bash
docker compose up -d
```

### 3. Install dependencies

```bash
pnpm install
```

### 4. Configure environment variables

Ensure your `.env` files are configured for local development (PostgreSQL on port `5433` with user `erp_owner`, password `erp_owner_dev_password`, database `custom_erp`, matching `docker-compose.yml`).

### 5. Generate Prisma client, apply schema & RLS, and seed data

```bash
pnpm db:generate
pnpm db:push
pnpm db:apply-rls
pnpm db:seed:reference
pnpm db:seed:dev
```

### 6. Start the applications

Run all workspace apps (`web`, `api`, `worker`) in parallel:

```bash
pnpm dev
```

Or run them individually:

```bash
# Backend API (http://localhost:3000, Swagger at http://localhost:3000/api/docs)
pnpm --filter @custom-erp/api dev

# Frontend Web (http://localhost:5173)
pnpm --filter @custom-erp/web dev
```

### 7. Sign in (Local Development Seed)

Open **http://localhost:5173** in your browser:

- **Client ERP Login:**
  - **Company / Tenant Slug:** `nilgiri-estates`
  - **Email:** `admin@nilgiri.example.com`
  - **Password:** `Password123!`

---

## Useful Commands

| Command | Description |
|---|---|
| `pnpm build` | Build all apps and packages via Turborepo |
| `pnpm dev` | Start API, Web, and Worker in parallel |
| `pnpm test` | Run unit tests across all packages and `apps/api` |
| `pnpm --filter @custom-erp/web test:e2e` | Run Playwright E2E & `axe-core` accessibility tests |
| `pnpm test:pg` | Run PostgreSQL RLS integration tests |
| `pnpm lint` | Run linting across workspace |
| `pnpm typecheck` | Run TypeScript typechecking across workspace |
| `pnpm db:generate` | Generate Prisma Client |
| `pnpm db:migrate:deploy` | Apply pending database migrations |

---

## Documentation

Detailed architectural and operational documentation is available in [`docs/`](./docs):

- [Architecture Overview](./docs/architecture-overview.md)
- [Database Relationship Design](./docs/database-design.md)
- [Module Map](./docs/module-map.md)
- [Permission Matrix](./docs/permission-matrix.md)
- [API Standards](./docs/api-standards.md)
- [Client Handover Guide](./docs/05-client-handover-guide.md)
- [Final Verification Report](./docs/04-final-verification-report.md)
