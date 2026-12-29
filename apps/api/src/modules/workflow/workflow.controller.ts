import { Body, Controller, Get, Param, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { WorkflowService, type WorkflowMatrixRule } from './workflow.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Approvals & Workflow Matrix')
@ApiBearerAuth()
@Controller('api/v1/approvals')
export class WorkflowController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly workflow: WorkflowService,
  ) {}

  @Get('inbox')
  async getInbox(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const items = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const pending = await tx.approvalInstance.findMany({
        where: {
          tenantId: req.actor.tenantId,
          status: { in: ['SUBMITTED', 'UNDER_REVIEW'] },
        },
        include: {
          steps: { orderBy: { stepOrder: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      const poIds = pending
        .filter((i) => i.documentType === 'PURCHASE_ORDER')
        .map((i) => i.documentId);
      if (poIds.length === 0) return pending;

      const pos = await tx.purchaseOrder.findMany({
        where: { tenantId: req.actor.tenantId, id: { in: poIds } },
        select: { id: true, status: true },
      });
      const poStatusById = new Map(pos.map((p) => [p.id, p.status]));

      const staleIds: string[] = [];
      const active = pending.filter((inst) => {
        if (inst.documentType !== 'PURCHASE_ORDER') return true;
        const poStatus = poStatusById.get(inst.documentId);
        if (!poStatus || ['APPROVED', 'POSTED', 'REJECTED', 'CANCELLED', 'REVERSED'].includes(poStatus)) {
          staleIds.push(inst.id);
          return false;
        }
        return true;
      });

      if (staleIds.length > 0) {
        await tx.approvalStep.updateMany({
          where: { approvalInstanceId: { in: staleIds }, status: 'PENDING' },
          data: { status: 'APPROVED', decidedAt: new Date() },
        });
        await tx.approvalInstance.updateMany({
          where: { id: { in: staleIds } },
          data: { status: 'APPROVED' },
        });
      }

      return active;
    });

    const actionable = items.filter((inst) =>
      inst.steps.some(
        (s) => s.status === 'PENDING' && req.actor.permissions.includes(s.requiredPermission),
      ),
    );

    return { data: actionable, meta: { requestId } };
  }

  @Get('matrix')
  async getMatrix(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.workflow.getMatrix(req.actor),
      meta: { requestId },
    };
  }

  @Put('matrix')
  async updateMatrix(
    @Req() req: AuthenticatedRequest,
    @Body() body: { rules: WorkflowMatrixRule[] },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.workflow.updateMatrix(req.actor, body.rules, requestId),
      meta: { requestId },
    };
  }

  @Post(':instanceId/decide')
  async decideInstance(
    @Req() req: AuthenticatedRequest,
    @Param('instanceId') instanceId: string,
    @Body() body: { decision: 'APPROVE' | 'REJECT'; comment?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.workflow.decideInstance(
        req.actor,
        instanceId,
        body.decision,
        body.comment,
        requestId,
      ),
      meta: { requestId },
    };
  }
}
