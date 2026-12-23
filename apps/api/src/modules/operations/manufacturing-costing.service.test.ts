import { describe, it, expect, vi } from 'vitest';
import { ManufacturingCostingService } from './manufacturing-costing.service.js';
import { PolicyService } from '../iam/policy.service.js';

vi.mock('@custom-erp/db', async () => {
  const actual = await vi.importActual<typeof import('@custom-erp/db')>('@custom-erp/db');
  return {
    ...actual,
    withTenantTransaction: vi.fn(async (_prisma: unknown, _tenantId: string, fn: (tx: unknown) => unknown) => {
      const tx = {
        productionOrder: {
          findFirst: vi.fn().mockResolvedValue({
            id: 'po-1',
            companyId: 'c-1',
            documentNumber: 'PRD-0001',
            plannedQty: '100.000000',
            producedQty: '100.000000',
            wipMaterialCost: '10000.0000',
            wipLaborCost: '2000.0000',
            wipOverheadCost: '500.0000',
          }),
          update: vi.fn().mockResolvedValue({}),
        },
        accountingPeriod: { findFirst: vi.fn().mockResolvedValue(null) },
        account: { findFirst: vi.fn().mockResolvedValue(null) },
      };
      return fn(tx);
    }),
  };
});

describe('ManufacturingCostingService (Phase 5)', () => {
  it('computes total actual cost, unit cost, and standard vs actual variance', async () => {
    const service = new ManufacturingCostingService(
      {} as never,
      new PolicyService(),
      { recordEvent: vi.fn().mockResolvedValue(undefined) } as never,
      {} as never,
    );

    const res = await service.calculateAndPostOrderCost(
      {
        userId: 'fin-1',
        tenantId: 'tenant-1',
        email: 'fin@nilgiri.example.com',
        permissions: ['finance.journals.journal_entry.post'],
        recordScope: 'COMPANY',
        maxApprovalAmount: null,
        sessionId: 's-1',
      },
      'po-1',
      {
        standardUnitCost: '125.0000',
        machineOverheadCost: '1000.0000',
        packagingCost: '500.0000',
      },
      'corr-cost',
    );

    // 10000 + 2000 + (500 + 1000) + 500 = 14000
    expect(res.totalActualCost).toBe('14000.0000');
    expect(res.actualUnitCost).toBe('140.0000');
    expect(res.standardTotal).toBe('12500.0000');
    expect(res.varianceAmount).toBe('1500.0000');
  });
});
