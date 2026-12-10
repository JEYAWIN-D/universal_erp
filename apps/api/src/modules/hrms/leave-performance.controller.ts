import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { LeavePerformanceService } from './leave-performance.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('HRMS Leave & Performance')
@ApiBearerAuth()
@Controller('api/v1/hrms')
export class LeavePerformanceController {
  constructor(private readonly svc: LeavePerformanceService) {}

  @Get('leaves')
  async listLeaves(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listLeaves(req.actor), meta: { requestId } };
  }

  @Post('leaves')
  async applyLeave(
    @Req() req: AuthenticatedRequest,
    @Body() body: { employeeId: string; leaveTypeId: string; fromDate: string; toDate: string; days: string; reason: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.applyLeave(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('leaves/:id/approve')
  async approveLeave(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.approveLeave(req.actor, id, requestId), meta: { requestId } };
  }

  @Post('performance-reviews')
  async createReview(
    @Req() req: AuthenticatedRequest,
    @Body() body: { employeeId: string; periodCode: string; kpiScore: string; rating: string; comments?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createPerformanceReview(req.actor, body), meta: { requestId } };
  }
}
