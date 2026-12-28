import { Injectable } from '@nestjs/common';
import { newUuidV7, type TenantTransactionClient } from '@custom-erp/db';

const DEFAULT_PREFIX_MAP: Record<string, string> = {
  PURCHASE_ORDER: 'PO-',
  PURCHASE_REQUISITION: 'PR-',
  RFQ: 'RFQ-',
  GOODS_RECEIPT: 'GRN-',
  VENDOR_INVOICE: 'VINV-',
  VENDOR_PAYMENT: 'VPAY-',
  SALES_QUOTATION: 'SQ-',
  SALES_ORDER: 'SO-',
  SALES_INVOICE: 'INV-',
  CUSTOMER_RECEIPT: 'RCPT-',
  CREDIT_NOTE: 'CN-',
  DEBIT_NOTE: 'DN-',
  JOURNAL_ENTRY: 'JE-',
  PRODUCTION_ORDER: 'PROD-',
  DISPATCH_SHIPMENT: 'DISP-',
};

@Injectable()
export class NumberSeriesService {
  /**
   * Allocates a gap-free statutory document number inside the active transaction
   * using PostgreSQL row-level locking (SELECT ... FOR UPDATE) per D-9 & D-10.
   * Auto-provisions a default series if none exists for the company/fiscal year.
   */
  async allocateNext(
    tx: TenantTransactionClient,
    params: {
      tenantId: string;
      companyId: string;
      branchId?: string | null;
      documentType: string;
      fiscalYearId: string;
    },
  ): Promise<string> {
    let rows = await tx.$queryRaw<
      Array<{ id: string; prefix: string; next_value: number; padding: number }>
    >`
      SELECT id, prefix, next_value, padding
        FROM app.number_series
       WHERE tenant_id = ${params.tenantId}::uuid
         AND company_id = ${params.companyId}::uuid
         AND document_type = ${params.documentType}
         AND fiscal_year_id = ${params.fiscalYearId}::uuid
         AND (${params.branchId ?? null}::uuid IS NULL OR branch_id = ${params.branchId ?? null}::uuid)
       LIMIT 1
       FOR UPDATE
    `;

    if (!rows[0]) {
      const prefix = DEFAULT_PREFIX_MAP[params.documentType] ?? `${params.documentType.slice(0, 4).toUpperCase()}-`;
      await tx.$executeRaw`
        INSERT INTO app.number_series (id, tenant_id, company_id, branch_id, document_type, fiscal_year_id, prefix, next_value, padding)
        VALUES (${newUuidV7()}::uuid, ${params.tenantId}::uuid, ${params.companyId}::uuid, ${params.branchId ?? null}::uuid, ${params.documentType}, ${params.fiscalYearId}::uuid, ${prefix}, 1, 5)
        ON CONFLICT DO NOTHING
      `;
      rows = await tx.$queryRaw<
        Array<{ id: string; prefix: string; next_value: number; padding: number }>
      >`
        SELECT id, prefix, next_value, padding
          FROM app.number_series
         WHERE tenant_id = ${params.tenantId}::uuid
           AND company_id = ${params.companyId}::uuid
           AND document_type = ${params.documentType}
           AND fiscal_year_id = ${params.fiscalYearId}::uuid
           AND (${params.branchId ?? null}::uuid IS NULL OR branch_id = ${params.branchId ?? null}::uuid)
         LIMIT 1
         FOR UPDATE
      `;
    }

    const series = rows[0];
    if (!series) {
      throw new Error(
        `No number series configured for ${params.documentType} in fiscal year ${params.fiscalYearId}`,
      );
    }

    await tx.$executeRaw`
      UPDATE app.number_series
         SET next_value = next_value + 1
       WHERE tenant_id = ${params.tenantId}::uuid
         AND id = ${series.id}::uuid
    `;

    const padded = String(series.next_value).padStart(series.padding, '0');
    return `${series.prefix}${padded}`;
  }
}
