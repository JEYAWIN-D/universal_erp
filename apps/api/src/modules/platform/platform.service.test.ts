import { describe, it, expect } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PlatformService } from './platform.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';

function createPlatformHarness() {
  const tenants = new Map<string, any>();
  const configVersions = new Map<string, any>();
  const breakGlassGrants = new Map<string, any>();

  const mockPrisma: any = {
    tenant: {
      findUnique: async ({ where }: any) => {
        for (const t of tenants.values()) {
          if (t.id === where.id || t.slug === where.slug) return t;
        }
        return null;
      },
      findMany: async () => Array.from(tenants.values()),
      create: async ({ data }: any) => {
        tenants.set(data.id, data);
        return data;
      },
      update: async ({ where, data }: any) => {
        const t = tenants.get(where.id);
        Object.assign(t, data);
        return t;
      },
    },
    subscription: { create: async ({ data }: any) => data },
    configVersion: {
      findFirst: async ({ where, orderBy }: any) => {
        const list = Array.from(configVersions.values()).filter(
          (cv) => (!where.id || cv.id === where.id) && cv.tenantId === where.tenantId,
        );
        if (orderBy?.versionNo === 'desc') {
          list.sort((a, b) => b.versionNo - a.versionNo);
        }
        return list[0] ?? null;
      },
      create: async ({ data }: any) => {
        configVersions.set(data.id, data);
        return data;
      },
      updateMany: async ({ where, data }: any) => {
        for (const cv of configVersions.values()) {
          if (cv.tenantId === where.tenantId && cv.status === where.status) {
            Object.assign(cv, data);
          }
        }
      },
      update: async ({ where, data }: any) => {
        const cv = configVersions.get(where.id);
        Object.assign(cv, data);
        return cv;
      },
    },
    breakGlassGrant: {
      create: async ({ data }: any) => {
        breakGlassGrants.set(data.id, data);
        return data;
      },
      findFirst: async ({ where }: any) => {
        const g = breakGlassGrants.get(where.id);
        return g && g.tenantId === where.tenantId ? g : null;
      },
      update: async ({ where, data }: any) => {
        const g = breakGlassGrants.get(where.id);
        Object.assign(g, data);
        return g;
      },
    },
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockPrisma),
  };

  return { service: new PlatformService(mockPrisma), configVersions };
}

describe('PlatformService (Founder Panel, Config Versioning, Break-Glass)', () => {
  const founder: AuthenticatedActor = {
    userId: 'founder-1',
    tenantId: 'platform',
    email: 'founder@custom-erp.local',
    permissions: [
      'platform.tenants.tenant.read',
      'platform.tenants.tenant.create',
      'platform.config.version.create',
      'platform.config.version.publish',
      'platform.break_glass.grant',
      'platform.break_glass.revoke',
    ],
    recordScope: 'ALL_COMPANIES',
    maxApprovalAmount: null,
    sessionId: 'plat-sess-1',
  };

  const tenantUser: AuthenticatedActor = {
    userId: 'user-1',
    tenantId: 'tenant-a',
    email: 'admin@tenant-a.com',
    permissions: ['procurement.orders.purchase_order.read'],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 'sess-1',
  };

  it('blocks tenant users from accessing platform endpoints', () => {
    const { service } = createPlatformHarness();
    expect(() => service.assertPlatformActor(tenantUser, 'platform.tenants.tenant.read')).toThrow(
      ForbiddenException,
    );
  });

  it('provisions a tenant, detects module dependency conflicts, publishes, and rolls back via new version', async () => {
    const { service } = createPlatformHarness();

    const { tenant, configDraft } = await service.createTenant(founder, {
      slug: 'nilgiri-estates',
      name: 'Nilgiri Estates',
      primaryCountry: 'IN',
      defaultCurrency: 'INR',
      timezone: 'Asia/Kolkata',
      planCode: 'GROWTH',
      enabledModules: ['org', 'config', 'workflow', 'audit', 'finance', 'procurement'],
    });

    expect(tenant.slug).toBe('nilgiri-estates');
    expect(configDraft.versionNo).toBe(1);
    expect(configDraft.status).toBe('DRAFT');

    // Publish v1
    const v1Published = await service.publishConfigVersion(founder, tenant.id, configDraft.id);
    expect(v1Published.status).toBe('PUBLISHED');

    // Published versions are immutable (D-5)
    await expect(
      service.publishConfigVersion(founder, tenant.id, configDraft.id),
    ).rejects.toThrow(DomainValidationException);

    // Disabling 'finance' while 'procurement' is enabled triggers dependency conflict unless confirmed
    await expect(
      service.createConfigDraft(founder, tenant.id, {
        effectiveFrom: '2026-12-10T00:00:00.000Z',
        enabledModules: ['org', 'config', 'workflow', 'audit', 'procurement'],
        featureFlags: {},
        confirmDisableWithDependencies: false,
      }),
    ).rejects.toThrow(DomainConflictException);

    // Create v2 with confirmed override and publish it
    const v2Draft = await service.createConfigDraft(founder, tenant.id, {
      effectiveFrom: '2026-12-10T00:00:00.000Z',
      enabledModules: ['org', 'config', 'workflow', 'audit', 'procurement'],
      featureFlags: { betaGrid: true },
      confirmDisableWithDependencies: true,
    });
    await service.publishConfigVersion(founder, tenant.id, v2Draft.id);

    // Rollback to v1 creates a NEW v3 PUBLISHED version (D-5)
    const v3Rollback = await service.rollbackConfigVersion(founder, tenant.id, v1Published.id);
    expect(v3Rollback.versionNo).toBe(3);
    expect(v3Rollback.status).toBe('PUBLISHED');

    // Break-glass grant (D-4)
    const grant = await service.grantBreakGlass(founder, tenant.id, {
      reason: 'Investigating PO posting discrepancy per ticket SUP-1042',
      ticketId: 'SUP-1042',
      durationHours: 4,
      allowRestrictedFields: false,
    });
    expect(grant.allowRestrictedFields).toBe(false);
    const revoked = await service.revokeBreakGlass(founder, tenant.id, grant.id);
    expect(revoked.revokedAt).not.toBeNull();

    // Suspend & reactivate tenant + diff v1 vs v2
    const suspended = await service.setTenantStatus(founder, tenant.id, 'SUSPENDED');
    expect(suspended.status).toBe('SUSPENDED');
    const diff = await service.diffConfigVersions(founder, tenant.id, v1Published.id, v2Draft.id);
    expect(diff.removedModules).toContain('finance');
  });
});
