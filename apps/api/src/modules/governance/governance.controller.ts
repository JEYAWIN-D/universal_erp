import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { GovernanceService } from './governance.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('R3 Governance, SSO & Mobile Sync')
@ApiBearerAuth()
@Controller('api/v1')
export class GovernanceController {
  constructor(private readonly governance: GovernanceService) {}

  @Get('governance/engagements')
  async listEngagements(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.governance.listEngagements(req.actor), meta: { requestId } };
  }

  @Post('governance/engagements')
  async createEngagement(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; periodCode: string; title: string; scopeModule: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.governance.createEngagement(req.actor, body, requestId),
      meta: { requestId },
    };
  }

  @Post('governance/engagements/:id/findings')
  async addFinding(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { severity: 'S1' | 'S2' | 'S3' | 'S4'; title: string; rootCause: string; capaAction: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.governance.addFinding(req.actor, id, body),
      meta: { requestId },
    };
  }

  @Post('governance/engagements/:id/sign-off')
  async signOff(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.governance.signOffEngagement(req.actor, id, requestId),
      meta: { requestId },
    };
  }

  @Post('governance/sso')
  async configureSso(
    @Req() req: AuthenticatedRequest,
    @Body() body: { protocol: 'OIDC' | 'SAML'; issuerUrl: string; clientId: string; isEnabled: boolean },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.governance.configureSso(req.actor, body),
      meta: { requestId },
    };
  }

  @Post('mobile/devices/register')
  async registerDevice(
    @Req() req: AuthenticatedRequest,
    @Body() body: { deviceName: string; pushToken: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.governance.registerMobileDevice(req.actor, body),
      meta: { requestId },
    };
  }

  @Get('mobile/delta')
  async getDelta(@Req() req: AuthenticatedRequest, @Query('updatedSince') updatedSince: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.governance.getMobileDelta(
        req.actor,
        updatedSince ?? new Date(0).toISOString(),
      ),
      meta: { requestId },
    };
  }

  @Get('governance/system-health')
  async getSystemHealth(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.governance.getSystemHealth(req.actor), meta: { requestId } };
  }
}
