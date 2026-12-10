import { describe, it, expect } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';

describe('AuthController (Argon2id Login, Rotating Refresh & Reuse Detection)', () => {
  it('logs in, rotates refresh token, and revokes entire family on token reuse', async () => {
    const authService = new AuthService();
    const passwordHash = await authService.hashPassword('Password123!');
    const sessions = new Map<string, any>();

    const userRecord = {
      id: 'user-1',
      tenantId: 'tenant-1',
      email: 'admin@nilgiri.example.com',
      passwordHash,
      mfaEnabled: false,
      isActive: true,
      lockedUntil: null,
      userRoles: [
        {
          role: {
            recordScope: 'COMPANY',
            maxApprovalAmount: null,
            permissions: [{ permissionKey: 'procurement.orders.purchase_order.read' }],
          },
        },
      ],
    };

    const mockTx: any = {
      $executeRaw: async () => 1,
      user: { findFirst: async () => userRecord },
      deviceSession: {
        create: async ({ data }: any) => {
          const rec = { ...data, revokedAt: null, user: userRecord };
          sessions.set(data.id, rec);
          return rec;
        },
        findFirst: async ({ where }: any) => {
          for (const s of sessions.values()) {
            if (s.refreshTokenHash === where.refreshTokenHash) return s;
          }
          return null;
        },
        update: async ({ where, data }: any) => {
          const s = sessions.get(where.id);
          Object.assign(s, data);
          return s;
        },
        updateMany: async ({ where, data }: any) => {
          for (const s of sessions.values()) {
            if (s.familyId === where.familyId && s.revokedAt === null) {
              Object.assign(s, data);
            }
          }
        },
      },
    };

    const mockPrisma: any = {
      tenant: { findUnique: async () => ({ id: 'tenant-1', slug: 'nilgiri-estates', name: 'Nilgiri', status: 'ACTIVE' }) },
      $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx),
    };

    const controller = new AuthController(mockPrisma, authService);
    const req: any = { headers: { 'x-request-id': 'req-1' } };

    // 1. Login
    const loginRes = await controller.login(req, {
      tenantSlug: 'nilgiri-estates',
      email: 'admin@nilgiri.example.com',
      password: 'Password123!',
    });
    expect(loginRes.data.accessToken).toBeTruthy();
    const firstRefresh = loginRes.data.refreshToken;

    // 2. Rotate refresh token
    const refreshRes = await controller.refresh(req, {
      tenantId: 'tenant-1',
      refreshToken: firstRefresh,
    });
    expect(refreshRes.data.refreshToken).not.toBe(firstRefresh);

    // 3. Replay firstRefresh -> triggers reuse detection and revokes the new session too!
    await expect(
      controller.refresh(req, { tenantId: 'tenant-1', refreshToken: firstRefresh }),
    ).rejects.toThrow(UnauthorizedException);

    // Every session in the family is now revoked
    for (const s of sessions.values()) {
      expect(s.revokedAt).not.toBeNull();
    }
  });
});
