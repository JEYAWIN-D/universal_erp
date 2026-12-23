import { Injectable } from '@nestjs/common';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

export type CuratedDatasetKey =
  | 'purchase_orders_summary'
  | 'sales_invoices_summary'
  | 'stock_balances_summary';

export interface DatasetDefinition {
  key: CuratedDatasetKey;
  permission: string;
  allowedColumns: string[];
}

const CURATED_DATASETS: Record<CuratedDatasetKey, DatasetDefinition> = {
  purchase_orders_summary: {
    key: 'purchase_orders_summary',
    permission: 'reporting.datasets.purchase_orders.read',
    allowedColumns: ['id', 'documentNumber', 'draftNumber', 'status', 'totalAmount', 'currencyCode', 'orderDate'],
  },
  sales_invoices_summary: {
    key: 'sales_invoices_summary',
    permission: 'reporting.datasets.sales_invoices.read',
    allowedColumns: ['id', 'documentNumber', 'status', 'subtotalAmount', 'taxAmount', 'totalAmount', 'paidAmount', 'invoiceDate'],
  },
  stock_balances_summary: {
    key: 'stock_balances_summary',
    permission: 'reporting.datasets.stock_balances.read',
    allowedColumns: ['id', 'warehouseId', 'itemId', 'batchNo', 'stockStatus', 'qtyOnHand', 'avgUnitCost'],
  },
};

/**
 * Curated-dataset Report Builder (Part 9).
 * Never queries raw arbitrary tables; enforces tenant isolation, field whitelist, and row limits.
 */
@Injectable()
export class ReportingService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  listCuratedDatasets() {
    return Object.values(CURATED_DATASETS);
  }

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
      if (def.key === 'purchase_orders_summary') {
        return tx.purchaseOrder.findMany({
          where: { tenantId: actor.tenantId },
          select,
          take: rowLimit,
          orderBy: { createdAt: 'desc' },
        });
      }
      if (def.key === 'sales_invoices_summary') {
        return tx.salesInvoice.findMany({
          where: { tenantId: actor.tenantId },
          select,
          take: rowLimit,
          orderBy: { invoiceDate: 'desc' },
        });
      }
      return tx.stockBalance.findMany({
        where: { tenantId: actor.tenantId },
        select,
        take: rowLimit,
      });
    });
  }

  /**
   * Manufacturing BI & Operational Alerts (Phase 6) with date-range filtering.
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
        ? {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          }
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

      const plannedTotal = prodOrders.reduce((a, p) => a + Number(p.plannedQty), 0);
      const producedTotal = prodOrders.reduce((a, p) => a + Number(p.producedQty), 0);
      const scrapTotal = prodOrders.reduce((a, p) => a + Number(p.scrapQty), 0);
      const qcPassed = qcList.filter((q) => q.result === 'PASSED').length;
      const qcRejected = qcList.filter((q) => q.result === 'REJECTED' || q.result === 'REWORK').length;

      return {
        production: {
          orderCount: prodOrders.length,
          plannedTotal,
          producedTotal,
          scrapTotal,
        },
        quality: {
          totalInspections: qcList.length,
          passed: qcPassed,
          rejectedOrRework: qcRejected,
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
   * Cross-module executive & operational digest with custom date filters (Phase 7).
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
        ? {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          }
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
}
