import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { newUuidV7, type TenantTransactionClient, Prisma } from '@custom-erp/db';

export interface RecordAuditInput {
  tenantId: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeJson?: unknown;
  afterJson?: unknown;
  reason?: string;
  ipAddress?: string;
  deviceId?: string;
  correlationId?: string;
}

@Injectable()
export class AuditService {
  async recordEvent(tx: TenantTransactionClient, input: RecordAuditInput) {
    const prev = await tx.auditEvent.findFirst({
      where: { tenantId: input.tenantId },
      orderBy: { createdAt: 'desc' },
      select: { rowHash: true },
    });

    const prevHash = prev?.rowHash ?? 'GENESIS';
    const id = newUuidV7();
    const payloadToHash = JSON.stringify({
      id,
      tenantId: input.tenantId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeJson: input.beforeJson ?? null,
      afterJson: input.afterJson ?? null,
      reason: input.reason ?? null,
      prevHash,
    });
    const rowHash = createHash('sha256').update(payloadToHash).digest('hex');

    return tx.auditEvent.create({
      data: {
        id,
        tenantId: input.tenantId,
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        beforeJson: (input.beforeJson as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        afterJson: (input.afterJson as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        reason: input.reason,
        ipAddress: input.ipAddress,
        deviceId: input.deviceId,
        correlationId: input.correlationId ?? newUuidV7(),
        prevHash,
        rowHash,
      },
    });
  }

  async linkDocuments(
    tx: TenantTransactionClient,
    params: {
      tenantId: string;
      sourceType: string;
      sourceId: string;
      targetType: string;
      targetId: string;
      linkType: string;
    },
  ) {
    return tx.documentLink.create({
      data: {
        id: newUuidV7(),
        ...params,
      },
    });
  }
}
