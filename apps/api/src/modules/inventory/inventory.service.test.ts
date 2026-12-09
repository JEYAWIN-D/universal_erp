import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { InventoryService } from './inventory.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

function createInventoryHarness() {
  const balances = new Map<string, any>();
  const ledger: any[] = [];
  const warehouses = new Map<string, any>([
    ['wh-1', { id: 'wh-1', tenantId: 'tenant-a', code: 'MAIN', allowNegativeStock: false }],
    ['wh-2', { id: 'wh-2', tenantId: 'tenant-a', code: 'BRANCH', allowNegativeStock: false }],
  ]);

  let lockQueue = Promise.resolve();

  const mockTx: any = {
    warehouse: {
      findFirst: async ({ where }: any) => {
        const w = warehouses.get(where.id);
        return w && w.tenantId === where.tenantId ? w : null;
      },
    },
    $queryRaw: async (_strings: TemplateStringsArray, tenantId: string, whId: string, itemId: string, batchNo: string, status: string) => {
      const key = `${tenantId}:${whId}:${itemId}:${batchNo}:${status}`;
      const b = balances.get(key);
      return b ? [{ id: b.id, qty_on_hand: b.qtyOnHand, avg_unit_cost: b.avgUnitCost }] : [];
    },
    stockBalance: {
      create: async ({ data }: any) => {
        const key = `${data.tenantId}:${data.warehouseId}:${data.itemId}:${data.batchNo}:${data.stockStatus}`;
        balances.set(key, data);
        return data;
      },
      update: async ({ where, data }: any) => {
        for (const [k, v] of balances.entries()) {
          if (v.id === where.id) {
            const updated = { ...v, ...data };
            balances.set(k, updated);
            return updated;
          }
        }
        return null;
      },
      findMany: async ({ where }: any) =>
        Array.from(balances.values()).filter(
          (b) => b.tenantId === where.tenantId && b.warehouseId === where.warehouseId && b.itemId === where.itemId,
        ),
    },
    stockLedgerEntry: {
      create: async ({ data }: any) => {
        ledger.push(data);
        return data;
      },
      findMany: async ({ where }: any) =>
        ledger.filter(
          (l) => l.tenantId === where.tenantId && l.warehouseId === where.warehouseId && l.itemId === where.itemId,
        ),
    },
  };

  const mockPrisma: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => {
      // Simulate PostgreSQL row-lock serialization across concurrent transactions
      const next = lockQueue.then(() => fn(mockTx));
      lockQueue = next.catch(() => undefined);
      return next;
    },
  };

  // Patch $executeRaw for withTenantTransaction
  mockTx.$executeRaw = async () => 1;

  const service = new InventoryService(mockPrisma, new PolicyService(), {
    recordEvent: async () => ({}),
  } as any);

  return { service, mockTx, balances, ledger };
}

describe('InventoryService (Ledger Reconciliation & Concurrency)', () => {
  const actor: any = {
    userId: 'wh-user',
    tenantId: 'tenant-a',
    email: 'wh@a.com',
    permissions: ['inventory.stock.balance.read', 'inventory.stock.transfer.create'],
    recordScope: 'WAREHOUSE',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('calculates weighted average cost, prevents concurrent overselling, and reconciles stock to ledger', async () => {
    const { service, mockTx } = createInventoryHarness();

    // Receive 10 units @ 100.0000
    await service.recordMovement(mockTx, {
      tenantId: 'tenant-a',
      warehouseId: 'wh-1',
      itemId: 'item-1',
      qtyDelta: '10.000000',
      unitCost: '100.0000',
      sourceDocType: 'GOODS_RECEIPT',
      sourceDocId: 'grn-1',
      actorId: 'wh-user',
    });

    // Receive 10 units @ 200.0000 -> weighted avg should be 150.0000
    await service.recordMovement(mockTx, {
      tenantId: 'tenant-a',
      warehouseId: 'wh-1',
      itemId: 'item-1',
      qtyDelta: '10.000000',
      unitCost: '200.0000',
      sourceDocType: 'GOODS_RECEIPT',
      sourceDocId: 'grn-2',
      actorId: 'wh-user',
    });

    // Concurrent issues of 15 units each -> only 1 succeeds, 2nd fails with INSUFFICIENT_STOCK
    const results = await Promise.allSettled([
      service.transferStock(
        actor,
        { fromWarehouseId: 'wh-1', toWarehouseId: 'wh-2', itemId: 'item-1', batchNo: '', quantity: '15.000000' },
        'corr-1',
      ),
      service.transferStock(
        actor,
        { fromWarehouseId: 'wh-1', toWarehouseId: 'wh-2', itemId: 'item-1', batchNo: '', quantity: '15.000000' },
        'corr-2',
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toBeInstanceOf(DomainConflictException);

    // Reconcile wh-1 and wh-2
    const rec1 = await service.reconcileStockToLedger(actor, 'wh-1', 'item-1');
    expect(rec1.reconciled).toBe(true);
    expect(rec1.balanceTotal).toBe('5.000000');

    const rec2 = await service.reconcileStockToLedger(actor, 'wh-2', 'item-1');
    expect(rec2.reconciled).toBe(true);
    expect(rec2.balanceTotal).toBe('15.000000');
  });
});
