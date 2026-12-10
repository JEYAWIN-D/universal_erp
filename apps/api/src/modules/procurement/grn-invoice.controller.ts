import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { createGrnSchema, createVendorInvoiceSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { GrnInvoiceService } from './grn-invoice.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Procurement GRN & Vendor Invoices')
@ApiBearerAuth()
@Controller('api/v1/procurement')
export class GrnInvoiceController {
  constructor(private readonly grnInvoice: GrnInvoiceService) {}

  @Get('goods-receipts')
  async listGrns(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.grnInvoice.listGoodsReceipts(req.actor),
      meta: { requestId },
    };
  }

  @Post('goods-receipts')
  async createGrn(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createGrnSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid GRN input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.grnInvoice.createGrn(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Get('vendor-invoices')
  async listVendorInvoices(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.grnInvoice.listVendorInvoices(req.actor),
      meta: { requestId },
    };
  }

  @Post('vendor-invoices')
  async createVendorInvoice(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createVendorInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid Vendor Invoice input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.grnInvoice.createVendorInvoice(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }
}
