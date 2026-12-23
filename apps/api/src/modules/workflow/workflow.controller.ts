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
