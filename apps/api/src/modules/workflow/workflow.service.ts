import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor, DocumentStatus } from '@custom-erp/shared-types';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';

export interface WorkflowMatrixStep {
  stepOrder: number;
  requiredPermission: string;
  roleLabel: string;
  slaHours: number;
}

export interface WorkflowMatrixRule {
  id: string;
  documentType: string;
  label: string;
  module: string;
  minAmount: string;
  maxAmount: string | null;
  makerChecker: boolean;
  active: boolean;
  steps: WorkflowMatrixStep[];
}

const ALLOWED_TRANSITIONS: Record<DocumentStatus, DocumentStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['POSTED', 'CANCELLED'],
  REJECTED: ['DRAFT', 'CANCELLED'],
  POSTED: ['REVERSED'],
  CANCELLED: [],
  REVERSED: [],
};

export const DEFAULT_WORKFLOW_MATRIX: WorkflowMatrixRule[] = [
  {
    id: 'wf-pr-std',
    documentType: 'PURCHASE_REQUISITION',
    label: 'Purchase Requisition',
    module: 'Procurement',
    minAmount: '0',
    maxAmount: '100000',
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'procurement.orders.purchase_order.approve', roleLabel: 'Purchase Manager', slaHours: 24 },
    ],
  },
  {
    id: 'wf-po-std',
    documentType: 'PURCHASE_ORDER',
    label: 'Purchase Order (Standard)',
    module: 'Procurement',
    minAmount: '0',
    maxAmount: '250000',
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'procurement.orders.purchase_order.approve', roleLabel: 'Procurement Approver', slaHours: 24 },
    ],
  },
  {
    id: 'wf-po-high',
    documentType: 'PURCHASE_ORDER',
    label: 'Purchase Order (High Value)',
    module: 'Procurement',
    minAmount: '250000.01',
    maxAmount: null,
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'procurement.orders.purchase_order.approve', roleLabel: 'Purchase Manager', slaHours: 24 },
      { stepOrder: 2, requiredPermission: 'finance.journals.journal_entry.post', roleLabel: 'Finance Manager / CFO', slaHours: 48 },
    ],
  },
  {
    id: 'wf-so-credit',
    documentType: 'SALES_ORDER',
    label: 'Sales Order & Credit Override',
    module: 'Sales & CRM',
    minAmount: '0',
    maxAmount: null,
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'sales.orders.sales_order.create', roleLabel: 'Sales Manager', slaHours: 12 },
    ],
  },
  {
    id: 'wf-prod-order',
    documentType: 'PRODUCTION_ORDER',
    label: 'Production Order Release',
    module: 'Production',
    minAmount: '0',
    maxAmount: null,
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'production.orders.production_order.create', roleLabel: 'Production Planner', slaHours: 12 },
    ],
  },
  {
    id: 'wf-stock-adj',
    documentType: 'STOCK_ADJUSTMENT',
    label: 'Stock Adjustment & Cycle Count Variance',
    module: 'Inventory',
    minAmount: '0',
    maxAmount: null,
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'inventory.stock.transfer.create', roleLabel: 'Warehouse Manager', slaHours: 24 },
    ],
  },
  {
    id: 'wf-weigh-corr',
    documentType: 'WEIGHT_CORRECTION',
    label: 'Weighbridge Weight Correction',
    module: 'Weighbridge',
    minAmount: '0',
    maxAmount: null,
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'inventory.stock.transfer.create', roleLabel: 'Warehouse Supervisor', slaHours: 4 },
    ],
  },
  {
    id: 'wf-payroll',
    documentType: 'PAYROLL_RUN',
    label: 'Payroll Run Lock & Disbursement',
    module: 'HRMS & Payroll',
    minAmount: '0',
    maxAmount: null,
    makerChecker: true,
    active: true,
    steps: [
      { stepOrder: 1, requiredPermission: 'hrms.payroll.payroll_run.reviewed', roleLabel: 'HR Manager', slaHours: 24 },
      { stepOrder: 2, requiredPermission: 'hrms.payroll.payroll_run.approved', roleLabel: 'Finance Approver', slaHours: 24 },
    ],
  },
];

@Injectable()
export class WorkflowService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  assertTransition(from: DocumentStatus, to: DocumentStatus, documentLabel: string): void {
    const allowed = ALLOWED_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new DomainValidationException(
        `Cannot transition ${documentLabel} from ${from} to ${to}. Allowed: ${allowed.join(', ') || 'none'}.`,
        undefined,
        'ILLEGAL_STATE_TRANSITION',
      );
    }
  }

  getTransitions() {
    return ALLOWED_TRANSITIONS;
  }

  async getMatrix(actor: AuthenticatedActor) {
    const latestConfig = await this.prisma.configVersion.findFirst({
      where: { tenantId: actor.tenantId },
      orderBy: [{ status: 'asc' }, { versionNo: 'desc' }],
    });

    const payload = (latestConfig?.payloadJson as Record<string, unknown> | null) ?? {};
    const rules = Array.isArray(payload['workflowMatrix'])
      ? (payload['workflowMatrix'] as WorkflowMatrixRule[])
      : DEFAULT_WORKFLOW_MATRIX;

    const { roles, instances } = await withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const roleRows = await tx.role.findMany({
        where: { tenantId: actor.tenantId },
        include: { permissions: { select: { permissionKey: true } } },
        orderBy: { name: 'asc' },
      });
      const instanceRows = await tx.approvalInstance.groupBy({
        by: ['documentType', 'status'],
        where: { tenantId: actor.tenantId },
        _count: { _all: true },
      });
      return { roles: roleRows, instances: instanceRows };
    });

    return {
      configVersionId: latestConfig?.id ?? null,
      versionNo: latestConfig?.versionNo ?? 1,
      rules,
      transitions: ALLOWED_TRANSITIONS,
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        recordScope: r.recordScope,
        maxApprovalAmount: r.maxApprovalAmount?.toString() ?? null,
        permissions: r.permissions.map((p) => p.permissionKey),
      })),
      stats: instances.map((i) => ({
        documentType: i.documentType,
        status: i.status,
        count: i._count._all,
      })),
    };
  }

  async updateMatrix(
    actor: AuthenticatedActor,
    rules: WorkflowMatrixRule[],
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.setup.wizard.execute' });

    if (!Array.isArray(rules) || rules.length === 0) {
      throw new DomainValidationException('At least one workflow rule is required.');
    }

    const latest = await this.prisma.configVersion.findFirst({
      where: { tenantId: actor.tenantId },
      orderBy: { versionNo: 'desc' },
    });

    const existingPayload = (latest?.payloadJson as Record<string, unknown> | null) ?? {};
    const nextPayload = { ...existingPayload, workflowMatrix: rules };

    const updatedConfig = latest
      ? await this.prisma.configVersion.update({
          where: { id: latest.id },
          data: { payloadJson: nextPayload as never },
        })
      : await this.prisma.configVersion.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            versionNo: 1,
            status: 'PUBLISHED',
            effectiveFrom: new Date(),
            payloadJson: nextPayload as never,
            publishedAt: new Date(),
            publishedBy: actor.userId,
          },
        });

    await withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WORKFLOW_MATRIX_UPDATED',
        entityType: 'CONFIG_VERSION',
        entityId: updatedConfig.id,
        afterJson: { ruleCount: rules.length },
        correlationId,
      });
    });

    return { configVersionId: updatedConfig.id, rules };
  }

  async decideInstance(
    actor: AuthenticatedActor,
    instanceId: string,
    decision: 'APPROVE' | 'REJECT',
    comment: string | undefined,
    correlationId: string,
  ) {
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const instance = await tx.approvalInstance.findFirst({
        where: { tenantId: actor.tenantId, id: instanceId },
        include: { steps: { orderBy: { stepOrder: 'asc' } } },
      });
      if (!instance) {
        throw new NotFoundException({
          code: 'APPROVAL_INSTANCE_NOT_FOUND',
          detail: 'Approval instance was not found.',
        });
      }
      if (!['SUBMITTED', 'UNDER_REVIEW'].includes(instance.status)) {
        throw new DomainConflictException(
          `Approval instance is already in status ${instance.status}.`,
          1,
          'INVALID_APPROVAL_STATE',
        );
      }

      const pendingStep = instance.steps.find((s) => s.status === 'PENDING');
      if (!pendingStep) {
        throw new DomainConflictException('No pending approval step found.', 1, 'NO_PENDING_STEP');
      }

      this.policy.assertCan({
        actor,
        permission: pendingStep.requiredPermission,
        documentCreatorId: instance.createdBy,
      });

      const stepStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      await tx.approvalStep.update({
        where: { id: pendingStep.id },
        data: {
          status: stepStatus,
          decidedBy: actor.userId,
          decidedAt: new Date(),
          comment: comment ?? null,
        },
      });

      const remainingPending = instance.steps.filter(
        (s) => s.id !== pendingStep.id && s.status === 'PENDING',
      );
      const nextStatus: DocumentStatus =
        decision === 'REJECT'
          ? 'REJECTED'
          : remainingPending.length > 0
            ? 'UNDER_REVIEW'
            : 'APPROVED';

      const updated = await tx.approvalInstance.update({
        where: { id: instance.id },
        data: { status: nextStatus },
        include: { steps: { orderBy: { stepOrder: 'asc' } } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: `APPROVAL_${decision}`,
        entityType: instance.documentType,
        entityId: instance.documentId,
        afterJson: { approvalInstanceId: instance.id, stepOrder: pendingStep.stepOrder, nextStatus, comment },
        correlationId,
      });

      return updated;
    });
  }
}
