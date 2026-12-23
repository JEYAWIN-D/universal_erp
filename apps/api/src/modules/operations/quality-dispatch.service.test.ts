import { describe, it, expect, vi } from 'vitest';
import { QualityService } from './quality.service.js';
import { PackingDispatchService } from './packing-dispatch.service.js';
import { PolicyService } from '../iam/policy.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

let mockBalance: any = null;
let mockSalesOrder: any = null;
let mockDispatches: any[] = [];

vi.mock('@custom-erp/db', async () => {
  const actual = await vi.importActual<typeof import('@custom-erp/db')>('@custom-erp/db');
  return {
    ...actual,
    withTenantTransaction: vi.fn(async (_prisma: unknown, _tenantId: string, fn: (tx: unknown) => unknown) => {
      const tx = {
        qcInspection: { create: vi.fn().mockImplementation(async ({ data }: any) => data) },
        stockBalance: { findFirst: vi.fn().mockImplementation(async () => mockBalance) },
        nonConformanceReport: { create: vi.fn().mockImplementation(async ({ data }: any) => data) },
        salesOrder: { findFirst: vi.fn().mockImplementation(async () => mockSalesOrder) },
        dispatchShipment: { findMany: vi.fn().mockImplementation(async () => mockDispatches) },
      };
      return fn(tx);
    }),
  };
});

describe('QualityService & PackingDispatchService (Phase 4)', () => {
  const actor = {
    userId: 'qc-1',
    tenantId: 'tenant-1',
    email: 'qc@nilgiri.example.com',
    permissions: [
      'qc.inspections.inspection.create',
      'dispatch.shipments.shipment.create',
    ],
    recordScope: 'COMPANY' as const,
    maxApprovalAmount: null,
    sessionId: 's-1',
  };

  it('transitions QC_PENDING stock to REJECTED and creates NCR on failed QC', async () => {
    mockBalance = { stockStatus: 'QC_PENDING', avgUnitCost: '120.0000' };
    const movements: any[] = [];
    const service = new QualityService(
      {} as never,
      new PolicyService(),
      { recordEvent: vi.fn().mockResolvedValue(undefined) } as never,
      { recordMovement: vi.fn().mockImplementation(async (_tx: any, m: any) => movements.push(m)) } as never,
    );

    const res = await service.inspectAndTransition(
      actor,
      {
        warehouseId: 'wh-1',
        itemId: 'rm-1',
        sampleQty: '10',
        stage: 'INCOMING',
        result: 'REJECTED',
        rootCause: 'Moisture above 12%',
      },
      'corr-qc',
    );

    expect(res.inspection.result).toBe('REJECTED');
    expect(res.ncr?.status).toBe('OPEN');
    expect(movements).toHaveLength(2);
    expect(movements[0].stockStatus).toBe('QC_PENDING');
    expect(movements[1].stockStatus).toBe('REJECTED');
  });

  it('blocks over-dispatch when requested + already dispatched exceeds Sales Order qty', async () => {
    mockSalesOrder = { id: 'so-1', lines: [{ quantity: '50.000000' }] };
    mockDispatches = [{ dispatchedQty: '40.000000' }];

    const service = new PackingDispatchService(
      {} as never,
      new PolicyService(),
      { recordEvent: vi.fn() } as never,
      {} as never,
      {} as never,
    );

    await expect(
      service.createPartialDispatch(
        actor,
        { companyId: 'c-1', salesOrderId: 'so-1', dispatchedQty: '15' },
        'corr-dsp',
      ),
    ).rejects.toThrow(DomainConflictException);
  });
});
