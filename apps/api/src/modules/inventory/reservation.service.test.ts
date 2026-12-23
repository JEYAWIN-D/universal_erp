import { describe, it, expect, vi } from 'vitest';
import { ReservationService } from './reservation.service.js';
import { PolicyService } from '../iam/policy.service.js';

describe('ReservationService (ATP & Duplicate Guard)', () => {
  const actor = {
    userId: '0193f1a0-0000-7000-8000-000000000010',
    tenantId: '0193f1a0-0000-7000-8000-000000000001',
    email: 'store@nilgiri.example.com',
    permissions: ['inventory.stock.balance.read', 'inventory.stock.transfer.create'],
    maxApprovalAmount: null,
  };

  it('computes ATP = AVAILABLE minus active reservations and excludes QC_PENDING / BLOCKED', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([
        { stock_status: 'AVAILABLE', qty_on_hand: '100.000000' },
        { stock_status: 'QC_PENDING', qty_on_hand: '40.000000' },
        { stock_status: 'BLOCKED', qty_on_hand: '15.000000' },
      ]),
      stockReservation: {
        findMany: vi.fn().mockResolvedValue([
          { reservedQty: '25.000000', consumedQty: '5.000000' },
        ]),
      },
    };

    const service = new ReservationService({} as never, new PolicyService(), {} as never);
    const atp = await service.computeAtpInTx(
      tx as never,
      actor.tenantId,
      '0193f1a0-0000-7000-8000-000000000020',
      '0193f1a0-0000-7000-8000-000000000030',
    );

    expect(atp.physicalAvailable).toBe('100.000000');
    expect(atp.reservedQty).toBe('20.000000');
    expect(atp.availableToPromise).toBe('80.000000');
    expect(atp.qcPendingQty).toBe('40.000000');
    expect(atp.blockedQty).toBe('15.000000');
  });
});
