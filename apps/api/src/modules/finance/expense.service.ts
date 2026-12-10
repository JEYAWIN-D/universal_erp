import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import { PostingService } from './posting.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

@Injectable()
export class ExpenseService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
    private readonly posting: PostingService,
  ) {}

  async submitExpense(
    actor: AuthenticatedActor,
    input: { companyId: string; employeeId: string; category: string; expenseDate: string; amount: string; currencyCode?: string; description: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'finance.expenses.claim.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) throw new NotFoundException({ code: 'FISCAL_YEAR_NOT_FOUND', detail: 'Fiscal year not found.' });

      const docNo = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'EXPENSE_CLAIM',
        fiscalYearId: fy.id,
      });

      const claim = await tx.expenseClaim.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          employeeId: input.employeeId,
          documentNumber: docNo,
          category: input.category,
          expenseDate: new Date(input.expenseDate),
          amount: input.amount,
          currencyCode: input.currencyCode ?? 'INR',
          description: input.description,
          status: 'SUBMITTED',
          createdBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'EXPENSE_SUBMITTED',
        entityType: 'EXPENSE_CLAIM',
        entityId: claim.id,
        afterJson: { documentNumber: docNo, amount: input.amount },
        correlationId,
      });

      return claim;
    });
  }

  async approveAndPostExpense(actor: AuthenticatedActor, claimId: string, correlationId: string) {
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const claim = await tx.expenseClaim.findFirst({
        where: { tenantId: actor.tenantId, id: claimId },
      });
      if (!claim) throw new NotFoundException({ code: 'EXPENSE_NOT_FOUND', detail: 'Expense claim not found.' });

      this.policy.assertCan({
        actor,
        permission: 'finance.expenses.claim.approve',
        documentCreatorId: claim.createdBy,
        approvalAmount: claim.amount.toString(),
      });

      if (claim.status !== 'SUBMITTED') {
        throw new DomainConflictException(`Expense claim is ${claim.status}, not SUBMITTED.`);
      }

      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, status: 'OPEN', fiscalYear: { companyId: claim.companyId } },
        orderBy: { startsAt: 'desc' },
      });
      const expAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: claim.companyId, code: '5000' },
      });
      const cashAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: claim.companyId, code: '1000' },
      });

      let journalId: string | null = null;
      if (period && expAcc && cashAcc) {
        const je = await this.posting.postJournal(tx, {
          tenantId: actor.tenantId,
          companyId: claim.companyId,
          fiscalYearId: period.fiscalYearId,
          periodId: period.id,
          sourceDocType: 'EXPENSE_CLAIM',
          sourceDocId: claim.id,
          postingDate: new Date(),
          description: `Expense ${claim.documentNumber}: ${claim.category}`,
          actorId: actor.userId,
          lines: [
            { accountId: expAcc.id, currencyCode: claim.currencyCode, debit: claim.amount.toString(), credit: '0' },
            { accountId: cashAcc.id, currencyCode: claim.currencyCode, debit: '0', credit: claim.amount.toString() },
          ],
        });
        journalId = je.id;
      }

      const updated = await tx.expenseClaim.update({
        where: { id: claim.id },
        data: { status: 'POSTED' },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'EXPENSE_POSTED',
        entityType: 'EXPENSE_CLAIM',
        entityId: claim.id,
        afterJson: { status: 'POSTED', journalId },
        correlationId,
      });

      return { claim: updated, journalId };
    });
  }

  async listExpenses(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'finance.expenses.claim.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.expenseClaim.findMany({ where: { tenantId: actor.tenantId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    );
  }
}
