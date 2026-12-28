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
}
