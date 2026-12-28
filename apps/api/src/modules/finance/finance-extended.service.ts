import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PostingService } from './posting.service.js';

@Injectable()
export class FinanceExtendedService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly posting?: PostingService,
  ) {}

  async reconcileBankLine(
    actor: AuthenticatedActor,
    statementLineId: string,
    journalEntryId: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'finance.journals.journal_entry.post' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const line = await tx.bankStatementLine.findFirst({
        where: { tenantId: actor.tenantId, id: statementLineId },
      });
      const journal = await tx.journalEntry.findFirst({
        where: { tenantId: actor.tenantId, id: journalEntryId },
      });
      if (!line || !journal) {
        throw new NotFoundException({ code: 'RECONCILIATION_RECORD_NOT_FOUND', detail: 'Bank line or journal entry not found.' });
      }

      const updated = await tx.bankStatementLine.update({
        where: { id: line.id },
        data: { isReconciled: true, matchedJournalId: journal.id },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'BANK_LINE_RECONCILED',
        entityType: 'BANK_STATEMENT_LINE',
        entityId: line.id,
        afterJson: { matchedJournalId: journal.id },
        correlationId,
      });

      return updated;
    });
  }

  async runMonthlyDepreciation(actor: AuthenticatedActor, assetId: string) {
    this.policy.assertCan({ actor, permission: 'finance.journals.journal_entry.post' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const asset = await tx.fixedAsset.findFirst({
        where: { tenantId: actor.tenantId, id: assetId },
      });
      if (!asset) {
        throw new NotFoundException({ code: 'FIXED_ASSET_NOT_FOUND', detail: 'Fixed asset not found.' });
      }

      const depreciable = new Decimal(asset.acquisitionCost.toString()).minus(
        new Decimal(asset.salvageValue.toString()),
      );
      const monthly = depreciable
        .div(asset.usefulLifeMonths)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      const nextAccumulated = new Decimal(asset.accumulatedDep.toString()).plus(monthly);

      const updated = await tx.fixedAsset.update({
        where: { id: asset.id },
        data: { accumulatedDep: nextAccumulated.toFixed(4) },
      });

      return { asset: updated, monthlyDepreciation: monthly.toFixed(4) };
    });
  }

  async checkBudgetVariance(actor: AuthenticatedActor, companyId: string, fiscalYearId: string, accountId: string) {
    this.policy.assertCan({ actor, permission: 'finance.reports.trial_balance.read' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const budget = await tx.budget.findFirst({
        where: { tenantId: actor.tenantId, companyId, fiscalYearId, accountId },
      });
      const lines = await tx.journalLine.findMany({
        where: { tenantId: actor.tenantId, accountId, journalEntry: { companyId } },
      });

      const actual = lines.reduce(
        (sum, l) => sum.plus(new Decimal(l.debitBase.toString()).minus(new Decimal(l.creditBase.toString()))),
        new Decimal(0),
      );
      const budgeted = new Decimal(budget?.budgetAmount.toString() ?? '0');

      return {
        accountId,
        budgeted: budgeted.toFixed(4),
        actual: actual.toFixed(4),
        variance: budgeted.minus(actual).toFixed(4),
      };
    });
  }

  async createFixedAsset(
    actor: AuthenticatedActor,
    input: { companyId: string; assetCode: string; name: string; acquisitionCost: string; salvageValue: string; usefulLifeMonths: number },
  ) {
    this.policy.assertCan({ actor, permission: 'finance.accounts.account.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.fixedAsset.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          assetCode: input.assetCode,
          name: input.name,
          acquisitionCost: input.acquisitionCost,
          salvageValue: input.salvageValue,
          usefulLifeMonths: input.usefulLifeMonths,
          acquiredAt: new Date(),
        },
      }),
    );
  }

  async listFixedAssets(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'finance.accounts.account.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.fixedAsset.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { assetCode: 'asc' },
        take: 100,
      }),
    );
  }

  async getApArAgeing(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'finance.reports.trial_balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [salesInvoices, vendorInvoices] = await Promise.all([
        tx.salesInvoice.findMany({ where: { tenantId: actor.tenantId } }),
        tx.vendorInvoice.findMany({ where: { tenantId: actor.tenantId } }),
      ]);
      const now = Date.now();
      const bucket = (dt: Date) => {
        const days = Math.floor((now - dt.getTime()) / 86400_000);
        if (days <= 30) return '0-30d';
        if (days <= 60) return '31-60d';
        if (days <= 90) return '61-90d';
        return '90d+';
      };

      const receivables = salesInvoices
        .map((i) => ({
          id: i.id,
          documentNumber: i.documentNumber,
          outstanding: new Decimal(i.totalAmount.toString()).minus(new Decimal(i.paidAmount.toString())),
          bucket: bucket(i.invoiceDate),
          date: i.invoiceDate,
        }))
        .filter((r) => r.outstanding.gt(0));

      const payables = vendorInvoices
        .filter((i) => i.status !== 'CANCELLED')
        .map((i) => ({
          id: i.id,
          documentNumber: i.documentNumber,
          outstanding: new Decimal(i.totalAmount.toString()),
          bucket: bucket(i.invoiceDate),
          date: i.invoiceDate,
        }));

      return {
        receivables: receivables.map((r) => ({ ...r, outstanding: r.outstanding.toFixed(4) })),
        payables: payables.map((p) => ({ ...p, outstanding: p.outstanding.toFixed(4) })),
      };
    });
  }

  /**
   * Dispatch -> Cost of Goods Sold (COGS) automated double-entry posting (Section 24).
   */
  async postDispatchCogs(
    actor: AuthenticatedActor,
    input: { companyId: string; dispatchId: string; cogsAmount: string; currencyCode?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'finance.journals.journal_entry.post' });
    const amount = new Decimal(input.cogsAmount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, status: 'OPEN', fiscalYear: { companyId: input.companyId } },
        orderBy: { startsAt: 'desc' },
      });
      const cogsAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId, code: '5000' },
      });
      const invAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId, code: '1200' },
      });

      let journalId: string | null = null;
      if (this.posting && period && cogsAcc && invAcc && amount.gt(0)) {
        const journal = await this.posting.postJournal(tx, {
          tenantId: actor.tenantId,
          companyId: input.companyId,
          fiscalYearId: period.fiscalYearId,
          periodId: period.id,
          sourceDocType: 'DISPATCH_COGS',
          sourceDocId: input.dispatchId,
          postingDate: new Date(),
          description: `Dispatch COGS for Shipment ${input.dispatchId}`,
          actorId: actor.userId,
          lines: [
            { accountId: cogsAcc.id, currencyCode: input.currencyCode ?? 'INR', debit: amount.toFixed(4), credit: '0' },
            { accountId: invAcc.id, currencyCode: input.currencyCode ?? 'INR', debit: '0', credit: amount.toFixed(4) },
          ],
        });
        journalId = journal.id;
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DISPATCH_COGS_POSTED',
        entityType: 'DISPATCH_SHIPMENT',
        entityId: input.dispatchId,
        afterJson: { cogsAmount: amount.toFixed(4), journalId },
        correlationId,
      });

      return { dispatchId: input.dispatchId, cogsAmount: amount.toFixed(4), journalId };
    });
  }
}
