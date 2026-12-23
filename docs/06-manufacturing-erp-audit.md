# Universal Manufacturing ERP — Existing System Audit & Implementation Matrix

**Date:** 2026-12-23  
**Scope:** Full audit of `apps/api`, `apps/web`, `packages/db`, `packages/validation`, and `packages/ui` against the **DASA TECH — Universal Manufacturing ERP Master Development Prompt**.

---

## 1. Executive Summary

The existing codebase provides a solid multi-tenant SaaS foundation:
- **Strong Foundations (`Working correctly`):** PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`, `withTenantTransaction`), Argon2id + JWT/refresh token rotation (`AuthService`), RBAC (`PolicyService`), immutable `PostingService` & `StockLedgerEntry` with `SELECT ... FOR UPDATE` row locking, `NumberSeriesService`, `AuditService` + `DocumentLink`, unified `BusinessParty` master data, and 5 live Role Dashboards with Light/Dark theme.
- **Key Manufacturing Gaps:** Several critical manufacturing-specific workflows are either **Not implemented** (Weighbridge & Weighing Scale Management, MRP netting engine, Workflow Matrix UI) or **Partially implemented / Data-flow disconnected** (GRN posts directly to `AVAILABLE` instead of `QUARANTINE`/`QC_PENDING`; QC does not automatically release/quarantine stock; Production lacks operation-level WIP/downtime/scrap costing; Packing does not deduct packaging material inventory; Sales lacks ATP stock check, stock reservation, and partial-fulfilment backorder tracking).

---

## 2. Implementation Matrix (18 Modules + Manufacturing Capabilities)

Classification legend:
- **Working correctly** | **Partially implemented** | **UI-only** | **Backend-only** | **Incorrect business logic** | **Missing validation** | **Missing permissions** | **Duplicate functionality** | **Not implemented**

| Module | Existing Status | Missing Functionality | Data-Flow Issues | Required Changes |
|---|---|---|---|---|
| **Platform & Founder (`platform`)** | Working correctly | Industry-specific manufacturing preset packs (Textile, Food, Tea, Pharma, Chemical, Engineering). | None critical. | Add manufacturing industry config presets in `ConfigVersion`. |
| **IAM & Security (`iam`)** | Working correctly | Granular record-level scopes (Branch/Warehouse/Department/Own) across all endpoints; manufacturing role templates (Weighbridge Operator, Production Planner, QC Inspector, Picker/Packer). | Some controllers check module permission without branch/warehouse scope filtering. | Seed manufacturing role templates; enforce branch/warehouse scope in `PolicyService`. |
| **Workflow & Approvals (`workflow`)** | Partially implemented | **Workflow Matrix UI** (amount-based approval tiers, SLA, multi-step rules); `ApprovalService` supporting non-PO documents (PR, SO, MRP, Stock Adjustment, Weight Correction). | `ApprovalInbox` only has approve/reject buttons wired for `PURCHASE_ORDER`. | Add `GET/PUT /api/v1/approvals/matrix`, generalize approval actions across all document types, build Workflow Matrix UI. |
| **Organization & Master Data (`org`)** | Working correctly | Vehicle master; Packaging material specs; Customer-specific price lists; Alternate items/substitutes. | None critical (normalized `BusinessParty` + `Item` + `Warehouse` exist). | Extend `Item` / `Party` with packaging specs, price lists, and vehicle master. |
| **Procurement (`procurement`)** | Partially implemented | Gate Entry linkage; **3-Way Matching** tolerance & exception approval (PO vs GRN vs Vendor Invoice); PO revision history snapshots; automated PR from MRP/min-stock. | `GrnInvoiceService.createGrn` immediately posts received qty to `stockStatus: 'AVAILABLE'` (`grn-invoice.service.ts:84`) bypassing Incoming QC. | Route GRN receipts to `QUARANTINE` / `QC_PENDING` when QC is enabled; add 3-way match engine & PO revision history. |
| **Weighbridge & Weighing Scale** | **Not implemented** | `Weighbridge`, `WeighmentTicket`, `WeightReading`, `WeightCorrection` models, `WeighmentService` (Gross - Tare = Net), scale config, weight slip print, silent-edit lock + correction approval. | No weighment gate before GRN or Dispatch. | Build full Weighbridge module (DB + Service + API + Touch UI) linked to Gate Entry, GRN, and Dispatch. |
| **Inventory & Warehouse (`inventory`)** | Partially implemented | Separate `RESERVED`, `BLOCKED`, `QC_PENDING` balance tracking; `ReservationService` (ATP calculation, prevent duplicate reservations); FIFO/FEFO batch picking; Cycle counting & stock ageing. | `StockStatusType` only has `AVAILABLE | QUARANTINE | REJECTED | IN_TRANSIT`; no formal `StockReservation` lifecycle. | Add `StockReservation`, `QC_PENDING`/`BLOCKED` statuses, ATP calculation (`Eligible - Reserved`), FIFO/FEFO issue, and cycle count variance posting. |
| **Material Requirement Planning (MRP)** | **Not implemented** | `MaterialRequirementService` to explode Sales Orders & Forecasts through `BomVersion`, net against eligible stock + reservations + open POs/Production Orders + safety stock, and generate planned PRs / Production Orders. | Sales Order shortage does not trigger production or procurement planning. | Build MRP engine (DB `MrpRun` / `MrpSuggestion`, `MaterialRequirementService`, API, Planner UI). |
| **Production (`operations`)** | Partially implemented | Operation-level `ProductionExecution` (start/pause/complete per WorkCentre/Machine); WIP tracking & valuation; Labour & Machine downtime recording; Scrap/Rework accounting; Double-deduction guard (manual issue vs backflush). | Production completion does not track operation-by-operation WIP or labour/machine cost absorption. | Add `ProductionPlanningService` & `ProductionExecutionService`, operation logs, WIP valuation, scrap/rework flows. |
| **Quality Control (`operations`)** | Partially implemented | Inspection templates & parameter tolerances (min/max); Sampling plans; **Auto stock-status transition** on QC Pass/Fail; Non-Conformance Reports (NCR) & CAPA workflow; Retest & conditional acceptance. | `QcInspection` records pass/fail without automatically releasing `QUARANTINE` stock to `AVAILABLE` or blocking `REJECTED` stock. | Build `QualityService` with templates, tolerances, NCR/CAPA, and transactional stock-status transitions. |
| **Packing & Labelling (`operations`)** | Partially implemented | Multi-level hierarchy (`Unit → Box → Carton → Pallet`); Packaging material consumption deduction; Weight verification; Serialized Barcode/QR label print; Packing reconciliation & repack history. | `PackingContainer` does not deduct cartons/labels/packaging consumables from inventory. | Build `PackingService` with packaging BOM deduction, weight check, label generation, and reconciliation. |
| **Dispatch & Logistics (`operations`)** | Partially implemented | Sales Order → Pick List → Packing → Final QC → Weighment → Gate Pass → Shipment → POD flow enforcement; Partial dispatch & backorder tracking; Over-dispatch guard. | Order vs Shipment vs Invoice quantities are not reconciled against backorders. | Upgrade `DispatchService` with Gate Pass, POD upload, weighment check, and partial-dispatch/backorder enforcement. |
| **Sales & CRM (`sales`)** | Partially implemented | Customer Enquiry & Requirement Analysis; Finished-goods ATP check; Credit-limit override approval audit; Backorders; Customer-specific pricing. | Sales Order creation does not auto-check ATP or create `StockReservation` / MRP demand. | Connect `SalesService` to `ReservationService` (ATP), credit override workflow, and `MaterialRequirementService`. |
| **Finance & Accounting (`finance`)** | Working correctly (core) / Partially implemented (costing) | **Manufacturing Costing** (raw material + direct labour + machine/overhead + scrap/rework + WIP valuation + standard vs actual variance). | Journal posting & period lock work well via `PostingService`, but production cost variance is missing. | Add manufacturing cost rollup & WIP/variance postings through `PostingService`. |
| **HRMS & Payroll (`hrms`)** | Working correctly (core) / Partially implemented (mfg labour) | Labour allocation to Production Orders / Work Centres / Operations; Shift & overtime integration with shop-floor execution. | Attendance & piece-rate exist, but are not linked to `ProductionOrder` / `WorkCentre` labour costing. | Link attendance/piece-rate logs to Production Orders and Work Centres. |
| **Maintenance & Assets (`operations`/`finance`)** | Partially implemented | Asset calibration schedules (weighing scales/QC instruments); Machine downtime impact on Production Planning; Overdue PM alerts. | `MaintenanceWorkOrder` & `FixedAsset` exist separately without downtime feedback to scheduling. | Link `Machine` downtime & calibration status to `ProductionPlanningService` and `NotificationService`. |
| **Reporting, Audit, Files & Notifications** | Working correctly (core) | Manufacturing BI reports (Plan vs Actual, BOM variance, Yield/Scrap, WIP, Stock Ageing, Supplier Quality, 3-Way Match exceptions); Scheduled alerts (reorder, QC pending, calibration due). | Existing reports cover finance/core; manufacturing operational reports need dedicated queries. | Add manufacturing report endpoints, async export jobs, and automated alert rules. |

---

## 3. Proposed Phased Execution Plan (Aligned with Section 34)

1. **Phase 1 — Foundation & Governance:**
   - Workflow Matrix UI + generalized `ApprovalService` across all document types
   - Manufacturing RBAC role templates + branch/warehouse record scoping in `PolicyService`
   - Inventory status & `StockReservation` schema foundation (`QC_PENDING`, `RESERVED`, `BLOCKED`, ATP calculation)
2. **Phase 2 — Procurement, Weighbridge & Raw Material Warehouse:**
   - Dedicated Weighbridge & Weighing Scale module (`WeighmentService`, Gross/Tare/Net, correction audit)
   - GRN → `QUARANTINE`/`QC_PENDING` flow + 3-Way Matching (PO vs GRN vs Invoice)
   - FIFO/FEFO batch picking & Cycle Counting
3. **Phase 3 — MRP & Production Execution:**
   - `MaterialRequirementService` (Sales Order/Forecast → BOM explosion → Netting → Planned PR/Production Orders)
   - `ProductionPlanningService` & `ProductionExecutionService` (WorkCentre operations, WIP, Scrap/Rework, Manual vs Backflush guard)
4. **Phase 4 — Quality Control, Packing & Dispatch:**
   - `QualityService` (Templates, Tolerances, Auto Stock Transition, NCR/CAPA)
   - `PackingService` (Unit/Box/Carton/Pallet, Packaging Material Deduction, Labels)
   - `DispatchService` (ATP → Pick → Pack → Final QC → Weighment → Gate Pass → POD → Partial Dispatch/Backorder)
5. **Phase 5 — Manufacturing Costing, Labour & Maintenance Integration:**
   - WIP & Standard vs Actual Production Costing via `PostingService`
   - Shop-floor Labour Allocation + Machine Downtime/Calibration integration
6. **Phase 6 — Manufacturing BI Reports, Touch UX & End-to-End Verification:**
   - Manufacturing reports, automated alerts, 44×44px touch ergonomics, and full E2E verification of Scenarios 1–7 (Section 33).

---

## 4. Implementation Completion Status (Phases 1–8)

| Phase | Scope Delivered | Key Files |
|---|---|---|
| **Phase 1 — Foundation & Governance** | `StockStatus` extensions (`QC_PENDING`, `BLOCKED`, `RESERVED`), `StockReservation` + RLS, `ReservationService` (ATP), `WorkflowMatrix` API & UI, `PolicyService` record scoping, manufacturing role templates. | `packages/db/prisma/schema.prisma`, `apps/api/src/modules/inventory/reservation.service.ts`, `apps/web/src/features/approvals/WorkflowMatrix.tsx` |
| **Phase 2 — Procurement, Weighbridge & Raw Material Warehouse** | `Weighbridge`, `WeighmentTicket`, `WeightCorrection` + RLS, `WeighmentService` (`Gross - Tare = Net`, lock & maker-checker correction), GRN → `QC_PENDING`, 3-Way Match override tracking, FIFO/FEFO batch suggestion, Cycle Count. | `apps/api/src/modules/operations/weighment.service.ts`, `apps/api/src/modules/procurement/grn-invoice.service.ts`, `apps/web/src/features/operations/WeighbridgeWorkspace.tsx` |
| **Phase 3 — MRP & Production Execution** | `MrpRun`, `MrpSuggestion`, `ProductionOperationLog` + RLS, `MaterialRequirementService` (BOM explosion & netting), `ProductionExecutionService` (manual issue, double-deduction guard, WIP/scrap/rework/downtime). | `apps/api/src/modules/operations/mrp.service.ts`, `apps/api/src/modules/operations/production-execution.service.ts`, `apps/web/src/features/operations/MrpAndExecutionTab.tsx` |
| **Phase 4 — Quality Control, Packing & Dispatch** | `QcTemplate`, `NonConformanceReport` + RLS, `QualityService` (6-stage QC, auto stock transition, NCR/CAPA), `PackingDispatchService` (packaging material deduction, partial dispatch, over-dispatch guard, POD). | `apps/api/src/modules/operations/quality.service.ts`, `apps/api/src/modules/operations/packing-dispatch.service.ts`, `apps/web/src/features/operations/QualityAndDispatchTab.tsx` |
| **Phase 5 — Costing, Labour & Maintenance Integration** | `ProductionLabourLog`, `Machine` calibration fields + RLS, `ManufacturingCostingService` (shop-floor labour WIP rollup, standard vs actual variance journal posting, downtime/calibration alerts). | `apps/api/src/modules/operations/manufacturing-costing.service.ts`, `apps/web/src/features/operations/CostingAndLabourTab.tsx` |
| **Phase 6 & 7 — BI, Alerts & Performance** | `getManufacturingBiSummary`, `getModuleDigest`, `evaluate-alerts` notification engine, Vite `manualChunks` code splitting. | `apps/api/src/modules/reporting/reporting.service.ts`, `apps/api/src/modules/notifications/notifications.controller.ts`, `apps/web/vite.config.ts` |
| **Phase 8 — Production Readiness** | Full typecheck, lint, `dependency-cruiser` boundary check, 41 unit tests, 4 Playwright E2E/axe checks, and verified backup/restore & OWASP runbooks. | `docs/operations/backup-restore-runbook.md`, `docs/operations/security-review-owasp.md`, `infra/k6/r1-load-test.js` |
