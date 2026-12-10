import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { FinanceExtendedService } from './finance-extended.service.js';

describe('FinanceExtendedService (Fixed Assets Depreciation & Budget Variance)', () => {
  const actor: any = {
    userId: 'fin-1',
    tenantId: 'tenant-a',
    email: 'fin@a.com',
    permissions: [
      'finance.journals.journal_entry.post',
      'finance.reports.trial_balance.read',
      'finance.accounts.account.create',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('computes straight-line monthly depreciation and budget variance', async () => {
    const asset = {
      id: 'fa-1',
      tenantId: 'tenant-a',
      acquisitionCost: '120000.0000',
      salvageValue: '0.0000',
      usefulLifeMonths: 60,
      accumulatedDep: '0.0000',
    };

    const mockTx: any = {
      $executeRaw: async () => 1,
      fixedAsset: {
        findFirst: async () => asset,
        update: async ({ data }: any) => ({ ...asset, ...data }),
      },
      budget: {
        findFirst: async () => ({ budgetAmount: '50000.0000' }),
      },
      journalLine: {
        findMany: async () => [{ debitBase: '18500.0000', creditBase: '0.0000' }],
      },
    };

    const service = new FinanceExtendedService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      { recordEvent: async () => ({}) } as any,
    );

    const dep = await service.runMonthlyDepreciation(actor, 'fa-1');
    expect(dep.monthlyDepreciation).toBe('2000.0000');
    expect(dep.asset.accumulatedDep).toBe('2000.0000');

    const variance = await service.checkBudgetVariance(actor, 'comp-1', 'fy-1', 'acc-5000');
    expect(variance.budgeted).toBe('50000.0000');
    expect(variance.actual).toBe('18500.0000');
    expect(variance.variance).toBe('31500.0000');
  });
});
