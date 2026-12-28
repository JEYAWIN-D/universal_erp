import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { TraceabilityService } from './traceability.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Product Genealogy & Traceability')
@ApiBearerAuth()
@Controller('api/v1/trace')
export class TraceabilityController {
  constructor(private readonly trace: TraceabilityService) {}

  @Get(':code')
  async traceByCode(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.trace.traceByCode(req.actor, code),
      meta: { requestId },
    };
  }

  @Post('events')
  async recordEvent(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      traceCode: string;
      entityType: string;
      entityId: string;
      batchNo?: string;
      serialNo?: string;
      action: string;
      factoryId?: string;
      locationCode?: string;
      qty?: string;
      uomCode?: string;
      parentTraceCode?: string;
      linkType?: string;
      deviceTime?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.trace.recordEvent(req.actor, body, requestId),
      meta: { requestId },
    };
  }

  @Get('recalls/list')
  async listRecalls(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.trace.listRecalls(req.actor), meta: { requestId } };
  }

  @Post('recalls')
  async initiateRecall(
    @Req() req: AuthenticatedRequest,
    @Body() body: { traceCode: string; reason: string; severity?: 'MEDIUM' | 'HIGH' | 'CRITICAL' },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.trace.initiateRecall(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('job-work/orders')
  async listJobWork(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.trace.listJobWorkOrders(req.actor), meta: { requestId } };
  }

  @Post('job-work/orders')
  async createJobWork(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      vendorId: string;
      productionOrderId?: string;
      itemId: string;
      qtySent: string;
      jobCharges?: string;
      dueDate?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.trace.createJobWorkOrder(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('job-work/orders/:id/receive')
  async receiveJobWork(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { qtyReceived: string; lossQty?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.trace.receiveJobWork(req.actor, id, body, requestId), meta: { requestId } };
  }
}
