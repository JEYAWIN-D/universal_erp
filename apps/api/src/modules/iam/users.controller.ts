import { Body, Controller, Get, NotFoundException, Param, Patch, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor, RecordScope } from '@custom-erp/shared-types';
import { PolicyService } from './policy.service.js';
import { AuthService } from './auth.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('User Management & Banking-Grade RBAC')
@ApiBearerAuth()
@Controller('api/v1/iam')
export class UsersController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  private async resolveUserEffectiveAccess(
    tx: any,
    tenantId: string,
    userId: string,
  ) {
    const user = await tx.user.findFirst({
      where: { tenantId, id: userId },
      include: {
        userRoles: {
          include: {
            role: { include: { permissions: true } },
          },
        },
      },
    });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', detail: 'User not found.' });
    }

    const scope = await tx.userScope.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
    });

    const now = new Date();
    const activeRoles = user.userRoles.map((ur: any) => ur.role).filter((r: any) => r.isActive);
    const allowSet = new Set<string>();
    const denySet = new Set<string>();

    for (const r of activeRoles) {
      for (const p of r.permissions) {
        if (p.effect === 'DENY') denySet.add(p.permissionKey);
        else allowSet.add(p.permissionKey);
      }
    }

    const tempPerms = await tx.temporaryPermission.findMany({
      where: { tenantId, userId, revokedAt: null, startsAt: { lte: now }, expiresAt: { gt: now } },
    });
    for (const tp of tempPerms) allowSet.add(tp.permissionKey);

    const delegations = await tx.approvalDelegation.findMany({
      where: { tenantId, delegateId: userId, isActive: true, startsAt: { lte: now }, endsAt: { gt: now } },
    });
    if (delegations.length > 0) {
      const delegatorIds = delegations.map((d: any) => d.delegatorId);
      const delegatorRoles = await tx.userRole.findMany({
        where: { tenantId, userId: { in: delegatorIds } },
        include: { role: { include: { permissions: true } } },
      });
      for (const dr of delegatorRoles) {
        for (const p of dr.role.permissions) {
          if (p.effect !== 'DENY' && (p.permissionKey.endsWith('.approve') || p.permissionKey.endsWith('.approved'))) {
            allowSet.add(p.permissionKey);
          }
        }
      }
    }

    for (const d of denySet) allowSet.delete(d);

    const effectivePermissions = Array.from(allowSet).sort();
    const deniedPermissions = Array.from(denySet).sort();
    const accessibleModules = Array.from(new Set(effectivePermissions.map((p) => p.split('.')[0]!))).sort();
    const sodConflicts = this.policy.detectSodConflicts(effectivePermissions);

    const hasUnlimited = activeRoles.some((r: any) => r.maxApprovalAmount === null);
    const limits = activeRoles
      .map((r: any) => (r.maxApprovalAmount !== null ? Number(r.maxApprovalAmount) : null))
      .filter((v: number | null): v is number => v !== null);
    const maxApprovalAmount = hasUnlimited ? null : limits.length > 0 ? Math.max(...limits).toFixed(4) : '0.0000';

    const primaryScope = (activeRoles[0]?.recordScope ?? 'OWN') as RecordScope;

    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, isActive: user.isActive, mfaEnabled: user.mfaEnabled },
      roles: activeRoles.map((r: any) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        departmentCode: r.departmentCode,
        recordScope: r.recordScope,
        maxApprovalAmount: r.maxApprovalAmount?.toString() ?? null,
      })),
      effectivePermissions,
      deniedPermissions,
      accessibleModules,
      sodConflicts,
      maxApprovalAmount,
      recordScope: primaryScope,
      scope: {
        companyIds: (scope?.companyIdsJson as string[]) ?? [],
        factoryIds: (scope?.factoryIdsJson as string[]) ?? [],
        departmentCodes: (scope?.departmentCodesJson as string[]) ?? [],
        warehouseIds: (scope?.warehouseIdsJson as string[]) ?? [],
        reportingManagerId: scope?.reportingManagerId ?? null,
        fieldAccess: (scope?.fieldAccessJson as Record<string, string>) ?? {},
      },
      temporaryPermissions: tempPerms,
      activeDelegations: delegations,
    };
  }

  @Get('users')
  async listUsers(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const users = await tx.user.findMany({
        where: { tenantId: req.actor.tenantId },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          mfaEnabled: true,
          createdAt: true,
          userRoles: { include: { role: { select: { id: true, code: true, name: true, departmentCode: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      });
      const scopes = await tx.userScope.findMany({ where: { tenantId: req.actor.tenantId } });
      const scopeMap = new Map(scopes.map((s) => [s.userId, s]));
      return users.map((u) => ({
        ...u,
        scope: scopeMap.get(u.id) ?? null,
      }));
    });
    return { data, meta: { requestId } };
  }

  @Post('users')
  async createUser(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      email: string;
      fullName: string;
      password: string;
      roleId: string;
      departmentCodes?: string[];
      factoryIds?: string[];
      warehouseIds?: string[];
    },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    if (!body.email?.trim() || !body.fullName?.trim() || !body.password || body.password.length < 6) {
      throw new DomainValidationException('Valid email, fullName, and password (min 6 chars) are required.');
    }
    const passwordHash = await this.auth.hashPassword(body.password);
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';

    const user = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const userId = newUuidV7();
      const created = await tx.user.create({
        data: {
          id: userId,
          tenantId: req.actor.tenantId,
          email: body.email.trim().toLowerCase(),
          fullName: body.fullName.trim(),
          passwordHash,
          createdBy: req.actor.userId,
          updatedBy: req.actor.userId,
        },
        select: { id: true, email: true, fullName: true, isActive: true },
      });

      if (body.roleId) {
        await tx.userRole.create({
          data: { id: newUuidV7(), tenantId: req.actor.tenantId, userId, roleId: body.roleId },
        });
      }

      if (body.departmentCodes || body.factoryIds || body.warehouseIds) {
        await tx.userScope.create({
          data: {
            id: newUuidV7(),
            tenantId: req.actor.tenantId,
            userId,
            departmentCodesJson: body.departmentCodes ?? [],
            factoryIdsJson: body.factoryIds ?? [],
            warehouseIdsJson: body.warehouseIds ?? [],
            updatedBy: req.actor.userId,
          },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: userId,
        afterJson: { email: created.email, roleId: body.roleId },
        correlationId: requestId,
      });
      return created;
    });

    return { data: user, meta: { requestId } };
  }

  @Patch('users/:id/status')
  async updateUserStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') userId: string,
    @Body() body: { isActive: boolean; reason?: string },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';

    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: { isActive: body.isActive, updatedBy: req.actor.userId },
        select: { id: true, email: true, fullName: true, isActive: true },
      });

      if (!body.isActive) {
        const now = new Date();
        await tx.deviceSession.updateMany({
          where: { tenantId: req.actor.tenantId, userId, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.temporaryPermission.updateMany({
          where: { tenantId: req.actor.tenantId, userId, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.approvalDelegation.updateMany({
          where: { tenantId: req.actor.tenantId, OR: [{ delegatorId: userId }, { delegateId: userId }], isActive: true },
          data: { isActive: false },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: body.isActive ? 'USER_ACTIVATED' : 'USER_OFFBOARDED_DEACTIVATED',
        entityType: 'USER',
        entityId: userId,
        afterJson: { isActive: body.isActive },
        reason: body.reason ?? 'Status updated by administrator',
        correlationId: requestId,
      });

      return updated;
    });

    return { data, meta: { requestId } };
  }

  @Post('users/:id/roles')
  async assignUserRoles(
    @Req() req: AuthenticatedRequest,
    @Param('id') userId: string,
    @Body() body: { roleIds: string[] },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';

    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      await tx.userRole.deleteMany({ where: { tenantId: req.actor.tenantId, userId } });
      if (body.roleIds?.length > 0) {
        await tx.userRole.createMany({
          data: body.roleIds.map((roleId) => ({
            id: newUuidV7(),
            tenantId: req.actor.tenantId,
            userId,
            roleId,
          })),
          skipDuplicates: true,
        });
      }
      const effective = await this.resolveUserEffectiveAccess(tx, req.actor.tenantId, userId);
      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: 'USER_ROLES_UPDATED',
        entityType: 'USER',
        entityId: userId,
        afterJson: { roleIds: body.roleIds, sodConflicts: effective.sodConflicts.map((c) => c.code) },
        correlationId: requestId,
      });
      return effective;
    });

    return { data, meta: { requestId } };
  }

  @Put('users/:id/scope')
  async updateUserScope(
    @Req() req: AuthenticatedRequest,
    @Param('id') userId: string,
    @Body()
    body: {
      companyIds?: string[];
      factoryIds?: string[];
      departmentCodes?: string[];
      warehouseIds?: string[];
      reportingManagerId?: string | null;
      fieldAccess?: Record<string, string>;
    },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';

    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const saved = await tx.userScope.upsert({
        where: { tenantId_userId: { tenantId: req.actor.tenantId, userId } },
        update: {
          companyIdsJson: body.companyIds ?? [],
          factoryIdsJson: body.factoryIds ?? [],
          departmentCodesJson: body.departmentCodes ?? [],
          warehouseIdsJson: body.warehouseIds ?? [],
          reportingManagerId: body.reportingManagerId ?? null,
          fieldAccessJson: body.fieldAccess ?? {},
          updatedBy: req.actor.userId,
        },
        create: {
          id: newUuidV7(),
          tenantId: req.actor.tenantId,
          userId,
          companyIdsJson: body.companyIds ?? [],
          factoryIdsJson: body.factoryIds ?? [],
          departmentCodesJson: body.departmentCodes ?? [],
          warehouseIdsJson: body.warehouseIds ?? [],
          reportingManagerId: body.reportingManagerId ?? null,
          fieldAccessJson: body.fieldAccess ?? {},
          updatedBy: req.actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: 'USER_SCOPE_UPDATED',
        entityType: 'USER_SCOPE',
        entityId: saved.id,
        afterJson: body as Record<string, unknown>,
        correlationId: requestId,
      });
      return saved;
    });

    return { data, meta: { requestId } };
  }

  /**
   * "What Can This User Access?"
   */
  @Get('users/:id/effective-access')
  async getEffectiveAccess(@Req() req: AuthenticatedRequest, @Param('id') userId: string) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      this.resolveUserEffectiveAccess(tx, req.actor.tenantId, userId),
    );
    return { data, meta: { requestId } };
  }

  /**
   * "Why Is This User Allowed or Denied?"
   */
  @Post('users/:id/explain-access')
  async explainAccess(
    @Req() req: AuthenticatedRequest,
    @Param('id') userId: string,
    @Body() body: { permission: string; approvalAmount?: string; documentCreatorId?: string },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const effective = await this.resolveUserEffectiveAccess(tx, req.actor.tenantId, userId);
      const actor: AuthenticatedActor = {
        userId: effective.user.id,
        tenantId: req.actor.tenantId,
        email: effective.user.email,
        permissions: effective.effectivePermissions,
        recordScope: effective.recordScope,
        maxApprovalAmount: effective.maxApprovalAmount,
        sessionId: 'access-simulator',
      };
      return this.policy.evaluateAccess({
        actor,
        permission: body.permission,
        approvalAmount: body.approvalAmount,
        documentCreatorId: body.documentCreatorId,
      });
    });
    return { data, meta: { requestId } };
  }

  @Get('roles')
  async listRoles(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.role.findMany({
        where: { tenantId: req.actor.tenantId },
        include: { permissions: { select: { permissionKey: true, effect: true } } },
        orderBy: { code: 'asc' },
      }),
    );
    return { data, meta: { requestId } };
  }

  @Post('roles')
  async createRole(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      code: string;
      name: string;
      departmentCode?: string;
      description?: string;
      recordScope?: string;
      maxApprovalAmount?: string | null;
      cloneFromRoleId?: string;
      permissions?: Array<{ permissionKey: string; effect?: 'ALLOW' | 'DENY' }>;
    },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    if (!body.code?.trim() || !body.name?.trim()) {
      throw new DomainValidationException('Role code and name are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const roleId = newUuidV7();
      let permsToInsert = body.permissions ?? [];
      if (body.cloneFromRoleId && permsToInsert.length === 0) {
        const src = await tx.rolePermission.findMany({
          where: { tenantId: req.actor.tenantId, roleId: body.cloneFromRoleId },
        });
        permsToInsert = src.map((p) => ({ permissionKey: p.permissionKey, effect: p.effect as 'ALLOW' | 'DENY' }));
      }
      const created = await tx.role.create({
        data: {
          id: roleId,
          tenantId: req.actor.tenantId,
          code: body.code.trim().toUpperCase(),
          name: body.name.trim(),
          departmentCode: body.departmentCode ?? null,
          description: body.description ?? null,
          recordScope: body.recordScope ?? 'COMPANY',
          maxApprovalAmount: body.maxApprovalAmount ? body.maxApprovalAmount : null,
          createdBy: req.actor.userId,
          updatedBy: req.actor.userId,
        },
      });
      if (permsToInsert.length > 0) {
        await tx.rolePermission.createMany({
          data: permsToInsert.map((p) => ({
            id: newUuidV7(),
            tenantId: req.actor.tenantId,
            roleId,
            permissionKey: p.permissionKey,
            effect: p.effect ?? 'ALLOW',
          })),
          skipDuplicates: true,
        });
      }
      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: 'ROLE_CREATED',
        entityType: 'ROLE',
        entityId: roleId,
        afterJson: { code: created.code, count: permsToInsert.length },
        correlationId: requestId,
      });
      return created;
    });
    return { data, meta: { requestId } };
  }

  @Put('roles/:id/permissions')
  async updateRolePermissions(
    @Req() req: AuthenticatedRequest,
    @Param('id') roleId: string,
    @Body()
    body: {
      recordScope?: string;
      maxApprovalAmount?: string | null;
      departmentCode?: string | null;
      permissions: Array<{ permissionKey: string; effect: 'ALLOW' | 'DENY' }>;
    },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      await tx.role.update({
        where: { id: roleId },
        data: {
          ...(body.recordScope ? { recordScope: body.recordScope } : {}),
          ...(body.maxApprovalAmount !== undefined ? { maxApprovalAmount: body.maxApprovalAmount } : {}),
          ...(body.departmentCode !== undefined ? { departmentCode: body.departmentCode } : {}),
          updatedBy: req.actor.userId,
          version: { increment: 1 },
        },
      });
      await tx.rolePermission.deleteMany({ where: { tenantId: req.actor.tenantId, roleId } });
      if (body.permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: body.permissions.map((p) => ({
            id: newUuidV7(),
            tenantId: req.actor.tenantId,
            roleId,
            permissionKey: p.permissionKey,
            effect: p.effect,
          })),
          skipDuplicates: true,
        });
      }
      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: 'ROLE_PERMISSIONS_UPDATED',
        entityType: 'ROLE',
        entityId: roleId,
        afterJson: { count: body.permissions.length },
        correlationId: requestId,
      });
      return tx.role.findUnique({
        where: { id: roleId },
        include: { permissions: { select: { permissionKey: true, effect: true } } },
      });
    });
    return { data, meta: { requestId } };
  }

  @Get('delegations')
  async listDelegations(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.approvalDelegation.findMany({ where: { tenantId: req.actor.tenantId }, orderBy: { createdAt: 'desc' } }),
    );
    return { data, meta: { requestId } };
  }

  @Post('delegations')
  async createDelegation(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      delegatorId: string;
      delegateId: string;
      startsAt: string;
      endsAt: string;
      maxAmount?: string;
      reason: string;
    },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    if (body.delegatorId === body.delegateId) {
      throw new DomainValidationException('Delegator and delegate must be different users.');
    }
    if (!body.reason?.trim()) {
      throw new DomainValidationException('Delegation reason is required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const created = await tx.approvalDelegation.create({
        data: {
          id: newUuidV7(),
          tenantId: req.actor.tenantId,
          delegatorId: body.delegatorId,
          delegateId: body.delegateId,
          startsAt: new Date(body.startsAt),
          endsAt: new Date(body.endsAt),
          maxAmount: body.maxAmount ?? null,
          reason: body.reason.trim(),
          createdBy: req.actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: 'APPROVAL_DELEGATION_CREATED',
        entityType: 'APPROVAL_DELEGATION',
        entityId: created.id,
        afterJson: body as Record<string, unknown>,
        correlationId: requestId,
      });
      return created;
    });
    return { data, meta: { requestId } };
  }

  @Get('temporary-permissions')
  async listTempPermissions(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.temporaryPermission.findMany({ where: { tenantId: req.actor.tenantId }, orderBy: { createdAt: 'desc' } }),
    );
    return { data, meta: { requestId } };
  }

  @Post('temporary-permissions')
  async grantTempPermission(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      userId: string;
      permissionKey: string;
      reason: string;
      isBreakGlass?: boolean;
      expiresAt: string;
    },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    if (!body.reason?.trim() || !body.permissionKey?.trim()) {
      throw new DomainValidationException('Permission key and explicit reason are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const created = await tx.temporaryPermission.create({
        data: {
          id: newUuidV7(),
          tenantId: req.actor.tenantId,
          userId: body.userId,
          permissionKey: body.permissionKey.trim(),
          reason: body.reason.trim(),
          isBreakGlass: Boolean(body.isBreakGlass),
          startsAt: new Date(),
          expiresAt: new Date(body.expiresAt),
          grantedBy: req.actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: body.isBreakGlass ? 'BREAK_GLASS_ACCESS_GRANTED' : 'TEMPORARY_PERMISSION_GRANTED',
        entityType: 'TEMPORARY_PERMISSION',
        entityId: created.id,
        afterJson: body as Record<string, unknown>,
        reason: body.reason.trim(),
        correlationId: requestId,
      });
      return created;
    });
    return { data, meta: { requestId } };
  }

  @Post('temporary-permissions/:id/revoke')
  async revokeTempPermission(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const updated = await tx.temporaryPermission.update({
        where: { id },
        data: { revokedAt: new Date() },
      });
      await this.audit.recordEvent(tx, {
        tenantId: req.actor.tenantId,
        actorId: req.actor.userId,
        action: 'TEMPORARY_PERMISSION_REVOKED',
        entityType: 'TEMPORARY_PERMISSION',
        entityId: id,
        correlationId: requestId,
      });
      return updated;
    });
    return { data, meta: { requestId } };
  }

  @Get('access-review')
  async getAccessReview(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const users = await tx.user.findMany({
        where: { tenantId: req.actor.tenantId },
        include: { userRoles: { include: { role: { include: { permissions: true } } } } },
      });
      const now = new Date();
      const expiredTempGrants = await tx.temporaryPermission.count({
        where: { tenantId: req.actor.tenantId, expiresAt: { lt: now }, revokedAt: null },
      });

      const userReviews = users.map((u) => {
        const perms = Array.from(
          new Set(
            u.userRoles.flatMap((ur) =>
              ur.role.permissions.filter((p) => p.effect !== 'DENY').map((p) => p.permissionKey),
            ),
          ),
        );
        const conflicts = this.policy.detectSodConflicts(perms);
        return {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          isActive: u.isActive,
          roles: u.userRoles.map((ur) => ur.role.code),
          permissionCount: perms.length,
          sodConflicts: conflicts,
        };
      });

      return {
        totalUsers: users.length,
        inactiveUsers: users.filter((u) => !u.isActive).length,
        usersWithSodConflicts: userReviews.filter((r) => r.sodConflicts.length > 0).length,
        expiredUnrevokedTempGrants: expiredTempGrants,
        users: userReviews,
      };
    });
    return { data, meta: { requestId } };
  }

  @Post('users/:id/revoke-sessions')
  async revokeSessions(@Req() req: AuthenticatedRequest, @Param('id') userId: string) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.deviceSession.updateMany({
        where: { tenantId: req.actor.tenantId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    );
    return { data: { revoked: true }, meta: { requestId } };
  }

  @Get('superadmin/monitor')
  async getSuperAdminMonitor(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const now = new Date();
      const [
        totalUsers,
        activeUsers,
        totalRoles,
        activeSessions,
        activeDelegations,
        activeTempPerms,
        purchaseOrders,
        salesOrders,
        salesInvoices,
        productionOrders,
        stockLots,
        journalEntries,
        payrollRuns,
        qcInspections,
        openNcrs,
        gatePasses,
        recentAuditEvents,
      ] = await Promise.all([
        tx.user.count({ where: { tenantId: req.actor.tenantId } }),
        tx.user.count({ where: { tenantId: req.actor.tenantId, isActive: true } }),
        tx.role.count({ where: { tenantId: req.actor.tenantId, isActive: true } }),
        tx.deviceSession.count({
          where: { tenantId: req.actor.tenantId, revokedAt: null, expiresAt: { gt: now } },
        }),
        tx.approvalDelegation.count({
          where: { tenantId: req.actor.tenantId, isActive: true, endsAt: { gt: now } },
        }),
        tx.temporaryPermission.count({
          where: { tenantId: req.actor.tenantId, revokedAt: null, expiresAt: { gt: now } },
        }),
        tx.purchaseOrder.count({ where: { tenantId: req.actor.tenantId } }),
        tx.salesOrder.count({ where: { tenantId: req.actor.tenantId } }),
        tx.salesInvoice.count({ where: { tenantId: req.actor.tenantId } }),
        tx.productionOrder.count({ where: { tenantId: req.actor.tenantId } }),
        tx.stockBalance.count({ where: { tenantId: req.actor.tenantId, qtyOnHand: { gt: 0 } } }),
        tx.journalEntry.count({ where: { tenantId: req.actor.tenantId } }),
        tx.payrollRun.count({ where: { tenantId: req.actor.tenantId } }),
        tx.qcInspection.count({ where: { tenantId: req.actor.tenantId } }),
        tx.nonConformanceReport.count({
          where: { tenantId: req.actor.tenantId, status: { not: 'CLOSED' } },
        }),
        tx.gatePass.count({ where: { tenantId: req.actor.tenantId } }),
        tx.auditEvent.findMany({
          where: { tenantId: req.actor.tenantId },
          orderBy: { createdAt: 'desc' },
          take: 25,
          select: {
            id: true,
            actorId: true,
            action: true,
            entityType: true,
            entityId: true,
            createdAt: true,
          },
        }),
      ]);

      return {
        identity: {
          totalUsers,
          activeUsers,
          inactiveUsers: totalUsers - activeUsers,
          totalRoles,
          activeSessions,
          activeDelegations,
          activeTempPerms,
        },
        modules: {
          purchaseOrders,
          salesOrders,
          salesInvoices,
          productionOrders,
          stockLots,
          journalEntries,
          payrollRuns,
          qcInspections,
          openNcrs,
          gatePasses,
        },
        recentAuditEvents,
      };
    });
    return { data, meta: { requestId } };
  }
}
