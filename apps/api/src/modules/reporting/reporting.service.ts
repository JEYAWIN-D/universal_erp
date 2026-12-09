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
}
