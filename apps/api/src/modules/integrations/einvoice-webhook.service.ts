import { Injectable, NotFoundException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';

/**
 * E-Invoicing / E-Way Bill Provider Adapter + HMAC Outbound Webhooks (Part 5 & Part 7).
 */
@Injectable()
export class EInvoiceWebhookService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async generateEInvoiceSandbox(
    actor: AuthenticatedActor,
    salesInvoiceId: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'integrations.einvoice.generate' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const invoice = await tx.salesInvoice.findFirst({
        where: { tenantId: actor.tenantId, id: salesInvoiceId },
      });
      if (!invoice) {
        throw new NotFoundException({ code: 'SALES_INVOICE_NOT_FOUND', detail: 'Sales Invoice was not found.' });
      }

      const requestPayload = {
        mode: 'SANDBOX',
        docNo: invoice.documentNumber,
        docDate: invoice.invoiceDate.toISOString(),
        totalAmount: invoice.totalAmount.toString(),
        currency: invoice.currencyCode,
      };

      const irn = createHmac('sha256', 'sandbox-einvoice-key')
        .update(`${actor.tenantId}:${invoice.id}`)
        .digest('hex')
        .slice(0, 32)
        .toUpperCase();

      const responsePayload = {
        status: 'IRN_GENERATED_SANDBOX',
        irn,
        ackNo: `ACK-${irn.slice(0, 10)}`,
        generatedAt: new Date().toISOString(),
      };

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'EINVOICE_SANDBOX_GENERATED',
        entityType: 'SALES_INVOICE',
        entityId: invoice.id,
        afterJson: { requestPayload, responsePayload },
        correlationId,
      });

      return responsePayload;
    });
  }

  signWebhookPayload(secret: string, payloadJson: string): string {
    return `sha256=${createHmac('sha256', secret).update(payloadJson).digest('hex')}`;
  }
}
