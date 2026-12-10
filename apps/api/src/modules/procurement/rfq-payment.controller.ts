import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { RfqPaymentService } from './rfq-payment.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Procurement Requisitions, RFQs & Payments')
@ApiBearerAuth()
@Controller('api/v1/procurement')
export class RfqPaymentController {
  constructor(private readonly svc: RfqPaymentService) {}

  @Get('requisitions')
  async listRequisitions(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listRequisitions(req.actor), meta: { requestId } };
  }

  @Post('requisitions')
  async createRequisition(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; itemId: string; quantity: string; neededBy: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createRequisition(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('rfqs')
  async listRfqs(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listRfqs(req.actor), meta: { requestId } };
  }

  @Post('rfqs')
  async createRfq(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; requisitionId?: string; itemId: string; quantity: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createRfq(req.actor, body), meta: { requestId } };
  }

  @Post('rfqs/:rfqId/quotations')
  async addQuote(
    @Req() req: AuthenticatedRequest,
    @Param('rfqId') rfqId: string,
    @Body() body: { vendorId: string; quotedPrice: string; currencyCode?: string; negotiationNote?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.addVendorQuotationRevision(req.actor, rfqId, body), meta: { requestId } };
  }

  @Get('rfqs/:rfqId/compare')
  async compare(@Req() req: AuthenticatedRequest, @Param('rfqId') rfqId: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.compareRfqQuotations(req.actor, rfqId), meta: { requestId } };
  }

  @Post('vendor-payments')
  async createPayment(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; vendorInvoiceId: string; amount: string; paymentDate: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createVendorPayment(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('returns')
  async listReturns(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listPurchaseReturns(req.actor), meta: { requestId } };
  }

  @Post('returns')
  async createReturn(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; purchaseOrderId: string; vendorId: string; warehouseId: string; totalAmount: string; reason: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createPurchaseReturn(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('debit-notes')
  async listDebitNotes(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listVendorDebitNotes(req.actor), meta: { requestId } };
  }

  @Post('debit-notes')
  async createDebitNote(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; partyId: string; sourceDocId?: string; amount: string; reason: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createVendorDebitNote(req.actor, body, requestId), meta: { requestId } };
  }
}
