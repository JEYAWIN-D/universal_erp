import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { WeighmentService } from './weighment.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Weighbridge & Weighing Scale')
@ApiBearerAuth()
@Controller('api/v1/weighbridge')
export class WeighmentController {
  constructor(private readonly weighment: WeighmentService) {}

  @Get('scales')
  async listScales(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.weighment.listScales(req.actor), meta: { requestId } };
  }

  @Post('scales')
  async createScale(
    @Req() req: AuthenticatedRequest,
    @Body() body: { branchId: string; code: string; name: string; location?: string; capacityKg?: string; unitCode?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.weighment.createScale(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('tickets')
  async listTickets(@Req() req: AuthenticatedRequest, @Query('direction') direction?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.weighment.listTickets(req.actor, direction), meta: { requestId } };
  }

  @Post('tickets/gate-entry')
  async createGateEntry(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      companyId: string;
      weighbridgeId: string;
      direction: 'INWARD' | 'OUTWARD';
      vehicleNo: string;
      driverName?: string;
      partyId?: string;
      sourceDocType?: string;
      sourceDocId?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.weighment.createGateEntry(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('tickets/:id/weight')
  async recordWeight(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { grossWeight?: string; tareWeight?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.weighment.recordWeight(req.actor, id, body, requestId), meta: { requestId } };
  }

  @Post('tickets/:id/corrections')
  async requestCorrection(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { correctedGross: string; correctedTare: string; reason: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.weighment.requestCorrection(req.actor, id, body, requestId), meta: { requestId } };
  }

  @Post('corrections/:correctionId/approve')
  async approveCorrection(
    @Req() req: AuthenticatedRequest,
    @Param('correctionId') correctionId: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.weighment.approveCorrection(req.actor, correctionId, requestId), meta: { requestId } };
  }
}
