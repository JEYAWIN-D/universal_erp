import { describe, it, expect, vi } from 'vitest';
import { TraceabilityService } from './traceability.service.js';
import { PolicyService } from '../iam/policy.service.js';

vi.mock('@custom-erp/db', async () => {
  const actual = await vi.importActual<typeof import('@custom-erp/db')>('@custom-erp/db');
  return {
    ...actual,
    withTenantTransaction: vi.fn(async (_prisma: unknown, _tenantId: string, fn: (tx: unknown) => unknown) => {
      const tx = {
        traceEvent: {
          findMany: vi.fn().mockResolvedValue([
            { id: 'e-1', traceCode: 'FG-001', action: 'FINAL_QC_PASSED' },
          ]),
        },
        traceLink: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.childTraceCode === 'FG-001') {
              return [{ parentTraceCode: 'RM-001', childTraceCode: 'FG-001', linkType: 'PRODUCED_FROM' }];
            }
            return [{ parentTraceCode: 'FG-001', childTraceCode: 'DN-001', linkType: 'DISPATCHED_IN' }];
          }),
        },
      };
      return fn(tx);
    }),
  };
});

describe('TraceabilityService (Genealogy Forward & Backward)', () => {
  it('returns events, backward parent lots, and forward dispatch children for a trace code', async () => {
    const service = new TraceabilityService(
      {} as never,
      new PolicyService(),
      { recordEvent: vi.fn() } as never,
    );

    const res = await service.traceByCode(
      {
        userId: 'qa-1',
        tenantId: 'tenant-1',
        email: 'qa@nilgiri.example.com',
        permissions: ['inventory.stock.balance.read'],
        recordScope: 'COMPANY',
        maxApprovalAmount: null,
        sessionId: 's-1',
      },
      'fg-001',
    );

    expect(res.traceCode).toBe('FG-001');
    expect(res.events).toHaveLength(1);
    expect(res.backwardParents[0]?.parentTraceCode).toBe('RM-001');
    expect(res.forwardChildren[0]?.childTraceCode).toBe('DN-001');
  });
});
