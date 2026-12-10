import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import {
  createBreakGlassSchema,
  createConfigVersionSchema,
  createTenantSchema,
  updateTenantSchema,
} from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { PlatformService } from './platform.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Platform (Founder Panel)')
@ApiBearerAuth()
@Controller('api/v1/platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Get('tenants')
  async listTenants(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.listTenants(req.actor);
    return { data, meta: { requestId } };
  }

  @Post('tenants')
  async createTenant(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createTenantSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException(
        'Invalid tenant creation input.',
        parsed.error.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID_INPUT', message: i.message })),
      );
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.createTenant(req.actor, parsed.data);
    return { data, meta: { requestId } };
  }

  @Get('tenants/:tenantId')
  async getTenantDetails(@Req() req: AuthenticatedRequest, @Param('tenantId') tenantId: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.getTenantDetails(req.actor, tenantId);
    return { data, meta: { requestId } };
  }

  @Patch('tenants/:tenantId')
  async updateTenant(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateTenantSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException(
        'Invalid tenant update input.',
        parsed.error.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID_INPUT', message: i.message })),
      );
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.updateTenant(req.actor, tenantId, parsed.data);
    return { data, meta: { requestId } };
  }

  @Post('tenants/:tenantId/config-versions')
  async createConfigDraft(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ) {
    const parsed = createConfigVersionSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid configuration version payload.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.createConfigDraft(req.actor, tenantId, parsed.data);
    return { data, meta: { requestId } };
  }

  @Post('tenants/:tenantId/config-versions/:versionId/publish')
  async publishConfigVersion(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Param('versionId') versionId: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.publishConfigVersion(req.actor, tenantId, versionId);
    return { data, meta: { requestId } };
  }

  @Post('tenants/:tenantId/config-versions/:versionId/rollback')
  async rollbackConfigVersion(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Param('versionId') versionId: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.rollbackConfigVersion(req.actor, tenantId, versionId);
    return { data, meta: { requestId } };
  }

  @Post('tenants/:tenantId/break-glass')
  async grantBreakGlass(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ) {
    const parsed = createBreakGlassSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException(
        'Break-glass request requires written reason and ticketId.',
        parsed.error.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID_INPUT', message: i.message })),
      );
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.grantBreakGlass(req.actor, tenantId, parsed.data);
    return { data, meta: { requestId } };
  }

  @Post('tenants/:tenantId/break-glass/:grantId/revoke')
  async revokeBreakGlass(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Param('grantId') grantId: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.revokeBreakGlass(req.actor, tenantId, grantId);
    return { data, meta: { requestId } };
  }

  @Post('tenants/:tenantId/status')
  async setTenantStatus(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: { status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'OFFBOARDING' },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.setTenantStatus(req.actor, tenantId, body.status);
    return { data, meta: { requestId } };
  }

  @Get('tenants/:tenantId/config-versions/diff')
  async diffConfigVersions(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Query('fromId') fromId: string,
    @Query('toId') toId: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.platform.diffConfigVersions(req.actor, tenantId, fromId, toId);
    return { data, meta: { requestId } };
  }
}
