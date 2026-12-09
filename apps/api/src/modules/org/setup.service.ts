import { Injectable } from '@nestjs/common';
import {
  PrismaClient,
  REFERENCE_COA_TEMPLATE_IN,
  REFERENCE_ROLE_TEMPLATES,
  newUuidV7,
  withTenantTransaction,
} from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { SetupWizardInput } from '@custom-erp/validation';
import { AuthService } from '../iam/auth.service.js';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class SetupService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async executeSetupWizard(
    actor: AuthenticatedActor,
    input: SetupWizardInput,
    correlationId: string,
  ) {
    this.policy.assertCan({
      actor,
      permission: 'org.setup.wizard.execute',
    });

    const passwordHash = await this.auth.hashPassword(input.adminPassword);

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const companyId = newUuidV7();
      const branchId = newUuidV7();
      const fyId = newUuidV7();
      const periodId = newUuidV7();
      const adminUserId = newUuidV7();

      const company = await tx.company.create({
        data: {
          id: companyId,
          tenantId: actor.tenantId,
          code: input.companyCode,
          name: input.companyName,
          baseCurrency: input.baseCurrency,
          timezone: input.timezone,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
      });

      const branch = await tx.branch.create({
        data: {
          id: branchId,
          tenantId: actor.tenantId,
          companyId,
          code: input.branchCode,
          name: input.branchName,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
      });

      const fiscalYear = await tx.fiscalYear.create({
        data: {
          id: fyId,
          tenantId: actor.tenantId,
          companyId,
          code: input.fiscalYearCode,
          startsAt: new Date(input.fiscalYearStart),
          endsAt: new Date(input.fiscalYearEnd),
        },
      });

      await tx.accountingPeriod.create({
        data: {
          id: periodId,
          tenantId: actor.tenantId,
          fiscalYearId: fyId,
          code: `${input.fiscalYearCode}-P01`,
          startsAt: new Date(input.fiscalYearStart),
          endsAt: new Date(input.fiscalYearEnd),
          status: 'OPEN',
        },
      });

      await tx.numberSeries.createMany({
        data: [
          {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            companyId,
            branchId,
            documentType: 'PURCHASE_ORDER',
            fiscalYearId: fyId,
            prefix: 'PO-',
            nextValue: 1,
            padding: 5,
          },
          {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            companyId,
            branchId: null,
            documentType: 'JOURNAL_ENTRY',
            fiscalYearId: fyId,
            prefix: 'JV-',
            nextValue: 1,
            padding: 5,
          },
        ],
      });

      for (const acc of REFERENCE_COA_TEMPLATE_IN.accounts) {
        await tx.account.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            companyId,
            code: acc.code,
            name: acc.name,
            type: acc.type,
            isControl: acc.isControl,
            createdBy: actor.userId,
            updatedBy: actor.userId,
          },
        });
      }

      let adminRoleId: string | null = null;
      for (const tpl of REFERENCE_ROLE_TEMPLATES) {
        const roleId = newUuidV7();
        if (tpl.code === 'TENANT_ADMIN') adminRoleId = roleId;
        await tx.role.create({
          data: {
            id: roleId,
            tenantId: actor.tenantId,
            code: tpl.code,
            name: tpl.name,
            recordScope: tpl.recordScope,
            maxApprovalAmount: tpl.maxApprovalAmount ?? null,
            createdBy: actor.userId,
            updatedBy: actor.userId,
          },
        });
        await tx.rolePermission.createMany({
          data: tpl.permissions.map((p) => ({
            id: newUuidV7(),
            tenantId: actor.tenantId,
            roleId,
            permissionKey: p,
          })),
        });
      }

      const adminUser = await tx.user.create({
        data: {
          id: adminUserId,
          tenantId: actor.tenantId,
          email: input.adminEmail,
          fullName: input.adminFullName,
          passwordHash,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
        select: { id: true, email: true, fullName: true },
      });

      if (adminRoleId) {
        await tx.userRole.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            userId: adminUserId,
            roleId: adminRoleId,
          },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'TENANT_SETUP_COMPLETED',
        entityType: 'COMPANY',
        entityId: companyId,
        afterJson: { companyCode: input.companyCode, coaTemplate: input.coaTemplateCode },
        correlationId,
      });

      return { company, branch, fiscalYear, adminUser };
    });
  }
}
