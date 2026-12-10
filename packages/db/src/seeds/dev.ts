/**
 * seed:dev — Local development fixtures ONLY (never run in production).
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { newUuidV7, withTenantTransaction } from '../index.js';
import { REFERENCE_COA_TEMPLATE_IN, REFERENCE_ROLE_TEMPLATES } from './reference.js';

export async function runDevSeed() {
  const prisma = new PrismaClient();
  try {
    const tenantId = '0193f1a0-0000-7000-8000-000000000001';
    const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (existing) {
      await withTenantTransaction(prisma, tenantId, async (tx) => {
        const systemUserId = '0193f1a0-0000-7000-8000-000000000010';
        const existingUser = await tx.user.findFirst({ where: { tenantId, email: 'admin@nilgiri.example.com' } });
        if (!existingUser) {
          const adminRole = await tx.role.findFirst({ where: { tenantId, code: 'TENANT_ADMIN' } });
          const passwordHash = await argon2.hash('Password123!', { type: argon2.argon2id });
          const adminUserId = newUuidV7();
          await tx.user.create({
            data: {
              id: adminUserId,
              tenantId,
              email: 'admin@nilgiri.example.com',
              fullName: 'Nilgiri Estate Admin',
              passwordHash,
              createdBy: systemUserId,
              updatedBy: systemUserId,
            },
          });
          if (adminRole) {
            await tx.userRole.create({ data: { id: newUuidV7(), tenantId, userId: adminUserId, roleId: adminRole.id } });
          }
          console.log('Created missing dev admin user: admin@nilgiri.example.com / Password123!');
        }
        // Ensure TENANT_ADMIN has all latest reference permissions
        const adminRole = await tx.role.findFirst({ where: { tenantId, code: 'TENANT_ADMIN' } });
        const tpl = REFERENCE_ROLE_TEMPLATES.find((r) => r.code === 'TENANT_ADMIN');
        if (adminRole && tpl) {
          const existingPerms = await tx.rolePermission.findMany({ where: { tenantId, roleId: adminRole.id } });
          const have = new Set(existingPerms.map((p) => p.permissionKey));
          const missing = tpl.permissions.filter((p) => !have.has(p));
          if (missing.length > 0) {
            await tx.rolePermission.createMany({
              data: missing.map((permissionKey) => ({
                id: newUuidV7(),
                tenantId,
                roleId: adminRole.id,
                permissionKey,
              })),
              skipDuplicates: true,
            });
            console.log(`Synced ${missing.length} new permissions to TENANT_ADMIN.`);
          }
        }
      });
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

      let adminRoleId: string | null = null;
      for (const tpl of REFERENCE_ROLE_TEMPLATES) {
        const roleId = newUuidV7();
        if (tpl.code === 'TENANT_ADMIN') adminRoleId = roleId;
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

      const passwordHash = await argon2.hash('Password123!', { type: argon2.argon2id });
      const adminUserId = newUuidV7();
      await tx.user.create({
        data: {
          id: adminUserId,
          tenantId,
          email: 'admin@nilgiri.example.com',
          fullName: 'Nilgiri Estate Admin',
          passwordHash,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        },
      });
      if (adminRoleId) {
        await tx.userRole.create({
          data: { id: newUuidV7(), tenantId, userId: adminUserId, roleId: adminRoleId },
        });
      }

      await tx.party.create({
        data: { id: newUuidV7(), tenantId, code: 'VEND-001', name: 'Coimbatore Packaging Co', partyType: 'VENDOR', createdBy: systemUserId, updatedBy: systemUserId },
      });
      await tx.item.create({
        data: { id: newUuidV7(), tenantId, sku: 'PKG-CARTON-01', name: 'Cardamom Export Carton 5kg', uomCode: 'NOS', createdBy: systemUserId, updatedBy: systemUserId },
      });
    });

    console.log('Seeded dev tenant nilgiri-estates successfully (admin@nilgiri.example.com / Password123!).');
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith('dev.ts') || process.argv[1]?.endsWith('dev.js')) {
  runDevSeed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
