# Universal Manufacturing ERP — Master Architecture & Implementation Blueprint

**Document Status:** First Task Deliverable (Architecture & Specification — **No Code Modified**)  
**Date:** 2026-12-28  
**Baseline Codebase:** `D:\dasa\projects\custom_erp\custom_erp` (React + Vite + Tailwind + TanStack Query, NestJS + Prisma + PostgreSQL + Redis/BullMQ).

---

## 1. System Architecture

- **Architectural Pattern:** Modular Monolith (`apps/api`, `apps/web`, `apps/worker`, optional `apps/edge` for factory LAN) with strict module boundaries enforced by `.dependency-cruiser.cjs`.
- **Single Source of Truth Engines:**
  - `AuthService` & `PolicyService` (RBAC + ABAC + Segregation of Duties)
  - `WorkflowService` & `ApprovalEngine` (state machines + amount/factory/role tiers)
  - `NumberSeriesService` (concurrency-safe, gap-free server-side numbering)
  - `InventoryService` & `StockLedgerService` (immutable ledger, row-locked balances, FIFO/FEFO/Weighted Avg)
  - `PostingService` (sole writer of balanced double-entry journals)
  - `TraceabilityService` (forward/backward genealogy, split/merge, mass balance, recall)
  - `DocumentStudioService` (versioned templates, PDF/thermal print, Tamil + English fonts)
  - `CalendarService` (unified events from all dated modules)
  - `SyncService` (push/pull cursor, idempotency, conflict queue, WebSocket broadcast)
  - `AuditService` & `NotificationService`

```mermaid
flowchart TB
  Web["apps/web (React + Vite + TanStack Table/Query + Dexie PWA)"] -->|"REST /api/v1 + WebSocket"| API["apps/api (NestJS Modular Monolith)"]
  Edge["apps/edge (Optional Factory LAN Node)"] -->|"Push/Pull Sync"| API
  API -->|"Prisma ACID Tx"| PG[("PostgreSQL (app, audit, platform)")]
  API -->|"Outbox -> BullMQ"| Redis[("Redis")]
  Redis --> Worker["apps/worker (Exports, Alerts, PDFs, Webhooks)"]
  API --> S3[("S3 / SeaweedFS (Documents & Photos)")]
```

---

## 2. Module & Submodule Hierarchy

1. **Platform & Tenancy (`platform`)** *(subject to Open Question #1)*: Tenants, Subscriptions, Module Licensing, Usage Health, Consent-Based Support Access.
2. **Organization & Multi-Factory (`organization`)**: Company → Business Unit → Factory → Building → Floor → Department → Production Area → Room → Work Centre → Machine → Warehouse → Zone → Rack → Shelf → Bin. Inter-factory In-Transit transfers.
3. **Security & Gate (`security`)**: Employee Entry/Exit, Visitor Workflow (QR Pass), Vendor/Contractor Entry, Vehicle Register, Returnable/Non-Returnable Material Gate Pass, Overdue Alerts, Offline Emergency Muster.
4. **Reception & Front Office (`reception`)**: Visitor Slip, Meeting Room Booking (double-booking lock), Courier Receipt/Handover, Call Log, Directory.
5. **Workforce, HRMS & Payroll (`workforce`, `hrms`, `payroll`, `advances`)**: Unified `WorkforceId`, 7-Step Onboarding Wizard, QR ID Cards, Biometric/RFID/QR/Offline Attendance, Midnight-Safe Shifts, Shop-Floor Deployment, Leave, Configurable Indian Payroll (PF/ESI/PT/TDS/LWF/Gratuity), Advances & Loans, Exit & Offline Revocation, Contractor Management.
6. **CRM & Sales (`crm`, `sales`)**: Leads, Enquiries, Quotations & Revisions, Price Lists, Credit Control, Sales Orders, Customer Advances, RMA/Returns, Export FX.
7. **Procurement & Weighbridge (`procurement`, `weighing`)**: Requisitions, RFQs, Comparative Statements, POs & Amendments, Gate Entry, Digital/Manual Weighbridge (RS232/485/TCP gateway, `Net = Gross - Tare`), GRN (into QC Hold), 3-Way Match (PO/GRN/Invoice), MSME Alerts, Vendor Returns & Debit Notes.
8. **Inventory & Warehouse (`inventory`, `warehouse`)**: 11 Stock Categories, Immutable `StockLedgerEntry`, Row-Locked `StockBalance`, Reservations/ATP, Quarantine/Rejection/Scrap, Cycle Count (bin freeze), FIFO/FEFO/Weighted Avg (LIFO disabled for Indian books).
9. **Product Genealogy & Traceability (`traceability`)**: Split/Merge Parent-Child Links, Forward/Backward Trace Tree, Mass Balance (`Input = Output + Scrap + WIP + Variance`), One-Click Recall & Customer Notification.
10. **BOM, MRP & Production (`bom`, `mrp`, `production`, `machines`)**: Multi-level BOM (circular-check, co/by-products), MRP Simulation & Netting, Work Orders, Job Cards, Parallel/Alt Routing, Operation Execution, WIP, Scrap/Rework, Subcontracting/Job Work Challans, Machine IoT Gateway.
11. **Quality Control (`quality`)**: 6-Stage Inspections (Incoming, In-Process, Final, Supplier, Packing, Return), Sampling Plans, Calibration Lockout, Auto-Quarantine on Rejection, NCR & CAPA, CoA.
12. **Maintenance & Assets (`maintenance`, `assets`)**: Linked Machine-Asset Register, Breakdown/PM/Predictive Work Orders, Tool/Die Life Counters, Spares Issue, Depreciation.
13. **Packing, Dispatch & Invoicing (`packing`, `dispatch`, `logistics`, `invoicing`)**: Product → Box → Carton → Pallet (unique serial-per-carton lock), ZPL/ESC-POS Labels, Loading Scan Verification, Tax Invoice + IRN + E-Way Bill **before** Gate Exit, POD.
14. **Finance & Double-Entry Accounting (`accounting`, `finance`)**: CoA, Journals, AP/AR, Bank Recon, Cost/Profit Centres, Budgets (over-budget approval), Period Lock, Automated Event Postings (GRN→GRNI, Dispatch→COGS, Payroll→Wages).
15. **Document Studio (`documents`, `templates`)**: Central Template Engine (A4/A3/A5/Thermal, Tamil + English), Safe `{{placeholder}}` Parser, Expiring Signed Share Links, Full Document Library.
16. **Calendar Engine (`calendar`)**: Unified Month/Week/Day/Agenda/Gantt fed by Shifts, Holidays, PO Deliveries, Production Schedules, PM/Calibration, Payroll, Expiries, ICS Export.
17. **Additional Modules**: Safety (EHS), Utilities & Energy Meters, Training & Machine Auth, Internal Helpdesk, Employee Self-Service (ESS).

---

## 3. Data Fields per Module (Core Highlights)

- **Organization:** `companyId`, `businessUnitId`, `factoryId`, `buildingId`, `floorId`, `departmentId`, `roomId`, `workCentreId`, `machineId`, `warehouseId`, `zone`, `rack`, `shelf`, `bin`, unique `locationCode`.
- **Workforce:** `workforceId` (canonical), `category`, `legalAgeVerified`, `documents[]` (`docNo`, `issueDate`, `expiryDate`, `verifiedBy`), `skills[]` (`authorizedMachineIds`), `salaryStructure`, `bankMasked`, `aadhaarMasked`, `consentRecords`.
- **Security Gate:** `passNumber`, `passType` (`VISITOR | EMPLOYEE | VEHICLE | MATERIAL_RETURNABLE | MATERIAL_NON_RETURNABLE`), `qrToken`, `hostId`, `vehicleNo`, `dueReturnAt`, `entryAt`, `exitAt`, `securityVerifiedBy`.
- **Weighbridge:** `weighmentId`, `scaleDeviceId`, `direction` (`INWARD | OUTWARD`), `firstWeight`, `secondWeight`, `grossWeight`, `tareWeight`, `netWeight`, `isManualOverride`, `overrideReason`, `approvedBy`, `photoFileId`.
- **Traceability:** `traceEventId`, `parentLotId`, `childLotId`, `serialNo`, `workOrderId`, `machineId`, `operatorId`, `qcResult`, `qty`, `uomCode`, `deviceTime`, `syncTime`.
- **Finance & Costing:** `Decimal(19,4)` money, `Decimal(18,6)` qty, `currencyCode`, `exchangeRate`, `costCentreId`, `fiscalPeriodId`, `sourceDocType`, `sourceDocId`.

---

## 4. Views & Dashboards per Module

- **Universal View Framework (per module):** Role Dashboard (`as of` timestamp + clickable KPIs) → Saved Filterable/Sortable Data Table (TanStack Table, URL-synced filters, column pin/resize, group-by/subtotals, bulk actions) → Kanban / Calendar / Gantt (where dated) → Tabbed Detail Page (`Overview | Items | Related Docs | Approvals | Documents | Timeline | Audit | Trace`) → Touch/Mobile Mode (`>= 44x44px` targets).
- **13 Role Dashboards:** MD/CEO, CFO, Factory Manager, Production Manager, Warehouse, Purchase, QC, HR, Security, Shop-Floor Operator (touch-first), Receptionist, Accountant, Maintenance Technician.

---

## 5. Role & Permission Matrix (RBAC + ABAC + SoD)

- **Actions:** `view`, `create`, `edit`, `delete`, `submit`, `approve`, `reject`, `export`, `print`, `download`, `share`, `configure`, `cancel`, `reverse`, `reopen`.
- **ABAC Scopes:** `OWN`, `DEPARTMENT`, `FACTORY`, `BUSINESS_UNIT`, `COMPANY`, `TENANT` + `maxApprovalAmount` + `fieldMasking` (salary/bank/IDs).
- **Non-Negotiable Segregation of Duties (SoD):**
  1. Creator cannot approve their own request.
  2. Vendor creator cannot solely approve vendor payment.
  3. Bank detail changes require dual approval.
  4. Admins cannot edit/delete `audit_events`.
  5. Break-glass emergency access is time-limited, read-only by default, and audited.

---

## 6. End-to-End Workflow Diagrams

### Commercial → MRP → Production → QC → Dispatch → Finance
```mermaid
flowchart LR
  ENQ["Enquiry / CRM"] --> QT["Quotation"] --> SO["Sales Order + Credit Check"]
  SO -->|"Stock OK"| RES["Reserve FG"]
  SO -->|"Shortfall"| MRP["MRP Run"] --> PR["Purchase Req"] --> PO["PO + Approval"]
  PO --> GATE["Gate Entry + Weighment"] --> GRN["GRN (QC Hold)"] --> IQC["Incoming QC"]
  IQC -->|"Pass"| RM["RM Warehouse"] --> WO["Work Order + Issue"]
  IQC -->|"Fail"| REJ["Quarantine / Vendor Return"]
  WO --> EXEC["Shop-Floor Ops + In-Process QC"] --> FGH["FG Receipt (QC Hold)"] --> FQC["Final QC"]
  FQC -->|"Pass"| PACK["Packing + Labels"] --> FG["FG Warehouse"]
  RES --> PICK["Pick + Loading Scan"]
  FG --> PICK --> INV["Tax Invoice + IRN + E-Way Bill"] --> EXIT["Gate Pass Exit"] --> POD["POD + Payment + COGS"]
```

---

## 7. ER Diagram (Core Domains)

```mermaid
erDiagram
  COMPANY ||--o{ FACTORY : has
  FACTORY ||--o{ DEPARTMENT : contains
  FACTORY ||--o{ WAREHOUSE : houses
  FACTORY ||--o{ WORK_CENTRE : operates
  WORK_CENTRE ||--o{ MACHINE : contains
  WORKFORCE_PERSON ||--o{ ATTENDANCE_LOG : logs
  WORKFORCE_PERSON ||--o{ PAYROLL_ITEM : paid
  WORKFORCE_PERSON ||--o{ PRODUCTION_OP_LOG : executes
  ITEM ||--o{ BOM_VERSION : defines
  SALES_ORDER ||--o{ MRP_SUGGESTION : drives
  PURCHASE_ORDER ||--o{ WEIGHMENT_TICKET : weighed
  PURCHASE_ORDER ||--o{ GOODS_RECEIPT : received
  GOODS_RECEIPT ||--o{ QC_INSPECTION : inspected
  PRODUCTION_ORDER ||--o{ TRACE_LINK : produces
  DISPATCH_SHIPMENT ||--o{ SALES_INVOICE : billed
  JOURNAL_ENTRY ||--o{ JOURNAL_LINE : balances
```

---

## 8. Prisma Model Plan

- **Already Present in `packages/db/prisma/schema.prisma`:** `Company`, `Branch`, `Department`, `Warehouse`, `WarehouseBin`, `Item`, `StockBalance`, `StockLedgerEntry`, `StockReservation`, `Weighbridge`, `WeighmentTicket`, `WeightCorrection`, `PurchaseRequisition`, `RequestForQuotation`, `VendorQuotation`, `PurchaseOrder`, `GoodsReceipt`, `VendorInvoice`, `BomVersion`, `BomLine`, `ProductionOrder`, `ProductionOperationLog`, `ProductionLabourLog`, `WorkCentre`, `Machine`, `ProductionRouting`, `QcTemplate`, `QcInspection`, `NonConformanceReport`, `PackingContainer`, `DispatchShipment`, `WmsPickList`, `SalesOrder`, `SalesInvoice`, `JournalEntry`, `Employee`, `AttendanceLog`, `PayrollRun`, `ApprovalInstance`, `AuditEvent`, `DocumentLink`, `OutboxEvent`.
- **New Models Needed Across Phases 1–8:** `BusinessUnit`, `Factory`, `Building`, `Floor`, `Room`, `GatePass`, `VisitorRegister`, `Contractor`, `ContractorDeployment`, `TraceEvent`, `TraceLink`, `RecallCase`, `JobWorkOrder`, `DocumentTemplate`, `GeneratedDocument`, `CalendarEvent`, `SavedView`, `SyncCursor`, `SyncConflict`, `SafetyIncident`, `UtilityMeter`, `TrainingRecord`, `HelpdeskTicket`.

---

## 9. Transaction & Event Architecture

- Every critical mutation runs inside a single ACID Prisma transaction writing: (1) domain tables, (2) immutable `StockLedgerEntry` / `JournalEntry` via `PostingService`, (3) `AuditEvent`, and (4) `OutboxEvent` (e.g., `PurchaseOrderApproved`, `GoodsReceiptCompleted`, `QCApproved`, `DispatchCompleted`).
- `apps/worker` consumes `OutboxEvent` via BullMQ idempotently with exponential backoff and a monitored Dead-Letter Queue (DLQ).

---

## 10. Offline & Sync Architecture (Dexie + Edge + Conflict Rules)

- **Local Store:** IndexedDB via **Dexie** (`apps/web/src/offline/`), storing encrypted minimal master cache + durable mutation queue (`clientTxId`, `idempotencyKey`, `deviceTime`, `appVersion`).
- **Sync Cadence:** Auto-push/pull on reconnect, app open, every 30–60s, and manual **Sync Now** button. WebSocket broadcasts accepted changes to all authorized online users.
- **Factory LAN Edge (`apps/edge`):** Optional local node when internet is down but factory Wi-Fi is up; clear UI badge (`Online | Offline | Syncing | Failed (N pending)`).
- **Conflict Rules per Record Type:**
  - *Append-only events* (attendance punches, machine cycle logs, QC readings, production output): merge chronologically by `deviceTime` + deduplicate on `clientTxId`.
  - *Master / stateful edits* (PO, Customer, Item, Stock Adjustment): optimistic `version` comparison; version mismatch routes to **Sync Conflict Inbox** (never silent last-write-wins).
  - *Stock & Finance:* No unallocated offline stock consumption; tax invoices & final postings require server confirmation (`TMP-device-0001` mapped to server series on sync).

---

## 11. Document Studio Templates & Placeholders

- Central engine supporting A4, A3, A5, Letter, and thermal (`80mm`/ZPL) sizes, English + embedded **Tamil** fonts.
- Safe parser-based placeholders (`{{company_name}}`, `{{gstin}}`, `{{document_number}}`, `{{batch_number}}`, line-item loops, QR/barcodes) — zero arbitrary code execution.
- Covers all 16 library categories (Security, Reception, HRMS, Purchase, Weighbridge, Inventory, Production, QC, Maintenance, Assets, Packing, Sales, Dispatch, Finance, Management, Job Work/Safety/Recall).

---

## 12. UI/UX Design System & Three User Experiences

- **Design System:** Tailwind CSS + Shadcn/UI + Lucide Icons + TanStack Table, WCAG 2.1 AA compliant, Light/Dark mode, Tamil & English i18n, `>= 44x44px` touch targets.
- **Three Experiences:**
  1. **Executive:** Multi-factory KPIs, P&L, cash flow, high-value approvals.
  2. **Department:** Full filter/sort tables, tabbed details, Document Studio, exports.
  3. **Shop Floor / Gate / Warehouse:** Touch-first large buttons, barcode/QR scan, offline queue badge, simplified task cards.

---

## 13. API Architecture

- Versioned REST under `/api/v1/*` with Zod DTO validation, cursor pagination, allow-listed sort/filter fields, idempotency keys, RFC 7807 Problem Details errors, correlation IDs, OpenAPI `/api/docs`, and Socket.IO for live sync/alerts.

---

## 14. Testing Strategy

- **Unit (Vitest):** Tax, UoM, BOM explosion, MRP netting, payroll/statutory formulas, SoD, number series, balanced journals.
- **Integration (Supertest + PostgreSQL):** Full chains (PO → Weighment → GRN → QC → RM → Production → FG → Packing → Dispatch → Invoice → Accounting).
- **E2E & Offline (Playwright + `axe-core`):** Desktop + mobile + offline conflict/3-day-offline sync + concurrent stock issue + cross-factory/tenant access denial.
- **Performance (k6):** Target `< 2s` list queries at 1M rows, `500` concurrent users, `< 1s` barcode scan.

---

## 15. Phased Roadmap (Aligned with Section 50)

1. **Phase 1 — Foundation:** Tenancy decision, Factory hierarchy, RBAC/ABAC + SoD, Numbering, Audit, Design System + TanStack Table/Filter/Sort framework, Calendar Engine, Offline Dexie Sync Core, Basic CoA.
2. **Phase 2 — Workforce & Front Office:** Security Gate, Reception, Workforce Onboarding, QR ID Cards, Biometric/Offline Attendance, Payroll & Advances, Contractor Management, Document Studio.
3. **Phase 3 — Procurement & Inventory:** CRM/Enquiry, Purchase, Weighbridge hardware/gateway, GRN (QC Hold), 3-Way Match, Warehouse Bins, Ledger, FIFO/FEFO Valuation.
4. **Phase 4 — Manufacturing & Traceability:** Multi-level BOM, MRP, Work Orders/Job Cards, Machine/IoT, 6-Stage QC & Calibration lock, CMMS & Assets, Job Work, Genealogy & Recall.
5. **Phase 5 — Commercial & Logistics:** Sales Orders, Price Lists, Packing (Serial-Carton-Pallet), Loading Scan, Tax Invoice + IRN + E-Way Bill before Gate Exit, POD.
6. **Phase 6 — Finance & Management:** Full Double-Entry Posting Engine, Costing Rollup (Material/Labour/Overhead/Scrap), Budgets, Executive Dashboards & Report Builder.
7. **Phase 7 — Advanced & Edge:** `apps/edge` LAN Sync Server, IoT MQTT/OPC-UA Gateway, Predictive Analytics, Multi-Factory Consolidation.
8. **Phase 8 — Production Readiness:** 1M-row & 500-user k6 load tests, OWASP pentest, Backup/Restore drill (RPO ≤ 15m, RTO ≤ 4h), Data Migration UAT.

---

## 16. Module Dependency Map

```text
platform / organization / iam / audit / numbering / calendar / sync
   ├──► security / reception
   ├──► workforce / hrms / payroll
   ├──► inventory / warehouse / weighbridge / traceability
   │       ├──► procurement / quality
   │       └──► bom / mrp / production / maintenance / packing
   └──► crm / sales / dispatch / invoicing ──► finance (PostingService) ──► reporting / bi
```

---

## 17. Missing Processes, Data Relationships & Open Questions (Please Confirm Before Phase 1 Code)

1. **[CRITICAL CONFLICT] Multi-Tenant SaaS vs Single-Tenant ERP:**
   - In the previous message, you asked to **convert the ERP to Single-Tenant** (remove `tenantSlug`, `Founder Platform`, and RLS).
   - In this new master prompt (Sections **2.6**, **2.7**, **47.28**), **Multi-tenancy (`tenant_id` + PostgreSQL RLS + Founder Control Panel)** is explicitly required again.
   - **Question:** Should we **restore Multi-Tenant + Founder Control Panel** as specified in Sections 2.6–2.7, or keep **Single-Tenant** (one company, multiple factories)?
2. **PostgreSQL & Node Version:** Current local Docker uses `postgres:16-alpine`; Section 2.3 mentions `PostgreSQL 18+`. Shall we upgrade Docker Compose to `postgres:18` (or `17`) now, or stay on `16` locally?
3. **Weighbridge & Biometric Hardware:** For Phase 2/3, which physical weighbridge/biometric protocol should the local device gateway target first (e.g., RS232 serial over TCP/IP, or REST webhook)?
4. **GST / E-Invoice Provider:** Which GSP/IRP sandbox provider (e.g., ClearTax, NIC Sandbox, Masters India) will you use for IRN & E-Way Bill integration?
5. **Tamil Localization Scope:** Should Tamil labels cover **Shop-Floor, Gate, Attendance & Document Studio PDFs** first, or every admin/finance screen as well?
