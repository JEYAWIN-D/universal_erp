import { Body, Controller, Delete, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { ReportingService, type ReportQueryInput } from './reporting.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Reporting & Analytics Center')
@ApiBearerAuth()
@Controller('api/v1/reporting')
export class ReportingController {
  constructor(private readonly reporting: ReportingService) {}

  @Get('datasets')
  listDatasets(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.listCuratedDatasets(req.actor), meta: { requestId } };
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

  @Post('query')
  async queryReport(
    @Req() req: AuthenticatedRequest,
    @Body() body: ReportQueryInput,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reporting.runAdvancedReport(req.actor, body),
      meta: { requestId },
    };
  }

  @Get('overview')
  async getOverview(
    @Req() req: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('companyId') companyId?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reporting.getOverviewAnalytics(req.actor, { from, to, companyId }),
      meta: { requestId },
    };
  }

  @Get('alerts')
  async getAlerts(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reporting.getOperationalAlerts(req.actor),
      meta: { requestId },
    };
  }

  @Get('saved')
  listSaved(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.listSavedReports(req.actor), meta: { requestId } };
  }

  @Post('saved')
  saveReport(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.saveReportConfig(req.actor, body), meta: { requestId } };
  }

  @Delete('saved/:id')
  deleteSaved(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.deleteSavedReport(req.actor, id), meta: { requestId } };
  }

  @Get('scheduled')
  listScheduled(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.listScheduledReports(req.actor), meta: { requestId } };
  }

  @Post('scheduled')
  createScheduled(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.createScheduledReport(req.actor, body), meta: { requestId } };
  }

  @Delete('scheduled/:id')
  deleteScheduled(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: this.reporting.deleteScheduledReport(req.actor, id), meta: { requestId } };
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
