import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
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

  @Get('parties')
  async listParties(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listParties(req.actor), meta: { requestId } };
  }

  @Post('parties')
  async createParty(
    @Req() req: AuthenticatedRequest,
    @Body() body: { code: string; name: string; partyType: 'CUSTOMER' | 'VENDOR' | 'BOTH'; currency?: string; creditLimit?: string },
  ) {
    if (!body?.code || !body?.name || !['CUSTOMER', 'VENDOR', 'BOTH'].includes(body?.partyType)) {
      throw new DomainValidationException('code, name, and partyType (CUSTOMER | VENDOR | BOTH) are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createParty(req.actor, body), meta: { requestId } };
  }

  @Get('items/:id')
  async getItem(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.getItemById(req.actor, id), meta: { requestId } };
  }

  @Post('items')
  async createItem(
    @Req() req: AuthenticatedRequest,
    @Body() body: { sku: string; name: string; uomCode?: string; isStockItem?: boolean; [key: string]: unknown },
  ) {
    if (!body?.sku || !body?.name) throw new DomainValidationException('sku and name are required.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createItem(req.actor, body), meta: { requestId } };
  }

  @Patch('items/:id')
  async updateItem(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.updateItem(req.actor, id, body), meta: { requestId } };
  }

  @Get('departments')
  async listDepartments(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listDepartments(req.actor), meta: { requestId } };
  }

  @Post('departments')
  async createDepartment(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; code: string; name: string },
  ) {
    if (!body?.companyId || !body?.code || !body?.name) {
      throw new DomainValidationException('companyId, code, and name are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createDepartment(req.actor, body), meta: { requestId } };
  }

  @Get('designations')
  async listDesignations(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listDesignations(req.actor), meta: { requestId } };
  }

  @Post('designations')
  async createDesignation(@Req() req: AuthenticatedRequest, @Body() body: { code: string; name: string }) {
    if (!body?.code || !body?.name) throw new DomainValidationException('code and name are required.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createDesignation(req.actor, body), meta: { requestId } };
  }

  @Get('cost-centres')
  async listCostCentres(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listCostCentres(req.actor), meta: { requestId } };
  }

  @Post('cost-centres')
  async createCostCentre(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; code: string; name: string },
  ) {
    if (!body?.companyId || !body?.code || !body?.name) {
      throw new DomainValidationException('companyId, code, and name are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createCostCentre(req.actor, body), meta: { requestId } };
  }

  @Get('factories')
  async listFactories(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.listFactories(req.actor), meta: { requestId } };
  }

  @Post('factories')
  async createFactory(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; code: string; name: string; locationCode: string; gstin?: string; address?: string },
  ) {
    if (!body?.companyId || !body?.code || !body?.name || !body?.locationCode) {
      throw new DomainValidationException('companyId, code, name, and locationCode are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.org.createFactory(req.actor, body), meta: { requestId } };
  }
}
