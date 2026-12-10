import { Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Notifications Centre')
@ApiBearerAuth()
@Controller('api/v1/notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaClient) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const items = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.inAppNotification.findMany({
        where: { tenantId: req.actor.tenantId, userId: req.actor.userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    );
    return { data: items, meta: { requestId } };
  }

  @Post(':id/read')
  async markRead(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.inAppNotification.updateMany({
        where: { tenantId: req.actor.tenantId, id, userId: req.actor.userId },
        data: { isRead: true },
      }),
    );
    return { data: { read: true }, meta: { requestId } };
  }
}
