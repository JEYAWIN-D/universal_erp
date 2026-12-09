/**
 * seed:dev — Local development fixtures ONLY (never run in production).
 */
import { PrismaClient } from '@prisma/client';
import { newUuidV7, withTenantTransaction } from '../index.js';
import { REFERENCE_COA_TEMPLATE_IN, REFERENCE_ROLE_TEMPLATES } from './reference.js';

export async function runDevSeed() {
  const prisma = new PrismaClient();
  try {
    const tenantId = '0193f1a0-0000-7000-8000-000000000001';
    const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (existing) {
      console.log('Dev tenant already seeded:', existing.slug);
      return;
    }

    const configVersionId = newUuidV7();
    await prisma.tenant.create({
      data: {
        id: tenantId,
        slug: 'nilgiri-estates',
        name: 'Nilgiri Tea & Cardamom Estates Pvt Ltd',
        primaryCountry: 'IN',
        defaultCurrency: 'INR',
        timezone: 'Asia/Kolkata',
        kmsKeyId: 'dev-local-kms-key-01',
      },
    });

    await prisma.configVersion.create({
      data: {
        id: configVersionId,
        tenantId,
        versionNo: 1,
        status: 'PUBLISHED',
        effectiveFrom: new Date('2026-04-01T00:00:00Z'),
        publishedAt: new Date(),
        payloadJson: { enabledModules: ['org', 'config', 'workflow', 'audit', 'finance', 'procurement'] },
      },
    });

    await withTenantTransaction(prisma, tenantId, async (tx) => {
      const systemUserId = '0193f1a0-0000-7000-8000-000000000010';
      const companyId = newUuidV7();
      const branchId = newUuidV7();
      const fyId = newUuidV7();

      await tx.company.create({
        data: {
          id: companyId,
          tenantId,
          code: 'NEPL',
          name: 'Nilgiri Estates Pvt Ltd',
          createdBy: systemUserId,
          updatedBy: systemUserId,
        },
      });

      await tx.branch.create({
        data: {
          id: branchId,
          tenantId,
          companyId,
          code: 'COONOOR-HQ',
          name: 'Coonoor Estate HQ',
          createdBy: systemUserId,
          updatedBy: systemUserId,
        },
      });

      await tx.fiscalYear.create({
        data: {
          id: fyId,
          tenantId,
          companyId,
          code: 'FY2026-27',
          startsAt: new Date('2026-04-01T00:00:00Z'),
          endsAt: new Date('2027-03-31T23:59:59Z'),
        },
      });

      await tx.accountingPeriod.create({
        data: {
          id: newUuidV7(),
          tenantId,
          fiscalYearId: fyId,
          code: '2026-12',
          startsAt: new Date('2026-12-01T00:00:00Z'),
          endsAt: new Date('2026-12-31T23:59:59Z'),
          status: 'OPEN',
        },
      });

      await tx.numberSeries.createMany({
        data: [
          { id: newUuidV7(), tenantId, companyId, branchId, documentType: 'PURCHASE_ORDER', fiscalYearId: fyId, prefix: 'PO-2627-', nextValue: 1, padding: 5 },
          { id: newUuidV7(), tenantId, companyId, branchId: null, documentType: 'JOURNAL_ENTRY', fiscalYearId: fyId, prefix: 'JV-2627-', nextValue: 1, padding: 5 },
        ],
      });

      for (const acc of REFERENCE_COA_TEMPLATE_IN.accounts) {
        await tx.account.create({
          data: { id: newUuidV7(), tenantId, companyId, ...acc, createdBy: systemUserId, updatedBy: systemUserId },
        });
      }

      for (const tpl of REFERENCE_ROLE_TEMPLATES) {
        const roleId = newUuidV7();
        await tx.role.create({
          data: {
            id: roleId,
            tenantId,
            code: tpl.code,
            name: tpl.name,
            recordScope: tpl.recordScope,
            maxApprovalAmount: tpl.maxApprovalAmount ?? null,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        });
        await tx.rolePermission.createMany({
          data: tpl.permissions.map((p) => ({ id: newUuidV7(), tenantId, roleId, permissionKey: p })),
        });
      }
    });

    console.log('Seeded dev tenant nilgiri-estates successfully.');
  } finally {
    await prisma.$disconnect();
  }
}
