import { describe, it, expect, vi } from 'vitest';
import { WeighmentService } from './weighment.service.js';
import { PolicyService } from '../iam/policy.service.js';

vi.mock('@custom-erp/db', async () => {
  const actual = await vi.importActual<typeof import('@custom-erp/db')>('@custom-erp/db');
  return {
    ...actual,
    withTenantTransaction: vi.fn(async (_prisma: unknown, _tenantId: string, fn: (tx: unknown) => unknown) => {
      const tx = {
        weighmentTicket: {
          findFirst: vi.fn().mockResolvedValue({
            id: 't-1',
            tenantId: 'tenant-1',
            grossWeight: null,
            tareWeight: null,
            netWeight: null,
            status: 'GATE_ENTRY',
            weightLocked: false,
          }),
          update: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
            id: 't-1',
            ...data,
          })),
        },
      };
      return fn(tx);
    }),
  };
});

describe('WeighmentService (Net Weight & Lock Controls)', () => {
  it('computes Net = Gross - Tare and locks ticket on completion', async () => {
    const mockAudit = { recordEvent: vi.fn().mockResolvedValue(undefined) };
    const service = new WeighmentService(
      {} as never,
      new PolicyService(),
      mockAudit as never,
      {} as never,
    );

    const res = await service.recordWeight(
      {
        userId: 'op-1',
        tenantId: 'tenant-1',
        email: 'wb@nilgiri.example.com',
        permissions: ['inventory.stock.transfer.create'],
        recordScope: 'COMPANY',
        maxApprovalAmount: null,
        sessionId: 's-1',
      },
      't-1',
      { grossWeight: '18500.000', tareWeight: '6200.000' },
      'corr-1',
    );

    expect(res.netWeight).toBe('12300.000000');
    expect(res.status).toBe('COMPLETED');
    expect(res.weightLocked).toBe(true);
    expect(mockAudit.recordEvent).toHaveBeenCalledTimes(1);
  });
});
