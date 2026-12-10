import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  async createProject(
    actor: AuthenticatedActor,
    input: { companyId: string; code: string; name: string; budgetAmount: string },
  ) {
    this.policy.assertCan({ actor, permission: 'projects.projects.project.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.project.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code,
          name: input.name,
          budgetAmount: input.budgetAmount,
          managerId: actor.userId,
        },
      }),
    );
  }

  async addTask(
    actor: AuthenticatedActor,
    projectId: string,
    input: { title: string; plannedHours: string },
  ) {
    this.policy.assertCan({ actor, permission: 'projects.tasks.task.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const proj = await tx.project.findFirst({ where: { tenantId: actor.tenantId, id: projectId } });
      if (!proj) throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', detail: 'Project not found.' });

      return tx.projectTask.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          projectId,
          title: input.title,
          plannedHours: input.plannedHours,
        },
      });
    });
  }

  async logTimesheetHours(actor: AuthenticatedActor, taskId: string, hours: string) {
    this.policy.assertCan({ actor, permission: 'projects.tasks.task.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const task = await tx.projectTask.findFirst({ where: { tenantId: actor.tenantId, id: taskId } });
      if (!task) throw new NotFoundException({ code: 'TASK_NOT_FOUND', detail: 'Project task not found.' });

      return tx.projectTask.update({
        where: { id: task.id },
        data: { loggedHours: { increment: Number(hours) }, status: 'IN_PROGRESS' },
      });
    });
  }

  async listProjects(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'projects.projects.project.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.project.findMany({ where: { tenantId: actor.tenantId }, include: { tasks: true }, take: 50 }),
    );
  }
}
