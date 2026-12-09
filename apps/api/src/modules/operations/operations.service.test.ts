import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { OperationsService } from './operations.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

describe('OperationsService (Production -> QC -> Packing -> Dispatch Chain)', () => {
  const actor: any = {
    userId: 'ops-user',
    tenantId: 'tenant-a',
    email: 'ops@a.com',
    permissions: [
      'production.orders.production_order.create',
      'production.orders.production_order.complete',
      'qc.inspections.inspection.create',
      'packing.containers.container.create',
      'packing.labels.label.reprint',
      'dispatch.shipments.shipment.create',
      'dispatch.shipments.shipment.update',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('executes Production WIP -> QC Quarantine release -> Serialized Packing -> Dispatch Delivery chain', async () => {
    const prodOrders = new Map<string, any>();
    const containers = new Map<string, any>();
    const shipments = new Map<string, any>();
    const stockMovements: any[] = [];
    let seq = 1;

    const mockTx: any = {
      $executeRaw: async () => 1,
      bomVersion: {
        findFirst: async () => ({
          id: 'bom-1',
          finishedItemId: 'item-fg',
          lines: [{ rawItemId: 'item-raw', qtyPerUnit: '2.000000', scrapPct: '0' }],
        }),
      },
      fiscalYear: { findFirst: async () => ({ id: 'fy-1' }) },
      productionOrder: {
        create: async ({ data }: any) => { prodOrders.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => prodOrders.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const o = prodOrders.get(where.id);
          Object.assign(o, data);
          return o;
        },
      },
      qcInspection: { create: async ({ data }: any) => data },
      packingContainer: {
        findFirst: async ({ where }: any) => {
          for (const c of containers.values()) {
            if ((where.serialNo && c.serialNo === where.serialNo) || (where.id && c.id === where.id)) return c;
          }
          return null;
        },
        create: async ({ data }: any) => {
          const rec = { reprintCount: 0, ...data };
          containers.set(rec.id, rec);
          return rec;
        },
        update: async ({ where, data }: any) => {
          const c = containers.get(where.id);
          if (data.reprintCount?.increment) c.reprintCount += data.reprintCount.increment;
          return c;
        },
      },
      salesOrder: { findFirst: async () => ({ id: 'so-1', tenantId: 'tenant-a' }) },
      dispatchShipment: {
        create: async ({ data }: any) => { shipments.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => shipments.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const s = shipments.get(where.id);
          Object.assign(s, data);
          return s;
        },
      },
    };

    const mockInventory: any = {
      recordMovement: async (_tx: any, m: any) => {
        stockMovements.push(m);
        return { unitCost: '50.0000', valueDelta: m.qtyDelta.startsWith('-') ? '-1000.0000' : '1000.0000' };
      },
    };

    const service = new OperationsService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      { recordEvent: async () => ({}), linkDocuments: async () => ({}) } as any,
      { allocateNext: async () => `OPS-${seq++}` } as any,
      mockInventory,
    );

    // 1. Production Order -> Complete (puts FG in QUARANTINE)
    const po = await service.createProductionOrder(
      actor,
      { companyId: 'comp-1', warehouseId: 'wh-1', bomVersionId: 'bom-1', plannedQty: '10' },
      'corr-1',
    );
    const completed = await service.completeProductionOrder(
      actor,
      po.id,
      { producedQty: '10', scrapQty: '0', laborCost: '200.0000', overheadCost: '100.0000' },
      'corr-2',
    );
    expect(completed.status).toBe('COMPLETED');
    expect(stockMovements.some((m) => m.stockStatus === 'QUARANTINE' && m.qtyDelta === '10.000000')).toBe(true);

    // 2. QC Inspection PASSED moves stock QUARANTINE -> AVAILABLE
    const qc = await service.recordQcInspection(
      actor,
      { warehouseId: 'wh-1', itemId: 'item-fg', batchNo: '', sampleQty: '10', result: 'PASSED' },
      'corr-3',
    );
    expect(qc.result).toBe('PASSED');
    expect(stockMovements.some((m) => m.stockStatus === 'AVAILABLE' && m.sourceDocType === 'QC_INSPECTION')).toBe(true);

    // 3. Packing Container unique serial + audited reprint
    const carton = await service.createPackingContainer(actor, {
      containerType: 'CARTON',
      serialNo: 'CTN-2026-0001',
      salesOrderId: 'so-1',
      labelFormat: 'ZPL',
    });
    await expect(
      service.createPackingContainer(actor, {
        containerType: 'CARTON',
        serialNo: 'CTN-2026-0001',
        labelFormat: 'ZPL',
      }),
    ).rejects.toThrow(DomainConflictException);
    const reprinted = await service.reprintLabel(actor, carton.id, 'Damaged thermal label', 'corr-4');
    expect(reprinted.reprintCount).toBe(1);

    // 4. Dispatch Chain: PICKED -> PACKED -> QC_PASSED -> GATE_PASS -> DISPATCHED -> DELIVERED
    const ship = await service.createDispatch(actor, { companyId: 'comp-1', salesOrderId: 'so-1' }, 'corr-5');
    await service.advanceDispatchStage(actor, ship.id, 'PACKED', {}, 'corr-6');
    await service.advanceDispatchStage(actor, ship.id, 'QC_PASSED', {}, 'corr-7');
    await service.advanceDispatchStage(actor, ship.id, 'GATE_PASS', {}, 'corr-8');
    await service.advanceDispatchStage(actor, ship.id, 'DISPATCHED', { ewayBillNo: 'EWB-998877' }, 'corr-9');
    const delivered = await service.advanceDispatchStage(actor, ship.id, 'DELIVERED', { podReference: 'POD-SIGNED-01' }, 'corr-10');
    expect(delivered.stage).toBe('DELIVERED');
    expect(delivered.podReference).toBe('POD-SIGNED-01');
  });
});
