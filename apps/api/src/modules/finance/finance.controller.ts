import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import {
  createAccountSchema,
  createManualJournalSchema,
  workflowActionReasonSchema,
} from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { FinanceService } from './finance.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Finance Core')
@ApiBearerAuth()
@Controller('api/v1/finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('accounts')
  async listAccounts(@Req() req: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.finance.listAccounts(req.actor, companyId), meta: { requestId } };
  }

  @Post('accounts')
  async createAccount(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createAccountSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid account input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.finance.createAccount(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Get('periods')
  async listPeriods(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.finance.listPeriods(req.actor), meta: { requestId } };
  }

  @Post('periods/:id/lock')
  async lockPeriod(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.finance.setPeriodStatus(req.actor, id, 'LOCKED', requestId),
      meta: { requestId },
    };
  }

  @Post('periods/:id/close')
  async closePeriod(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.finance.setPeriodStatus(req.actor, id, 'CLOSED', requestId),
      meta: { requestId },
    };
  }

  @Get('journal-entries')
  async listJournals(@Req() req: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.finance.listJournals(req.actor, companyId), meta: { requestId } };
  }

  @Post('journal-entries')
  async postManualJournal(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createManualJournalSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid manual journal entry payload.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.finance.postManualJournal(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Post('journal-entries/:id/reverse')
  async reverseJournal(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = workflowActionReasonSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Journal reversal requires a written reason.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.finance.reverseJournal(req.actor, id, parsed.data.reason, requestId),
      meta: { requestId },
    };
  }

  @Get('reports/trial-balance')
  async getTrialBalance(
    @Req() req: AuthenticatedRequest,
    @Query('companyId') companyId: string,
  ) {
    if (!companyId) {
      throw new DomainValidationException('companyId query parameter is required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.finance.getTrialBalance(req.actor, companyId),
      meta: { requestId },
    };
  }

  @Get('reports/statements')
  async getStatements(
    @Req() req: AuthenticatedRequest,
    @Query('companyId') companyId: string,
  ) {
    if (!companyId) {
      throw new DomainValidationException('companyId query parameter is required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.finance.getFinancialStatements(req.actor, companyId),
      meta: { requestId },
    };
  }
}
