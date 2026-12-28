import { Injectable } from '@nestjs/common';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

export type CuratedDatasetKey =
  | 'purchase_orders_summary'
  | 'goods_receipts_register'
  | 'sales_orders_register'
  | 'sales_invoices_summary'
  | 'stock_balances_summary'
  | 'stock_ledger_entries'
  | 'production_orders_summary'
  | 'qc_inspections_register'
  | 'ncr_register'
  | 'maintenance_work_orders'
  | 'machines_register'
  | 'dispatch_shipments_register'
  | 'journal_entries_register'
  | 'payroll_runs_summary'
  | 'employees_register'
  | 'gate_passes_register'
  | 'trace_events_register';

export type FieldDataType = 'string' | 'number' | 'date' | 'boolean';

export interface DatasetFieldMeta {
  key: string;
  label: string;
  type: FieldDataType;
  description: string;
  groupable: boolean;
  aggregatable: boolean;
}

export interface DatasetDefinition {
  key: CuratedDatasetKey;
  label: string;
  category:
    | 'Purchase'
    | 'Sales'
    | 'Inventory'
    | 'Production'
    | 'Quality'
    | 'Maintenance'
    | 'Dispatch'
    | 'Finance'
    | 'HRMS'
    | 'Gate & Security'
    | 'Traceability';
  description: string;
  permission: string;
  drillDownView: string;
  dateField?: string;
  allowedColumns: string[];
  fields: DatasetFieldMeta[];
}

export type FilterOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'gt'
  | 'lt'
  | 'between'
  | 'before'
  | 'after'
  | 'is_empty'
  | 'is_not_empty'
  | 'in'
  | 'not_in';

export interface ReportFilterCondition {
  field: string;
  operator: FilterOperator;
  value?: string;
  valueTo?: string;
}

export interface ReportQueryInput {
  dataset: string;
  columns: string[];
  dateRange?: { from?: string; to?: string };
  filters?: {
    logic: 'AND' | 'OR';
    conditions: ReportFilterCondition[];
  };
  sortBy?: { field: string; direction: 'asc' | 'desc' };
  groupBy?: string;
  aggregations?: Array<{ field: string; fn: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'distinct' }>;
  page?: number;
  pageSize?: number;
}

export interface SavedReportConfig {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  category: string;
  dataset: CuratedDatasetKey;
  columns: string[];
  groupBy?: string;
  sortBy?: { field: string; direction: 'asc' | 'desc' };
  filters?: ReportQueryInput['filters'];
  chartType: 'table' | 'bar' | 'line' | 'pie';
  visibility: 'PRIVATE' | 'DEPARTMENT' | 'ORGANIZATION';
  ownerEmail: string;
  createdAt: string;
  lastRunAt?: string;
}

export interface ScheduledReportConfig {
  id: string;
  tenantId: string;
  name: string;
  dataset: CuratedDatasetKey;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
  cronOrTime: string;
  recipients: string[];
  format: 'PDF' | 'EXCEL' | 'CSV';
  active: boolean;
  ownerEmail: string;
  nextRunAt: string;
  lastStatus: 'READY' | 'SENT';
}

function f(
  key: string,
  label: string,
  type: FieldDataType,
  description: string,
): DatasetFieldMeta {
  return {
    key,
    label,
    type,
    description,
    groupable: type === 'string' || type === 'boolean',
    aggregatable: type === 'number',
  };
}

function makeDef(
  def: Omit<DatasetDefinition, 'allowedColumns'>,
): DatasetDefinition {
  return {
    ...def,
    allowedColumns: def.fields.map((x) => x.key),
  };
}

const CURATED_DATASETS: Record<CuratedDatasetKey, DatasetDefinition> = {
  purchase_orders_summary: makeDef({
    key: 'purchase_orders_summary',
    label: 'Purchase Order Register',
    category: 'Purchase',
    description: 'Approved, pending, and posted purchase orders with totals and dates.',
    permission: 'reporting.datasets.purchase_orders.read',
    drillDownView: 'po',
    dateField: 'orderDate',
    fields: [
      f('id', 'PO ID', 'string', 'Unique purchase order identifier'),
      f('documentNumber', 'PO Number', 'string', 'Official posted PO number'),
      f('draftNumber', 'Draft Number', 'string', 'Draft sequence number'),
      f('status', 'Status', 'string', 'Workflow status (DRAFT, SUBMITTED, APPROVED, POSTED)'),
      f('totalAmount', 'Total Amount', 'number', 'Net order value including taxes'),
      f('currencyCode', 'Currency', 'string', 'Transaction currency code'),
      f('orderDate', 'Order Date', 'date', 'Date purchase order was raised'),
    ],
  }),
  goods_receipts_register: makeDef({
    key: 'goods_receipts_register',
    label: 'GRN Register',
    category: 'Purchase',
    description: 'Goods Receipt Notes linked to purchase orders and weighments.',
    permission: 'reporting.datasets.purchase_orders.read',
    drillDownView: 'po',
    dateField: 'receiptDate',
    fields: [
      f('id', 'GRN ID', 'string', 'Unique GRN identifier'),
      f('documentNumber', 'GRN Number', 'string', 'Goods Receipt document number'),
      f('status', 'Status', 'string', 'Receipt status'),
      f('qcRequired', 'QC Required', 'boolean', 'Whether incoming inspection is mandatory'),
      f('receiptDate', 'Receipt Date', 'date', 'Material receipt timestamp'),
      f('purchaseOrderId', 'PO Reference', 'string', 'Linked purchase order ID'),
      f('warehouseId', 'Warehouse ID', 'string', 'Receiving warehouse'),
    ],
  }),
  sales_orders_register: makeDef({
    key: 'sales_orders_register',
    label: 'Sales Order Register',
    category: 'Sales',
    description: 'Customer sales orders, fulfillment status, and tax subtotals.',
    permission: 'reporting.datasets.sales_invoices.read',
    drillDownView: 'sales',
    dateField: 'orderDate',
    fields: [
      f('id', 'Order ID', 'string', 'Unique sales order ID'),
      f('documentNumber', 'SO Number', 'string', 'Sales Order number'),
      f('status', 'Status', 'string', 'Order lifecycle status'),
      f('subtotalAmount', 'Subtotal', 'number', 'Taxable value before GST'),
      f('taxAmount', 'Tax Amount', 'number', 'Computed GST/tax amount'),
      f('totalAmount', 'Total Amount', 'number', 'Gross sales order total'),
      f('currencyCode', 'Currency', 'string', 'Billing currency'),
      f('orderDate', 'Order Date', 'date', 'Sales order booking date'),
    ],
  }),
  sales_invoices_summary: makeDef({
    key: 'sales_invoices_summary',
    label: 'Sales Invoice & Receivables Register',
    category: 'Sales',
    description: 'Posted customer tax invoices, collections, and outstanding receivables.',
    permission: 'reporting.datasets.sales_invoices.read',
    drillDownView: 'sales',
    dateField: 'invoiceDate',
    fields: [
      f('id', 'Invoice ID', 'string', 'Unique invoice ID'),
      f('documentNumber', 'Invoice Number', 'string', 'GST invoice number'),
      f('status', 'Status', 'string', 'Posting & settlement status'),
      f('subtotalAmount', 'Subtotal', 'number', 'Pre-tax invoice value'),
      f('taxAmount', 'Tax Amount', 'number', 'Total tax charged'),
      f('totalAmount', 'Invoice Total', 'number', 'Grand invoice total'),
      f('paidAmount', 'Paid Amount', 'number', 'Collected customer receipts'),
      f('invoiceDate', 'Invoice Date', 'date', 'Invoice posting date'),
    ],
  }),
  stock_balances_summary: makeDef({
    key: 'stock_balances_summary',
    label: 'Current Stock & Valuation',
    category: 'Inventory',
    description: 'Live warehouse-wise batch stock balances, QC status, and unit cost.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'inventory',
    fields: [
      f('id', 'Balance ID', 'string', 'Stock balance record ID'),
      f('warehouseId', 'Warehouse ID', 'string', 'Storage warehouse'),
      f('itemId', 'Item ID', 'string', 'Material or product ID'),
      f('batchNo', 'Batch No', 'string', 'Manufacturing or inward batch code'),
      f('stockStatus', 'Stock Status', 'string', 'AVAILABLE, QC_PENDING, QUARANTINE, BLOCKED'),
      f('qtyOnHand', 'Qty On Hand', 'number', 'Current physical quantity'),
      f('avgUnitCost', 'Avg Unit Cost', 'number', 'Weighted average unit cost'),
    ],
  }),
  stock_ledger_entries: makeDef({
    key: 'stock_ledger_entries',
    label: 'Stock Ledger Movements',
    category: 'Inventory',
    description: 'Immutable inventory ledger movements across receipts, issues, and dispatches.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'inventory',
    dateField: 'postedAt',
    fields: [
      f('id', 'Entry ID', 'string', 'Ledger entry ID'),
      f('warehouseId', 'Warehouse ID', 'string', 'Warehouse'),
      f('itemId', 'Item ID', 'string', 'Item'),
      f('batchNo', 'Batch No', 'string', 'Batch number'),
      f('stockStatus', 'Status', 'string', 'Stock bucket'),
      f('qtyDelta', 'Qty Delta', 'number', 'Signed quantity movement'),
      f('unitCost', 'Unit Cost', 'number', 'Valuation rate'),
      f('valueDelta', 'Value Delta', 'number', 'Financial stock value change'),
      f('sourceDocType', 'Source Doc Type', 'string', 'Originating transaction type'),
      f('postedAt', 'Posted At', 'date', 'Ledger posting timestamp'),
    ],
  }),
  production_orders_summary: makeDef({
    key: 'production_orders_summary',
    label: 'Production Plan vs Actual',
    category: 'Production',
    description: 'Shop-floor production orders with planned, produced, scrap, rework, and WIP costs.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'operations',
    dateField: 'createdAt',
    fields: [
      f('id', 'Order ID', 'string', 'Production order ID'),
      f('documentNumber', 'Production No', 'string', 'Work order number'),
      f('status', 'Status', 'string', 'PLANNED, IN_PROGRESS, COMPLETED'),
      f('plannedQty', 'Planned Qty', 'number', 'Target production quantity'),
      f('producedQty', 'Produced Qty', 'number', 'Actual good output'),
      f('scrapQty', 'Scrap Qty', 'number', 'Rejected / scrap quantity'),
      f('reworkQty', 'Rework Qty', 'number', 'Quantity sent for rework'),
      f('wipMaterialCost', 'WIP Material Cost', 'number', 'Consumed raw material cost'),
      f('wipLaborCost', 'WIP Labor Cost', 'number', 'Direct labour cost'),
      f('createdAt', 'Created Date', 'date', 'Order release date'),
    ],
  }),
  qc_inspections_register: makeDef({
    key: 'qc_inspections_register',
    label: 'QC Inspection Register',
    category: 'Quality',
    description: 'Incoming, in-process, and final quality control inspection results.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'operations',
    dateField: 'inspectedAt',
    fields: [
      f('id', 'Inspection ID', 'string', 'QC inspection ID'),
      f('batchNo', 'Batch No', 'string', 'Inspected batch'),
      f('stage', 'Stage', 'string', 'INCOMING, IN_PROCESS, FINAL'),
      f('sampleQty', 'Sample Qty', 'number', 'Sample size tested'),
      f('result', 'Result', 'string', 'PASSED, REJECTED, REWORK'),
      f('capaNote', 'CAPA Note', 'string', 'Corrective / preventive note'),
      f('inspectedAt', 'Inspected At', 'date', 'Inspection timestamp'),
    ],
  }),
  ncr_register: makeDef({
    key: 'ncr_register',
    label: 'Non-Conformance (NCR) Register',
    category: 'Quality',
    description: 'Open and closed non-conformance reports with root cause and CAPA actions.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'operations',
    dateField: 'createdAt',
    fields: [
      f('id', 'NCR ID', 'string', 'NCR ID'),
      f('ncrNumber', 'NCR Number', 'string', 'Non-conformance document number'),
      f('batchNo', 'Batch No', 'string', 'Affected batch'),
      f('qty', 'Affected Qty', 'number', 'Non-conforming quantity'),
      f('status', 'Status', 'string', 'OPEN, IN_REVIEW, CLOSED'),
      f('rootCause', 'Root Cause', 'string', 'Identified root cause'),
      f('createdAt', 'Created At', 'date', 'NCR raised date'),
    ],
  }),
  maintenance_work_orders: makeDef({
    key: 'maintenance_work_orders',
    label: 'Maintenance & Downtime Register',
    category: 'Maintenance',
    description: 'Preventive and breakdown maintenance work orders, downtime hours, and spare costs.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'operations',
    dateField: 'completedAt',
    fields: [
      f('id', 'WO ID', 'string', 'Maintenance work order ID'),
      f('documentNumber', 'MWO Number', 'string', 'Maintenance document number'),
      f('type', 'Type', 'string', 'PREVENTIVE or BREAKDOWN'),
      f('status', 'Status', 'string', 'Work order status'),
      f('downtimeHours', 'Downtime (Hrs)', 'number', 'Machine downtime duration'),
      f('spareCost', 'Spare Cost', 'number', 'Cost of spare parts consumed'),
      f('completedAt', 'Completed At', 'date', 'Completion date'),
    ],
  }),
  machines_register: makeDef({
    key: 'machines_register',
    label: 'Machine & Calibration Register',
    category: 'Maintenance',
    description: 'Shop-floor machines, operational status, and calibration due dates.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'operations',
    dateField: 'createdAt',
    fields: [
      f('id', 'Machine ID', 'string', 'Machine ID'),
      f('code', 'Machine Code', 'string', 'Asset / machine code'),
      f('name', 'Machine Name', 'string', 'Machine description'),
      f('status', 'Operational Status', 'string', 'RUNNING, IDLE, DOWN, MAINTENANCE'),
      f('calibrationStatus', 'Calibration Status', 'string', 'VALID, DUE_SOON, OVERDUE'),
      f('nextCalibrationDueAt', 'Next Calibration', 'date', 'Scheduled calibration due date'),
    ],
  }),
  dispatch_shipments_register: makeDef({
    key: 'dispatch_shipments_register',
    label: 'Dispatch & Logistics Register',
    category: 'Dispatch',
    description: 'Outward shipments, e-Way bills, vehicle numbers, drivers, and POD delivery status.',
    permission: 'reporting.datasets.sales_invoices.read',
    drillDownView: 'operations',
    dateField: 'dispatchedAt',
    fields: [
      f('id', 'Shipment ID', 'string', 'Dispatch shipment ID'),
      f('documentNumber', 'Dispatch No', 'string', 'Delivery challan / dispatch number'),
      f('stage', 'Stage', 'string', 'PACKED, DISPATCHED, DELIVERED'),
      f('vehicleNo', 'Vehicle No', 'string', 'Transport vehicle registration'),
      f('driverName', 'Driver', 'string', 'Assigned driver'),
      f('ewayBillNo', 'e-Way Bill', 'string', 'GST e-Way bill reference'),
      f('dispatchedQty', 'Dispatched Qty', 'number', 'Quantity shipped'),
      f('dispatchedAt', 'Dispatched At', 'date', 'Gate-out dispatch timestamp'),
      f('deliveredAt', 'Delivered At', 'date', 'Customer POD delivery timestamp'),
    ],
  }),
  journal_entries_register: makeDef({
    key: 'journal_entries_register',
    label: 'General Ledger Journal Register',
    category: 'Finance',
    description: 'Posted double-entry accounting journals across procurement, sales, and payroll.',
    permission: 'finance.journals.journal_entry.read',
    drillDownView: 'finance',
    dateField: 'postingDate',
    fields: [
      f('id', 'Journal ID', 'string', 'Journal entry ID'),
      f('journalNumber', 'Journal No', 'string', 'Sequential GL voucher number'),
      f('sourceDocType', 'Source Module', 'string', 'Originating ERP document type'),
      f('description', 'Narration', 'string', 'Accounting narration'),
      f('postingDate', 'Posting Date', 'date', 'Fiscal posting date'),
      f('createdAt', 'Created At', 'date', 'Entry creation timestamp'),
    ],
  }),
  payroll_runs_summary: makeDef({
    key: 'payroll_runs_summary',
    label: 'Payroll Summary Register',
    category: 'HRMS',
    description: 'Monthly & piece-rate payroll runs with gross and net disbursements.',
    permission: 'hrms.payroll.payroll_run.read',
    drillDownView: 'hrms',
    dateField: 'createdAt',
    fields: [
      f('id', 'Payroll ID', 'string', 'Payroll run ID'),
      f('periodCode', 'Period', 'string', 'Payroll period (YYYY-MM)'),
      f('runType', 'Run Type', 'string', 'MONTHLY or PIECE_RATE'),
      f('status', 'Status', 'string', 'DRAFT, APPROVED, POSTED'),
      f('totalGross', 'Total Gross', 'number', 'Gross earnings'),
      f('totalNet', 'Total Net', 'number', 'Net payable after deductions'),
      f('createdAt', 'Run Date', 'date', 'Payroll generation date'),
    ],
  }),
  employees_register: makeDef({
    key: 'employees_register',
    label: 'Employee Directory Register',
    category: 'HRMS',
    description: 'Active workforce directory (sensitive bank and tax IDs masked by policy).',
    permission: 'hrms.payroll.payroll_run.read',
    drillDownView: 'hrms',
    fields: [
      f('id', 'Employee ID', 'string', 'Employee record ID'),
      f('empCode', 'Employee Code', 'string', 'Staff code'),
      f('fullName', 'Full Name', 'string', 'Employee name'),
      f('currencyCode', 'Pay Currency', 'string', 'Salary currency'),
      f('isActive', 'Active', 'boolean', 'Current employment status'),
    ],
  }),
  gate_passes_register: makeDef({
    key: 'gate_passes_register',
    label: 'Gate & Security Pass Register',
    category: 'Gate & Security',
    description: 'Visitor, vehicle, and material inward/outward gate pass logs.',
    permission: 'org.companies.company.read',
    drillDownView: 'security',
    dateField: 'entryAt',
    fields: [
      f('id', 'Pass ID', 'string', 'Gate pass ID'),
      f('passNumber', 'Pass Number', 'string', 'Gate pass number'),
      f('passType', 'Pass Type', 'string', 'VISITOR, VEHICLE, MATERIAL'),
      f('direction', 'Direction', 'string', 'INWARD or OUTWARD'),
      f('subjectName', 'Visitor / Subject', 'string', 'Person or carrier name'),
      f('organization', 'Organization', 'string', 'External company'),
      f('vehicleNo', 'Vehicle No', 'string', 'Vehicle registration'),
      f('status', 'Status', 'string', 'REQUESTED, CHECKED_IN, CHECKED_OUT'),
      f('entryAt', 'Entry Time', 'date', 'Gate check-in timestamp'),
    ],
  }),
  trace_events_register: makeDef({
    key: 'trace_events_register',
    label: 'Batch Genealogy & Traceability Log',
    category: 'Traceability',
    description: 'End-to-end batch, serial, and shop-floor location traceability events.',
    permission: 'reporting.datasets.stock_balances.read',
    drillDownView: 'traceability',
    dateField: 'deviceTime',
    fields: [
      f('id', 'Event ID', 'string', 'Trace event ID'),
      f('traceCode', 'Trace Code', 'string', 'Unique QR / barcode trace ID'),
      f('entityType', 'Entity Type', 'string', 'BATCH, PRODUCTION, SHIPMENT'),
      f('batchNo', 'Batch No', 'string', 'Batch identifier'),
      f('action', 'Action', 'string', 'Lifecycle action recorded'),
      f('locationCode', 'Location', 'string', 'Factory / bin location code'),
      f('qty', 'Qty', 'number', 'Tracked quantity'),
      f('uomCode', 'UOM', 'string', 'Unit of measure'),
      f('deviceTime', 'Event Time', 'date', 'Captured event timestamp'),
    ],
  }),
};

/**
 * Curated-dataset Report Builder, BI Overview, Operational Alerts, and Saved/Scheduled Reports.
 * Never queries raw arbitrary tables; enforces tenant isolation, field whitelist, and row limits.
 */
@Injectable()
export class ReportingService {
  private readonly savedReports = new Map<string, SavedReportConfig[]>();
  private readonly scheduledReports = new Map<string, ScheduledReportConfig[]>();

  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  listCuratedDatasets(actor?: AuthenticatedActor) {
    const all = Object.values(CURATED_DATASETS);
    if (!actor) return all;
    const perms = new Set(actor.permissions ?? []);
    return all.filter((d) => perms.has(d.permission));
  }

  /**
   * Preserved curated report runner (used by automated tests & quick exports).
   */
  async runCuratedReport(
    actor: AuthenticatedActor,
    params: {
      dataset: string;
      columns: string[];
      limit?: number;
    },
  ) {
    const def = CURATED_DATASETS[params.dataset as CuratedDatasetKey];
    if (!def) {
      throw new DomainValidationException(
        `Dataset '${params.dataset}' is not a published curated dataset.`,
        undefined,
        'UNPUBLISHED_REPORT_DATASET',
      );
    }

    this.policy.assertCan({ actor, permission: def.permission });

    const invalidCols = params.columns.filter((c) => !def.allowedColumns.includes(c));
    if (invalidCols.length > 0) {
      throw new DomainValidationException(
        `Columns not permitted on dataset '${def.key}': ${invalidCols.join(', ')}`,
        undefined,
        'INVALID_REPORT_COLUMNS',
      );
    }

    const rowLimit = Math.min(Math.max(params.limit ?? 100, 1), 1000);
    const select = Object.fromEntries(params.columns.map((c) => [c, true]));

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      return this.fetchDatasetRows(tx, actor.tenantId, def.key, select, rowLimit);
    });
  }

  /**
   * Full Report Builder & Viewer Query Engine with server-side filtering, sorting, grouping, aggregations, and pagination.
   */
  async runAdvancedReport(actor: AuthenticatedActor, input: ReportQueryInput) {
    const start = Date.now();
    const def = CURATED_DATASETS[input.dataset as CuratedDatasetKey];
    if (!def) {
      throw new DomainValidationException(
        `Dataset '${input.dataset}' is not a published curated dataset.`,
        undefined,
        'UNPUBLISHED_REPORT_DATASET',
      );
    }

    this.policy.assertCan({ actor, permission: def.permission });

    const columns = input.columns.length > 0 ? input.columns : def.allowedColumns.slice(0, 5);
    const invalidCols = columns.filter((c) => !def.allowedColumns.includes(c));
    if (invalidCols.length > 0) {
      throw new DomainValidationException(
        `Columns not permitted on dataset '${def.key}': ${invalidCols.join(', ')}`,
        undefined,
        'INVALID_REPORT_COLUMNS',
      );
    }

    if (input.groupBy && !def.allowedColumns.includes(input.groupBy)) {
      throw new DomainValidationException(`Invalid groupBy column '${input.groupBy}'.`);
    }
    if (input.sortBy && !def.allowedColumns.includes(input.sortBy.field)) {
      throw new DomainValidationException(`Invalid sortBy column '${input.sortBy.field}'.`);
    }
    if (input.filters?.conditions) {
      for (const cond of input.filters.conditions) {
        if (!def.allowedColumns.includes(cond.field)) {
          throw new DomainValidationException(`Invalid filter column '${cond.field}'.`);
        }
      }
    }

    // Ensure any groupBy or filter fields are fetched for accurate server-side evaluation
    const fetchCols = new Set(columns);
    if (input.groupBy) fetchCols.add(input.groupBy);
    if (input.sortBy) fetchCols.add(input.sortBy.field);
    if (def.dateField) fetchCols.add(def.dateField);
    input.filters?.conditions?.forEach((c) => fetchCols.add(c.field));
    input.aggregations?.forEach((a) => {
      if (def.allowedColumns.includes(a.field)) fetchCols.add(a.field);
    });
    if (def.allowedColumns.includes('id')) fetchCols.add('id');

    const select = Object.fromEntries(Array.from(fetchCols).map((c) => [c, true]));
    const rawRows = await withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      return this.fetchDatasetRows(tx, actor.tenantId, def.key, select, 1000);
    });

    // Apply date range filter
    let filtered = rawRows.filter((row) => {
      if (def.dateField && (input.dateRange?.from || input.dateRange?.to)) {
        const rawDate = row[def.dateField];
        if (!rawDate) return false;
        const ts = new Date(String(rawDate)).getTime();
        if (input.dateRange.from && ts < new Date(input.dateRange.from).getTime()) return false;
        if (input.dateRange.to && ts > new Date(`${input.dateRange.to}T23:59:59.999Z`).getTime()) return false;
      }
      return true;
    });

    // Apply advanced AND/OR conditions
    const conditions = input.filters?.conditions ?? [];
    if (conditions.length > 0) {
      const logic = input.filters?.logic ?? 'AND';
      filtered = filtered.filter((row) => {
        const results = conditions.map((c) => this.matchesCondition(row[c.field], c));
        return logic === 'OR' ? results.some(Boolean) : results.every(Boolean);
      });
    }

    // Apply sorting
    if (input.sortBy) {
      const { field, direction } = input.sortBy;
      const mult = direction === 'desc' ? -1 : 1;
      filtered.sort((a, b) => {
        const av = a[field];
        const bv = b[field];
        const an = Number(av);
        const bn = Number(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== '') {
          return (an - bn) * mult;
        }
        return String(av ?? '').localeCompare(String(bv ?? '')) * mult;
      });
    }

    // Compute grand totals for numeric selected columns
    const numericCols = def.fields
      .filter((fld) => fld.type === 'number' && columns.includes(fld.key))
      .map((fld) => fld.key);
    const grandTotals: Record<string, number> = {};
    for (const nc of numericCols) {
      grandTotals[nc] = Number(
        filtered.reduce((acc, r) => acc + (Number(r[nc]) || 0), 0).toFixed(2),
      );
    }

    // Compute grouped summary if groupBy is set
    const groupedRows: Array<{
      groupKey: string;
      count: number;
      totals: Record<string, number>;
    }> = [];
    if (input.groupBy) {
      const map = new Map<string, Array<Record<string, unknown>>>();
      for (const r of filtered) {
        const key = String(r[input.groupBy] ?? 'Unspecified');
        const arr = map.get(key) ?? [];
        arr.push(r);
        map.set(key, arr);
      }
      for (const [groupKey, items] of map.entries()) {
        const totals: Record<string, number> = {};
        for (const nc of numericCols) {
          totals[nc] = Number(items.reduce((acc, r) => acc + (Number(r[nc]) || 0), 0).toFixed(2));
        }
        groupedRows.push({ groupKey, count: items.length, totals });
      }
      groupedRows.sort((a, b) => b.count - a.count);
    }

    const total = filtered.length;
    const pageSize = Math.min(Math.max(input.pageSize ?? 25, 5), 200);
    const page = Math.max(input.page ?? 1, 1);
    const startIdx = (page - 1) * pageSize;
    const pagedRows = filtered.slice(startIdx, startIdx + pageSize);

    return {
      dataset: def.key,
      label: def.label,
      drillDownView: def.drillDownView,
      columns,
      rows: pagedRows,
      total,
      page,
      pageSize,
      summary: {
        grandTotals,
        groupedRows,
      },
      executionMs: Date.now() - start,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Executive & Operational BI Overview with real DB KPIs and Recharts series, permission-scoped.
   */
  async getOverviewAnalytics(
    actor: AuthenticatedActor,
    filters?: { from?: string; to?: string; companyId?: string },
  ) {
    const perms = new Set(actor.permissions ?? []);
    const canPo = perms.has('reporting.datasets.purchase_orders.read') || perms.has('procurement.orders.purchase_order.read');
    const canSales = perms.has('reporting.datasets.sales_invoices.read') || perms.has('sales.invoices.sales_invoice.read');
    const canStock = perms.has('reporting.datasets.stock_balances.read') || perms.has('inventory.stock.balance.read');
    const canFinance = perms.has('finance.journals.journal_entry.read');
    const canHr = perms.has('hrms.payroll.payroll_run.read');

    const fromDate = filters?.from ? new Date(filters.from) : undefined;
    const toDate = filters?.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined;
    const dateFilter =
      fromDate || toDate
        ? { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) }
        : undefined;
    const companyWhere = filters?.companyId ? { companyId: filters.companyId } : {};

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [pos, salesOrders, invoices, balances, prodOrders, qcList, ncrs, maintOrders, dispatches, machines, journals, payrolls] =
        await Promise.all([
          canPo
            ? tx.purchaseOrder.findMany({
                where: { tenantId: actor.tenantId, ...companyWhere, ...(dateFilter ? { orderDate: dateFilter } : {}) },
                select: { status: true, totalAmount: true },
              })
            : Promise.resolve([]),
          canSales
            ? tx.salesOrder.findMany({
                where: { tenantId: actor.tenantId, ...companyWhere, ...(dateFilter ? { orderDate: dateFilter } : {}) },
                select: { status: true, totalAmount: true },
              })
            : Promise.resolve([]),
          canSales
            ? tx.salesInvoice.findMany({
                where: { tenantId: actor.tenantId, ...companyWhere, ...(dateFilter ? { invoiceDate: dateFilter } : {}) },
                select: { status: true, totalAmount: true, paidAmount: true },
              })
            : Promise.resolve([]),
          canStock
            ? tx.stockBalance.findMany({
                where: { tenantId: actor.tenantId, qtyOnHand: { gt: 0 } },
                select: { stockStatus: true, qtyOnHand: true, avgUnitCost: true },
              })
            : Promise.resolve([]),
          canStock
            ? tx.productionOrder.findMany({
                where: { tenantId: actor.tenantId, ...companyWhere, ...(dateFilter ? { createdAt: dateFilter } : {}) },
                select: { documentNumber: true, status: true, plannedQty: true, producedQty: true, scrapQty: true },
              })
            : Promise.resolve([]),
          canStock
            ? tx.qcInspection.findMany({
                where: { tenantId: actor.tenantId, ...(dateFilter ? { inspectedAt: dateFilter } : {}) },
                select: { result: true, stage: true },
              })
            : Promise.resolve([]),
          canStock
            ? tx.nonConformanceReport.count({
                where: { tenantId: actor.tenantId, status: { not: 'CLOSED' } },
              })
            : Promise.resolve(0),
          canStock
            ? tx.maintenanceWorkOrder.findMany({
                where: { tenantId: actor.tenantId, ...companyWhere },
                select: { type: true, status: true, downtimeHours: true, spareCost: true },
              })
            : Promise.resolve([]),
          canSales
            ? tx.dispatchShipment.findMany({
                where: { tenantId: actor.tenantId, ...companyWhere },
                select: { stage: true, deliveredAt: true },
              })
            : Promise.resolve([]),
          canStock
            ? tx.machine.findMany({
                where: { tenantId: actor.tenantId },
                select: { status: true, calibrationStatus: true },
              })
            : Promise.resolve([]),
          canFinance
            ? tx.journalEntry.count({
                where: { tenantId: actor.tenantId, ...companyWhere, ...(dateFilter ? { postingDate: dateFilter } : {}) },
              })
            : Promise.resolve(0),
          canHr
            ? tx.payrollRun.findMany({
                where: { tenantId: actor.tenantId, ...companyWhere },
                select: { totalNet: true, status: true },
              })
            : Promise.resolve([]),
        ]);

      const totalPlanned = prodOrders.reduce((a, p) => a + Number(p.plannedQty || 0), 0);
      const totalProduced = prodOrders.reduce((a, p) => a + Number(p.producedQty || 0), 0);
      const totalScrap = prodOrders.reduce((a, p) => a + Number(p.scrapQty || 0), 0);
      const achievementPct = totalPlanned > 0 ? Math.round((totalProduced / totalPlanned) * 100) : 0;
      const rejectionPct = totalProduced + totalScrap > 0 ? Number(((totalScrap / (totalProduced + totalScrap)) * 100).toFixed(1)) : 0;

      const stockValue = balances.reduce((a, b) => a + Number(b.qtyOnHand || 0) * Number(b.avgUnitCost || 0), 0);
      const lowStockCount = balances.filter((b) => Number(b.qtyOnHand || 0) <= 10).length;

      const totalPoValue = pos.reduce((a, p) => a + Number(p.totalAmount || 0), 0);
      const pendingPos = pos.filter((p) => p.status === 'DRAFT' || p.status === 'SUBMITTED').length;

      const totalSalesValue = invoices.reduce((a, i) => a + Number(i.totalAmount || 0), 0);
      const totalCollected = invoices.reduce((a, i) => a + Number(i.paidAmount || 0), 0);
      const outstandingReceivables = Math.max(0, totalSalesValue - totalCollected);
      const pendingSos = salesOrders.filter((s) => s.status === 'DRAFT' || s.status === 'SUBMITTED').length;
      const delayedDispatches = dispatches.filter((d) => !d.deliveredAt).length;

      const qcPassed = qcList.filter((q) => q.result === 'PASSED').length;
      const qcPassRate = qcList.length > 0 ? Math.round((qcPassed / qcList.length) * 100) : 100;
      const downtimeHours = maintOrders.reduce((a, m) => a + Number(m.downtimeHours || 0), 0);

      // Chart series
      const productionSeries = prodOrders.slice(0, 8).map((p) => ({
        name: p.documentNumber,
        planned: Number(p.plannedQty || 0),
        produced: Number(p.producedQty || 0),
        scrap: Number(p.scrapQty || 0),
      }));

      const stockBucketMap = new Map<string, number>();
      for (const b of balances) {
        const val = Number(b.qtyOnHand || 0) * Number(b.avgUnitCost || 0);
        stockBucketMap.set(b.stockStatus, (stockBucketMap.get(b.stockStatus) ?? 0) + val);
      }
      const stockByStatus = Array.from(stockBucketMap.entries()).map(([name, value]) => ({
        name,
        value: Number(value.toFixed(2)),
      }));

      const financeComparison = [
        ...(canPo ? [{ name: 'Purchase Spend', value: Number(totalPoValue.toFixed(2)) }] : []),
        ...(canSales
          ? [
              { name: 'Sales Billed', value: Number(totalSalesValue.toFixed(2)) },
              { name: 'Collected', value: Number(totalCollected.toFixed(2)) },
              { name: 'Receivables', value: Number(outstandingReceivables.toFixed(2)) },
            ]
          : []),
      ];

      const qcBreakdown = [
        { name: 'Passed', value: qcPassed },
        { name: 'Rejected / Rework', value: qcList.length - qcPassed },
        { name: 'Open NCRs', value: ncrs },
      ];

      return {
        permissions: { canPo, canSales, canStock, canFinance, canHr },
        kpis: {
          totalProduced,
          totalPlanned,
          achievementPct,
          rejectionPct,
          stockValue: Number(stockValue.toFixed(2)),
          lowStockCount,
          totalPoValue: Number(totalPoValue.toFixed(2)),
          pendingPos,
          totalSalesValue: Number(totalSalesValue.toFixed(2)),
          outstandingReceivables: Number(outstandingReceivables.toFixed(2)),
          pendingSos,
          delayedDispatches,
          qcPassRate,
          openNcrs: ncrs,
          downtimeHours: Number(downtimeHours.toFixed(1)),
          machineCount: machines.length,
          journalCount: journals,
          payrollNetTotal: Number(payrolls.reduce((a, p) => a + Number(p.totalNet || 0), 0).toFixed(2)),
        },
        charts: {
          productionSeries,
          stockByStatus,
          financeComparison,
          qcBreakdown,
        },
      };
    });
  }

  /**
   * Dedicated Operational Alerts & Monitoring feed derived from live DB rules.
   */
  async getOperationalAlerts(actor: AuthenticatedActor) {
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [qcPendingLots, openNcrs, machines, lowStock, pendingPos, pendingDispatches] = await Promise.all([
        tx.stockBalance.findMany({
          where: { tenantId: actor.tenantId, stockStatus: { in: ['QC_PENDING', 'QUARANTINE'] }, qtyOnHand: { gt: 0 } },
          take: 15,
        }),
        tx.nonConformanceReport.findMany({
          where: { tenantId: actor.tenantId, status: { not: 'CLOSED' } },
          take: 15,
        }),
        tx.machine.findMany({
          where: { tenantId: actor.tenantId },
        }),
        tx.stockBalance.findMany({
          where: { tenantId: actor.tenantId, stockStatus: 'AVAILABLE', qtyOnHand: { gt: 0, lte: 10 } },
          take: 15,
        }),
        tx.purchaseOrder.findMany({
          where: { tenantId: actor.tenantId, status: { in: ['DRAFT', 'SUBMITTED'] } },
          take: 15,
        }),
        tx.dispatchShipment.findMany({
          where: { tenantId: actor.tenantId, deliveredAt: null },
          take: 15,
        }),
      ]);

      const now = Date.now();
      const alerts: Array<{
        id: string;
        category: string;
        severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
        title: string;
        detail: string;
        ownerRole: string;
        targetView: string;
        status: string;
      }> = [];

      for (const ncr of openNcrs) {
        alerts.push({
          id: `ncr-${ncr.id}`,
          category: 'Quality & NCR',
          severity: 'CRITICAL',
          title: `Open NCR ${ncr.ncrNumber}`,
          detail: `Batch ${ncr.batchNo ?? 'N/A'} • Qty ${ncr.qty} • ${ncr.rootCause ?? 'Investigation pending'}`,
          ownerRole: 'QC Manager',
          targetView: 'operations',
          status: ncr.status,
        });
      }

      for (const m of machines) {
        const overdue = m.calibrationStatus === 'OVERDUE' || (m.nextCalibrationDueAt !== null && m.nextCalibrationDueAt.getTime() < now);
        if (m.status === 'DOWN' || m.status === 'MAINTENANCE' || overdue) {
          alerts.push({
            id: `mach-${m.id}`,
            category: 'Machine & Calibration',
            severity: m.status === 'DOWN' ? 'CRITICAL' : 'HIGH',
            title: `${m.code} — ${m.name}`,
            detail: `Status: ${m.status} • Calibration: ${m.calibrationStatus}`,
            ownerRole: 'Maintenance Manager',
            targetView: 'operations',
            status: 'OPEN',
          });
        }
      }

      for (const lot of qcPendingLots) {
        alerts.push({
          id: `qc-${lot.id}`,
          category: 'QC Pending Lot',
          severity: 'HIGH',
          title: `Lot ${lot.batchNo ?? lot.id.slice(0, 8)} awaiting QC release`,
          detail: `Qty ${lot.qtyOnHand} • Status: ${lot.stockStatus}`,
          ownerRole: 'QC Inspector',
          targetView: 'inventory',
          status: lot.stockStatus,
        });
      }

      for (const ls of lowStock) {
        alerts.push({
          id: `low-${ls.id}`,
          category: 'Low Stock',
          severity: 'MEDIUM',
          title: `Low stock on batch ${ls.batchNo ?? ls.itemId.slice(0, 8)}`,
          detail: `Only ${ls.qtyOnHand} units remaining in warehouse`,
          ownerRole: 'Warehouse Manager',
          targetView: 'inventory',
          status: 'REORDER',
        });
      }

      for (const po of pendingPos) {
        alerts.push({
          id: `po-${po.id}`,
          category: 'Pending Purchase Approval',
          severity: 'MEDIUM',
          title: `PO ${po.documentNumber ?? po.draftNumber ?? po.id.slice(0, 8)} (${po.status})`,
          detail: `Amount: ${Number(po.totalAmount).toLocaleString()} ${po.currencyCode}`,
          ownerRole: 'Purchase Manager',
          targetView: 'po',
          status: po.status,
        });
      }

      for (const d of pendingDispatches) {
        alerts.push({
          id: `disp-${d.id}`,
          category: 'Pending Delivery',
          severity: 'MEDIUM',
          title: `Dispatch ${d.documentNumber} (${d.stage})`,
          detail: `Vehicle ${d.vehicleNo ?? 'Unassigned'} • Dispatched Qty ${d.dispatchedQty}`,
          ownerRole: 'Dispatch Manager',
          targetView: 'operations',
          status: d.stage,
        });
      }

      return alerts;
    });
  }

  /**
   * Preserved Manufacturing BI summary endpoint for backward compatibility.
   */
  async getManufacturingBiSummary(
    actor: AuthenticatedActor,
    filters?: { from?: string; to?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'reporting.datasets.stock_balances.read' });

    const fromDate = filters?.from ? new Date(filters.from) : undefined;
    const toDate = filters?.to ? new Date(filters.to) : undefined;
    const dateFilter =
      fromDate || toDate
        ? { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) }
        : undefined;

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [prodOrders, qcList, openNcrs, weighments, varianceInvoices, qcPendingLots, machines] =
        await Promise.all([
          tx.productionOrder.findMany({
            where: { tenantId: actor.tenantId, ...(dateFilter ? { createdAt: dateFilter } : {}) },
          }),
          tx.qcInspection.findMany({
            where: { tenantId: actor.tenantId, ...(dateFilter ? { inspectedAt: dateFilter } : {}) },
          }),
          tx.nonConformanceReport.count({
            where: { tenantId: actor.tenantId, status: { not: 'CLOSED' } },
          }),
          tx.weighmentTicket.count({
            where: { tenantId: actor.tenantId, ...(dateFilter ? { createdAt: dateFilter } : {}) },
          }),
          tx.vendorInvoice.count({
            where: {
              tenantId: actor.tenantId,
              matchStatus: 'VARIANCE_OVERRIDE',
              ...(dateFilter ? { invoiceDate: dateFilter } : {}),
            },
          }),
          tx.stockBalance.count({
            where: { tenantId: actor.tenantId, stockStatus: { in: ['QC_PENDING', 'QUARANTINE'] }, qtyOnHand: { gt: 0 } },
          }),
          tx.machine.findMany({
            where: { tenantId: actor.tenantId },
          }),
        ]);

      const now = Date.now();
      const machineAlerts = machines.filter(
        (m) =>
          m.status === 'DOWN' ||
          m.status === 'MAINTENANCE' ||
          m.calibrationStatus === 'OVERDUE' ||
          (m.nextCalibrationDueAt !== null && m.nextCalibrationDueAt.getTime() < now),
      ).length;

      return {
        production: {
          orderCount: prodOrders.length,
          plannedTotal: prodOrders.reduce((a, p) => a + Number(p.plannedQty), 0),
          producedTotal: prodOrders.reduce((a, p) => a + Number(p.producedQty), 0),
          scrapTotal: prodOrders.reduce((a, p) => a + Number(p.scrapQty), 0),
        },
        quality: {
          totalInspections: qcList.length,
          passed: qcList.filter((q) => q.result === 'PASSED').length,
          rejectedOrRework: qcList.filter((q) => q.result === 'REJECTED' || q.result === 'REWORK').length,
          openNcrs,
        },
        procurementAndWeighbridge: {
          weighmentTickets: weighments,
          threeWayVarianceOverrides: varianceInvoices,
        },
        alerts: {
          qcPendingLots,
          openNcrs,
          machineOrCalibrationAlerts: machineAlerts,
        },
      };
    });
  }

  /**
   * Preserved Module Digest endpoint.
   */
  async getModuleDigest(
    actor: AuthenticatedActor,
    filters?: { from?: string; to?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'reporting.datasets.purchase_orders.read' });

    const fromDate = filters?.from ? new Date(filters.from) : undefined;
    const toDate = filters?.to ? new Date(filters.to) : undefined;
    const createdAtFilter =
      fromDate || toDate
        ? { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) }
        : undefined;

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [poAgg, grnCount, soCount, invAgg, stockLots, activeReservations, journalCount, empCount, payrollCount] =
        await Promise.all([
          tx.purchaseOrder.aggregate({
            where: { tenantId: actor.tenantId, ...(createdAtFilter ? { orderDate: createdAtFilter } : {}) },
            _count: { _all: true },
            _sum: { totalAmount: true },
          }),
          tx.goodsReceipt.count({
            where: { tenantId: actor.tenantId, ...(createdAtFilter ? { receiptDate: createdAtFilter } : {}) },
          }),
          tx.salesOrder.count({
            where: { tenantId: actor.tenantId, ...(createdAtFilter ? { orderDate: createdAtFilter } : {}) },
          }),
          tx.salesInvoice.aggregate({
            where: { tenantId: actor.tenantId, ...(createdAtFilter ? { invoiceDate: createdAtFilter } : {}) },
            _count: { _all: true },
            _sum: { totalAmount: true, paidAmount: true },
          }),
          tx.stockBalance.count({ where: { tenantId: actor.tenantId, qtyOnHand: { gt: 0 } } }),
          tx.stockReservation.count({ where: { tenantId: actor.tenantId, status: 'ACTIVE' } }),
          tx.journalEntry.count({
            where: { tenantId: actor.tenantId, ...(createdAtFilter ? { postingDate: createdAtFilter } : {}) },
          }),
          tx.employee.count({ where: { tenantId: actor.tenantId } }),
          tx.payrollRun.count({ where: { tenantId: actor.tenantId } }),
        ]);

      const totalBilled = Number(invAgg._sum.totalAmount ?? 0);
      const totalPaid = Number(invAgg._sum.paidAmount ?? 0);

      return {
        procurement: {
          purchaseOrders: poAgg._count._all,
          totalPoValue: Number(poAgg._sum.totalAmount ?? 0).toFixed(2),
          goodsReceipts: grnCount,
        },
        sales: {
          salesOrders: soCount,
          salesInvoices: invAgg._count._all,
          totalBilled: totalBilled.toFixed(2),
          totalCollected: totalPaid.toFixed(2),
          outstandingReceivables: Math.max(0, totalBilled - totalPaid).toFixed(2),
        },
        inventory: {
          activeStockLots: stockLots,
          activeReservations,
        },
        financeAndHr: {
          journalEntries: journalCount,
          employees: empCount,
          payrollRuns: payrollCount,
        },
      };
    });
  }

  // ---- Saved & Scheduled Reports ----

  listSavedReports(actor: AuthenticatedActor): SavedReportConfig[] {
    const perms = new Set(actor.permissions ?? []);
    const list = this.savedReports.get(actor.tenantId) ?? [];
    return list.filter((r) => {
      const def = CURATED_DATASETS[r.dataset];
      return def && perms.has(def.permission);
    });
  }

  saveReportConfig(
    actor: AuthenticatedActor,
    payload: Omit<SavedReportConfig, 'id' | 'tenantId' | 'ownerEmail' | 'createdAt'>,
  ): SavedReportConfig {
    const def = CURATED_DATASETS[payload.dataset];
    if (!def) throw new DomainValidationException('Invalid dataset.');
    this.policy.assertCan({ actor, permission: def.permission });

    const item: SavedReportConfig = {
      ...payload,
      id: `sr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: actor.tenantId,
      ownerEmail: actor.email,
      createdAt: new Date().toISOString(),
    };
    const list = this.savedReports.get(actor.tenantId) ?? [];
    this.savedReports.set(actor.tenantId, [item, ...list]);
    return item;
  }

  deleteSavedReport(actor: AuthenticatedActor, id: string) {
    const list = this.savedReports.get(actor.tenantId) ?? [];
    this.savedReports.set(
      actor.tenantId,
      list.filter((r) => r.id !== id),
    );
    return { deleted: true, id };
  }

  listScheduledReports(actor: AuthenticatedActor): ScheduledReportConfig[] {
    const perms = new Set(actor.permissions ?? []);
    const list = this.scheduledReports.get(actor.tenantId) ?? [];
    return list.filter((r) => {
      const def = CURATED_DATASETS[r.dataset];
      return def && perms.has(def.permission);
    });
  }

  createScheduledReport(
    actor: AuthenticatedActor,
    payload: Omit<ScheduledReportConfig, 'id' | 'tenantId' | 'ownerEmail' | 'nextRunAt' | 'lastStatus'>,
  ): ScheduledReportConfig {
    const def = CURATED_DATASETS[payload.dataset];
    if (!def) throw new DomainValidationException('Invalid dataset.');
    this.policy.assertCan({ actor, permission: def.permission });

    const item: ScheduledReportConfig = {
      ...payload,
      id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: actor.tenantId,
      ownerEmail: actor.email,
      nextRunAt: new Date(Date.now() + 86_400_000).toISOString(),
      lastStatus: 'READY',
    };
    const list = this.scheduledReports.get(actor.tenantId) ?? [];
    this.scheduledReports.set(actor.tenantId, [item, ...list]);
    return item;
  }

  deleteScheduledReport(actor: AuthenticatedActor, id: string) {
    const list = this.scheduledReports.get(actor.tenantId) ?? [];
    this.scheduledReports.set(
      actor.tenantId,
      list.filter((r) => r.id !== id),
    );
    return { deleted: true, id };
  }

  // ---- Internal Helpers ----

  private async fetchDatasetRows(
    tx: any,
    tenantId: string,
    key: CuratedDatasetKey,
    select: Record<string, boolean>,
    take: number,
  ): Promise<Array<Record<string, unknown>>> {
    switch (key) {
      case 'purchase_orders_summary':
        return tx.purchaseOrder.findMany({ where: { tenantId }, select, take, orderBy: { createdAt: 'desc' } });
      case 'goods_receipts_register':
        return tx.goodsReceipt.findMany({ where: { tenantId }, select, take, orderBy: { receiptDate: 'desc' } });
      case 'sales_orders_register':
        return tx.salesOrder.findMany({ where: { tenantId }, select, take, orderBy: { orderDate: 'desc' } });
      case 'sales_invoices_summary':
        return tx.salesInvoice.findMany({ where: { tenantId }, select, take, orderBy: { invoiceDate: 'desc' } });
      case 'stock_balances_summary':
        return tx.stockBalance.findMany({ where: { tenantId }, select, take });
      case 'stock_ledger_entries':
        return tx.stockLedgerEntry.findMany({ where: { tenantId }, select, take, orderBy: { postedAt: 'desc' } });
      case 'production_orders_summary':
        return tx.productionOrder.findMany({ where: { tenantId }, select, take, orderBy: { createdAt: 'desc' } });
      case 'qc_inspections_register':
        return tx.qcInspection.findMany({ where: { tenantId }, select, take, orderBy: { inspectedAt: 'desc' } });
      case 'ncr_register':
        return tx.nonConformanceReport.findMany({ where: { tenantId }, select, take, orderBy: { createdAt: 'desc' } });
      case 'maintenance_work_orders':
        return tx.maintenanceWorkOrder.findMany({ where: { tenantId }, select, take, orderBy: { id: 'desc' } });
      case 'machines_register':
        return tx.machine.findMany({ where: { tenantId }, select, take, orderBy: { code: 'asc' } });
      case 'dispatch_shipments_register':
        return tx.dispatchShipment.findMany({ where: { tenantId }, select, take, orderBy: { dispatchedAt: 'desc' } });
      case 'journal_entries_register':
        return tx.journalEntry.findMany({ where: { tenantId }, select, take, orderBy: { postingDate: 'desc' } });
      case 'payroll_runs_summary':
        return tx.payrollRun.findMany({ where: { tenantId }, select, take, orderBy: { createdAt: 'desc' } });
      case 'employees_register':
        return tx.employee.findMany({ where: { tenantId }, select, take, orderBy: { empCode: 'asc' } });
      case 'gate_passes_register':
        return tx.gatePass.findMany({ where: { tenantId }, select, take, orderBy: { entryAt: 'desc' } });
      case 'trace_events_register':
        return tx.traceEvent.findMany({ where: { tenantId }, select, take, orderBy: { deviceTime: 'desc' } });
    }
  }

  private matchesCondition(raw: unknown, c: ReportFilterCondition): boolean {
    const str = raw === null || raw === undefined ? '' : String(raw);
    const val = c.value ?? '';
    switch (c.operator) {
      case 'is_empty':
        return str.trim() === '';
      case 'is_not_empty':
        return str.trim() !== '';
      case 'equals':
        return str.toLowerCase() === val.toLowerCase();
      case 'not_equals':
        return str.toLowerCase() !== val.toLowerCase();
      case 'contains':
        return str.toLowerCase().includes(val.toLowerCase());
      case 'not_contains':
        return !str.toLowerCase().includes(val.toLowerCase());
      case 'starts_with':
        return str.toLowerCase().startsWith(val.toLowerCase());
      case 'ends_with':
        return str.toLowerCase().endsWith(val.toLowerCase());
      case 'gt':
        return Number(raw) > Number(val);
      case 'lt':
        return Number(raw) < Number(val);
      case 'between':
        return Number(raw) >= Number(val) && Number(raw) <= Number(c.valueTo ?? val);
      case 'before':
        return new Date(str).getTime() < new Date(val).getTime();
      case 'after':
        return new Date(str).getTime() > new Date(val).getTime();
      case 'in': {
        const set = new Set(val.split(',').map((s) => s.trim().toLowerCase()));
        return set.has(str.toLowerCase());
      }
      case 'not_in': {
        const set = new Set(val.split(',').map((s) => s.trim().toLowerCase()));
        return !set.has(str.toLowerCase());
      }
      default:
        return true;
    }
  }
}
