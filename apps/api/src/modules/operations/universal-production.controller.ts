import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { UniversalProductionService, type DynamicFormField } from './universal-production.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Universal Production & Dynamic Form Builder')
@ApiBearerAuth()
@Controller('api/v1/production')
export class UniversalProductionController {
  constructor(private readonly prod: UniversalProductionService) {}

  @Get('dashboard')
  async getDashboard(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.getDashboard(req.actor), meta: { requestId } };
  }

  // ---- Dynamic Form Builder ----
  @Get('forms')
  async listForms(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.listForms(req.actor), meta: { requestId } };
  }

  @Post('forms')
  async createForm(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.createForm(req.actor, body), meta: { requestId } };
  }

  @Put('forms/:id/fields')
  async updateFormFields(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; departmentCode?: string; stageCode?: string; fields: DynamicFormField[] },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.updateFormFields(req.actor, id, body), meta: { requestId } };
  }

  @Post('forms/:id/publish')
  async publishForm(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.publishForm(req.actor, id), meta: { requestId } };
  }

  @Post('forms/:id/duplicate')
  async duplicateForm(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.duplicateForm(req.actor, id), meta: { requestId } };
  }

  @Patch('forms/:id/archive')
  async archiveForm(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.archiveForm(req.actor, id), meta: { requestId } };
  }

  // ---- Routes & Stages ----
  @Get('routes')
  async listRoutes(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.listRoutes(req.actor), meta: { requestId } };
  }

  @Post('routes')
  async createRoute(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.createRoute(req.actor, body), meta: { requestId } };
  }

  // ---- Plans & Batches ----
  @Get('plans')
  async listPlans(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.listPlans(req.actor), meta: { requestId } };
  }

  @Post('plans')
  async createPlan(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.createPlan(req.actor, body), meta: { requestId } };
  }

  @Get('batches')
  async listBatches(@Req() req: AuthenticatedRequest, @Query('productionOrderId') productionOrderId?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.listBatches(req.actor, productionOrderId), meta: { requestId } };
  }

  @Post('batches')
  async createBatch(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.createBatch(req.actor, body), meta: { requestId } };
  }

  // ---- Machine Allocations ----
  @Get('allocations')
  async listAllocations(@Req() req: AuthenticatedRequest, @Query('productionOrderId') productionOrderId?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.listAllocations(req.actor, productionOrderId), meta: { requestId } };
  }

  @Post('allocations')
  async allocateMachine(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.allocateMachine(req.actor, body), meta: { requestId } };
  }

  @Patch('allocations/:id/status')
  async updateAllocationStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.updateAllocationStatus(req.actor, id, body), meta: { requestId } };
  }

  // ---- Dynamic Production Entries ----
  @Get('entries')
  async listEntries(@Req() req: AuthenticatedRequest, @Query('productionOrderId') productionOrderId?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.listEntries(req.actor, productionOrderId), meta: { requestId } };
  }

  @Post('entries')
  async saveEntry(@Req() req: AuthenticatedRequest, @Body() body: any) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.prod.saveEntry(req.actor, body), meta: { requestId } };
  }
}
