import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from './policy.service.js';
import { AuthService } from './auth.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('User Management & RBAC')
@ApiBearerAuth()
@Controller('api/v1/iam')
export class UsersController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly auth: AuthService,
  ) {}

  @Get('users')
  async listUsers(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.user.findMany({
        where: { tenantId: req.actor.tenantId },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          mfaEnabled: true,
          createdAt: true,
          userRoles: { include: { role: { select: { id: true, code: true, name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
    return { data, meta: { requestId } };
  }

  @Post('users')
  async createUser(
    @Req() req: AuthenticatedRequest,
    @Body() body: { email: string; fullName: string; password: string; roleId: string },
  ) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.create' });
    const passwordHash = await this.auth.hashPassword(body.password);
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';

    const user = await withTenantTransaction(this.prisma, req.actor.tenantId, async (tx) => {
      const userId = newUuidV7();
      const created = await tx.user.create({
        data: {
          id: userId,
          tenantId: req.actor.tenantId,
          email: body.email.toLowerCase(),
          fullName: body.fullName,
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
      return created;
    });

    return { data: user, meta: { requestId } };
  }

  @Get('roles')
  async listRoles(@Req() req: AuthenticatedRequest) {
    this.policy.assertCan({ actor: req.actor, permission: 'iam.users.user.read' });
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.role.findMany({
        where: { tenantId: req.actor.tenantId },
        include: { permissions: { select: { permissionKey: true } } },
        orderBy: { code: 'asc' },
      }),
    );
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
}
