import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { RfqPaymentService } from './rfq-payment.service.js';

describe('RfqPaymentService (Requisition -> RFQ -> Immutable Quote Revisions -> Comparison -> Payment)', () => {
  const actor: any = {
    userId: 'proc-1',
    tenantId: 'tenant-a',
    email: 'proc@a.com',
    permissions: [
      'procurement.orders.purchase_order.create',
      'procurement.orders.purchase_order.read',
      'procurement.invoices.vendor_invoice.create',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('tracks immutable vendor quotation revisions and compares lowest quote', async () => {
    const quotes: any[] = [];
    let seq = 1;

    const mockTx: any = {
      $executeRaw: async () => 1,
      fiscalYear: { findFirst: async () => ({ id: 'fy-1' }) },
      purchaseRequisition: { create: async ({ data }: any) => data },
      requestForQuotation: { create: async ({ data }: any) => data },
      vendorQuotation: {
        findFirst: async ({ where }: any) => {
          const list = quotes.filter((q) => q.rfqId === where.rfqId && q.vendorId === where.vendorId);
          return list.sort((a, b) => b.revisionNo - a.revisionNo)[0] ?? null;
        },
        create: async ({ data }: any) => { quotes.push(data); return data; },
        findMany: async ({ where }: any) =>
          quotes.filter((q) => q.rfqId === where.rfqId).sort((a, b) => Number(a.quotedPrice) - Number(b.quotedPrice)),
      },
      vendorInvoice: { findFirst: async () => ({ id: 'vi-1', vendorId: 'v-1', currencyCode: 'INR' }) },
      vendorPayment: { create: async ({ data }: any) => data },
    };

    const service = new RfqPaymentService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      { recordEvent: async () => ({}), linkDocuments: async () => ({}) } as any,
      { allocateNext: async () => `DOC-${seq++}` } as any,
    );

    const req = await service.createRequisition(
      actor,
      { companyId: 'comp-1', itemId: 'item-1', quantity: '100', neededBy: '2026-12-20T00:00:00.000Z' },
      'corr-1',
    );
    const rfq = await service.createRfq(actor, {
      companyId: 'comp-1',
      requisitionId: req.id,
      itemId: 'item-1',
      quantity: '100',
    });

    const q1 = await service.addVendorQuotationRevision(actor, rfq.id, {
      vendorId: 'v-1',
      quotedPrice: '120.0000',
      negotiationNote: 'Initial offer',
    });
    const q2 = await service.addVendorQuotationRevision(actor, rfq.id, {
      vendorId: 'v-1',
      quotedPrice: '108.0000',
      negotiationNote: 'Counteroffer accepted',
    });
    expect(q1.revisionNo).toBe(1);
    expect(q2.revisionNo).toBe(2);

    const compared = await service.compareRfqQuotations(actor, rfq.id);
    expect(compared).toHaveLength(2);
    expect(compared[0]!.quotedPrice).toBe('108.0000');

    const pay = await service.createVendorPayment(
      actor,
      { companyId: 'comp-1', vendorInvoiceId: 'vi-1', amount: '10800.0000', paymentDate: '2026-12-10T00:00:00.000Z' },
      'corr-2',
    );
    expect(pay.amount).toBe('10800.0000');
  });
});
