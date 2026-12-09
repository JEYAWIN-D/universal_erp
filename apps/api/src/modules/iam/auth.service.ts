import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { SignJWT, jwtVerify } from 'jose';
import { authenticator } from 'otplib';
import type { AuthenticatedActor } from '@custom-erp/shared-types';

@Injectable()
export class AuthService {
  private readonly jwtSecret: Uint8Array;

  constructor() {
    const secret = process.env['JWT_SECRET'] ?? 'dev-only-secret-change-in-production-32chars';
    this.jwtSecret = new TextEncoder().encode(secret);
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verifyPassword(hash: string, password: string): Promise<boolean> {
    return argon2.verify(hash, password);
  }

  verifyTotp(secret: string, token: string): boolean {
    return authenticator.verify({ token, secret });
  }

  async issueAccessToken(actor: AuthenticatedActor): Promise<string> {
    return new SignJWT({
      sub: actor.userId,
      tenantId: actor.tenantId,
      email: actor.email,
      permissions: actor.permissions,
      recordScope: actor.recordScope,
      maxApprovalAmount: actor.maxApprovalAmount,
      sessionId: actor.sessionId,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(this.jwtSecret);
  }

  async verifyAccessToken(token: string): Promise<AuthenticatedActor> {
    try {
      const { payload } = await jwtVerify(token, this.jwtSecret);
      return {
        userId: String(payload.sub),
        tenantId: String(payload['tenantId']),
        email: String(payload['email']),
        permissions: Array.isArray(payload['permissions'])
          ? payload['permissions'].map(String)
          : [],
        recordScope: (payload['recordScope'] as AuthenticatedActor['recordScope']) ?? 'OWN',
        maxApprovalAmount:
          typeof payload['maxApprovalAmount'] === 'string'
            ? payload['maxApprovalAmount']
            : null,
        sessionId: String(payload['sessionId']),
      };
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        detail: 'Access token is invalid or expired.',
      });
    }
  }
}
