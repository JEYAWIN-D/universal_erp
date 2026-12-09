import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { ReportingService } from './reporting.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Reporting & Curated Report Builder')
@ApiBearerAuth()
@Controller('api/v1/reporting')
export class ReportingController {
  constructor(private readonly reporting: ReportingService) {}

  @Get('datasets')
  listDatasets(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.listCuratedDatasets(), meta: { requestId } };
  }

  @Post('run')
  async runReport(
    @Req() req: AuthenticatedRequest,
    @Body() body: { dataset: string; columns: string[]; limit?: number },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reporting.runCuratedReport(req.actor, body),
      meta: { requestId },
    };
  }
}
