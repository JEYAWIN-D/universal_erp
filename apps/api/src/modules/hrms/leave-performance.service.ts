import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

@Injectable()
export class LeavePerformanceService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async applyLeave(
    actor: AuthenticatedActor,
    input: { employeeId: string; leaveTypeId: string; fromDate: string; toDate: string; days: string; reason: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.leave.application.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const year = new Date(input.fromDate).getUTCFullYear();
      const bal = await tx.leaveBalance.findFirst({
        where: { tenantId: actor.tenantId, employeeId: input.employeeId, leaveTypeId: input.leaveTypeId, year },
      });

      const requested = new Decimal(input.days);
      const available = new Decimal(bal?.balanceDays.toString() ?? '0');
      if (requested.gt(available)) {
        throw new DomainConflictException(
          `Insufficient leave balance: available ${available.toFixed(2)} days, requested ${requested.toFixed(2)} days.`,
          undefined,
          'INSUFFICIENT_LEAVE_BALANCE',
        );
      }

      const app = await tx.leaveApplication.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          employeeId: input.employeeId,
          leaveTypeId: input.leaveTypeId,
          fromDate: new Date(input.fromDate),
          toDate: new Date(input.toDate),
          days: requested.toFixed(2),
          reason: input.reason,
          status: 'SUBMITTED',
          createdBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'LEAVE_APPLIED',
        entityType: 'LEAVE_APPLICATION',
        entityId: app.id,
        afterJson: { days: requested.toFixed(2) },
        correlationId,
      });

      return app;
    });
  }

  async approveLeave(actor: AuthenticatedActor, applicationId: string, correlationId: string) {
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const app = await tx.leaveApplication.findFirst({
        where: { tenantId: actor.tenantId, id: applicationId },
      });
      if (!app) {
        throw new NotFoundException({ code: 'LEAVE_APPLICATION_NOT_FOUND', detail: 'Leave application not found.' });
      }

      this.policy.assertCan({
        actor,
        permission: 'hrms.leave.application.approve',
        documentCreatorId: app.createdBy,
      });

      if (app.status !== 'SUBMITTED') {
        throw new DomainConflictException(`Leave application is ${app.status}, not SUBMITTED.`);
      }

      const year = app.fromDate.getUTCFullYear();
      await tx.leaveBalance.updateMany({
        where: { tenantId: actor.tenantId, employeeId: app.employeeId, leaveTypeId: app.leaveTypeId, year },
        data: { balanceDays: { decrement: Number(app.days) } },
      });

      const updated = await tx.leaveApplication.update({
        where: { id: app.id },
        data: { status: 'APPROVED', approvedBy: actor.userId },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'LEAVE_APPROVED',
        entityType: 'LEAVE_APPLICATION',
        entityId: app.id,
        afterJson: { status: 'APPROVED' },
        correlationId,
      });

      return updated;
    });
  }

  async createPerformanceReview(
    actor: AuthenticatedActor,
    input: { employeeId: string; periodCode: string; kpiScore: string; rating: string; comments?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.performance.review.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.performanceReview.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          employeeId: input.employeeId,
          periodCode: input.periodCode,
          kpiScore: input.kpiScore,
          rating: input.rating,
          reviewerId: actor.userId,
          comments: input.comments ?? null,
        },
      }),
    );
  }

  async listLeaves(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'hrms.leave.application.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.leaveApplication.findMany({ where: { tenantId: actor.tenantId }, take: 50 }),
    );
  }
}
