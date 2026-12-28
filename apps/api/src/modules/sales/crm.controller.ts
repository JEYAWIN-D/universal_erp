import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { CrmService } from './crm.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Sales CRM & Quotations')
@ApiBearerAuth()
@Controller('api/v1/sales')
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  @Get('leads')
  async listLeads(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.crm.listLeads(req.actor), meta: { requestId } };
  }

  @Post('leads')
  async createLead(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; company?: string; email?: string; estValue?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.crm.createLead(req.actor, body), meta: { requestId } };
  }

  @Get('quotations')
  async listQuotations(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.crm.listQuotations(req.actor), meta: { requestId } };
  }

  @Post('quotations')
  async createQuotation(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; customerId: string; documentNumber?: string; totalAmount: string; currencyCode?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.crm.createQuotationRevision(req.actor, body), meta: { requestId } };
  }

  @Get('price-lists')
  async listPriceLists(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.crm.listPriceLists(req.actor), meta: { requestId } };
  }

  @Post('price-lists')
  async createPriceList(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      code: string;
      name: string;
      currencyCode?: string;
      customerId?: string;
      effectiveFrom: string;
      items?: Array<{ itemId: string; unitPrice: string; discountPct?: string }>;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.crm.createPriceList(req.actor, body), meta: { requestId } };
  }
}
