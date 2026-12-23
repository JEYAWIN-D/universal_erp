import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { ManufacturingCostingService } from './manufacturing-costing.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Manufacturing Costing, Labour & Assets')
@ApiBearerAuth()
@Controller('api/v1/operations')
export class ManufacturingCostingController {
  constructor(private readonly costing: ManufacturingCostingService) {}

  @Get('labour-logs')
  async listLabourLogs(
    @Req() req: AuthenticatedRequest,
    @Query('productionOrderId') productionOrderId?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.costing.listLabourLogs(req.actor, productionOrderId), meta: { requestId } };
  }

  @Post('production-orders/:id/labour')
  async logLabour(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      employeeId: string;
      workCentreId?: string;
      operationName: string;
      hoursWorked: string;
      hourlyRate: string;
      piecesCompleted?: string;
      shiftCode?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.costing.logShopFloorLabour(req.actor, id, body, requestId), meta: { requestId } };
  }

  @Post('production-orders/:id/cost-rollup')
  async postCostRollup(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      standardUnitCost?: string;
      machineOverheadCost?: string;
      packagingCost?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.costing.calculateAndPostOrderCost(req.actor, id, body, requestId),
      meta: { requestId },
    };
  }

  @Get('machines/alerts')
  async getAssetAlerts(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.costing.getAssetAlerts(req.actor), meta: { requestId } };
  }

  @Patch('machines/:id/calibration')
  async updateCalibration(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      status?: 'ACTIVE' | 'MAINTENANCE' | 'DOWN';
      lastCalibrationAt?: string;
      nextCalibrationDueAt?: string;
      calibrationStatus?: 'CALIBRATED' | 'DUE' | 'OVERDUE';
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.costing.updateMachineCalibration(req.actor, id, body, requestId),
      meta: { requestId },
    };
  }
}
