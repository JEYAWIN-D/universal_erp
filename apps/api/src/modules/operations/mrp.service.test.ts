import { describe, it, expect, vi } from 'vitest';
import { MaterialRequirementService } from './mrp.service.js';
import { PolicyService } from '../iam/policy.service.js';

vi.mock('@custom-erp/db', async () => {
  const actual = await vi.importActual<typeof import('@custom-erp/db')>('@custom-erp/db');
  return {
    ...actual,
    withTenantTransaction: vi.fn(async (_prisma: unknown, _tenantId: string, fn: (tx: unknown) => unknown) => {
      const tx = {
        salesOrder: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'so-1',
              lines: [{ itemId: 'fg-1', quantity: '1000.000000' }],
            },
          ]),
        },
        bomVersion: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'bom-1',
              finishedItemId: 'fg-1',
              lines: [
                { rawItemId: 'rm-a', qtyPerUnit: '2.000000', scrapPct: '0' },
                { rawItemId: 'rm-b', qtyPerUnit: '0.500000', scrapPct: '0' },
              ],
            },
          ]),
        },
        stockBalance: {
          findMany: vi.fn().mockResolvedValue([
            { itemId: 'rm-a', qtyOnHand: '500.000000' },
          ]),
        },
        stockReservation: { findMany: vi.fn().mockResolvedValue([]) },
        fiscalYear: { findFirst: vi.fn().mockResolvedValue({ id: 'fy-1' }) },
        mrpRun: {
          create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => data),
        },
      };
      return fn(tx);
    }),
  };
});

describe('MaterialRequirementService (MRP BOM Explosion & Netting)', () => {
  it('explodes confirmed Sales Orders through BOM and nets against eligible stock', async () => {
    const service = new MaterialRequirementService(
      {} as never,
      new PolicyService(),
      { recordEvent: vi.fn().mockResolvedValue(undefined) } as never,
      { allocateNext: vi.fn().mockResolvedValue('MRP-00001') } as never,
    );

    const run: any = await service.runMrp(
      {
        userId: 'planner-1',
        tenantId: 'tenant-1',
        email: 'planner@nilgiri.example.com',
        permissions: ['production.orders.production_order.create'],
        recordScope: 'COMPANY',
        maxApprovalAmount: null,
        sessionId: 's-1',
      },
      { companyId: 'comp-1', warehouseId: 'wh-1' },
      'corr-mrp',
    );

    const suggestions = run.suggestions.create;
    const prodSug = suggestions.find((s: any) => s.itemId === 'fg-1');
    const rmASug = suggestions.find((s: any) => s.itemId === 'rm-a');
    const rmBSug = suggestions.find((s: any) => s.itemId === 'rm-b');

    expect(prodSug.suggestionType).toBe('PRODUCTION_ORDER');
    expect(prodSug.netRequiredQty).toBe('1000.000000');
    expect(rmASug.netRequiredQty).toBe('1500.000000'); // 2000 gross - 500 eligible
    expect(rmBSug.netRequiredQty).toBe('500.000000');  // 500 gross - 0 eligible
  });
});
