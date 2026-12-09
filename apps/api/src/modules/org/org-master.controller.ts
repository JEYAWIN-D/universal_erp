import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { createExchangeRateSchema, createUomConversionSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { OrgMasterService } from './org-master.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Organization Master Data')
@ApiBearerAuth()
@Controller('api/v1/org')
export class OrgMasterController {
  constructor(private readonly org: OrgMasterService) {}

  @Get('companies')
  async listCompanies(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listCompanies(req.actor), meta: { requestId } };
  }

  @Get('exchange-rates')
  async listExchangeRates(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listExchangeRates(req.actor), meta: { requestId } };
  }

  @Post('exchange-rates')
  async createExchangeRate(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createExchangeRateSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid exchange rate input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createExchangeRate(req.actor, parsed.data), meta: { requestId } };
  }

  @Post('uom-conversions')
  async createUomConversion(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createUomConversionSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid UoM conversion input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createUomConversion(req.actor, parsed.data), meta: { requestId } };
  }

  @Get('items')
  async listItems(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listItems(req.actor), meta: { requestId } };
  }

  @Get('items/:id')
  async getItem(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.getItemById(req.actor, id), meta: { requestId } };
  }
}
