import { describe, it, expect } from 'vitest';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { PostingService } from './posting.service.js';
import { FinanceService } from './finance.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';

function createFinanceHarness() {
  const accounts = new Map<string, any>([
    ['acc-1000', { id: 'acc-1000', tenantId: 'tenant-a', companyId: 'comp-1', code: '1000', name: 'Cash & Bank', type: 'ASSET' }],
    ['acc-5000', { id: 'acc-5000', tenantId: 'tenant-a', companyId: 'comp-1', code: '5000', name: 'Purchases', type: 'EXPENSE' }],
  ]);
  const periods = new Map<string, any>([
    ['period-open', { id: 'period-open', tenantId: 'tenant-a', fiscalYearId: 'fy-1', code: '2026-12', status: 'OPEN' }],
  ]);
  const journals = new Map<string, any>();
  const journalLines: any[] = [];

  const mockTx: any = {
    accountingPeriod: {
      findFirst: async ({ where }: any) => {
        const p = periods.get(where.id);
        return p && p.tenantId === where.tenantId ? p : null;
      },
      update: async ({ where, data }: any) => {
        const p = periods.get(where.id);
        Object.assign(p, data);
        return p;
      },
    },
    journalEntry: {
      create: async ({ data }: any) => {
        const lines = data.lines.create.map((l: any) => ({
          ...l,
          tenantId: l.tenantId ?? data.tenantId,
          journalEntryId: data.id,
          account: accounts.get(l.accountId),
        }));
        const entry = { ...data, lines };
        journals.set(entry.id, entry);
        journalLines.push(...lines);
        return entry;
      },
    },
  };

  const mockRepo: any = {
    runInTenantTx: async (_tenantId: string, fn: (tx: any) => Promise<any>) => fn(mockTx),
    findJournalById: async (_tx: any, tenantId: string, id: string) => {
      const j = journals.get(id);
      return j && j.tenantId === tenantId ? j : null;
    },
    listJournalLinesWithAccounts: async (_tx: any, tenantId: string) =>
      journalLines.filter((l) => l.tenantId === tenantId),
  };

  let seq = 1;
  const mockNumberSeries: any = {
    allocateNext: async () => `JV-2627-${String(seq++).padStart(5, '0')}`,
  };
  const mockAudit: any = {
    recordEvent: async () => ({}),
    linkDocuments: async () => ({}),
  };

  const posting = new PostingService(mockNumberSeries);
  const service = new FinanceService(mockRepo, new PolicyService(), posting, mockAudit);

  return { service };
}

describe('FinanceService (Double-Entry, Period Locks, Reversal, Trial Balance)', () => {
  const accountant: AuthenticatedActor = {
    userId: 'acc-user',
    tenantId: 'tenant-a',
    email: 'accountant@a.com',
    permissions: [
      'finance.journals.journal_entry.post',
      'finance.journals.journal_entry.reverse',
      'finance.periods.period.manage',
      'finance.reports.trial_balance.read',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('rejects unbalanced journals, reconciles trial balance, reverses cleanly, and enforces period locks', async () => {
    const { service } = createFinanceHarness();

    // 1. Unbalanced journal rejected
    await expect(
      service.postManualJournal(
        accountant,
        {
          companyId: 'comp-1',
          periodId: 'period-open',
          postingDate: '2026-12-09T10:00:00.000Z',
          description: 'Unbalanced test',
          lines: [
            { accountId: 'acc-5000', currencyCode: 'INR', debit: '1000.0000', credit: '0', fxRate: '1' },
            { accountId: 'acc-1000', currencyCode: 'INR', debit: '0', credit: '900.0000', fxRate: '1' },
          ],
        },
        'corr-1',
      ),
    ).rejects.toThrow(DomainValidationException);

    // 2. Post balanced journal
    const je = await service.postManualJournal(
      accountant,
      {
        companyId: 'comp-1',
        periodId: 'period-open',
        postingDate: '2026-12-09T10:00:00.000Z',
        description: 'Estate fertilizer purchase',
        lines: [
          { accountId: 'acc-5000', currencyCode: 'INR', debit: '2500.0000', credit: '0', fxRate: '1' },
          { accountId: 'acc-1000', currencyCode: 'INR', debit: '0', credit: '2500.0000', fxRate: '1' },
        ],
      },
      'corr-2',
    );
    expect(je.journalNumber).toBe('JV-2627-00001');

    // 3. Trial balance & Financial Statements reconcile
    const tb1 = await service.getTrialBalance(accountant, 'comp-1');
    expect(tb1.totals.isBalanced).toBe(true);
    expect(tb1.totals.debitTotal).toBe('2500.0000');
    expect(tb1.totals.creditTotal).toBe('2500.0000');

    const stmts = await service.getFinancialStatements(accountant, 'comp-1');
    expect(stmts.profitAndLoss.netProfit).toBe('-2500.0000');
    expect(stmts.balanceSheet.isBalanced).toBe(true);

    // 4. Reverse journal nets accounts to 0.0000 and remains balanced
    await service.reverseJournal(accountant, je.id, 'Entered against wrong estate', 'corr-3');
    const tb2 = await service.getTrialBalance(accountant, 'comp-1');
    expect(tb2.totals.isBalanced).toBe(true);
    expect(tb2.totals.debitTotal).toBe('5000.0000');
    expect(tb2.totals.creditTotal).toBe('5000.0000');
    expect(tb2.rows.every((r) => r.netBalance === '0.0000')).toBe(true);

    // 5. Close period and verify posting is blocked and reopening is rejected
    await service.setPeriodStatus(accountant, 'period-open', 'CLOSED', 'corr-4');
    await expect(
      service.setPeriodStatus(accountant, 'period-open', 'OPEN', 'corr-5'),
    ).rejects.toThrow(DomainConflictException);
    await expect(
      service.postManualJournal(
        accountant,
        {
          companyId: 'comp-1',
          periodId: 'period-open',
          postingDate: '2026-12-09T10:00:00.000Z',
          description: 'Late posting',
          lines: [
            { accountId: 'acc-5000', currencyCode: 'INR', debit: '100', credit: '0', fxRate: '1' },
            { accountId: 'acc-1000', currencyCode: 'INR', debit: '0', credit: '100', fxRate: '1' },
          ],
        },
        'corr-6',
      ),
    ).rejects.toThrow(DomainValidationException);
  });
});
