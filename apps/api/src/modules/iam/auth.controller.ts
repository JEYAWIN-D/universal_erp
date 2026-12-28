import { Body, Controller, HttpCode, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor, RecordScope } from '@custom-erp/shared-types';
import { loginSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { AuthService } from './auth.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

@ApiTags('Authentication')
@Controller('api/v1')
export class AuthController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService,
  ) {}

  @Post('auth/login')
  @HttpCode(200)
  async login(@Req() req: Request, @Body() body: unknown) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException(
        'Invalid login credentials format.',
        parsed.error.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID_INPUT', message: i.message })),
      );
    }

    const { tenantSlug, email, password, totpCode, deviceName } = parsed.data;
    let tenant = tenantSlug
      ? await this.prisma.tenant.findUnique({ where: { slug: tenantSlug } })
      : null;
    if (!tenant) {
      const matchedUser = await this.prisma.user.findFirst({
        where: { email: email.toLowerCase(), isActive: true },
        select: { tenantId: true },
      });
      if (matchedUser) {
        tenant = await this.prisma.tenant.findUnique({ where: { id: matchedUser.tenantId } });
      }
    }
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', detail: 'Invalid email or password.' });
    }

    const result = await withTenantTransaction(this.prisma, tenant.id, async (tx) => {
      const user = await tx.user.findFirst({
        where: { tenantId: tenant.id, email: email.toLowerCase() },
        include: {
          userRoles: {
            include: {
              role: { include: { permissions: true } },
            },
          },
        },
      });

      if (!user || !user.isActive) {
        throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', detail: 'Invalid tenant, email, or password.' });
      }
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        throw new UnauthorizedException({ code: 'ACCOUNT_LOCKED', detail: 'Account is temporarily locked. Try again later.' });
      }

      const valid = await this.auth.verifyPassword(user.passwordHash, password);
      if (!valid) {
        throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', detail: 'Invalid tenant, email, or password.' });
      }

      if (user.mfaEnabled && user.totpSecret) {
        if (!totpCode || !this.auth.verifyTotp(user.totpSecret, totpCode)) {
          throw new UnauthorizedException({ code: 'MFA_REQUIRED', detail: 'Valid 6-digit TOTP MFA code is required.' });
        }
      }

      const now = new Date();
      const activeRoles = user.userRoles.map((ur) => ur.role).filter((r) => r.isActive);
      const allowSet = new Set<string>();
      const denySet = new Set<string>();

      for (const r of activeRoles) {
        for (const p of r.permissions) {
          if (p.effect === 'DENY') {
            denySet.add(p.permissionKey);
          } else {
            allowSet.add(p.permissionKey);
          }
        }
      }

      const tempPerms = tx.temporaryPermission
        ? await tx.temporaryPermission.findMany({
            where: {
              tenantId: tenant.id,
              userId: user.id,
              revokedAt: null,
              startsAt: { lte: now },
              expiresAt: { gt: now },
            },
          })
        : [];
      for (const tp of tempPerms) {
        allowSet.add(tp.permissionKey);
      }

      const delegations = tx.approvalDelegation
        ? await tx.approvalDelegation.findMany({
            where: {
              tenantId: tenant.id,
              delegateId: user.id,
              isActive: true,
              startsAt: { lte: now },
              endsAt: { gt: now },
            },
          })
        : [];
      if (delegations.length > 0) {
        const delegatorIds = delegations.map((d) => d.delegatorId);
        const delegatorRoles = await tx.userRole.findMany({
          where: { tenantId: tenant.id, userId: { in: delegatorIds } },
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

      // Explicit DENY always overrides ALLOW
      for (const d of denySet) {
        allowSet.delete(d);
      }

      const permissions = Array.from(allowSet);
      const primaryRole = activeRoles[0] ?? user.userRoles[0]?.role;
      const sessionId = newUuidV7();
      const familyId = newUuidV7();
      const rawRefresh = randomBytes(32).toString('hex');

      await tx.deviceSession.create({
        data: {
          id: sessionId,
          tenantId: tenant.id,
          userId: user.id,
          deviceName,
          refreshTokenHash: hashToken(rawRefresh),
          familyId,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      const actor: AuthenticatedActor = {
        userId: user.id,
        tenantId: tenant.id,
        email: user.email,
        permissions,
        recordScope: (primaryRole?.recordScope as RecordScope) ?? 'OWN',
        maxApprovalAmount: primaryRole?.maxApprovalAmount?.toString() ?? null,
        sessionId,
      };

      const accessToken = await this.auth.issueAccessToken(actor);
      return { accessToken, refreshToken: rawRefresh, actor, tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name } };
    });

    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: result, meta: { requestId } };
  }

  /**
   * Rotating refresh token with reuse detection (Part 3).
   * If a revoked refresh token is replayed, the entire session family is revoked.
   */
  @Post('auth/refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Body() body: { tenantId: string; refreshToken: string }) {
    if (!body?.tenantId || !body?.refreshToken) {
      throw new DomainValidationException('tenantId and refreshToken are required.');
    }

    const tokenHash = hashToken(body.refreshToken);
    const result = await withTenantTransaction(this.prisma, body.tenantId, async (tx) => {
      const session = await tx.deviceSession.findFirst({
        where: { tenantId: body.tenantId, refreshTokenHash: tokenHash },
        include: {
          user: {
            include: {
              userRoles: { include: { role: { include: { permissions: true } } } },
            },
          },
        },
      });

      if (!session) {
        throw new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', detail: 'Refresh token is invalid.' });
      }

      if (session.revokedAt !== null) {
        // Reuse detected! Revoke entire token family immediately.
        await tx.deviceSession.updateMany({
          where: { tenantId: body.tenantId, familyId: session.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException({
          code: 'REFRESH_TOKEN_REUSE_DETECTED',
          detail: 'Refresh token reuse detected. All sessions in this family have been revoked.',
        });
      }

      if (session.expiresAt < new Date()) {
        throw new UnauthorizedException({ code: 'REFRESH_TOKEN_EXPIRED', detail: 'Refresh token has expired.' });
      }

      await tx.deviceSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });

      const newSessionId = newUuidV7();
      const newRawRefresh = randomBytes(32).toString('hex');
      await tx.deviceSession.create({
        data: {
          id: newSessionId,
          tenantId: body.tenantId,
          userId: session.userId,
          deviceName: session.deviceName,
          pushToken: session.pushToken,
          refreshTokenHash: hashToken(newRawRefresh),
          familyId: session.familyId,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      const permissions = Array.from(
        new Set(session.user.userRoles.flatMap((ur) => ur.role.permissions.map((p) => p.permissionKey))),
      );
      const primaryRole = session.user.userRoles[0]?.role;

      const actor: AuthenticatedActor = {
        userId: session.user.id,
        tenantId: body.tenantId,
        email: session.user.email,
        permissions,
        recordScope: (primaryRole?.recordScope as RecordScope) ?? 'OWN',
        maxApprovalAmount: primaryRole?.maxApprovalAmount?.toString() ?? null,
        sessionId: newSessionId,
      };

      return {
        accessToken: await this.auth.issueAccessToken(actor),
        refreshToken: newRawRefresh,
        actor,
      };
    });

    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: result, meta: { requestId } };
  }

  @Post('auth/logout')
  @ApiBearerAuth()
  @HttpCode(200)
  async logout(@Req() req: AuthenticatedRequest) {
    await withTenantTransaction(this.prisma, req.actor.tenantId, (tx) =>
      tx.deviceSession.updateMany({
        where: { tenantId: req.actor.tenantId, id: req.actor.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    );
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: { loggedOut: true }, meta: { requestId } };
  }

  /**
   * Isolated Platform Founder Login (Part 6 & Blocking Question #4).
   */
  @Post('platform/login')
  @HttpCode(200)
  async platformLogin(
    @Req() req: Request,
    @Body() body: { email: string; password: string; totpCode?: string },
  ) {
    const expectedEmail = process.env['PLATFORM_FOUNDER_EMAIL'] ?? 'founder@custom-erp.local';
    const expectedPassword = process.env['PLATFORM_FOUNDER_PASSWORD'] ?? 'Founder@12345';

    if (!body?.email || !body?.password || body.email !== expectedEmail || body.password !== expectedPassword) {
      throw new UnauthorizedException({ code: 'INVALID_PLATFORM_CREDENTIALS', detail: 'Invalid founder credentials.' });
    }

    const actor: AuthenticatedActor = {
      userId: '0193f1a0-0000-7000-8000-000000000000',
      tenantId: 'platform',
      email: expectedEmail,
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
      sessionId: newUuidV7(),
    };

    const accessToken = await this.auth.issueAccessToken(actor);
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: { accessToken, actor }, meta: { requestId } };
  }
}
