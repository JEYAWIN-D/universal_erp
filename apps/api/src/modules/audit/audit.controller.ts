import { Controller, Get, Param, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Audit & Document Chain')
@ApiBearerAuth()
@Controller('api/v1/audit')
export class AuditController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  @Get('timeline/:entityType/:entityId')
  async getTimeline(
    @Req() req: AuthenticatedRequest,
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'audit.events.audit_event.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';

    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const events = await tx.auditEvent.findMany({
        where: { tenantId: req.actor.tenantId, entityType, entityId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      const links = await tx.documentLink.findMany({
        where: {
          tenantId: req.actor.tenantId,
          OR: [
            { sourceType: entityType, sourceId: entityId },
            { targetType: entityType, targetId: entityId },
          ],
        },
      });
      return { events, links };
    });

    return { data, meta: { requestId } };
  }
}
