import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { EhsWorkplaceService } from './ehs-workplace.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('EHS, Utilities, Training, Helpdesk & ESS')
@ApiBearerAuth()
@Controller('api/v1')
export class EhsWorkplaceController {
  constructor(private readonly svc: EhsWorkplaceService) {}

  @Get('ehs/incidents')
  async listIncidents(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listSafetyIncidents(req.actor), meta: { requestId } };
  }

  @Post('ehs/incidents')
  async createIncident(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      factoryId?: string;
      incidentType: 'INCIDENT' | 'NEAR_MISS' | 'WORK_PERMIT' | 'DRILL';
      severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      title: string;
      description?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createSafetyIncident(req.actor, body, requestId), meta: { requestId } };
  }

  @Patch('ehs/incidents/:id/close')
  async closeIncident(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { correctiveAction: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.svc.closeSafetyIncident(req.actor, id, body.correctiveAction, requestId),
      meta: { requestId },
    };
  }

  @Get('utilities/readings')
  async listUtilities(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listUtilityReadings(req.actor), meta: { requestId } };
  }

  @Post('utilities/readings')
  async recordUtility(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      factoryId?: string;
      meterCode: string;
      meterType: 'ELECTRICITY' | 'WATER' | 'STEAM' | 'FUEL' | 'GAS';
      readingValue: string;
      unitCode: string;
      costAmount?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.recordUtilityReading(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('training/records')
  async listTraining(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listTrainingRecords(req.actor), meta: { requestId } };
  }

  @Post('training/records')
  async createTraining(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      employeeId: string;
      courseName: string;
      certificateNo?: string;
      machineId?: string;
      issuedAt: string;
      expiresAt?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createTrainingRecord(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('helpdesk/tickets')
  async listTickets(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listHelpdeskTickets(req.actor), meta: { requestId } };
  }

  @Post('helpdesk/tickets')
  async createTicket(
    @Req() req: AuthenticatedRequest,
    @Body() body: { category: string; priority?: string; subject: string; description?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createHelpdeskTicket(req.actor, body, requestId), meta: { requestId } };
  }

  @Patch('helpdesk/tickets/:id/status')
  async updateTicketStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { status: 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.updateHelpdeskStatus(req.actor, id, body.status), meta: { requestId } };
  }

  @Get('ess/me')
  async getEss(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.getEssSummary(req.actor), meta: { requestId } };
  }

  @Get('hrms/contractors')
  async listContractors(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listContractors(req.actor), meta: { requestId } };
  }

  @Post('hrms/contractors')
  async createContractor(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      code: string;
      name: string;
      licenceNo?: string;
      licenceExpiryAt?: string;
      pfCode?: string;
      esiCode?: string;
      workerCount?: number;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createContractor(req.actor, body, requestId), meta: { requestId } };
  }
}
