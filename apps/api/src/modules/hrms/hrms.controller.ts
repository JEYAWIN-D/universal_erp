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

  @Get('payroll-runs/:id/payslips')
  async listPayslips(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.listRunPayslips(req.actor, id), meta: { requestId } };
  }

  @Get('employees')
  async listEmployees(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.listEmployees(req.actor), meta: { requestId } };
  }

  @Post('employees')
  async createEmployee(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; categoryId: string; empCode: string; fullName: string; currencyCode?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.createEmployee(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('attendance')
  async listAttendance(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.listAttendance(req.actor), meta: { requestId } };
  }

  @Post('attendance')
  async recordAttendance(
    @Req() req: AuthenticatedRequest,
    @Body() body: { employeeId: string; workDate: string; status: string; hoursWorked?: string; overtimeHours?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.recordAttendance(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('pay-schemes')
  async listPaySchemes(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.listPaySchemes(req.actor), meta: { requestId } };
  }

  @Post('pay-schemes')
  async createPayScheme(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      categoryId: string;
      code: string;
      name: string;
      payBasis: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'HOURLY' | 'PIECE_RATE' | 'CONTRACT';
      baseRate: string;
      earningsFormula: string;
      overtimeFormula?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.payroll.createPayScheme(req.actor, body), meta: { requestId } };
  }

  @Post('formula-preview')
  async previewFormula(
    @Req() req: AuthenticatedRequest,
    @Body() body: { formula: string; vars: Record<string, string> },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.payroll.previewFormula(req.actor, body.formula, body.vars), meta: { requestId } };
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
