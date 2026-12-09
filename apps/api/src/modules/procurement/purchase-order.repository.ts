import { Injectable } from '@nestjs/common';
import {
  PrismaClient,
  withTenantTransaction,
  type TenantTransactionClient,
} from '@custom-erp/db';

@Injectable()
export class PurchaseOrderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async runInTenantTx<T>(
    tenantId: string,
    fn: (tx: TenantTransactionClient) => Promise<T>,
  ): Promise<T> {
    return withTenantTransaction(this.prisma, tenantId, fn);
  }

  async findById(tx: TenantTransactionClient, tenantId: string, id: string) {
    return tx.purchaseOrder.findFirst({
      where: { tenantId, id },
      include: {
        lines: { orderBy: { lineNo: 'asc' } },
      },
    });
  }

  async list(
    tx: TenantTransactionClient,
    tenantId: string,
    params: { status?: string; limit: number; cursor?: string },
  ) {
    return tx.purchaseOrder.findMany({
      where: {
        tenantId,
        ...(params.status ? { status: params.status as never } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: {
        lines: { orderBy: { lineNo: 'asc' } },
      },
    });
  }
}
