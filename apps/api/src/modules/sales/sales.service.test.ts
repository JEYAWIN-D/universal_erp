import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { TaxEngineService } from './tax-engine.service.js';
import { SalesService } from './sales.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

describe('SalesService & TaxEngine (Invoice-to-Receipt Flow)', () => {
  const actor: any = {
    userId: 'sales-user',
    tenantId: 'tenant-a',
    email: 'sales@a.com',
    permissions: [
      'sales.orders.sales_order.create',
      'sales.invoices.sales_invoice.create',
      'sales.receipts.customer_receipt.create',
      'sales.credit_notes.credit_note.create',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  function createSalesHarness(creditLimit: string | null = '50000.0000') {
    const orders = new Map<string, any>();
    const invoices = new Map<string, any>();
    let seq = 1;

    const mockTx: any = {
      $executeRaw: async () => 1,
      party: {
        findFirst: async () => ({
          id: 'cust-1',
          tenantId: 'tenant-a',
          creditLimit,
        }),
      },
      taxRule: {
        findFirst: async ({ where }: any) =>
          where.taxCodeId === 'tax-gst-18'
            ? {
                ratePercent: '18.0000',
                componentsJson: [
                  { code: 'CGST', rate: '9.0000' },
                  { code: 'SGST', rate: '9.0000' },
                ],
              }
            : null,
      },
      accountingPeriod: {
        findFirst: async () => ({ id: 'per-1', fiscalYearId: 'fy-1', status: 'OPEN' }),
      },
      salesOrder: {
        create: async ({ data }: any) => {
          const rec = { ...data, lines: data.lines.create };
          orders.set(rec.id, rec);
          return rec;
        },
        findFirst: async ({ where }: any) => orders.get(where.id) ?? null,
      },
      salesInvoice: {
        create: async ({ data }: any) => {
          invoices.set(data.id, data);
          return data;
        },
        findFirst: async ({ where }: any) => invoices.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const inv = invoices.get(where.id);
          Object.assign(inv, data);
          return inv;
        },
      },
      customerReceipt: { create: async ({ data }: any) => data },
      creditNote: { create: async ({ data }: any) => data },
    };

    const mockPrisma: any = { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) };

    const service = new SalesService(
      mockPrisma,
      new PolicyService(),
      { recordEvent: async () => ({}), linkDocuments: async () => ({}) } as any,
      { allocateNext: async () => `DOC-${seq++}` } as any,
      { postJournal: async () => ({}) } as any,
      new TaxEngineService(),
    );

    return { service };
  }

  it('verifies TaxEngine calculation, credit-limit check, and invoice-to-receipt flow', async () => {
    const { service } = createSalesHarness('5000.0000');

    // 1. Exceeds credit limit -> rejected
    await expect(
      service.createSalesOrder(
        actor,
        {
          companyId: 'comp-1',
          warehouseId: 'wh-1',
          customerId: 'cust-1',
          orderDate: '2026-12-09T10:00:00.000Z',
          currencyCode: 'INR',
          lines: [{ itemId: 'item-1', taxCodeId: 'tax-gst-18', quantity: '10', unitPrice: '1000', discountPct: '0' }],
        },
        'corr-1',
      ),
    ).rejects.toThrow(DomainConflictException);

    // 2. Within credit limit: 10 * 200 = 2000, 10% discount = 1800, 18% GST = 324 -> total = 2124.0000
    const so = await service.createSalesOrder(
      actor,
      {
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        customerId: 'cust-1',
        orderDate: '2026-12-09T10:00:00.000Z',
        currencyCode: 'INR',
        lines: [{ itemId: 'item-1', taxCodeId: 'tax-gst-18', quantity: '10', unitPrice: '200', discountPct: '10' }],
      },
      'corr-2',
    );
    expect(so.subtotalAmount).toBe('1800.0000');
    expect(so.taxAmount).toBe('324.0000');
    expect(so.totalAmount).toBe('2124.0000');

    // 3. Invoice from SO
    const inv = await service.createSalesInvoice(
      actor,
      { companyId: 'comp-1', salesOrderId: so.id, invoiceDate: '2026-12-09T11:00:00.000Z' },
      'corr-3',
    );
    expect(inv.totalAmount).toBe('2124.0000');

    // 4. Partial receipt (1000.0000) -> remaining 1124.0000
    const r1 = await service.createCustomerReceipt(
      actor,
      { companyId: 'comp-1', salesInvoiceId: inv.id, receiptDate: '2026-12-09T12:00:00.000Z', amount: '1000.0000', paymentMethod: 'UPI' },
      'corr-4',
    );
    expect(r1.remainingBalance).toBe('1124.0000');

    // 5. Overpayment rejected
    await expect(
      service.createCustomerReceipt(
        actor,
        { companyId: 'comp-1', salesInvoiceId: inv.id, receiptDate: '2026-12-09T12:05:00.000Z', amount: '1500.0000', paymentMethod: 'BANK_TRANSFER' },
        'corr-5',
      ),
    ).rejects.toThrow(DomainConflictException);

    // 6. Final receipt settles invoice to 0.0000
    const r2 = await service.createCustomerReceipt(
      actor,
      { companyId: 'comp-1', salesInvoiceId: inv.id, receiptDate: '2026-12-09T12:10:00.000Z', amount: '1124.0000', paymentMethod: 'BANK_TRANSFER' },
      'corr-6',
    );
    expect(r2.remainingBalance).toBe('0.0000');
  });
});
