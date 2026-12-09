import { Injectable } from '@nestjs/common';
import type { TenantTransactionClient } from '@custom-erp/db';

@Injectable()
export class NumberSeriesService {
  /**
   * Allocates a gap-free statutory document number inside the active transaction
   * using PostgreSQL row-level locking (SELECT ... FOR UPDATE) per D-9 & D-10.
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
    const rows = await tx.$queryRaw<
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
