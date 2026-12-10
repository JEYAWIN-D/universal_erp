import { describe, it, expect } from 'vitest';
import { SearchService } from './search.service.js';

describe('SearchService (Tenant-Scoped & Permission-Filtered Global Search)', () => {
  it('returns only modules the actor has read permission for', async () => {
    const mockTx: any = {
      $executeRaw: async () => 1,
      purchaseOrder: {
        findMany: async () => [
          { id: 'po-1', documentNumber: 'PO-00001', draftNumber: 'DRAFT-1', status: 'POSTED', totalAmount: '1500.0000' },
        ],
      },
      salesInvoice: {
        findMany: async () => [{ id: 'si-1', documentNumber: 'INV-00001', status: 'POSTED', totalAmount: '2000.0000' }],
      },
      item: { findMany: async () => [] },
      project: { findMany: async () => [] },
    };

    const svc = new SearchService({
      $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx),
    } as any);

    // Actor has procurement read ONLY (no sales read)
    const poOnlyActor: any = {
      userId: 'u1',
      tenantId: 'tenant-a',
      permissions: ['procurement.orders.purchase_order.read'],
    };

    const hits = await svc.search(poOnlyActor, '00001');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.entityType).toBe('PURCHASE_ORDER');
  });
});
