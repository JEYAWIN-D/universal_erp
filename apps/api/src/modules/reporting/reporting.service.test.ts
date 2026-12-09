import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { ReportingService } from './reporting.service.js';
import { NotificationService } from '../notifications/notification.service.js';
import { EInvoiceWebhookService } from '../integrations/einvoice-webhook.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

describe('Phase 8 (Curated Report Builder, Notifications PII Scrub, E-Invoice & HMAC)', () => {
  const actor: any = {
    userId: 'u1',
    tenantId: 'tenant-a',
    email: 'u1@a.com',
    permissions: [
      'reporting.datasets.purchase_orders.read',
      'integrations.einvoice.generate',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('blocks unpublished raw tables/columns and enforces row limits in Report Builder', async () => {
    const mockTx: any = {
      $executeRaw: async () => 1,
      purchaseOrder: {
        findMany: async ({ take }: any) => [{ id: 'po-1', status: 'POSTED', take }],
      },
    };
    const reporting = new ReportingService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
    );

    await expect(
      reporting.runCuratedReport(actor, { dataset: 'users_raw_table', columns: ['passwordHash'] }),
    ).rejects.toThrow(DomainValidationException);

    await expect(
      reporting.runCuratedReport(actor, { dataset: 'purchase_orders_summary', columns: ['passwordHash'] }),
    ).rejects.toThrow(DomainValidationException);

    const rows: any = await reporting.runCuratedReport(actor, {
      dataset: 'purchase_orders_summary',
      columns: ['id', 'status'],
      limit: 5000, // should be capped at 1000
    });
    expect(rows[0].take).toBe(1000);
  });

  it('scrubs restricted fields from notifications and signs webhooks with HMAC-SHA256', async () => {
    const notify = new NotificationService();
    const res = await notify.send({
      tenantId: 'tenant-a',
      recipientUserId: 'u1',
      channel: 'EMAIL',
      subject: 'Payroll Approved',
      body: 'Your payroll run is approved.',
      metadata: { period: '2026-12', salary: '50000', bankAccount: '123456' },
    });
    expect(res.metadata['period']).toBe('2026-12');
    expect(res.metadata['salary']).toBe('[REDACTED]');
    expect(res.metadata['bankAccount']).toBe('[REDACTED]');

    const einvoice = new EInvoiceWebhookService({} as any, new PolicyService(), {} as any);
    const sig = einvoice.signWebhookPayload('wh-secret', '{"event":"po.posted"}');
    expect(sig).toMatch(/^sha256=[0-9a-f]{64}$/);
  });
});
