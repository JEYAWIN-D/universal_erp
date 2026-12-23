import { Body, Controller, Get, Param, Post, Patch, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { QualityService, type QcParameterSpec } from './quality.service.js';
import { PackingDispatchService } from './packing-dispatch.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Quality Control, Packing & Dispatch')
@ApiBearerAuth()
@Controller('api/v1/operations')
export class QualityDispatchController {
  constructor(
    private readonly quality: QualityService,
    private readonly packingDispatch: PackingDispatchService,
  ) {}

  @Get('qc/templates')
  async listTemplates(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.quality.listTemplates(req.actor), meta: { requestId } };
  }

  @Post('qc/templates')
  async createTemplate(
    @Req() req: AuthenticatedRequest,
    @Body() body: { code: string; name: string; stage: string; itemId?: string; parameters: QcParameterSpec[] },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.quality.createTemplate(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('qc/inspect-transition')
  async inspectAndTransition(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      warehouseId: string;
      itemId: string;
      batchNo?: string;
      sampleQty: string;
      stage: 'INCOMING' | 'IN_PROCESS' | 'FINAL' | 'PACKING' | 'PRE_DISPATCH' | 'RETURN';
      templateId?: string;
      readings?: Record<string, number>;
      result?: 'PASSED' | 'CONDITIONAL' | 'REJECTED' | 'REWORK';
      capaNote?: string;
      rootCause?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.quality.inspectAndTransition(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('qc/ncrs')
  async listNcrs(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.quality.listNcrs(req.actor), meta: { requestId } };
  }

  @Patch('qc/ncrs/:id/capa')
  async updateNcrCapa(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      rootCause?: string;
      correctiveAction?: string;
      preventiveAction?: string;
      status: 'CAPA_ASSIGNED' | 'VERIFIED' | 'CLOSED';
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.quality.updateNcrCapa(req.actor, id, body, requestId), meta: { requestId } };
  }

  @Post('packing/execute')
  async packWithMaterials(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      warehouseId: string;
      containerType: 'UNIT' | 'BOX' | 'CARTON' | 'PALLET';
      serialNo: string;
      salesOrderId?: string;
      parentId?: string;
      grossWeight?: string;
      tareWeight?: string;
      packagingItemId?: string;
      packagingQtyConsumed?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.packingDispatch.packWithMaterials(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('dispatches/partial')
  async createPartialDispatch(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      companyId: string;
      salesOrderId: string;
      dispatchedQty: string;
      vehicleNo?: string;
      driverName?: string;
      ewayBillNo?: string;
      weighmentTicketId?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.packingDispatch.createPartialDispatch(req.actor, body, requestId),
      meta: { requestId },
    };
  }

  @Post('dispatches/:id/pod')
  async confirmPod(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { podReference: string; podNotes?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.packingDispatch.confirmPod(req.actor, id, body, requestId), meta: { requestId } };
  }
}
