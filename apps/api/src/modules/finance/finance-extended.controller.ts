import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { FinanceExtendedService } from './finance-extended.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Finance Bank Rec, Fixed Assets & Budgets')
@ApiBearerAuth()
@Controller('api/v1/finance')
export class FinanceExtendedController {
  constructor(private readonly ext: FinanceExtendedService) {}

  @Post('bank-reconciliation/:statementLineId/match')
  async reconcileBankLine(
    @Req() req: AuthenticatedRequest,
    @Param('statementLineId') statementLineId: string,
    @Body() body: { journalEntryId: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.ext.reconcileBankLine(req.actor, statementLineId, body.journalEntryId, requestId),
      meta: { requestId },
    };
  }

  @Get('fixed-assets')
  async listAssets(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ext.listFixedAssets(req.actor), meta: { requestId } };
  }

  @Post('fixed-assets')
  async createAsset(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; assetCode: string; name: string; acquisitionCost: string; salvageValue: string; usefulLifeMonths: number },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ext.createFixedAsset(req.actor, body), meta: { requestId } };
  }

  @Post('fixed-assets/:id/depreciate')
  async depreciate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ext.runMonthlyDepreciation(req.actor, id), meta: { requestId } };
  }

  @Get('budgets/variance')
  async budgetVariance(
    @Req() req: AuthenticatedRequest,
    @Query('companyId') companyId: string,
    @Query('fiscalYearId') fiscalYearId: string,
    @Query('accountId') accountId: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.ext.checkBudgetVariance(req.actor, companyId, fiscalYearId, accountId),
      meta: { requestId },
    };
  }

  @Get('reports/ageing')
  async getAgeing(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ext.getApArAgeing(req.actor), meta: { requestId } };
  }

  @Post('cogs/dispatch')
  async postDispatchCogs(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; dispatchId: string; cogsAmount: string; currencyCode?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ext.postDispatchCogs(req.actor, body, requestId), meta: { requestId } };
  }
}
