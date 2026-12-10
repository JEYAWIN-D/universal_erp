import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import {
  createCreditNoteSchema,
  createCustomerReceiptSchema,
  createSalesInvoiceSchema,
  createSalesOrderSchema,
} from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { SalesService } from './sales.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Sales & Billing')
@ApiBearerAuth()
@Controller('api/v1/sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get('orders')
  async listOrders(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.sales.listSalesOrders(req.actor),
      meta: { requestId },
    };
  }

  @Post('orders')
  async createOrder(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createSalesOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid Sales Order input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.sales.createSalesOrder(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Get('invoices')
  async listInvoices(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.sales.listSalesInvoices(req.actor),
      meta: { requestId },
    };
  }

  @Post('invoices')
  async createInvoice(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createSalesInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid Sales Invoice input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.sales.createSalesInvoice(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Post('receipts')
  async createReceipt(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createCustomerReceiptSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid Customer Receipt input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.sales.createCustomerReceipt(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Post('credit-notes')
  async createCreditNote(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createCreditNoteSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid Credit Note input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.sales.createCreditNote(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Get('returns')
  async listReturns(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.sales.listSalesReturns(req.actor), meta: { requestId } };
  }

  @Post('returns')
  async createReturn(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; salesInvoiceId: string; customerId: string; warehouseId: string; totalAmount: string; reason: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.sales.createSalesReturn(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('debit-notes')
  async listDebitNotes(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.sales.listCustomerDebitNotes(req.actor), meta: { requestId } };
  }

  @Post('debit-notes')
  async createDebitNote(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; partyId: string; sourceDocId?: string; amount: string; reason: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.sales.createCustomerDebitNote(req.actor, body, requestId), meta: { requestId } };
  }
}
