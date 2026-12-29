import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';

export interface DynamicFormField {
  key: string;
  label: string;
  type: string;
  placeholder?: string;
  helpText?: string;
  defaultValue?: string;
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  precision?: number;
  unit?: string;
  options?: string[];
  formula?: string;
  conditionalFieldKey?: string;
  conditionalOperator?: 'equals' | 'not_equals' | 'contains';
  conditionalValue?: string;
  conditionalRequired?: boolean;
  repeatableColumns?: string[];
  displayOrder: number;
}

@Injectable()
export class UniversalProductionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  private assertOpsRead(actor: AuthenticatedActor) {
    const allowed = [
      'production.orders.production_order.create',
      'production.orders.production_order.complete',
      'qc.inspections.inspection.create',
      'inventory.stock.balance.read',
      'system.superadmin.full_control',
    ].some((p) => this.policy.evaluateAccess({ actor, permission: p }).allowed);
    if (!allowed) {
      this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    }
  }

  // =========================================================================
  // 1. DYNAMIC PRODUCTION FORM BUILDER
  // =========================================================================

  async listForms(actor: AuthenticatedActor) {
    this.assertOpsRead(actor);
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionFormTemplate.findMany({
        where: { tenantId: actor.tenantId },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
        orderBy: { updatedAt: 'desc' },
      }),
    );
  }

  async createForm(
    actor: AuthenticatedActor,
    input: {
      companyId: string;
      code: string;
      name: string;
      description?: string;
      departmentCode?: string;
      stageCode?: string;
      itemCategory?: string;
      machineCategory?: string;
      fields?: DynamicFormField[];
    },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    if (!input.code?.trim() || !input.name?.trim()) {
      throw new DomainValidationException('Form code and name are required.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.productionFormTemplate.findFirst({
        where: { tenantId: actor.tenantId, code: input.code.trim().toUpperCase() },
      });
      if (existing) {
        throw new DomainConflictException(`Form code ${input.code} already exists.`, 1, 'DUPLICATE_FORM_CODE');
      }

      const templateId = newUuidV7();
      const versionId = newUuidV7();
      const created = await tx.productionFormTemplate.create({
        data: {
          id: templateId,
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          description: input.description ?? null,
          departmentCode: input.departmentCode ?? null,
          stageCode: input.stageCode ?? null,
          itemCategory: input.itemCategory ?? null,
          machineCategory: input.machineCategory ?? null,
          status: 'DRAFT',
          activeVersionNo: 1,
          createdBy: actor.userId,
          versions: {
            create: {
              id: versionId,
              tenantId: actor.tenantId,
              versionNo: 1,
              status: 'DRAFT',
              fieldsJson: (input.fields ?? []) as any,
              createdBy: actor.userId,
            },
          },
        },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PRODUCTION_FORM_CREATED',
        entityType: 'PRODUCTION_FORM_TEMPLATE',
        entityId: created.id,
        afterJson: { code: created.code, name: created.name },
      });

      return created;
    });
  }

  async updateFormFields(
    actor: AuthenticatedActor,
    templateId: string,
    input: {
      name?: string;
      description?: string;
      departmentCode?: string;
      stageCode?: string;
      fields: DynamicFormField[];
    },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const tpl = await tx.productionFormTemplate.findFirst({
        where: { tenantId: actor.tenantId, id: templateId },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
      });
      if (!tpl) throw new NotFoundException('Production form template not found.');

      const latest = tpl.versions[0];
      if (!latest || latest.status === 'PUBLISHED') {
        const nextVer = (latest?.versionNo ?? 0) + 1;
        await tx.productionFormVersion.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            templateId: tpl.id,
            versionNo: nextVer,
            status: 'DRAFT',
            fieldsJson: input.fields as any,
            createdBy: actor.userId,
          },
        });
      } else {
        await tx.productionFormVersion.update({
          where: { id: latest.id },
          data: { fieldsJson: input.fields as any },
        });
      }

      return tx.productionFormTemplate.update({
        where: { id: tpl.id },
        data: {
          ...(input.name ? { name: input.name.trim() } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.departmentCode !== undefined ? { departmentCode: input.departmentCode } : {}),
          ...(input.stageCode !== undefined ? { stageCode: input.stageCode } : {}),
        },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
      });
    });
  }

  async publishForm(actor: AuthenticatedActor, templateId: string) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const tpl = await tx.productionFormTemplate.findFirst({
        where: { tenantId: actor.tenantId, id: templateId },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
      });
      if (!tpl || tpl.versions.length === 0) throw new NotFoundException('Production form not found.');

      const latest = tpl.versions[0]!;
      await tx.productionFormVersion.update({
        where: { id: latest.id },
        data: { status: 'PUBLISHED', publishedAt: new Date() },
      });

      const updated = await tx.productionFormTemplate.update({
        where: { id: tpl.id },
        data: { status: 'PUBLISHED', activeVersionNo: latest.versionNo },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PRODUCTION_FORM_PUBLISHED',
        entityType: 'PRODUCTION_FORM_TEMPLATE',
        entityId: tpl.id,
        afterJson: { versionNo: latest.versionNo },
      });
      return updated;
    });
  }

  async duplicateForm(actor: AuthenticatedActor, templateId: string) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const src = await tx.productionFormTemplate.findFirst({
        where: { tenantId: actor.tenantId, id: templateId },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
      });
      if (!src) throw new NotFoundException('Source form not found.');

      const newCode = `${src.code}-COPY-${Date.now().toString().slice(-4)}`;
      return tx.productionFormTemplate.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: src.companyId,
          code: newCode,
          name: `${src.name} (Copy)`,
          description: src.description,
          departmentCode: src.departmentCode,
          stageCode: src.stageCode,
          itemCategory: src.itemCategory,
          machineCategory: src.machineCategory,
          status: 'DRAFT',
          activeVersionNo: 1,
          createdBy: actor.userId,
          versions: {
            create: {
              id: newUuidV7(),
              tenantId: actor.tenantId,
              versionNo: 1,
              status: 'DRAFT',
              fieldsJson: (src.versions[0]?.fieldsJson ?? []) as any,
              createdBy: actor.userId,
            },
          },
        },
        include: { versions: { orderBy: { versionNo: 'desc' } } },
      });
    });
  }

  async archiveForm(actor: AuthenticatedActor, templateId: string) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionFormTemplate.update({
        where: { id: templateId },
        data: { status: 'ARCHIVED' },
      }),
    );
  }

  // =========================================================================
  // 2. PRODUCTION ROUTES & STAGES
  // =========================================================================

  async listRoutes(actor: AuthenticatedActor) {
    this.assertOpsRead(actor);
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionRoute.findMany({
        where: { tenantId: actor.tenantId },
        include: { stages: { orderBy: { seqNo: 'asc' } } },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createRoute(
    actor: AuthenticatedActor,
    input: {
      companyId: string;
      code: string;
      name: string;
      description?: string;
      industryType?: string;
      stages: Array<{
        seqNo: number;
        stageCode: string;
        stageName: string;
        departmentCode?: string;
        workCentreId?: string;
        formTemplateId?: string;
        estimatedMinutes?: number;
        allowedWastagePct?: number;
        qcRequired?: boolean;
        isParallel?: boolean;
        isOptional?: boolean;
        requiresApproval?: boolean;
      }>;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    if (!input.code?.trim() || !input.name?.trim() || input.stages.length === 0) {
      throw new DomainValidationException('Route code, name, and at least one stage are required.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const routeId = newUuidV7();
      const created = await tx.productionRoute.create({
        data: {
          id: routeId,
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          description: input.description ?? null,
          industryType: input.industryType ?? 'GENERAL',
          createdBy: actor.userId,
          stages: {
            create: input.stages.map((s) => ({
              id: newUuidV7(),
              tenantId: actor.tenantId,
              seqNo: s.seqNo,
              stageCode: s.stageCode.trim().toUpperCase(),
              stageName: s.stageName.trim(),
              departmentCode: s.departmentCode ?? null,
              workCentreId: s.workCentreId || null,
              formTemplateId: s.formTemplateId || null,
              estimatedMinutes: s.estimatedMinutes ?? 60,
              allowedWastagePct: String(s.allowedWastagePct ?? 0),
              qcRequired: Boolean(s.qcRequired),
              isParallel: Boolean(s.isParallel),
              isOptional: Boolean(s.isOptional),
              requiresApproval: Boolean(s.requiresApproval),
            })),
          },
        },
        include: { stages: { orderBy: { seqNo: 'asc' } } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PRODUCTION_ROUTE_CREATED',
        entityType: 'PRODUCTION_ROUTE',
        entityId: created.id,
        afterJson: { code: created.code, stages: created.stages.length },
      });
      return created;
    });
  }

  // =========================================================================
  // 3. PRODUCTION PLANS & BATCHES
  // =========================================================================

  async listPlans(actor: AuthenticatedActor) {
    this.assertOpsRead(actor);
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionPlan.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createPlan(
    actor: AuthenticatedActor,
    input: {
      companyId: string;
      sourceType?: string;
      salesOrderId?: string;
      itemId: string;
      plannedQty: string;
      uomCode: string;
      priority?: string;
      startDate: string;
      dueDate: string;
      routeId?: string;
      notes?: string;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const planNumber = `PLAN-${Date.now().toString().slice(-6)}`;
      return tx.productionPlan.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          planNumber,
          sourceType: input.sourceType ?? 'MANUAL',
          salesOrderId: input.salesOrderId || null,
          itemId: input.itemId,
          plannedQty: new Decimal(input.plannedQty).toFixed(6),
          uomCode: input.uomCode,
          priority: input.priority ?? 'NORMAL',
          startDate: new Date(input.startDate),
          dueDate: new Date(input.dueDate),
          routeId: input.routeId || null,
          status: 'APPROVED',
          notes: input.notes ?? null,
          createdBy: actor.userId,
        },
      });
    });
  }

  async listBatches(actor: AuthenticatedActor, productionOrderId?: string) {
    this.assertOpsRead(actor);
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionBatch.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(productionOrderId ? { productionOrderId } : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createBatch(
    actor: AuthenticatedActor,
    input: { productionOrderId: string; batchNumber?: string; plannedQty: string },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const order = await tx.productionOrder.findFirst({
        where: { tenantId: actor.tenantId, id: input.productionOrderId },
      });
      if (!order) throw new NotFoundException('Production order not found.');

      const batchNumber =
        input.batchNumber?.trim() || `${order.documentNumber}-B${Date.now().toString().slice(-4)}`;
      return tx.productionBatch.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          productionOrderId: order.id,
          batchNumber,
          plannedQty: new Decimal(input.plannedQty).toFixed(6),
          status: 'PLANNED',
          createdBy: actor.userId,
        },
      });
    });
  }

  // =========================================================================
  // 4. MULTI-MACHINE ALLOCATION & CONFLICT DETECTION
  // =========================================================================

  async listAllocations(actor: AuthenticatedActor, productionOrderId?: string) {
    this.assertOpsRead(actor);
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionMachineAllocation.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(productionOrderId ? { productionOrderId } : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async allocateMachine(
    actor: AuthenticatedActor,
    input: {
      productionOrderId: string;
      batchId?: string;
      stageCode: string;
      machineId: string;
      operatorId?: string;
      shiftCode?: string;
      plannedQty: string;
      overrideConflict?: boolean;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      if (!input.overrideConflict) {
        const conflict = await tx.productionMachineAllocation.findFirst({
          where: {
            tenantId: actor.tenantId,
            machineId: input.machineId,
            status: { in: ['ALLOCATED', 'RUNNING'] },
            productionOrderId: { not: input.productionOrderId },
          },
        });
        if (conflict) {
          throw new DomainConflictException(
            `Machine is already allocated/running on another production order (${conflict.stageCode}). Pass overrideConflict=true if simultaneous run is authorized.`,
            1,
            'MACHINE_ALLOCATION_CONFLICT',
          );
        }
      }

      return tx.productionMachineAllocation.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          productionOrderId: input.productionOrderId,
          batchId: input.batchId || null,
          stageCode: input.stageCode,
          machineId: input.machineId,
          operatorId: input.operatorId || null,
          shiftCode: input.shiftCode ?? 'SHIFT-A',
          plannedQty: new Decimal(input.plannedQty).toFixed(6),
          status: 'ALLOCATED',
          createdBy: actor.userId,
        },
      });
    });
  }

  async updateAllocationStatus(
    actor: AuthenticatedActor,
    id: string,
    input: { status: 'RUNNING' | 'PAUSED' | 'COMPLETED'; actualQty?: string; downtimeMinutes?: number; downtimeReason?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const alloc = await tx.productionMachineAllocation.findFirst({
        where: { tenantId: actor.tenantId, id },
      });
      if (!alloc) throw new NotFoundException('Machine allocation not found.');

      return tx.productionMachineAllocation.update({
        where: { id: alloc.id },
        data: {
          status: input.status,
          ...(input.actualQty !== undefined ? { actualQty: new Decimal(input.actualQty).toFixed(6) } : {}),
          ...(input.downtimeMinutes !== undefined ? { downtimeMinutes: input.downtimeMinutes } : {}),
          ...(input.downtimeReason !== undefined ? { downtimeReason: input.downtimeReason } : {}),
          ...(input.status === 'RUNNING' && !alloc.startedAt ? { startedAt: new Date() } : {}),
          ...(input.status === 'COMPLETED' ? { endedAt: new Date() } : {}),
        },
      });
    });
  }

  // =========================================================================
  // 5. DYNAMIC PRODUCTION ENTRIES (OPERATOR EXECUTION)
  // =========================================================================

  async listEntries(actor: AuthenticatedActor, productionOrderId?: string) {
    this.assertOpsRead(actor);
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionEntry.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(productionOrderId ? { productionOrderId } : {}),
        },
        orderBy: { entryDate: 'desc' },
        take: 100,
      }),
    );
  }

  async saveEntry(
    actor: AuthenticatedActor,
    input: {
      companyId: string;
      productionOrderId: string;
      batchId?: string;
      allocationId?: string;
      stageCode: string;
      machineId?: string;
      shiftCode?: string;
      formVersionId?: string;
      inputQty: string;
      outputQty: string;
      rejectedQty?: string;
      wastageQty?: string;
      reworkQty?: string;
      downtimeMinutes?: number;
      formDataJson: Record<string, unknown>;
      status: 'DRAFT' | 'SUBMITTED';
      remarks?: string;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });

    const outQty = new Decimal(input.outputQty || '0');
    const rejQty = new Decimal(input.rejectedQty || '0');
    const wasQty = new Decimal(input.wastageQty || '0');
    const rewQty = new Decimal(input.reworkQty || '0');
    if (outQty.lt(0) || rejQty.lt(0) || wasQty.lt(0) || rewQty.lt(0)) {
      throw new DomainValidationException('Production quantities cannot be negative.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      // Server-side validation against published dynamic form version when submitting
      if (input.status === 'SUBMITTED' && input.formVersionId) {
        const ver = await tx.productionFormVersion.findFirst({
          where: { tenantId: actor.tenantId, id: input.formVersionId },
        });
        if (ver) {
          const fields = (ver.fieldsJson as unknown as DynamicFormField[]) ?? [];
          for (const f of fields) {
            const val = input.formDataJson[f.key];
            const isEmpty = val === undefined || val === null || String(val).trim() === '';
            let mustRequire = Boolean(f.required);
            if (f.conditionalRequired && f.conditionalFieldKey) {
              const depVal = String(input.formDataJson[f.conditionalFieldKey] ?? '');
              if (f.conditionalOperator === 'equals' && depVal === (f.conditionalValue ?? '')) {
                mustRequire = true;
              }
            }
            if (mustRequire && isEmpty && f.type !== 'section_heading' && f.type !== 'info_text') {
              throw new DomainValidationException(`Field "${f.label}" is required by the published production form.`);
            }
            if (!isEmpty && (f.type === 'number' || f.type === 'decimal' || f.type === 'currency' || f.type === 'percentage')) {
              const num = Number(val);
              if (Number.isNaN(num)) {
                throw new DomainValidationException(`Field "${f.label}" must be a valid number.`);
              }
              if (f.min !== undefined && num < f.min) {
                throw new DomainValidationException(`Field "${f.label}" must be >= ${f.min}.`);
              }
              if (f.max !== undefined && num > f.max) {
                throw new DomainValidationException(`Field "${f.label}" must be <= ${f.max}.`);
              }
            }
          }
        }
      }

      const entry = await tx.productionEntry.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          productionOrderId: input.productionOrderId,
          batchId: input.batchId || null,
          allocationId: input.allocationId || null,
          stageCode: input.stageCode,
          machineId: input.machineId || null,
          operatorId: actor.userId,
          shiftCode: input.shiftCode ?? 'SHIFT-A',
          formVersionId: input.formVersionId || null,
          inputQty: new Decimal(input.inputQty || '0').toFixed(6),
          outputQty: outQty.toFixed(6),
          rejectedQty: rejQty.toFixed(6),
          wastageQty: wasQty.toFixed(6),
          reworkQty: rewQty.toFixed(6),
          downtimeMinutes: input.downtimeMinutes ?? 0,
          formDataJson: input.formDataJson as any,
          status: input.status,
          remarks: input.remarks ?? null,
          createdBy: actor.userId,
        },
      });

      // Only update order/batch totals on SUBMITTED (never on DRAFT)
      if (input.status === 'SUBMITTED') {
        const order = await tx.productionOrder.findFirst({
          where: { tenantId: actor.tenantId, id: input.productionOrderId },
        });
        if (order) {
          await tx.productionOrder.update({
            where: { id: order.id },
            data: {
              status: order.status === 'PLANNED' ? 'IN_PROGRESS' : order.status,
              producedQty: new Decimal(order.producedQty.toString()).plus(outQty).toFixed(6),
              scrapQty: new Decimal(order.scrapQty.toString()).plus(rejQty).plus(wasQty).toFixed(6),
              reworkQty: new Decimal(order.reworkQty.toString()).plus(rewQty).toFixed(6),
            },
          });
        }
        if (input.batchId) {
          const batch = await tx.productionBatch.findFirst({
            where: { tenantId: actor.tenantId, id: input.batchId },
          });
          if (batch) {
            await tx.productionBatch.update({
              where: { id: batch.id },
              data: {
                status: 'IN_PROGRESS',
                completedQty: new Decimal(batch.completedQty.toString()).plus(outQty).toFixed(6),
                rejectedQty: new Decimal(batch.rejectedQty.toString()).plus(rejQty).toFixed(6),
                wastageQty: new Decimal(batch.wastageQty.toString()).plus(wasQty).toFixed(6),
                reworkQty: new Decimal(batch.reworkQty.toString()).plus(rewQty).toFixed(6),
              },
            });
          }
        }
        await this.audit.recordEvent(tx, {
          tenantId: actor.tenantId,
          actorId: actor.userId,
          action: 'PRODUCTION_ENTRY_SUBMITTED',
          entityType: 'PRODUCTION_ENTRY',
          entityId: entry.id,
          afterJson: { stageCode: entry.stageCode, outputQty: entry.outputQty, rejectedQty: entry.rejectedQty },
        });
      }

      return entry;
    });
  }

  // =========================================================================
  // 6. PRODUCTION DASHBOARD & ANALYTICS
  // =========================================================================

  async getDashboard(actor: AuthenticatedActor) {
    this.assertOpsRead(actor);
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [orders, batches, allocations, entries, machines, forms, routes] = await Promise.all([
        tx.productionOrder.findMany({ where: { tenantId: actor.tenantId }, orderBy: { createdAt: 'desc' } }),
        tx.productionBatch.findMany({ where: { tenantId: actor.tenantId } }),
        tx.productionMachineAllocation.findMany({ where: { tenantId: actor.tenantId } }),
        tx.productionEntry.findMany({ where: { tenantId: actor.tenantId }, orderBy: { entryDate: 'desc' }, take: 50 }),
        tx.machine.findMany({ where: { tenantId: actor.tenantId } }),
        tx.productionFormTemplate.count({ where: { tenantId: actor.tenantId, status: 'PUBLISHED' } }),
        tx.productionRoute.count({ where: { tenantId: actor.tenantId, isActive: true } }),
      ]);

      const totalPlanned = orders.reduce((a, o) => a + Number(o.plannedQty || 0), 0);
      const totalProduced = orders.reduce((a, o) => a + Number(o.producedQty || 0), 0);
      const totalScrap = orders.reduce((a, o) => a + Number(o.scrapQty || 0), 0);
      const totalRework = orders.reduce((a, o) => a + Number(o.reworkQty || 0), 0);
      const totalInput = entries.reduce((a, e) => a + Number(e.inputQty || 0), 0);
      const totalDowntime = allocations.reduce((a, al) => a + al.downtimeMinutes, 0);

      const efficiencyPct = totalPlanned > 0 ? Number(((totalProduced / totalPlanned) * 100).toFixed(1)) : 0;
      const rejectionPct =
        totalProduced + totalScrap > 0
          ? Number(((totalScrap / (totalProduced + totalScrap)) * 100).toFixed(1))
          : 0;
      const yieldPct = totalInput > 0 ? Number(((totalProduced / totalInput) * 100).toFixed(1)) : 100;

      const stageMap = new Map<string, { stage: string; output: number; scrap: number }>();
      for (const e of entries) {
        const cur = stageMap.get(e.stageCode) ?? { stage: e.stageCode, output: 0, scrap: 0 };
        cur.output += Number(e.outputQty || 0);
        cur.scrap += Number(e.rejectedQty || 0) + Number(e.wastageQty || 0);
        stageMap.set(e.stageCode, cur);
      }

      return {
        kpis: {
          totalOrders: orders.length,
          inProgressOrders: orders.filter((o) => o.status === 'IN_PROGRESS').length,
          completedOrders: orders.filter((o) => o.status === 'COMPLETED').length,
          plannedOrders: orders.filter((o) => o.status === 'PLANNED').length,
          totalPlanned,
          totalProduced,
          totalScrap,
          totalRework,
          efficiencyPct,
          rejectionPct,
          yieldPct,
          totalBatches: batches.length,
          runningMachines: allocations.filter((a) => a.status === 'RUNNING').length,
          totalMachines: machines.length,
          downMachines: machines.filter((m) => m.status === 'DOWN' || m.status === 'MAINTENANCE').length,
          totalDowntimeMinutes: totalDowntime,
          publishedForms: forms,
          activeRoutes: routes,
        },
        charts: {
          orderProgress: orders.slice(0, 8).map((o) => ({
            name: o.documentNumber,
            planned: Number(o.plannedQty || 0),
            produced: Number(o.producedQty || 0),
            scrap: Number(o.scrapQty || 0),
          })),
          stageOutput: Array.from(stageMap.values()),
        },
        recentEntries: entries.slice(0, 10),
      };
    });
  }
}
