import { Controller, Get, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Approvals Inbox')
@ApiBearerAuth()
@Controller('api/v1/approvals')
export class WorkflowController {
  constructor(private readonly prisma: PrismaClient) {}

  @Get('inbox')
  async getInbox(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const items = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.approvalInstance.findMany({
        where: {
          tenantId: req.actor.tenantId,
          status: { in: ['SUBMITTED', 'UNDER_REVIEW'] },
        },
        include: {
          steps: { orderBy: { stepOrder: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );

    const actionable = items.filter((inst) =>
      inst.steps.some(
        (s) => s.status === 'PENDING' && req.actor.permissions.includes(s.requiredPermission),
      ),
    );

    return { data: actionable, meta: { requestId } };
  }
}
