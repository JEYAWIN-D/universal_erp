import { Injectable } from '@nestjs/common';
import {
  PrismaClient,
  withTenantTransaction,
  type TenantTransactionClient,
} from '@custom-erp/db';

@Injectable()
export class FinanceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  runInTenantTx<T>(tenantId: string, fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return withTenantTransaction(this.prisma, tenantId, fn);
  }

  listAccounts(tx: TenantTransactionClient, tenantId: string, companyId?: string) {
    return tx.account.findMany({
      where: { tenantId, ...(companyId ? { companyId } : {}) },
      orderBy: { code: 'asc' },
    });
  }

  listPeriods(tx: TenantTransactionClient, tenantId: string) {
    return tx.accountingPeriod.findMany({
      where: { tenantId },
      orderBy: { startsAt: 'asc' },
    });
  }

  findJournalById(tx: TenantTransactionClient, tenantId: string, id: string) {
    return tx.journalEntry.findFirst({
      where: { tenantId, id },
      include: { lines: { orderBy: { lineNo: 'asc' } } },
    });
  }

  listJournals(tx: TenantTransactionClient, tenantId: string, companyId?: string) {
    return tx.journalEntry.findMany({
      where: { tenantId, ...(companyId ? { companyId } : {}) },
      orderBy: { postingDate: 'desc' },
      take: 100,
      include: { lines: { orderBy: { lineNo: 'asc' } } },
    });
  }

  listJournalLinesWithAccounts(
    tx: TenantTransactionClient,
    tenantId: string,
    companyId: string,
  ) {
    return tx.journalLine.findMany({
      where: {
        tenantId,
        journalEntry: { companyId },
      },
      include: {
        account: { select: { id: true, code: true, name: true, type: true } },
      },
    });
  }
}
