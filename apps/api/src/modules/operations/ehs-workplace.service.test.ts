import { describe, it, expect, vi } from 'vitest';
import { EhsWorkplaceService } from './ehs-workplace.service.js';
import { PolicyService } from '../iam/policy.service.js';

vi.mock('@custom-erp/db', async () => {
  const actual = await vi.importActual<typeof import('@custom-erp/db')>('@custom-erp/db');
  return {
    ...actual,
    withTenantTransaction: vi.fn(async (_prisma: unknown, _tenantId: string, fn: (tx: unknown) => unknown) => {
      const tx = {
        trainingRecord: {
          findMany: vi.fn().mockResolvedValue([
            { id: 'tr-1', courseName: 'CNC Safety', expiresAt: new Date('2020-01-01T00:00:00.000Z') },
            { id: 'tr-2', courseName: 'Boiler Permit', expiresAt: new Date('2099-01-01T00:00:00.000Z') },
          ]),
        },
      };
      return fn(tx);
    }),
  };
});

describe('EhsWorkplaceService (Phase 3)', () => {
  it('flags expired training certificates for machine authorization checks', async () => {
    const svc = new EhsWorkplaceService({} as never, new PolicyService(), {} as never);
    const list = await svc.listTrainingRecords({
      userId: 'hr-1',
      tenantId: 'tenant-1',
      email: 'hr@nilgiri.example.com',
      permissions: ['org.companies.company.read'],
      recordScope: 'COMPANY',
      maxApprovalAmount: null,
      sessionId: 's-1',
    });

    expect(list[0]?.isExpired).toBe(true);
    expect(list[1]?.isExpired).toBe(false);
  });
});
