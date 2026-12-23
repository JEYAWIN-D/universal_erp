import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { CreateGrnInput, CreateVendorInvoiceInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import { PostingService } from '../finance/posting.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';

@Injectable()
export class GrnInvoiceService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
    private readonly posting: PostingService,
    private readonly inventory: InventoryService,
  ) {}

  async createGrn(
    actor: AuthenticatedActor,
    input: CreateGrnInput & { weighmentTicketId?: string; qcRequired?: boolean },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.grn.goods_receipt.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { tenantId: actor.tenantId, id: input.purchaseOrderId },
        include: { lines: true },
      });
      if (!po) {
        throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', detail: 'Purchase Order was not found.' });
      }
      if (!['APPROVED', 'POSTED'].includes(po.status)) {
        throw new DomainConflictException(
          `Cannot receive goods for PO in status ${po.status}.`,
          po.version,
          'INVALID_PO_STATE',
        );
      }

      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, status: 'OPEN', fiscalYear: { companyId: input.companyId } },
        orderBy: { startsAt: 'desc' },
      });
      if (!period) {
        throw new DomainValidationException('No OPEN accounting period found for GRN posting.');
      }

      const grnNumber = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'GOODS_RECEIPT',
        fiscalYearId: period.fiscalYearId,
      });

      const grnId = newUuidV7();
      let totalReceivedValue = new Decimal(0);
      const grnLines: Array<{
        id: string;
        tenantId: string;
        purchaseOrderLineId: string;
        itemId: string;
        batchNo: string;
        receivedQty: string;
        unitCost: string;
      }> = [];

      for (const line of input.lines) {
        const poLine = po.lines.find((l) => l.id === line.purchaseOrderLineId);
        if (!poLine) {
          throw new DomainValidationException(`PO line ${line.purchaseOrderLineId} not found on Purchase Order.`);
        }
        const unitCost = new Decimal(poLine.unitPrice.toString());
        const qty = new Decimal(line.receivedQty);
        totalReceivedValue = totalReceivedValue.plus(qty.times(unitCost).toDecimalPlaces(4, Decimal.ROUND_HALF_UP));

        const targetStatus = input.qcRequired === false ? 'AVAILABLE' : 'QC_PENDING';

        await this.inventory.recordMovement(tx, {
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: line.itemId,
          batchNo: line.batchNo,
          stockStatus: targetStatus,
          qtyDelta: qty.toFixed(6),
          unitCost: unitCost.toFixed(4),
          sourceDocType: 'GOODS_RECEIPT',
          sourceDocId: grnId,
          actorId: actor.userId,
        });

        grnLines.push({
          id: newUuidV7(),
          tenantId: actor.tenantId,
          purchaseOrderLineId: line.purchaseOrderLineId,
          itemId: line.itemId,
          batchNo: line.batchNo,
          receivedQty: qty.toFixed(6),
          unitCost: unitCost.toFixed(4),
        });
      }

      const grn = await tx.goodsReceipt.create({
        data: {
          id: grnId,
          tenantId: actor.tenantId,
          companyId: input.companyId,
          warehouseId: input.warehouseId,
          purchaseOrderId: po.id,
          weighmentTicketId: input.weighmentTicketId ?? null,
          qcRequired: input.qcRequired !== false,
          documentNumber: grnNumber,
          status: 'POSTED',
          receiptDate: new Date(input.receiptDate),
          createdBy: actor.userId,
          lines: { create: grnLines },
        },
        include: { lines: true },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'PURCHASE_ORDER',
        sourceId: po.id,
        targetType: 'GOODS_RECEIPT',
        targetId: grn.id,
        linkType: 'RECEIVED_BY',
      });

      const invAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId, code: '1200' },
      });
      const grniAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId, code: '2100' },
      });
      if (invAcc && grniAcc) {
        await this.posting.postJournal(tx, {
          tenantId: actor.tenantId,
          companyId: input.companyId,
          fiscalYearId: period.fiscalYearId,
          periodId: period.id,
          sourceDocType: 'GOODS_RECEIPT',
          sourceDocId: grn.id,
          postingDate: new Date(input.receiptDate),
          description: `GRN ${grnNumber} against ${po.documentNumber ?? po.draftNumber}`,
          actorId: actor.userId,
          lines: [
            { accountId: invAcc.id, currencyCode: po.currencyCode, debit: totalReceivedValue.toFixed(4), credit: '0' },
            { accountId: grniAcc.id, currencyCode: po.currencyCode, debit: '0', credit: totalReceivedValue.toFixed(4) },
          ],
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'GRN_POSTED',
        entityType: 'GOODS_RECEIPT',
        entityId: grn.id,
        afterJson: { documentNumber: grnNumber, totalValue: totalReceivedValue.toFixed(4) },
        correlationId,
      });

      return grn;
    });
  }

  /**
   * Three-way match (PO <-> GRN <-> VendorInvoice) with configurable tolerance (Part 7).
   */
  async createVendorInvoice(
    actor: AuthenticatedActor,
    input: CreateVendorInvoiceInput & { allowVarianceOverride?: boolean },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'procurement.invoices.vendor_invoice.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { tenantId: actor.tenantId, id: input.purchaseOrderId },
      });
      const grn = await tx.goodsReceipt.findFirst({
        where: { tenantId: actor.tenantId, id: input.goodsReceiptId, purchaseOrderId: input.purchaseOrderId },
        include: { lines: true },
      });
      if (!po || !grn) {
        throw new NotFoundException({ code: 'PO_OR_GRN_NOT_FOUND', detail: 'Matching PO or GRN was not found.' });
      }

      const grnValue = grn.lines.reduce(
        (acc, l) => acc.plus(new Decimal(l.receivedQty.toString()).times(new Decimal(l.unitCost.toString()))),
        new Decimal(0),
      ).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

      const billed = new Decimal(input.billedAmount);
      const tolerancePct = new Decimal(input.tolerancePercent).div(100);
      const maxAllowedDiff = grnValue.times(tolerancePct).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      const signedVariance = billed.minus(grnValue).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      const actualDiff = signedVariance.abs();
      let matchStatus = 'MATCHED';

      if (actualDiff.gt(maxAllowedDiff)) {
        if (input.allowVarianceOverride) {
          this.policy.assertCan({
            actor,
            permission: 'procurement.orders.purchase_order.approve',
          });
          matchStatus = 'VARIANCE_OVERRIDE';
        } else {
          throw new DomainConflictException(
            `Three-way match failed: billed ${billed.toFixed(4)} vs GRN value ${grnValue.toFixed(4)} exceeds ${input.tolerancePercent}% tolerance.`,
            undefined,
            'THREE_WAY_MATCH_FAILED',
          );
        }
      }

      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, status: 'OPEN', fiscalYear: { companyId: input.companyId } },
        orderBy: { startsAt: 'desc' },
      });
      if (!period) {
        throw new DomainValidationException('No OPEN accounting period found.');
      }

      const invNumber = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'VENDOR_INVOICE',
        fiscalYearId: period.fiscalYearId,
      });

      const invoice = await tx.vendorInvoice.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          vendorId: input.vendorId,
          purchaseOrderId: po.id,
          goodsReceiptId: grn.id,
          documentNumber: invNumber,
          status: 'POSTED',
          invoiceDate: new Date(input.invoiceDate),
          currencyCode: input.currencyCode,
          totalAmount: billed.toFixed(4),
          matchStatus,
          varianceAmount: signedVariance.toFixed(4),
          createdBy: actor.userId,
        },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'GOODS_RECEIPT',
        sourceId: grn.id,
        targetType: 'VENDOR_INVOICE',
        targetId: invoice.id,
        linkType: 'INVOICED_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'VENDOR_INVOICE_POSTED',
        entityType: 'VENDOR_INVOICE',
        entityId: invoice.id,
        afterJson: { documentNumber: invNumber, billedAmount: billed.toFixed(4), grnValue: grnValue.toFixed(4) },
        correlationId,
      });

      return invoice;
    });
  }

  async listGoodsReceipts(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.goodsReceipt.findMany({
        where: { tenantId: actor.tenantId },
        include: { lines: true },
        orderBy: { receiptDate: 'desc' },
        take: 100,
      }),
    );
  }

  async listVendorInvoices(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.vendorInvoice.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { invoiceDate: 'desc' },
        take: 100,
      }),
    );
  }
}
