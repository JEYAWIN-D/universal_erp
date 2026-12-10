import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import {
  completeProductionOrderSchema,
  createDispatchSchema,
  createPackingContainerSchema,
  createProductionOrderSchema,
  createQcInspectionSchema,
  workflowActionReasonSchema,
} from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { OperationsService, type DispatchStage } from './operations.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('R2 Operations (Production, QC, Packing, Dispatch)')
@ApiBearerAuth()
@Controller('api/v1/operations')
export class OperationsController {
  constructor(private readonly ops: OperationsService) {}

  @Get('summary')
  async listSummary(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.listSummary(req.actor), meta: { requestId } };
  }

  @Post('boms')
  async createBom(
    @Req() req: AuthenticatedRequest,
    @Body() body: { finishedItemId: string; versionCode: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.createBomVersion(req.actor, body), meta: { requestId } };
  }

  @Post('production-orders')
  async createProductionOrder(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createProductionOrderSchema.safeParse(body);
    if (!parsed.success) throw new DomainValidationException('Invalid production order input.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.createProductionOrder(req.actor, parsed.data, requestId), meta: { requestId } };
  }

  @Post('production-orders/:id/complete')
  async completeProductionOrder(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = completeProductionOrderSchema.safeParse(body);
    if (!parsed.success) throw new DomainValidationException('Invalid production completion payload.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.completeProductionOrder(req.actor, id, parsed.data, requestId), meta: { requestId } };
  }

  @Post('qc-inspections')
  async recordQc(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createQcInspectionSchema.safeParse(body);
    if (!parsed.success) throw new DomainValidationException('Invalid QC inspection input.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.recordQcInspection(req.actor, parsed.data, requestId), meta: { requestId } };
  }

  @Post('packing-containers')
  async createContainer(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createPackingContainerSchema.safeParse(body);
    if (!parsed.success) throw new DomainValidationException('Invalid packing container input.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.createPackingContainer(req.actor, parsed.data), meta: { requestId } };
  }

  @Post('packing-containers/:id/reprint')
  async reprintLabel(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = workflowActionReasonSchema.safeParse(body);
    if (!parsed.success) throw new DomainValidationException('Label reprint requires a reason.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.reprintLabel(req.actor, id, parsed.data.reason, requestId), meta: { requestId } };
  }

  @Post('dispatches')
  async createDispatch(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createDispatchSchema.safeParse(body);
    if (!parsed.success) throw new DomainValidationException('Invalid dispatch input.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.createDispatch(req.actor, parsed.data, requestId), meta: { requestId } };
  }

  @Post('dispatches/:id/advance')
  async advanceDispatch(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { stage: DispatchStage; ewayBillNo?: string; podReference?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.ops.advanceDispatchStage(
        req.actor,
        id,
        body.stage,
        { ewayBillNo: body.ewayBillNo, podReference: body.podReference },
        requestId,
      ),
      meta: { requestId },
    };
  }

  @Get('work-centres')
  async listWorkCentres(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.listWorkCentres(req.actor), meta: { requestId } };
  }

  @Post('work-centres')
  async createWorkCentre(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; code: string; name: string; hourlyRate?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.createWorkCentre(req.actor, body), meta: { requestId } };
  }

  @Get('machines')
  async listMachines(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.listMachines(req.actor), meta: { requestId } };
  }

  @Post('machines')
  async createMachine(
    @Req() req: AuthenticatedRequest,
    @Body() body: { workCentreId: string; code: string; name: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.createMachine(req.actor, body), meta: { requestId } };
  }

  @Get('routings')
  async listRoutings(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.listRoutings(req.actor), meta: { requestId } };
  }

  @Post('routings')
  async createRouting(
    @Req() req: AuthenticatedRequest,
    @Body() body: { bomVersionId: string; seqNo: number; operationName: string; workCentreId: string; setupMinutes?: number; runMinutesPerUnit?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.ops.createRouting(req.actor, body), meta: { requestId } };
  }
}
