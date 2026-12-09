import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7 } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type {
  CreateBreakGlassInput,
  CreateConfigVersionInput,
  CreateTenantInput,
} from '@custom-erp/validation';
import {
  DomainConflictException,
  DomainValidationException,
} from '../../common/problem-details.filter.js';

const MODULE_DEPENDENCIES: Record<string, string[]> = {
  org: [],
  config: [],
  audit: [],
  files: [],
  notifications: [],
  workflow: ['config', 'audit'],
  finance: ['org', 'config', 'audit'],
  inventory: ['org', 'config', 'audit', 'finance'],
  procurement: ['org', 'config', 'workflow', 'finance', 'audit'],
  sales: ['org', 'config', 'workflow', 'inventory', 'finance', 'audit'],
  hrms: ['org', 'config', 'workflow', 'finance', 'audit'],
  reporting: ['org', 'finance'],
};

const PLAN_LIMITS: Record<string, Record<string, number>> = {
  STARTER: { maxUsers: 15, maxBranches: 2, maxStorageGb: 10 },
  GROWTH: { maxUsers: 100, maxBranches: 10, maxStorageGb: 100 },
  ENTERPRISE: { maxUsers: 5000, maxBranches: 500, maxStorageGb: 2000 },
};

@Injectable()
export class PlatformService {
  constructor(private readonly prisma: PrismaClient) {}

  assertPlatformActor(actor: AuthenticatedActor, requiredPermission: string) {
    if (!actor.permissions.includes(requiredPermission)) {
      throw new ForbiddenException({
        code: 'PLATFORM_PERMISSION_DENIED',
        detail: `Missing platform permission: ${requiredPermission}`,
      });
    }
  }

  async listTenants(actor: AuthenticatedActor) {
    this.assertPlatformActor(actor, 'platform.tenants.tenant.read');
    return this.prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        subscriptions: { where: { status: 'ACTIVE' }, take: 1 },
        configVersions: { orderBy: { versionNo: 'desc' }, take: 3 },
        usageMeters: true,
      },
    });
  }

  async createTenant(actor: AuthenticatedActor, input: CreateTenantInput) {
    this.assertPlatformActor(actor, 'platform.tenants.tenant.create');

    const existing = await this.prisma.tenant.findUnique({ where: { slug: input.slug } });
    if (existing) {
      throw new DomainConflictException(`Tenant slug '${input.slug}' is already in use.`, undefined, 'DUPLICATE_TENANT_SLUG');
    }

    const tenantId = newUuidV7();
    const limits = PLAN_LIMITS[input.planCode] ?? PLAN_LIMITS['GROWTH']!;

    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          id: tenantId,
          slug: input.slug,
          name: input.name,
          primaryCountry: input.primaryCountry,
          defaultCurrency: input.defaultCurrency,
          timezone: input.timezone,
          kmsKeyId: `kms-tenant-${input.slug}-${tenantId.slice(0, 8)}`,
        },
      });

      await tx.subscription.create({
        data: {
          id: newUuidV7(),
          tenantId,
          planCode: input.planCode,
          status: 'ACTIVE',
          limitsJson: limits,
        },
      });

      const configDraft = await tx.configVersion.create({
        data: {
          id: newUuidV7(),
          tenantId,
          versionNo: 1,
          status: 'DRAFT',
          effectiveFrom: new Date(),
          payloadJson: {
            enabledModules: input.enabledModules,
            featureFlags: {},
          },
        },
      });

      return { tenant, configDraft };
    });
  }

  findDependencyConflicts(enabledModules: string[]): Array<{ module: string; missingDependency: string }> {
    const enabledSet = new Set(enabledModules);
    const conflicts: Array<{ module: string; missingDependency: string }> = [];
    for (const mod of enabledModules) {
      const deps = MODULE_DEPENDENCIES[mod] ?? [];
      for (const dep of deps) {
        if (!enabledSet.has(dep)) {
          conflicts.push({ module: mod, missingDependency: dep });
        }
      }
    }
    return conflicts;
  }

  async createConfigDraft(
    actor: AuthenticatedActor,
    tenantId: string,
    input: CreateConfigVersionInput,
  ) {
    this.assertPlatformActor(actor, 'platform.config.version.create');

    const conflicts = this.findDependencyConflicts(input.enabledModules);
    if (conflicts.length > 0 && !input.confirmDisableWithDependencies) {
      throw new DomainConflictException(
        `Module dependency conflict: ${conflicts.map((c) => `${c.module} requires ${c.missingDependency}`).join('; ')}. Pass confirmDisableWithDependencies=true to override.`,
        undefined,
        'MODULE_DEPENDENCY_CONFLICT',
      );
    }

    const latest = await this.prisma.configVersion.findFirst({
      where: { tenantId },
      orderBy: { versionNo: 'desc' },
    });

    const nextVersionNo = (latest?.versionNo ?? 0) + 1;
    return this.prisma.configVersion.create({
      data: {
        id: newUuidV7(),
        tenantId,
        versionNo: nextVersionNo,
        status: 'DRAFT',
        effectiveFrom: new Date(input.effectiveFrom),
        payloadJson: {
          enabledModules: input.enabledModules,
          featureFlags: input.featureFlags,
        },
      },
    });
  }

  async publishConfigVersion(actor: AuthenticatedActor, tenantId: string, versionId: string) {
    this.assertPlatformActor(actor, 'platform.config.version.publish');

    const target = await this.prisma.configVersion.findFirst({
      where: { id: versionId, tenantId },
    });
    if (!target) {
      throw new NotFoundException({ code: 'CONFIG_VERSION_NOT_FOUND', detail: 'Configuration version not found.' });
    }
    if (target.status === 'PUBLISHED') {
      throw new DomainValidationException('Published configuration versions are immutable (D-5).');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.configVersion.updateMany({
        where: { tenantId, status: 'PUBLISHED' },
        data: { status: 'SUPERSEDED' },
      });

      return tx.configVersion.update({
        where: { id: target.id },
        data: {
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedBy: actor.userId,
        },
      });
    });
  }

  /**
   * Rollback publishes a NEW version copying an older published version (D-5).
   */
  async rollbackConfigVersion(actor: AuthenticatedActor, tenantId: string, sourceVersionId: string) {
    this.assertPlatformActor(actor, 'platform.config.version.publish');

    const source = await this.prisma.configVersion.findFirst({
      where: { id: sourceVersionId, tenantId },
    });
    if (!source) {
      throw new NotFoundException({ code: 'CONFIG_VERSION_NOT_FOUND', detail: 'Source configuration version not found.' });
    }

    const latest = await this.prisma.configVersion.findFirst({
      where: { tenantId },
      orderBy: { versionNo: 'desc' },
    });

    return this.prisma.$transaction(async (tx) => {
      await tx.configVersion.updateMany({
        where: { tenantId, status: 'PUBLISHED' },
        data: { status: 'SUPERSEDED' },
      });

      return tx.configVersion.create({
        data: {
          id: newUuidV7(),
          tenantId,
          versionNo: (latest?.versionNo ?? 0) + 1,
          status: 'PUBLISHED',
          effectiveFrom: new Date(),
          payloadJson: source.payloadJson as never,
          publishedAt: new Date(),
          publishedBy: actor.userId,
        },
      });
    });
  }

  async grantBreakGlass(
    actor: AuthenticatedActor,
    tenantId: string,
    input: CreateBreakGlassInput,
  ) {
    this.assertPlatformActor(actor, 'platform.break_glass.grant');

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', detail: 'Tenant not found.' });
    }

    const expiresAt = new Date(Date.now() + input.durationHours * 60 * 60 * 1000);
    return this.prisma.breakGlassGrant.create({
      data: {
        id: newUuidV7(),
        tenantId,
        platformUserId: actor.userId,
        reason: input.reason,
        ticketId: input.ticketId,
        allowRestrictedFields: input.allowRestrictedFields,
        expiresAt,
      },
    });
  }

  async revokeBreakGlass(actor: AuthenticatedActor, tenantId: string, grantId: string) {
    this.assertPlatformActor(actor, 'platform.break_glass.revoke');

    const grant = await this.prisma.breakGlassGrant.findFirst({
      where: { id: grantId, tenantId },
    });
    if (!grant) {
      throw new NotFoundException({ code: 'BREAK_GLASS_NOT_FOUND', detail: 'Break-glass grant not found.' });
    }

    return this.prisma.breakGlassGrant.update({
      where: { id: grant.id },
      data: { revokedAt: new Date() },
    });
  }
}
