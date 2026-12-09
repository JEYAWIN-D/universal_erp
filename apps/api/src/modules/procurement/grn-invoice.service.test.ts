import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { GrnInvoiceService } from './grn-invoice.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

describe('GrnInvoiceService (GRN & Three-Way Match)', () => {
  const actor: any = {
    userId: 'proc-user',
    tenantId: 'tenant-a',
    email: 'proc@a.com',
    permissions: [
      'procurement.grn.goods_receipt.create',
      'procurement.invoices.vendor_invoice.create',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('enforces 3-way match tolerance between PO, GRN, and Vendor Invoice', async () => {
    const grns = new Map<string, any>();
    const mockTx: any = {
      $executeRaw: async () => 1,
      purchaseOrder: {
        findFirst: async () => ({
          id: 'po-1',
          tenantId: 'tenant-a',
          status: 'APPROVED',
          currencyCode: 'INR',
          documentNumber: 'PO-00001',
          version: 1,
          lines: [{ id: 'pol-1', unitPrice: '100.0000' }],
        }),
      },
      accountingPeriod: {
        findFirst: async () => ({ id: 'per-1', fiscalYearId: 'fy-1', status: 'OPEN' }),
      },
      account: { findFirst: async () => null },
      goodsReceipt: {
        create: async ({ data }: any) => {
          const rec = { ...data, lines: data.lines.create };
          grns.set(rec.id, rec);
          return rec;
        },
        findFirst: async ({ where }: any) => grns.get(where.id) ?? null,
      },
      vendorInvoice: {
        create: async ({ data }: any) => data,
      },
    };

    const mockPrisma: any = { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) };
    let seq = 1;
    const service = new GrnInvoiceService(
      mockPrisma,
      new PolicyService(),
      { recordEvent: async () => ({}), linkDocuments: async () => ({}) } as any,
      { allocateNext: async () => `DOC-${seq++}` } as any,
      { postJournal: async () => ({}) } as any,
      { recordMovement: async () => ({}) } as any,
    );

    const grn = await service.createGrn(
      actor,
      {
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        purchaseOrderId: 'po-1',
        receiptDate: '2026-12-09T10:00:00.000Z',
        lines: [{ purchaseOrderLineId: 'pol-1', itemId: 'item-1', batchNo: 'B1', receivedQty: '10' }],
      },
      'corr-1',
    );

    // GRN value = 10 * 100 = 1000. Billed 1050 exceeds 2% tolerance -> fail
    await expect(
      service.createVendorInvoice(
        actor,
        {
          companyId: 'comp-1',
          vendorId: 'ven-1',
          purchaseOrderId: 'po-1',
          goodsReceiptId: grn.id,
          invoiceDate: '2026-12-09T12:00:00.000Z',
          currencyCode: 'INR',
          billedAmount: '1050.0000',
          tolerancePercent: '2.00',
        },
        'corr-2',
      ),
    ).rejects.toThrow(DomainConflictException);

    // Billed 1015 is within 2% tolerance -> pass
    const inv = await service.createVendorInvoice(
      actor,
      {
        companyId: 'comp-1',
        vendorId: 'ven-1',
        purchaseOrderId: 'po-1',
        goodsReceiptId: grn.id,
        invoiceDate: '2026-12-09T12:00:00.000Z',
        currencyCode: 'INR',
        billedAmount: '1015.0000',
        tolerancePercent: '2.00',
      },
      'corr-3',
    );
    expect(inv.totalAmount).toBe('1015.0000');
  });
});
