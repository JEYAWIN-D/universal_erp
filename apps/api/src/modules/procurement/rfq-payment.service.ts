import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';

@Injectable()
export class RfqPaymentService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
  ) {}

  async createRequisition(
    actor: AuthenticatedActor,
    input: { companyId: string; itemId: string; quantity: string; neededBy: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) throw new NotFoundException({ code: 'FISCAL_YEAR_NOT_FOUND', detail: 'Fiscal year not found.' });

      const docNo = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'PURCHASE_REQUISITION',
        fiscalYearId: fy.id,
      });

      const req = await tx.purchaseRequisition.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          documentNumber: docNo,
          status: 'SUBMITTED',
          requestedBy: actor.userId,
          itemId: input.itemId,
          quantity: input.quantity,
          neededBy: new Date(input.neededBy),
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'REQUISITION_CREATED',
        entityType: 'PURCHASE_REQUISITION',
        entityId: req.id,
        afterJson: { documentNumber: docNo, quantity: input.quantity },
        correlationId,
      });

      return req;
    });
  }

  async createRfq(
    actor: AuthenticatedActor,
    input: { companyId: string; requisitionId?: string; itemId: string; quantity: string },
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) throw new NotFoundException({ code: 'FISCAL_YEAR_NOT_FOUND', detail: 'Fiscal year not found.' });

      const docNo = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'RFQ',
        fiscalYearId: fy.id,
      });

      return tx.requestForQuotation.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          requisitionId: input.requisitionId ?? null,
          documentNumber: docNo,
          itemId: input.itemId,
          quantity: input.quantity,
        },
      });
    });
  }

  /**
   * Immutable Vendor Quotation revision & negotiation log (Part 7).
   */
  async addVendorQuotationRevision(
    actor: AuthenticatedActor,
    rfqId: string,
    input: { vendorId: string; quotedPrice: string; currencyCode?: string; negotiationNote?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const latest = await tx.vendorQuotation.findFirst({
        where: { tenantId: actor.tenantId, rfqId, vendorId: input.vendorId },
        orderBy: { revisionNo: 'desc' },
      });
      return tx.vendorQuotation.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          rfqId,
          vendorId: input.vendorId,
          revisionNo: (latest?.revisionNo ?? 0) + 1,
          quotedPrice: input.quotedPrice,
          currencyCode: input.currencyCode ?? 'INR',
          negotiationNote: input.negotiationNote ?? null,
        },
      });
    });
  }

  async compareRfqQuotations(actor: AuthenticatedActor, rfqId: string) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.vendorQuotation.findMany({
        where: { tenantId: actor.tenantId, rfqId },
        orderBy: [{ quotedPrice: 'asc' }, { revisionNo: 'desc' }],
      }),
    );
  }

  async createVendorPayment(
    actor: AuthenticatedActor,
    input: { companyId: string; vendorInvoiceId: string; amount: string; paymentDate: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.invoices.vendor_invoice.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const inv = await tx.vendorInvoice.findFirst({
        where: { tenantId: actor.tenantId, id: input.vendorInvoiceId },
      });
      if (!inv) throw new NotFoundException({ code: 'VENDOR_INVOICE_NOT_FOUND', detail: 'Vendor invoice not found.' });

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) throw new NotFoundException({ code: 'FISCAL_YEAR_NOT_FOUND', detail: 'Fiscal year not found.' });

      const docNo = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'VENDOR_PAYMENT',
        fiscalYearId: fy.id,
      });

      const payment = await tx.vendorPayment.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          vendorId: inv.vendorId,
          vendorInvoiceId: inv.id,
          documentNumber: docNo,
          paymentDate: new Date(input.paymentDate),
          currencyCode: inv.currencyCode,
          amount: input.amount,
          createdBy: actor.userId,
        },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'VENDOR_INVOICE',
        sourceId: inv.id,
        targetType: 'VENDOR_PAYMENT',
        targetId: payment.id,
        linkType: 'PAID_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'VENDOR_PAYMENT_POSTED',
        entityType: 'VENDOR_PAYMENT',
        entityId: payment.id,
        afterJson: { documentNumber: docNo, amount: input.amount },
        correlationId,
      });

      return payment;
    });
  }

  async listRequisitions(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.purchaseRequisition.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async listRfqs(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.requestForQuotation.findMany({
        where: { tenantId: actor.tenantId },
        include: { quotations: { orderBy: { revisionNo: 'desc' } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async listPurchaseReturns(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.purchaseReturn.findMany({ where: { tenantId: actor.tenantId }, orderBy: { returnDate: 'desc' }, take: 100 }),
    );
  }

  async createPurchaseReturn(
    actor: AuthenticatedActor,
    input: { companyId: string; purchaseOrderId: string; vendorId: string; warehouseId: string; totalAmount: string; reason: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      const docNo = fy
        ? await this.numberSeries.allocateNext(tx, {
            tenantId: actor.tenantId,
            companyId: input.companyId,
            documentType: 'PURCHASE_RETURN',
            fiscalYearId: fy.id,
          })
        : `PRET-${Date.now()}`;

      const ret = await tx.purchaseReturn.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          purchaseOrderId: input.purchaseOrderId,
          vendorId: input.vendorId,
          warehouseId: input.warehouseId,
          documentNumber: docNo,
          returnDate: new Date(),
          totalAmount: input.totalAmount,
          reason: input.reason,
          status: 'POSTED',
          createdBy: actor.userId,
        },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'PURCHASE_ORDER',
        sourceId: input.purchaseOrderId,
        targetType: 'PURCHASE_RETURN',
        targetId: ret.id,
        linkType: 'RETURNED_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PURCHASE_RETURN_POSTED',
        entityType: 'PURCHASE_RETURN',
        entityId: ret.id,
        afterJson: { documentNumber: docNo, totalAmount: input.totalAmount },
        reason: input.reason,
        correlationId,
      });

      return ret;
    });
  }

  async listVendorDebitNotes(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.debitNote.findMany({
        where: { tenantId: actor.tenantId, noteType: 'VENDOR_DEBIT' },
        orderBy: { noteDate: 'desc' },
        take: 100,
      }),
    );
  }

  async createVendorDebitNote(
    actor: AuthenticatedActor,
    input: { companyId: string; partyId: string; sourceDocId?: string; amount: string; reason: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      const docNo = fy
        ? await this.numberSeries.allocateNext(tx, {
            tenantId: actor.tenantId,
            companyId: input.companyId,
            documentType: 'VENDOR_DEBIT_NOTE',
            fiscalYearId: fy.id,
          })
        : `VDN-${Date.now()}`;

      const dn = await tx.debitNote.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          partyId: input.partyId,
          noteType: 'VENDOR_DEBIT',
          sourceDocId: input.sourceDocId ?? null,
          documentNumber: docNo,
          noteDate: new Date(),
          amount: input.amount,
          reason: input.reason,
          status: 'POSTED',
          createdBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'VENDOR_DEBIT_NOTE_POSTED',
        entityType: 'DEBIT_NOTE',
        entityId: dn.id,
        afterJson: { documentNumber: docNo, amount: input.amount },
        reason: input.reason,
        correlationId,
      });

      return dn;
    });
  }
}
