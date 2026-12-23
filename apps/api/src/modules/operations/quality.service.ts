import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

export interface QcParameterSpec {
  name: string;
  minVal: number;
  maxVal: number;
  unit: string;
}

@Injectable()
export class QualityService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
  ) {}

  async listTemplates(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.qcTemplate.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { code: 'asc' },
      }),
    );
  }

  async createTemplate(
    actor: AuthenticatedActor,
    input: { code: string; name: string; stage: string; itemId?: string; parameters: QcParameterSpec[] },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'qc.inspections.inspection.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const created = await tx.qcTemplate.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          code: input.code.toUpperCase(),
          name: input.name,
          stage: input.stage,
          itemId: input.itemId ?? null,
          parametersJson: input.parameters as never,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'QC_TEMPLATE_CREATED',
        entityType: 'QC_TEMPLATE',
        entityId: created.id,
        afterJson: { code: created.code, stage: created.stage },
        correlationId,
      });
      return created;
    });
  }

  async inspectAndTransition(
    actor: AuthenticatedActor,
    input: {
      warehouseId: string;
      itemId: string;
      batchNo?: string;
      sampleQty: string;
      stage: 'INCOMING' | 'IN_PROCESS' | 'FINAL' | 'PACKING' | 'PRE_DISPATCH' | 'RETURN';
      templateId?: string;
      readings?: Record<string, number>;
      result?: 'PASSED' | 'CONDITIONAL' | 'REJECTED' | 'REWORK';
      capaNote?: string;
      rootCause?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'qc.inspections.inspection.create' });
    const qty = new Decimal(input.sampleQty);
    if (qty.lte(0)) {
      throw new DomainValidationException('Inspection quantity must be greater than zero.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      let computedResult = input.result ?? 'PASSED';
      if (input.templateId && input.readings) {
        const tpl = await tx.qcTemplate.findFirst({
          where: { tenantId: actor.tenantId, id: input.templateId },
        });
        if (tpl && Array.isArray(tpl.parametersJson)) {
          const specs = tpl.parametersJson as unknown as QcParameterSpec[];
          const outOfSpec = specs.some((s) => {
            const val = input.readings?.[s.name];
            return val === undefined || val < s.minVal || val > s.maxVal;
          });
          if (outOfSpec && computedResult === 'PASSED') {
            computedResult = 'REJECTED';
          }
        }
      }

      const batchNo = input.batchNo ?? '';
      const inspection = await tx.qcInspection.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          sampleQty: qty.toFixed(6),
          stage: input.stage,
          templateId: input.templateId ?? null,
          readingsJson: (input.readings ?? null) as never,
          result: computedResult,
          capaNote: input.capaNote ?? null,
          inspectedBy: actor.userId,
        },
      });

      // Find pending/quarantined stock to transition automatically
      const pendingBalance = await tx.stockBalance.findFirst({
        where: {
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          stockStatus: { in: ['QC_PENDING', 'QUARANTINE'] },
          qtyOnHand: { gte: qty.toFixed(6) },
        },
      });

      if (pendingBalance) {
        const unitCost = pendingBalance.avgUnitCost.toString();
        await this.inventory.recordMovement(tx, {
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          stockStatus: pendingBalance.stockStatus,
          qtyDelta: qty.negated().toFixed(6),
          unitCost,
          sourceDocType: 'QC_INSPECTION',
          sourceDocId: inspection.id,
          actorId: actor.userId,
        });

        const targetStatus =
          computedResult === 'PASSED' || computedResult === 'CONDITIONAL' ? 'AVAILABLE' : 'REJECTED';

        await this.inventory.recordMovement(tx, {
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          stockStatus: targetStatus,
          qtyDelta: qty.toFixed(6),
          unitCost,
          sourceDocType: 'QC_INSPECTION',
          sourceDocId: inspection.id,
          actorId: actor.userId,
        });
      }

      let ncr = null;
      if (computedResult === 'REJECTED' || computedResult === 'REWORK') {
        ncr = await tx.nonConformanceReport.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            ncrNumber: `NCR-${Date.now().toString().slice(-6)}`,
            qcInspectionId: inspection.id,
            itemId: input.itemId,
            warehouseId: input.warehouseId,
            batchNo,
            qty: qty.toFixed(6),
            rootCause: input.rootCause ?? input.capaNote ?? null,
            status: 'OPEN',
            createdBy: actor.userId,
          },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: `QC_${input.stage}_${computedResult}`,
        entityType: 'QC_INSPECTION',
        entityId: inspection.id,
        afterJson: {
          stage: input.stage,
          result: computedResult,
          ncrId: ncr?.id ?? null,
          stockTransitioned: Boolean(pendingBalance),
        },
        correlationId,
      });

      return { inspection, ncr };
    });
  }

  async listNcrs(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.nonConformanceReport.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async updateNcrCapa(
    actor: AuthenticatedActor,
    ncrId: string,
    input: {
      rootCause?: string;
      correctiveAction?: string;
      preventiveAction?: string;
      status: 'CAPA_ASSIGNED' | 'VERIFIED' | 'CLOSED';
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'qc.inspections.inspection.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.nonConformanceReport.findFirst({
        where: { tenantId: actor.tenantId, id: ncrId },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'NCR_NOT_FOUND', detail: 'NCR was not found.' });
      }
      const updated = await tx.nonConformanceReport.update({
        where: { id: existing.id },
        data: {
          rootCause: input.rootCause ?? existing.rootCause,
          correctiveAction: input.correctiveAction ?? existing.correctiveAction,
          preventiveAction: input.preventiveAction ?? existing.preventiveAction,
          status: input.status,
          ...(input.status === 'CLOSED' ? { closedBy: actor.userId, closedAt: new Date() } : {}),
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'NCR_CAPA_UPDATED',
        entityType: 'NON_CONFORMANCE_REPORT',
        entityId: updated.id,
        afterJson: { status: updated.status },
        correlationId,
      });
      return updated;
    });
  }
}
