import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { newUuidV7 } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { CreateAccountInput, CreateManualJournalInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';
import { PostingService } from './posting.service.js';
import { FinanceRepository } from './finance.repository.js';

export interface TrialBalanceRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  debitTotal: string;
  creditTotal: string;
  netBalance: string;
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly repo: FinanceRepository,
    private readonly policy: PolicyService,
    private readonly posting: PostingService,
    private readonly audit: AuditService,
  ) {}

  async listAccounts(actor: AuthenticatedActor, companyId?: string) {
    this.policy.assertCan({ actor, permission: 'finance.accounts.account.read' });
    return this.repo.runInTenantTx(actor.tenantId, (tx) =>
      this.repo.listAccounts(tx, actor.tenantId, companyId),
    );
  }

  async createAccount(actor: AuthenticatedActor, input: CreateAccountInput, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'finance.accounts.account.create' });
    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const account = await tx.account.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code,
          name: input.name,
          type: input.type,
          isControl: input.isControl,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'ACCOUNT_CREATED',
        entityType: 'ACCOUNT',
        entityId: account.id,
        afterJson: { code: account.code, name: account.name, type: account.type },
        correlationId,
      });
      return account;
    });
  }

  async listPeriods(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'finance.periods.period.read' });
    return this.repo.runInTenantTx(actor.tenantId, (tx) =>
      this.repo.listPeriods(tx, actor.tenantId),
    );
  }

  async setPeriodStatus(
    actor: AuthenticatedActor,
    periodId: string,
    status: 'OPEN' | 'LOCKED' | 'CLOSED',
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'finance.periods.period.manage' });
    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, id: periodId },
      });
      if (!period) {
        throw new NotFoundException({ code: 'PERIOD_NOT_FOUND', detail: 'Accounting period was not found.' });
      }
      if (period.status === 'CLOSED' && status !== 'CLOSED') {
        throw new DomainConflictException('Closed accounting periods cannot be reopened.', undefined, 'PERIOD_CLOSED');
      }
      const updated = await tx.accountingPeriod.update({
        where: { id: period.id },
        data: { status },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: `PERIOD_${status}`,
        entityType: 'ACCOUNTING_PERIOD',
        entityId: period.id,
        beforeJson: { status: period.status },
        afterJson: { status },
        correlationId,
      });
      return updated;
    });
  }

  async listJournals(actor: AuthenticatedActor, companyId?: string) {
    this.policy.assertCan({ actor, permission: 'finance.journals.journal_entry.read' });
    return this.repo.runInTenantTx(actor.tenantId, (tx) =>
      this.repo.listJournals(tx, actor.tenantId, companyId),
    );
  }

  async postManualJournal(
    actor: AuthenticatedActor,
    input: CreateManualJournalInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'finance.journals.journal_entry.post' });
    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, id: input.periodId },
      });
      if (!period) {
        throw new NotFoundException({ code: 'PERIOD_NOT_FOUND', detail: 'Accounting period was not found.' });
      }
      if (period.status !== 'OPEN') {
        throw new DomainValidationException(
          `Cannot post to accounting period ${period.code} because it is ${period.status}.`,
          undefined,
          'PERIOD_NOT_OPEN',
        );
      }

      const entry = await this.posting.postJournal(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        fiscalYearId: period.fiscalYearId,
        periodId: period.id,
        sourceDocType: 'MANUAL_JOURNAL',
        sourceDocId: newUuidV7(),
        postingDate: new Date(input.postingDate),
        description: input.description,
        actorId: actor.userId,
        lines: input.lines,
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'JOURNAL_POSTED',
        entityType: 'JOURNAL_ENTRY',
        entityId: entry.id,
        afterJson: { journalNumber: entry.journalNumber, description: entry.description },
        correlationId,
      });

      return entry;
    });
  }

  /**
   * Reverses a posted journal entry by creating a new offsetting entry (D-8).
   */
  async reverseJournal(
    actor: AuthenticatedActor,
    journalId: string,
    reason: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'finance.journals.journal_entry.reverse' });
    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const original = await this.repo.findJournalById(tx, actor.tenantId, journalId);
      if (!original) {
        throw new NotFoundException({ code: 'JOURNAL_NOT_FOUND', detail: 'Journal entry was not found.' });
      }

      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, id: original.periodId },
      });
      if (!period || period.status !== 'OPEN') {
        throw new DomainValidationException('Cannot reverse into a non-OPEN accounting period.', undefined, 'PERIOD_NOT_OPEN');
      }

      const reversedLines = original.lines.map((l) => ({
        accountId: l.accountId,
        currencyCode: l.currencyCode,
        debit: l.credit.toString(),
        credit: l.debit.toString(),
        fxRate: l.fxRate.toString(),
      }));

      const reversal = await this.posting.postJournal(tx, {
        tenantId: actor.tenantId,
        companyId: original.companyId,
        fiscalYearId: period.fiscalYearId,
        periodId: period.id,
        sourceDocType: 'JOURNAL_REVERSAL',
        sourceDocId: original.id,
        postingDate: new Date(),
        description: `Reversal of ${original.journalNumber}: ${reason}`,
        actorId: actor.userId,
        lines: reversedLines,
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'JOURNAL_ENTRY',
        sourceId: original.id,
        targetType: 'JOURNAL_ENTRY',
        targetId: reversal.id,
        linkType: 'REVERSED_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'JOURNAL_REVERSED',
        entityType: 'JOURNAL_ENTRY',
        entityId: original.id,
        afterJson: { reversalJournalNumber: reversal.journalNumber },
        reason,
        correlationId,
      });

      return reversal;
    });
  }

  /**
   * Derives Trial Balance strictly from immutable journal_lines (Part 7).
   */
  async getTrialBalance(actor: AuthenticatedActor, companyId: string) {
    this.policy.assertCan({ actor, permission: 'finance.reports.trial_balance.read' });
    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const lines = await this.repo.listJournalLinesWithAccounts(tx, actor.tenantId, companyId);
      const map = new Map<
        string,
        { code: string; name: string; type: string; debit: Decimal; credit: Decimal }
      >();

      let grandDebit = new Decimal(0);
      let grandCredit = new Decimal(0);

      for (const line of lines) {
        const d = new Decimal(line.debitBase.toString());
        const c = new Decimal(line.creditBase.toString());
        grandDebit = grandDebit.plus(d);
        grandCredit = grandCredit.plus(c);

        const existing = map.get(line.accountId) ?? {
          code: line.account.code,
          name: line.account.name,
          type: line.account.type,
          debit: new Decimal(0),
          credit: new Decimal(0),
        };
        existing.debit = existing.debit.plus(d);
        existing.credit = existing.credit.plus(c);
        map.set(line.accountId, existing);
      }

      const rows: TrialBalanceRow[] = Array.from(map.entries())
        .map(([accountId, acc]) => ({
          accountId,
          accountCode: acc.code,
          accountName: acc.name,
          accountType: acc.type,
          debitTotal: acc.debit.toFixed(4),
          creditTotal: acc.credit.toFixed(4),
          netBalance: acc.debit.minus(acc.credit).toFixed(4),
        }))
        .sort((a, b) => a.accountCode.localeCompare(b.accountCode));

      return {
        companyId,
        rows,
        totals: {
          debitTotal: grandDebit.toFixed(4),
          creditTotal: grandCredit.toFixed(4),
          isBalanced: grandDebit.eq(grandCredit),
        },
      };
    });
  }

  /**
   * Derives Profit & Loss and Balance Sheet strictly from immutable journal_lines (Part 7).
   */
  async getFinancialStatements(actor: AuthenticatedActor, companyId: string) {
    const tb = await this.getTrialBalance(actor, companyId);

    let totalIncome = new Decimal(0);
    let totalExpense = new Decimal(0);
    let totalAssets = new Decimal(0);
    let totalLiabilities = new Decimal(0);
    let totalEquity = new Decimal(0);

    for (const r of tb.rows) {
      const debit = new Decimal(r.debitTotal);
      const credit = new Decimal(r.creditTotal);
      if (r.accountType === 'INCOME') {
        totalIncome = totalIncome.plus(credit.minus(debit));
      } else if (r.accountType === 'EXPENSE') {
        totalExpense = totalExpense.plus(debit.minus(credit));
      } else if (r.accountType === 'ASSET') {
        totalAssets = totalAssets.plus(debit.minus(credit));
      } else if (r.accountType === 'LIABILITY') {
        totalLiabilities = totalLiabilities.plus(credit.minus(debit));
      } else if (r.accountType === 'EQUITY') {
        totalEquity = totalEquity.plus(credit.minus(debit));
      }
    }

    const netProfit = totalIncome.minus(totalExpense);
    const totalLiabilitiesAndEquity = totalLiabilities.plus(totalEquity).plus(netProfit);

    return {
      companyId,
      profitAndLoss: {
        totalIncome: totalIncome.toFixed(4),
        totalExpense: totalExpense.toFixed(4),
        netProfit: netProfit.toFixed(4),
      },
      balanceSheet: {
        totalAssets: totalAssets.toFixed(4),
        totalLiabilities: totalLiabilities.toFixed(4),
        totalEquity: totalEquity.toFixed(4),
        currentYearNetProfit: netProfit.toFixed(4),
        totalLiabilitiesAndEquity: totalLiabilitiesAndEquity.toFixed(4),
        isBalanced: totalAssets.eq(totalLiabilitiesAndEquity),
      },
    };
  }
}
