import { describe, it, expect } from 'vitest';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { WorkflowService } from '../workflow/workflow.service.js';
import { PurchaseOrderService } from './purchase-order.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

function createInMemoryPoHarness() {
  const store = new Map<string, any>();
  const auditLogs: any[] = [];
  const outbox: any[] = [];
  const journals: any[] = [];

  const mockTx: any = {
    idempotencyKey: {
      findUnique: async () => null,
      create: async () => ({}),
    },
    configVersion: {
      findFirst: async () => ({ id: '0193f1a0-0000-7000-8000-000000000099' }),
    },
    purchaseOrder: {
      create: async ({ data }: any) => {
        const record = { ...data, lines: data.lines.create, version: 1 };
        store.set(`${record.tenantId}:${record.id}`, record);
        return record;
      },
      findFirst: async ({ where }: any) => store.get(`${where.tenantId}:${where.id}`) ?? null,
      update: async ({ where, data }: any) => {
        for (const [k, v] of store.entries()) {
          if (v.id === where.id) {
            const updated = { ...v, ...data, version: v.version + 1 };
            store.set(k, updated);
            return updated;
          }
        }
        return null;
      },
    },
    approvalInstance: { create: async ({ data }: any) => data },
    fiscalYear: { findFirst: async () => ({ id: 'fy-1' }) },
    accountingPeriod: { findFirst: async () => ({ id: 'period-1', fiscalYearId: 'fy-1' }) },
    account: {
      findFirst: async ({ where }: any) => ({ id: `acc-${where.code}`, code: where.code }),
    },
    outboxEvent: { create: async ({ data }: any) => { outbox.push(data); return data; } },
  };

  const mockRepo: any = {
    runInTenantTx: async (_tenantId: string, fn: (tx: any) => Promise<any>) => fn(mockTx),
    findById: async (_tx: any, tenantId: string, id: string) => store.get(`${tenantId}:${id}`) ?? null,
  };

  const mockAudit: any = {
    recordEvent: async (_tx: any, ev: any) => { auditLogs.push(ev); return ev; },
    linkDocuments: async () => ({}),
  };

  let poSeq = 1;
  const mockNumberSeries: any = {
    allocateNext: async () => `PO-2627-${String(poSeq++).padStart(5, '0')}`,
  };

  const mockPosting: any = {
    postJournal: async (_tx: any, input: any) => {
      const je = { id: 'je-1', journalNumber: 'JV-2627-00001', lines: input.lines };
      journals.push(je);
      return je;
    },
  };

  const service = new PurchaseOrderService(
    mockRepo,
    new PolicyService(),
    new WorkflowService({} as never, new PolicyService(), mockAudit),
    mockAudit,
    mockNumberSeries,
    mockPosting,
  );

  return { service, auditLogs, outbox, journals };
}

describe('PurchaseOrderService Walking Skeleton', () => {
  const maker: AuthenticatedActor = {
    userId: 'user-maker',
    tenantId: 'tenant-a',
    email: 'maker@a.com',
    permissions: [
      'procurement.orders.purchase_order.create',
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.update',
      'procurement.orders.purchase_order.submit',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  const checker: AuthenticatedActor = {
    userId: 'user-checker',
    tenantId: 'tenant-a',
    email: 'checker@a.com',
    permissions: [
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.approve',
      'procurement.orders.purchase_order.post',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: '500000.0000',
    sessionId: 's2',
  };

  it('runs PO end-to-end: create -> update (If-Match) -> submit -> approve -> post', async () => {
    const { service, auditLogs, outbox, journals } = createInMemoryPoHarness();

    const po: any = await service.create(
      maker,
      {
        companyId: '0193f1a0-0000-7000-8000-000000000001',
        branchId: '0193f1a0-0000-7000-8000-000000000002',
        vendorId: '0193f1a0-0000-7000-8000-000000000003',
        orderDate: '2026-12-09T10:00:00.000Z',
        currencyCode: 'INR',
        lines: [
          {
            itemId: '0193f1a0-0000-7000-8000-000000000004',
            description: 'Cardamom Packaging Cartons',
            uomCode: 'NOS',
            quantity: '100',
            unitPrice: '45.50',
          },
        ],
      },
      'corr-1',
    );

    expect(po.totalAmount).toBe('4550.0000');
    expect(po.status).toBe('DRAFT');

    // Optimistic lock conflict on wrong version
    await expect(
      service.updateDraft(maker, po.id, 99, { notes: 'stale' }, 'corr-2'),
    ).rejects.toThrow(DomainConflictException);

    await service.submit(maker, po.id, 'corr-3');
    const approved = await service.approve(checker, po.id, 'corr-4');
    expect(approved.status).toBe('APPROVED');
    expect(approved.documentNumber).toBe('PO-2627-00001');

    const posted = await service.post(checker, po.id, 'corr-5');
    expect(posted.purchaseOrder.status).toBe('POSTED');
    expect(journals).toHaveLength(1);
    expect(outbox).toHaveLength(1);
    expect(auditLogs.map((a) => a.action)).toEqual([
      'PO_CREATED',
      'PO_SUBMITTED',
      'PO_APPROVED',
      'PO_POSTED',
    ]);
  });
});
