import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

@Injectable()
export class GovernanceService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async createEngagement(
    actor: AuthenticatedActor,
    input: { companyId: string; periodCode: string; title: string; scopeModule: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'governance.auditor.engagement.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const engagement = await tx.auditEngagement.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          periodCode: input.periodCode,
          title: input.title,
          scopeModule: input.scopeModule,
          status: 'IN_PROGRESS',
          auditorId: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'AUDIT_ENGAGEMENT_STARTED',
        entityType: 'AUDIT_ENGAGEMENT',
        entityId: engagement.id,
        afterJson: { title: input.title, scopeModule: input.scopeModule, periodCode: input.periodCode },
        correlationId,
      });

      return engagement;
    });
  }

  async addFinding(
    actor: AuthenticatedActor,
    engagementId: string,
    input: { severity: 'S1' | 'S2' | 'S3' | 'S4'; title: string; rootCause: string; capaAction: string },
  ) {
    this.policy.assertCan({ actor, permission: 'governance.auditor.finding.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const engagement = await tx.auditEngagement.findFirst({
        where: { tenantId: actor.tenantId, id: engagementId },
      });
      if (!engagement) {
        throw new NotFoundException({ code: 'ENGAGEMENT_NOT_FOUND', detail: 'Audit engagement not found.' });
      }
      if (engagement.status === 'SIGNED_OFF') {
        throw new DomainConflictException('Cannot add findings to a signed-off audit engagement.');
      }

      return tx.auditFinding.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          engagementId,
          severity: input.severity,
          title: input.title,
          rootCause: input.rootCause,
          capaAction: input.capaAction,
          status: 'OPEN',
        },
      });
    });
  }

  async signOffEngagement(actor: AuthenticatedActor, engagementId: string, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'governance.auditor.engagement.signoff' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const engagement = await tx.auditEngagement.findFirst({
        where: { tenantId: actor.tenantId, id: engagementId },
        include: { findings: true },
      });
      if (!engagement) {
        throw new NotFoundException({ code: 'ENGAGEMENT_NOT_FOUND', detail: 'Audit engagement not found.' });
      }

      const openCritical = engagement.findings.filter(
        (f) => f.status === 'OPEN' && (f.severity === 'S1' || f.severity === 'S2'),
      );
      if (openCritical.length > 0) {
        throw new DomainConflictException(
          `Cannot sign off engagement with ${openCritical.length} open S1/S2 findings.`,
          undefined,
          'OPEN_CRITICAL_FINDINGS',
        );
      }

      const signed = await tx.auditEngagement.update({
        where: { id: engagement.id },
        data: { status: 'SIGNED_OFF', signedOffAt: new Date() },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'AUDIT_ENGAGEMENT_SIGNED_OFF',
        entityType: 'AUDIT_ENGAGEMENT',
        entityId: engagement.id,
        afterJson: { signedOffAt: signed.signedOffAt },
        correlationId,
      });

      return signed;
    });
  }

  async configureSso(
    actor: AuthenticatedActor,
    input: { protocol: 'OIDC' | 'SAML'; issuerUrl: string; clientId: string; isEnabled: boolean },
  ) {
    this.policy.assertCan({ actor, permission: 'governance.sso.config.manage' });

    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.ssoProviderConfig.upsert({
        where: { tenantId_protocol: { tenantId: actor.tenantId, protocol: input.protocol } },
        create: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          protocol: input.protocol,
          issuerUrl: input.issuerUrl,
          clientId: input.clientId,
          isEnabled: input.isEnabled,
        },
        update: {
          issuerUrl: input.issuerUrl,
          clientId: input.clientId,
          isEnabled: input.isEnabled,
        },
      }),
    );
  }

  async registerMobileDevice(
    actor: AuthenticatedActor,
    input: { deviceName: string; pushToken: string },
  ) {
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.deviceSession.updateMany({
        where: { tenantId: actor.tenantId, id: actor.sessionId, userId: actor.userId },
        data: { deviceName: input.deviceName, pushToken: input.pushToken },
      }),
    );
  }

  /**
   * Mobile-ready delta sync endpoint returning upserts and tombstones since `updatedSince` (Part 5).
   */
  async getMobileDelta(actor: AuthenticatedActor, updatedSinceIso: string) {
    this.policy.assertCan({ actor, permission: 'procurement.orders.purchase_order.read' });
    const since = new Date(updatedSinceIso);

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const upserts = await tx.purchaseOrder.findMany({
        where: { tenantId: actor.tenantId, updatedAt: { gte: since } },
        select: { id: true, documentNumber: true, draftNumber: true, status: true, totalAmount: true, updatedAt: true, version: true },
        take: 100,
      });

      const tombstones = await tx.syncTombstone.findMany({
        where: { tenantId: actor.tenantId, entityType: 'PURCHASE_ORDER', deletedAt: { gte: since } },
        select: { entityId: true, deletedAt: true },
        take: 100,
      });

      return {
        syncTimestamp: new Date().toISOString(),
        upserts,
        tombstones,
      };
    });
  }

  async listEngagements(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'governance.auditor.engagement.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.auditEngagement.findMany({
        where: { tenantId: actor.tenantId },
        include: { findings: true },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    );
  }

  /**
   * Admin-only System Health & Observability Dashboard (Section 41).
   */
  async getSystemHealth(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'audit.events.audit_event.read' });
    const started = Date.now();
    const staleCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      await tx.$queryRaw`SELECT 1`;
      const dbLatencyMs = Date.now() - started;

      const [pendingOutbox, failedOutbox, activeDevices, staleDevices, storedFiles, recentSecurityEvents] =
        await Promise.all([
          tx.outboxEvent.count({ where: { tenantId: actor.tenantId, processedAt: null } }),
          tx.outboxEvent.count({
            where: { tenantId: actor.tenantId, processedAt: null, createdAt: { lt: staleCutoff } },
          }),
          tx.deviceSession.count({ where: { tenantId: actor.tenantId, revokedAt: null } }),
          tx.deviceSession.count({
            where: { tenantId: actor.tenantId, revokedAt: null, createdAt: { lt: staleCutoff } },
          }),
          tx.fileObject.count({ where: { tenantId: actor.tenantId } }),
          tx.auditEvent.count({
            where: {
              tenantId: actor.tenantId,
              createdAt: { gte: staleCutoff },
              action: { in: ['LOGIN_FAILED', 'PERMISSION_DENIED'] },
            },
          }),
        ]);

      return {
        status: failedOutbox > 0 ? 'DEGRADED' : 'HEALTHY',
        dbLatencyMs,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        outbox: { pending: pendingOutbox, failed: failedOutbox },
        devices: { active: activeDevices, staleUnsynced24h: staleDevices },
        storedFiles,
        securityEvents24h: recentSecurityEvents,
        checkedAt: new Date().toISOString(),
      };
    });
  }
}
