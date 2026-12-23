import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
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

  @Get('manufacturing')
  async getManufacturingBi(
    @Req() req: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reporting.getManufacturingBiSummary(req.actor, { from, to }),
      meta: { requestId },
    };
  }

  @Get('module-digest')
  async getModuleDigest(
    @Req() req: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reporting.getModuleDigest(req.actor, { from, to }),
      meta: { requestId },
    };
  }
}
