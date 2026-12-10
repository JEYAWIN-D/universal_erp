import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { MaintenanceDocsService } from './maintenance-docs.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Maintenance & Document Management')
@ApiBearerAuth()
@Controller('api/v1')
export class MaintenanceDocsController {
  constructor(private readonly svc: MaintenanceDocsService) {}

  @Post('maintenance/work-orders')
  async createWo(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; assetId: string; type: 'PREVENTIVE' | 'BREAKDOWN'; notes?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.createWorkOrder(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('maintenance/work-orders/:id/complete')
  async completeWo(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { downtimeHours: string; spareCost: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.completeWorkOrder(req.actor, id, body), meta: { requestId } };
  }

  @Get('documents')
  async listDocs(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.listDocuments(req.actor), meta: { requestId } };
  }

  @Post('documents')
  async registerDoc(
    @Req() req: AuthenticatedRequest,
    @Body() body: { documentNumber: string; category: string; title: string; ownerModule: string; ownerRecordId?: string; fileObjectId?: string; expiresAt?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.svc.registerDocumentVersion(req.actor, body), meta: { requestId } };
  }
}
