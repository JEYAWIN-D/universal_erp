import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type {
  CreateCreditNoteInput,
  CreateCustomerReceiptInput,
  CreateSalesInvoiceInput,
  CreateSalesOrderInput,
} from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import { PostingService } from '../finance/posting.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';
import { TaxEngineService } from './tax-engine.service.js';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
    private readonly posting: PostingService,
    private readonly taxEngine: TaxEngineService,
  ) {}

  async createSalesOrder(
    actor: AuthenticatedActor,
    input: CreateSalesOrderInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const customer = await tx.party.findFirst({
        where: { tenantId: actor.tenantId, id: input.customerId },
      });
      if (!customer) {
        throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', detail: 'Customer was not found.' });
      }

      const orderDate = new Date(input.orderDate);
      let subtotal = new Decimal(0);
      let totalTax = new Decimal(0);

      const preparedLines = [];
      for (let i = 0; i < input.lines.length; i++) {
        const l = input.lines[i]!;
        const gross = new Decimal(l.quantity).times(new Decimal(l.unitPrice));
        const discount = gross.times(new Decimal(l.discountPct)).div(100);
        const lineSubtotal = gross.minus(discount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
        const tax = await this.taxEngine.calculateTax(tx, {
          tenantId: actor.tenantId,
          taxCodeId: l.taxCodeId,
          taxableAmount: lineSubtotal.toFixed(4),
          asOfDate: orderDate,
        });
        const lineTax = new Decimal(tax.taxAmount);
        subtotal = subtotal.plus(lineSubtotal);
        totalTax = totalTax.plus(lineTax);

        preparedLines.push({
          id: newUuidV7(),
          tenantId: actor.tenantId,
          lineNo: i + 1,
          itemId: l.itemId,
          taxCodeId: l.taxCodeId ?? null,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPct: l.discountPct,
          lineSubtotal: lineSubtotal.toFixed(4),
          lineTax: lineTax.toFixed(4),
        });
      }

      const totalAmount = subtotal.plus(totalTax);
      if (customer.creditLimit !== null) {
        const limit = new Decimal(customer.creditLimit.toString());
        if (totalAmount.gt(limit)) {
          throw new DomainConflictException(
            `Order total ${totalAmount.toFixed(4)} exceeds customer credit limit ${limit.toFixed(4)}.`,
            undefined,
            'CREDIT_LIMIT_EXCEEDED',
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

      const soNumber = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'SALES_ORDER',
        fiscalYearId: period.fiscalYearId,
      });

      const so = await tx.salesOrder.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          warehouseId: input.warehouseId,
          customerId: input.customerId,
          documentNumber: soNumber,
          status: 'APPROVED',
          orderDate,
          currencyCode: input.currencyCode,
          subtotalAmount: subtotal.toFixed(4),
          taxAmount: totalTax.toFixed(4),
          totalAmount: totalAmount.toFixed(4),
          createdBy: actor.userId,
          lines: { create: preparedLines },
        },
        include: { lines: true },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'SALES_ORDER_CREATED',
        entityType: 'SALES_ORDER',
        entityId: so.id,
        afterJson: { documentNumber: soNumber, totalAmount: totalAmount.toFixed(4) },
        correlationId,
      });

      return so;
    });
  }

  async createSalesInvoice(
    actor: AuthenticatedActor,
    input: CreateSalesInvoiceInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'sales.invoices.sales_invoice.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const so = await tx.salesOrder.findFirst({
        where: { tenantId: actor.tenantId, id: input.salesOrderId },
      });
      if (!so) {
        throw new NotFoundException({ code: 'SALES_ORDER_NOT_FOUND', detail: 'Sales Order was not found.' });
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
        documentType: 'SALES_INVOICE',
        fiscalYearId: period.fiscalYearId,
      });

      const invoice = await tx.salesInvoice.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          customerId: so.customerId,
          salesOrderId: so.id,
          documentNumber: invNumber,
          status: 'POSTED',
          invoiceDate: new Date(input.invoiceDate),
          currencyCode: so.currencyCode,
          subtotalAmount: so.subtotalAmount.toString(),
          taxAmount: so.taxAmount.toString(),
          totalAmount: so.totalAmount.toString(),
          paidAmount: '0.0000',
          createdBy: actor.userId,
        },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'SALES_ORDER',
        sourceId: so.id,
        targetType: 'SALES_INVOICE',
        targetId: invoice.id,
        linkType: 'INVOICED_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'SALES_INVOICE_POSTED',
        entityType: 'SALES_INVOICE',
        entityId: invoice.id,
        afterJson: { documentNumber: invNumber, totalAmount: invoice.totalAmount.toString() },
        correlationId,
      });

      return invoice;
    });
  }

  async createCustomerReceipt(
    actor: AuthenticatedActor,
    input: CreateCustomerReceiptInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'sales.receipts.customer_receipt.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const invoice = await tx.salesInvoice.findFirst({
        where: { tenantId: actor.tenantId, id: input.salesInvoiceId },
      });
      if (!invoice) {
        throw new NotFoundException({ code: 'SALES_INVOICE_NOT_FOUND', detail: 'Sales Invoice was not found.' });
      }

      const total = new Decimal(invoice.totalAmount.toString());
      const paid = new Decimal(invoice.paidAmount.toString());
      const receiptAmt = new Decimal(input.amount);
      const nextPaid = paid.plus(receiptAmt);

      if (nextPaid.gt(total)) {
        throw new DomainConflictException(
          `Receipt ${receiptAmt.toFixed(4)} exceeds remaining invoice balance ${total.minus(paid).toFixed(4)}.`,
          undefined,
          'OVERPAYMENT_NOT_ALLOWED',
        );
      }

      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, status: 'OPEN', fiscalYear: { companyId: input.companyId } },
        orderBy: { startsAt: 'desc' },
      });
      if (!period) {
        throw new DomainValidationException('No OPEN accounting period found.');
      }

      const rcptNumber = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'CUSTOMER_RECEIPT',
        fiscalYearId: period.fiscalYearId,
      });

      const receipt = await tx.customerReceipt.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          customerId: invoice.customerId,
          salesInvoiceId: invoice.id,
          documentNumber: rcptNumber,
          receiptDate: new Date(input.receiptDate),
          currencyCode: invoice.currencyCode,
          amount: receiptAmt.toFixed(4),
          paymentMethod: input.paymentMethod,
          createdBy: actor.userId,
        },
      });

      await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: { paidAmount: nextPaid.toFixed(4) },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'SALES_INVOICE',
        sourceId: invoice.id,
        targetType: 'CUSTOMER_RECEIPT',
        targetId: receipt.id,
        linkType: 'PAID_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'CUSTOMER_RECEIPT_POSTED',
        entityType: 'CUSTOMER_RECEIPT',
        entityId: receipt.id,
        afterJson: { documentNumber: rcptNumber, amount: receiptAmt.toFixed(4) },
        correlationId,
      });

      return { receipt, remainingBalance: total.minus(nextPaid).toFixed(4) };
    });
  }

  async createCreditNote(
    actor: AuthenticatedActor,
    input: CreateCreditNoteInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'sales.credit_notes.credit_note.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const invoice = await tx.salesInvoice.findFirst({
        where: { tenantId: actor.tenantId, id: input.salesInvoiceId },
      });
      if (!invoice) {
        throw new NotFoundException({ code: 'SALES_INVOICE_NOT_FOUND', detail: 'Sales Invoice was not found.' });
      }

      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, status: 'OPEN', fiscalYear: { companyId: input.companyId } },
        orderBy: { startsAt: 'desc' },
      });
      if (!period) {
        throw new DomainValidationException('No OPEN accounting period found.');
      }

      const cnNumber = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'CREDIT_NOTE',
        fiscalYearId: period.fiscalYearId,
      });

      const cn = await tx.creditNote.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          customerId: invoice.customerId,
          salesInvoiceId: invoice.id,
          documentNumber: cnNumber,
          reason: input.reason,
          currencyCode: invoice.currencyCode,
          totalAmount: input.amount,
          createdBy: actor.userId,
        },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'SALES_INVOICE',
        sourceId: invoice.id,
        targetType: 'CREDIT_NOTE',
        targetId: cn.id,
        linkType: 'CREDITED_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'CREDIT_NOTE_POSTED',
        entityType: 'CREDIT_NOTE',
        entityId: cn.id,
        afterJson: { documentNumber: cnNumber, amount: input.amount },
        reason: input.reason,
        correlationId,
      });

      return cn;
    });
  }

  async listSalesOrders(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.salesOrder.findMany({
        where: { tenantId: actor.tenantId },
        include: { lines: true },
        orderBy: { orderDate: 'desc' },
        take: 100,
      }),
    );
  }

  async listSalesInvoices(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'sales.invoices.sales_invoice.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.salesInvoice.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { invoiceDate: 'desc' },
        take: 100,
      }),
    );
  }

  async listSalesReturns(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'sales.invoices.sales_invoice.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.salesReturn.findMany({ where: { tenantId: actor.tenantId }, orderBy: { returnDate: 'desc' }, take: 100 }),
    );
  }

  async createSalesReturn(
    actor: AuthenticatedActor,
    input: { companyId: string; salesInvoiceId: string; customerId: string; warehouseId: string; totalAmount: string; reason: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'sales.credit_notes.credit_note.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      const docNo = fy
        ? await this.numberSeries.allocateNext(tx, {
            tenantId: actor.tenantId,
            companyId: input.companyId,
            documentType: 'SALES_RETURN',
            fiscalYearId: fy.id,
          })
        : `SRET-${Date.now()}`;

      const ret = await tx.salesReturn.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          salesInvoiceId: input.salesInvoiceId,
          customerId: input.customerId,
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
        sourceType: 'SALES_INVOICE',
        sourceId: input.salesInvoiceId,
        targetType: 'SALES_RETURN',
        targetId: ret.id,
        linkType: 'RETURNED_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'SALES_RETURN_POSTED',
        entityType: 'SALES_RETURN',
        entityId: ret.id,
        afterJson: { documentNumber: docNo, totalAmount: input.totalAmount },
        reason: input.reason,
        correlationId,
      });

      return ret;
    });
  }

  async listCustomerDebitNotes(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'sales.invoices.sales_invoice.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.debitNote.findMany({
        where: { tenantId: actor.tenantId, noteType: 'CUSTOMER_DEBIT' },
        orderBy: { noteDate: 'desc' },
        take: 100,
      }),
    );
  }

  async createCustomerDebitNote(
    actor: AuthenticatedActor,
    input: { companyId: string; partyId: string; sourceDocId?: string; amount: string; reason: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'sales.credit_notes.credit_note.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      const docNo = fy
        ? await this.numberSeries.allocateNext(tx, {
            tenantId: actor.tenantId,
            companyId: input.companyId,
            documentType: 'CUSTOMER_DEBIT_NOTE',
            fiscalYearId: fy.id,
          })
        : `CDN-${Date.now()}`;

      const dn = await tx.debitNote.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          partyId: input.partyId,
          noteType: 'CUSTOMER_DEBIT',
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
        action: 'CUSTOMER_DEBIT_NOTE_POSTED',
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
