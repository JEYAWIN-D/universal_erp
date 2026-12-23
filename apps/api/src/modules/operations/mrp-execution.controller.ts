import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { MaterialRequirementService } from './mrp.service.js';
import { ProductionExecutionService } from './production-execution.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('MRP & Production Execution')
@ApiBearerAuth()
@Controller('api/v1/operations')
export class MrpExecutionController {
  constructor(
    private readonly mrp: MaterialRequirementService,
    private readonly exec: ProductionExecutionService,
  ) {}

  @Get('mrp/runs')
  async listMrpRuns(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.mrp.listRuns(req.actor), meta: { requestId } };
  }

  @Post('mrp/run')
  async runMrp(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; warehouseId: string; horizonDays?: number },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.mrp.runMrp(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('mrp/suggestions/:id/convert')
  async convertSuggestion(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.mrp.convertSuggestion(req.actor, id, requestId), meta: { requestId } };
  }

  @Get('production-orders/execution-logs')
  async listExecutionLogs(
    @Req() req: AuthenticatedRequest,
    @Query('productionOrderId') productionOrderId?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.exec.listOperationLogs(req.actor, productionOrderId),
      meta: { requestId },
    };
  }

  @Post('production-orders/:id/issue-material')
  async issueMaterial(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { itemId: string; qty: string; batchNo?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.exec.issueMaterialManually(req.actor, id, body, requestId),
      meta: { requestId },
    };
  }

  @Post('production-orders/:id/operation-logs')
  async recordOperationLog(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      routingSeqNo: number;
      operationName: string;
      workCentreId?: string;
      machineId?: string;
      goodQty: string;
      rejectedQty?: string;
      reworkQty?: string;
      scrapQty?: string;
      downtimeMinutes?: number;
      remarks?: string;
      complete?: boolean;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.exec.recordOperationLog(req.actor, id, body, requestId),
      meta: { requestId },
    };
  }
}
