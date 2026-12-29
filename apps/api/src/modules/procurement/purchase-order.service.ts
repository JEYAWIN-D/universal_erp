import { Injectable, NotFoundException } from '@nestjs/common';
import { newUuidV7 } from '@custom-erp/db';
import { Money, type AuthenticatedActor } from '@custom-erp/shared-types';
import type { CreatePurchaseOrderInput, UpdatePurchaseOrderInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { WorkflowService } from '../workflow/workflow.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import { PostingService } from '../finance/posting.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';
import { PurchaseOrderRepository } from './purchase-order.repository.js';

@Injectable()
export class PurchaseOrderService {
  constructor(
    private readonly repo: PurchaseOrderRepository,
    private readonly policy: PolicyService,
    private readonly workflow: WorkflowService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
    private readonly posting: PostingService,
  ) {}

  async create(
    actor: AuthenticatedActor,
    input: CreatePurchaseOrderInput,
    correlationId: string,
    idempotencyKey?: string,
  ) {
    this.policy.assertCan({
      actor,
      permission: 'procurement.orders.purchase_order.create',
    });

    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      if (idempotencyKey) {
        const existingKey = await tx.idempotencyKey.findUnique({
          where: {
            tenantId_endpoint_key: {
              tenantId: actor.tenantId,
              endpoint: 'POST:/api/v1/purchase-orders',
              key: idempotencyKey,
            },
          },
        });
        if (existingKey) {
          return existingKey.responseJson as unknown as {
            id: string;
            draftNumber: string;
            status: string;
            totalAmount: unknown;
            version: number;
          };
        }
      }

      const activeConfig = await tx.configVersion.findFirst({
        where: { tenantId: actor.tenantId, status: 'PUBLISHED' },
        orderBy: { versionNo: 'desc' },
        select: { id: true },
      });
      const configVersionId = activeConfig?.id ?? newUuidV7();

      let subtotal = Money.zero(input.currencyCode);
      const lines = input.lines.map((line, idx) => {
        const unitPrice = Money.of(line.unitPrice, input.currencyCode);
        const lineTotal = unitPrice.multiply(line.quantity);
        subtotal = subtotal.add(lineTotal);
        return {
          id: newUuidV7(),
          lineNo: idx + 1,
          itemId: line.itemId,
          description: line.description,
          uomCode: line.uomCode,
          quantity: line.quantity,
          unitPrice: unitPrice.toFixed(),
          lineTotal: lineTotal.toFixed(),
          currencyCode: input.currencyCode,
        };
      });

      const poId = newUuidV7();
      const draftNumber = `DRAFT-PO-${poId.slice(0, 8).toUpperCase()}`;
      const resolvedBranchId =
        input.branchId ??
        (
          await tx.branch.findFirstOrThrow({
            where: { tenantId: actor.tenantId, companyId: input.companyId },
            select: { id: true },
          })
        ).id;

      const created = await tx.purchaseOrder.create({
        data: {
          id: poId,
          tenantId: actor.tenantId,
          companyId: input.companyId,
          branchId: resolvedBranchId,
          vendorId: input.vendorId,
          configVersionId,
          draftNumber,
          status: 'DRAFT',
          orderDate: new Date(input.orderDate),
          expectedDate: input.expectedDate ? new Date(input.expectedDate) : null,
          currencyCode: input.currencyCode,
          subtotalAmount: subtotal.toFixed(),
          taxAmount: '0.0000',
          totalAmount: subtotal.toFixed(),
          notes: input.notes ?? null,
          createdBy: actor.userId,
          updatedBy: actor.userId,
          lines: { create: lines },
        },
        include: { lines: { orderBy: { lineNo: 'asc' } } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PO_CREATED',
        entityType: 'PURCHASE_ORDER',
        entityId: created.id,
        afterJson: { draftNumber, totalAmount: subtotal.toFixed(), status: 'DRAFT' },
        correlationId,
      });

      if (idempotencyKey) {
        await tx.idempotencyKey.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            endpoint: 'POST:/api/v1/purchase-orders',
            key: idempotencyKey,
            requestHash: correlationId,
            statusCode: 201,
            responseJson: created as never,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }

      return created;
    });
  }

  async getById(actor: AuthenticatedActor, id: string) {
    this.policy.assertCan({
      actor,
      permission: 'procurement.orders.purchase_order.read',
    });

    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const po = await this.repo.findById(tx, actor.tenantId, id);
      if (!po) {
        // Always 404 (never 403) so cross-tenant existence is never leaked (Part 3).
        throw new NotFoundException({
          code: 'PURCHASE_ORDER_NOT_FOUND',
          detail: 'Purchase Order was not found.',
        });
      }
      return po;
    });
  }

  async list(actor: AuthenticatedActor, params: { status?: string; limit?: number; cursor?: string }) {
    this.policy.assertCan({
      actor,
      permission: 'procurement.orders.purchase_order.read',
    });

    const limit = Math.min(params.limit ?? 25, 100);
    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const rows = await this.repo.list(tx, actor.tenantId, {
        status: params.status,
        limit,
        cursor: params.cursor,
      });
      const hasMore = rows.length > limit;
      const items = hasMore ? rows.slice(0, limit) : rows;
      return {
        items,
        nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
        hasMore,
      };
    });
  }

  async updateDraft(
    actor: AuthenticatedActor,
    id: string,
    expectedVersion: number,
    input: UpdatePurchaseOrderInput,
    correlationId: string,
  ) {
    this.policy.assertCan({
      actor,
      permission: 'procurement.orders.purchase_order.update',
    });

    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const existing = await this.repo.findById(tx, actor.tenantId, id);
      if (!existing) {
        throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', detail: 'Purchase Order was not found.' });
      }
      if (existing.version !== expectedVersion) {
        throw new DomainConflictException(
          `Purchase Order was modified by another user. Reload version ${existing.version}.`,
          existing.version,
        );
      }
      if (existing.status !== 'DRAFT') {
        throw new DomainConflictException(
          `Only DRAFT Purchase Orders can be edited (current status: ${existing.status}).`,
          existing.version,
          'INVALID_DOCUMENT_STATE',
        );
      }

      const updated = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          notes: input.notes !== undefined ? input.notes : existing.notes,
          expectedDate: input.expectedDate ? new Date(input.expectedDate) : existing.expectedDate,
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
        include: { lines: { orderBy: { lineNo: 'asc' } } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PO_UPDATED',
        entityType: 'PURCHASE_ORDER',
        entityId: existing.id,
        beforeJson: { notes: existing.notes, version: existing.version },
        afterJson: { notes: updated.notes, version: updated.version },
        correlationId,
      });

      return updated;
    });
  }

  async submit(actor: AuthenticatedActor, id: string, correlationId: string) {
    this.policy.assertCan({
      actor,
      permission: 'procurement.orders.purchase_order.submit',
    });

    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const po = await this.repo.findById(tx, actor.tenantId, id);
      if (!po) {
        throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', detail: 'Purchase Order was not found.' });
      }
      this.workflow.assertTransition(po.status, 'SUBMITTED', 'Purchase Order');

      const approvalId = newUuidV7();
      await tx.approvalInstance.create({
        data: {
          id: approvalId,
          tenantId: actor.tenantId,
          documentType: 'PURCHASE_ORDER',
          documentId: po.id,
          status: 'SUBMITTED',
          createdBy: actor.userId,
          steps: {
            create: [
              {
                id: newUuidV7(),
                stepOrder: 1,
                requiredPermission: 'procurement.orders.purchase_order.approve',
                status: 'PENDING',
              },
            ],
          },
        },
      });

      const updated = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: 'SUBMITTED', updatedBy: actor.userId, version: { increment: 1 } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PO_SUBMITTED',
        entityType: 'PURCHASE_ORDER',
        entityId: po.id,
        beforeJson: { status: po.status },
        afterJson: { status: 'SUBMITTED', approvalInstanceId: approvalId },
        correlationId,
      });

      return updated;
    });
  }

  async approve(actor: AuthenticatedActor, id: string, correlationId: string) {
    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const po = await this.repo.findById(tx, actor.tenantId, id);
      if (!po) {
        throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', detail: 'Purchase Order was not found.' });
      }

      this.policy.assertCan({
        actor,
        permission: 'procurement.orders.purchase_order.approve',
        documentCreatorId: po.createdBy,
        approvalAmount: po.totalAmount.toString(),
      });

      this.workflow.assertTransition(po.status, 'APPROVED', 'Purchase Order');

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: po.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) {
        throw new Error('No fiscal year configured for company');
      }

      const documentNumber =
        po.documentNumber ??
        (await this.numberSeries.allocateNext(tx, {
          tenantId: actor.tenantId,
          companyId: po.companyId,
          branchId: po.branchId,
          documentType: 'PURCHASE_ORDER',
          fiscalYearId: fy.id,
        }));

      const updated = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: 'APPROVED',
          documentNumber,
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });

      const openInstances =
        typeof tx.approvalInstance?.findMany === 'function'
          ? await tx.approvalInstance.findMany({
              where: {
                tenantId: actor.tenantId,
                documentType: 'PURCHASE_ORDER',
                documentId: po.id,
                status: { in: ['SUBMITTED', 'UNDER_REVIEW'] },
              },
              select: { id: true },
            })
          : [];
      if (openInstances.length > 0) {
        const instIds = openInstances.map((i) => i.id);
        await tx.approvalStep.updateMany({
          where: { approvalInstanceId: { in: instIds }, status: 'PENDING' },
          data: { status: 'APPROVED', decidedBy: actor.userId, decidedAt: new Date() },
        });
        await tx.approvalInstance.updateMany({
          where: { id: { in: instIds } },
          data: { status: 'APPROVED' },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PO_APPROVED',
        entityType: 'PURCHASE_ORDER',
        entityId: po.id,
        beforeJson: { status: po.status },
        afterJson: { status: 'APPROVED', documentNumber },
        correlationId,
      });

      return updated;
    });
  }

  async reject(actor: AuthenticatedActor, id: string, reason: string, correlationId: string) {
    this.policy.assertCan({
      actor,
      permission: 'procurement.orders.purchase_order.reject',
    });

    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const po = await this.repo.findById(tx, actor.tenantId, id);
      if (!po) {
        throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', detail: 'Purchase Order was not found.' });
      }
      this.workflow.assertTransition(po.status, 'REJECTED', 'Purchase Order');

      const updated = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: 'REJECTED', updatedBy: actor.userId, version: { increment: 1 } },
      });

      const openInstances =
        typeof tx.approvalInstance?.findMany === 'function'
          ? await tx.approvalInstance.findMany({
              where: {
                tenantId: actor.tenantId,
                documentType: 'PURCHASE_ORDER',
                documentId: po.id,
                status: { in: ['SUBMITTED', 'UNDER_REVIEW'] },
              },
              select: { id: true },
            })
          : [];
      if (openInstances.length > 0) {
        const instIds = openInstances.map((i) => i.id);
        await tx.approvalStep.updateMany({
          where: { approvalInstanceId: { in: instIds }, status: 'PENDING' },
          data: { status: 'REJECTED', decidedBy: actor.userId, decidedAt: new Date(), comment: reason },
        });
        await tx.approvalInstance.updateMany({
          where: { id: { in: instIds } },
          data: { status: 'REJECTED' },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PO_REJECTED',
        entityType: 'PURCHASE_ORDER',
        entityId: po.id,
        beforeJson: { status: po.status },
        afterJson: { status: 'REJECTED' },
        reason,
        correlationId,
      });

      return updated;
    });
  }

  async post(actor: AuthenticatedActor, id: string, correlationId: string) {
    this.policy.assertCan({
      actor,
      permission: 'procurement.orders.purchase_order.post',
    });

    return this.repo.runInTenantTx(actor.tenantId, async (tx) => {
      const po = await this.repo.findById(tx, actor.tenantId, id);
      if (!po) {
        throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', detail: 'Purchase Order was not found.' });
      }
      this.workflow.assertTransition(po.status, 'POSTED', 'Purchase Order');

      const period = await tx.accountingPeriod.findFirst({
        where: {
          tenantId: actor.tenantId,
          status: 'OPEN',
          fiscalYear: { companyId: po.companyId },
        },
        include: { fiscalYear: true },
        orderBy: { startsAt: 'desc' },
      });
      if (!period) {
        throw new Error('No OPEN accounting period found for posting');
      }

      const debitAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: po.companyId, code: '5000' },
      });
      const creditAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: po.companyId, code: '2100' },
      });
      if (!debitAcc || !creditAcc) {
        throw new Error('Posting profile accounts (5000, 2100) are not configured');
      }

      const journal = await this.posting.postJournal(tx, {
        tenantId: actor.tenantId,
        companyId: po.companyId,
        fiscalYearId: period.fiscalYearId,
        periodId: period.id,
        sourceDocType: 'PURCHASE_ORDER',
        sourceDocId: po.id,
        postingDate: new Date(),
        description: `PO Commitment Posting ${po.documentNumber ?? po.draftNumber}`,
        actorId: actor.userId,
        lines: [
          { accountId: debitAcc.id, currencyCode: po.currencyCode, debit: po.totalAmount.toString(), credit: '0' },
          { accountId: creditAcc.id, currencyCode: po.currencyCode, debit: '0', credit: po.totalAmount.toString() },
        ],
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'PURCHASE_ORDER',
        sourceId: po.id,
        targetType: 'JOURNAL_ENTRY',
        targetId: journal.id,
        linkType: 'POSTED_TO',
      });

      const updated = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: 'POSTED',
          postedAt: new Date(),
          postedBy: actor.userId,
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });

      await tx.outboxEvent.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          eventType: 'procurement.po.posted',
          aggregateType: 'PURCHASE_ORDER',
          aggregateId: po.id,
          actorId: actor.userId,
          correlationId,
          payloadJson: {
            purchaseOrderId: po.id,
            documentNumber: po.documentNumber,
            journalEntryId: journal.id,
            totalAmount: po.totalAmount.toString(),
          },
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PO_POSTED',
        entityType: 'PURCHASE_ORDER',
        entityId: po.id,
        beforeJson: { status: po.status },
        afterJson: { status: 'POSTED', journalNumber: journal.journalNumber },
        correlationId,
      });

      return { purchaseOrder: updated, journalEntry: journal };
    });
  }
}
