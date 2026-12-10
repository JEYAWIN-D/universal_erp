import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';

@Injectable()
export class MaintenanceDocsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
  ) {}

  async createWorkOrder(
    actor: AuthenticatedActor,
    input: { companyId: string; assetId: string; type: 'PREVENTIVE' | 'BREAKDOWN'; notes?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'maintenance.work_orders.wo.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) throw new NotFoundException({ code: 'FISCAL_YEAR_NOT_FOUND', detail: 'Fiscal year not found.' });

      const docNo = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'MAINTENANCE_WO',
        fiscalYearId: fy.id,
      });

      const wo = await tx.maintenanceWorkOrder.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          assetId: input.assetId,
          documentNumber: docNo,
          type: input.type,
          status: 'PLANNED',
          notes: input.notes ?? null,
          createdBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'MAINTENANCE_WO_CREATED',
        entityType: 'MAINTENANCE_WO',
        entityId: wo.id,
        afterJson: { documentNumber: docNo, type: input.type },
        correlationId,
      });

      return wo;
    });
  }

  async completeWorkOrder(
    actor: AuthenticatedActor,
    woId: string,
    input: { downtimeHours: string; spareCost: string },
  ) {
    this.policy.assertCan({ actor, permission: 'maintenance.work_orders.wo.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const wo = await tx.maintenanceWorkOrder.findFirst({ where: { tenantId: actor.tenantId, id: woId } });
      if (!wo) throw new NotFoundException({ code: 'WO_NOT_FOUND', detail: 'Maintenance work order not found.' });

      return tx.maintenanceWorkOrder.update({
        where: { id: wo.id },
        data: {
          status: 'COMPLETED',
          downtimeHours: input.downtimeHours,
          spareCost: input.spareCost,
          completedAt: new Date(),
        },
      });
    });
  }

  async registerDocumentVersion(
    actor: AuthenticatedActor,
    input: {
      documentNumber: string;
      category: string;
      title: string;
      ownerModule: string;
      ownerRecordId?: string;
      fileObjectId?: string;
      expiresAt?: string;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const latest = await tx.documentRecord.findFirst({
        where: { tenantId: actor.tenantId, documentNumber: input.documentNumber },
        orderBy: { versionNo: 'desc' },
      });

      return tx.documentRecord.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          documentNumber: input.documentNumber,
          category: input.category,
          title: input.title,
          ownerModule: input.ownerModule,
          ownerRecordId: input.ownerRecordId ?? null,
          fileObjectId: input.fileObjectId ?? null,
          versionNo: (latest?.versionNo ?? 0) + 1,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          uploadedBy: actor.userId,
        },
      });
    });
  }

  async listDocuments(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.documentRecord.findMany({ where: { tenantId: actor.tenantId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    );
  }
}
