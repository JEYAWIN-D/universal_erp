import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { createPayrollRunSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { PayrollService } from './payroll.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('HRMS & Payroll')
@ApiBearerAuth()
@Controller('api/v1/hrms')
export class HrmsController {
  constructor(private readonly payroll: PayrollService) {}

  @Get('payroll-runs')
  async listRuns(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.listPayrollRuns(req.actor), meta: { requestId } };
  }

  @Post('payroll-runs')
  async createRun(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createPayrollRunSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid payroll run input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.payroll.createPayrollRun(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Post('payroll-runs/:id/calculate')
  async calculateRun(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.payroll.calculatePayrollRun(req.actor, id, requestId),
      meta: { requestId },
    };
  }

  @Post('payroll-runs/:id/lock')
  async lockRun(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.payroll.transitionPayrollStatus(req.actor, id, 'LOCKED', requestId),
      meta: { requestId },
    };
  }

  @Get('employees/:id/restricted')
  async getRestrictedEmployee(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('reason') reason: string,
  ) {
    if (!reason || reason.trim().length < 5) {
      throw new DomainValidationException('A written reason (min 5 chars) is required to view restricted employee fields.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.payroll.getEmployeeRestrictedDetails(req.actor, id, reason),
      meta: { requestId },
    };
  }
}
