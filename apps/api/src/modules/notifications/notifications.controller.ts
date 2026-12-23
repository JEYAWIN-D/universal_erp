import { Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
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

  @Post('evaluate-alerts')
  async evaluateAlerts(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const createdAlerts = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const [qcPending, openNcrs, pendingApprovals, downMachines] = await Promise.all([
        tx.stockBalance.count({
          where: { tenantId: req.actor.tenantId, stockStatus: { in: ['QC_PENDING', 'QUARANTINE'] }, qtyOnHand: { gt: 0 } },
        }),
        tx.nonConformanceReport.count({
          where: { tenantId: req.actor.tenantId, status: { not: 'CLOSED' } },
        }),
        tx.approvalInstance.count({
          where: { tenantId: req.actor.tenantId, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
        }),
        tx.machine.count({
          where: { tenantId: req.actor.tenantId, status: { in: ['DOWN', 'MAINTENANCE'] } },
        }),
      ]);

      const candidates: Array<{ title: string; body: string }> = [];
      if (qcPending > 0) {
        candidates.push({
          title: 'Incoming / Production QC Pending',
          body: `${qcPending} stock lot(s) are awaiting QC release.`,
        });
      }
      if (openNcrs > 0) {
        candidates.push({
          title: 'Open Non-Conformance Reports',
          body: `${openNcrs} NCR(s) require CAPA verification/closure.`,
        });
      }
      if (pendingApprovals > 0) {
        candidates.push({
          title: 'Approvals Awaiting Action',
          body: `${pendingApprovals} document(s) are pending in the Approvals Inbox.`,
        });
      }
      if (downMachines > 0) {
        candidates.push({
          title: 'Machine Downtime Alert',
          body: `${downMachines} machine(s) are currently DOWN or in MAINTENANCE.`,
        });
      }

      const existingUnread = await tx.inAppNotification.findMany({
        where: { tenantId: req.actor.tenantId, userId: req.actor.userId, isRead: false },
        select: { title: true },
      });
      const existingTitles = new Set(existingUnread.map((e) => e.title));

      let created = 0;
      for (const c of candidates) {
        if (!existingTitles.has(c.title)) {
          await tx.inAppNotification.create({
            data: {
              id: newUuidV7(),
              tenantId: req.actor.tenantId,
              userId: req.actor.userId,
              title: c.title,
              body: c.body,
            },
          });
          created++;
        }
      }
      return { evaluated: candidates.length, created };
    });

    return { data: createdAlerts, meta: { requestId } };
  }
}
