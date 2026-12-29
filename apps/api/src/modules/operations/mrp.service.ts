import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

@Injectable()
export class MaterialRequirementService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
  ) {}

  async listRuns(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.mrpRun.findMany({
        where: { tenantId: actor.tenantId },
        include: { suggestions: { orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    );
  }

  async runMrp(
    actor: AuthenticatedActor,
    input: { companyId: string; warehouseId: string; horizonDays?: number },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    const horizonDays = input.horizonDays ?? 30;

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const salesOrders = await tx.salesOrder.findMany({
        where: {
          tenantId: actor.tenantId,
          companyId: input.companyId,
          status: { in: ['APPROVED', 'POSTED'] },
        },
        include: { lines: true },
      });

      const boms = await tx.bomVersion.findMany({
        where: { tenantId: actor.tenantId, isActive: true },
        include: { lines: true },
      });
      const bomByItem = new Map(boms.map((b) => [b.finishedItemId, b]));

      const balances = await tx.stockBalance.findMany({
        where: { tenantId: actor.tenantId, warehouseId: input.warehouseId, stockStatus: 'AVAILABLE' },
      });
      const stockByItem = new Map<string, Decimal>();
      for (const b of balances) {
        stockByItem.set(
          b.itemId,
          (stockByItem.get(b.itemId) ?? new Decimal(0)).plus(b.qtyOnHand.toString()),
        );
      }

      const reservations = await tx.stockReservation.findMany({
        where: { tenantId: actor.tenantId, warehouseId: input.warehouseId, status: 'ACTIVE' },
      });
      const reservedByItem = new Map<string, Decimal>();
      for (const r of reservations) {
        const rem = new Decimal(r.reservedQty.toString()).minus(r.consumedQty.toString());
        reservedByItem.set(r.itemId, (reservedByItem.get(r.itemId) ?? new Decimal(0)).plus(rem));
      }

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      const runNumber = fy
        ? await this.numberSeries.allocateNext(tx, {
            tenantId: actor.tenantId,
            companyId: input.companyId,
            documentType: 'MRP_RUN',
            fiscalYearId: fy.id,
          })
        : `MRP-${Date.now()}`;

      const rawDemand = new Map<string, { gross: Decimal; salesOrderId?: string }>();
      const suggestionsData: Array<{
        id: string;
        tenantId: string;
        itemId: string;
        bomVersionId: string | null;
        suggestionType: string;
        grossRequiredQty: string;
        eligibleStockQty: string;
        reservedQty: string;
        openSupplyQty: string;
        netRequiredQty: string;
        suggestedDate: Date;
        sourceSalesOrderId: string | null;
      }> = [];

      const targetDate = new Date(Date.now() + horizonDays * 24 * 60 * 60 * 1000);

      for (const so of salesOrders) {
        for (const line of so.lines) {
          const gross = new Decimal(line.quantity.toString());
          const avail = stockByItem.get(line.itemId) ?? new Decimal(0);
          const res = reservedByItem.get(line.itemId) ?? new Decimal(0);
          const eligible = Decimal.max(new Decimal(0), avail.minus(res));
          const net = Decimal.max(new Decimal(0), gross.minus(eligible));

          if (net.gt(0)) {
            const bom = bomByItem.get(line.itemId);
            if (bom) {
              suggestionsData.push({
                id: newUuidV7(),
                tenantId: actor.tenantId,
                itemId: line.itemId,
                bomVersionId: bom.id,
                suggestionType: 'PRODUCTION_ORDER',
                grossRequiredQty: gross.toFixed(6),
                eligibleStockQty: avail.toFixed(6),
                reservedQty: res.toFixed(6),
                openSupplyQty: '0.000000',
                netRequiredQty: net.toFixed(6),
                suggestedDate: targetDate,
                sourceSalesOrderId: so.id,
              });

              for (const bl of bom.lines) {
                const factor = new Decimal(1).plus(new Decimal(bl.scrapPct.toString()).div(100));
                const rawGross = net.times(bl.qtyPerUnit.toString()).times(factor);
                const prev = rawDemand.get(bl.rawItemId);
                rawDemand.set(bl.rawItemId, {
                  gross: (prev?.gross ?? new Decimal(0)).plus(rawGross),
                  salesOrderId: so.id,
                });
              }
            } else {
              const prev = rawDemand.get(line.itemId);
              rawDemand.set(line.itemId, {
                gross: (prev?.gross ?? new Decimal(0)).plus(net),
                salesOrderId: so.id,
              });
            }
          }
        }
      }

      for (const [rawItemId, demand] of rawDemand.entries()) {
        const avail = stockByItem.get(rawItemId) ?? new Decimal(0);
        const res = reservedByItem.get(rawItemId) ?? new Decimal(0);
        const eligible = Decimal.max(new Decimal(0), avail.minus(res));
        const net = Decimal.max(new Decimal(0), demand.gross.minus(eligible));
        if (net.gt(0)) {
          suggestionsData.push({
            id: newUuidV7(),
            tenantId: actor.tenantId,
            itemId: rawItemId,
            bomVersionId: null,
            suggestionType: 'PURCHASE_REQUISITION',
            grossRequiredQty: demand.gross.toFixed(6),
            eligibleStockQty: avail.toFixed(6),
            reservedQty: res.toFixed(6),
            openSupplyQty: '0.000000',
            netRequiredQty: net.toFixed(6),
            suggestedDate: new Date(),
            sourceSalesOrderId: demand.salesOrderId ?? null,
          });
        }
      }

      const resolvedWarehouseId =
        input.warehouseId ??
        (
          await tx.warehouse.findFirstOrThrow({
            where: { tenantId: actor.tenantId },
          })
        ).id;

      const run = await tx.mrpRun.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          warehouseId: resolvedWarehouseId,
          runNumber,
          status: 'DRAFT',
          horizonDays,
          createdBy: actor.userId,
          suggestions: { create: suggestionsData },
        },
        include: { suggestions: true },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'MRP_RUN_EXECUTED',
        entityType: 'MRP_RUN',
        entityId: run.id,
        afterJson: { runNumber, suggestionCount: suggestionsData.length },
        correlationId,
      });

      return run;
    });
  }

  async convertSuggestion(
    actor: AuthenticatedActor,
    suggestionId: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const suggestion = await tx.mrpSuggestion.findFirst({
        where: { tenantId: actor.tenantId, id: suggestionId },
        include: { mrpRun: true },
      });
      if (!suggestion) {
        throw new NotFoundException({
          code: 'MRP_SUGGESTION_NOT_FOUND',
          detail: 'MRP suggestion was not found.',
        });
      }
      if (suggestion.status === 'CONVERTED') {
        throw new DomainConflictException(
          'MRP suggestion has already been converted.',
          1,
          'ALREADY_CONVERTED',
        );
      }

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: suggestion.mrpRun.companyId },
        orderBy: { startsAt: 'desc' },
      });

      let convertedDocId = '';
      if (suggestion.suggestionType === 'PRODUCTION_ORDER' && suggestion.bomVersionId) {
        const docNo = fy
          ? await this.numberSeries.allocateNext(tx, {
              tenantId: actor.tenantId,
              companyId: suggestion.mrpRun.companyId,
              documentType: 'PRODUCTION_ORDER',
              fiscalYearId: fy.id,
            })
          : `PRD-${Date.now()}`;

        const po = await tx.productionOrder.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            companyId: suggestion.mrpRun.companyId,
            warehouseId: suggestion.mrpRun.warehouseId,
            bomVersionId: suggestion.bomVersionId,
            salesOrderId: suggestion.sourceSalesOrderId,
            documentNumber: docNo,
            status: 'PLANNED',
            plannedQty: suggestion.netRequiredQty,
            createdBy: actor.userId,
          },
        });
        convertedDocId = po.id;
      } else {
        const docNo = fy
          ? await this.numberSeries.allocateNext(tx, {
              tenantId: actor.tenantId,
              companyId: suggestion.mrpRun.companyId,
              documentType: 'PURCHASE_REQUISITION',
              fiscalYearId: fy.id,
            })
          : `PR-${Date.now()}`;

        const pr = await tx.purchaseRequisition.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            companyId: suggestion.mrpRun.companyId,
            documentNumber: docNo,
            status: 'SUBMITTED',
            requestedBy: actor.userId,
            itemId: suggestion.itemId,
            quantity: suggestion.netRequiredQty,
            neededBy: suggestion.suggestedDate,
          },
        });
        convertedDocId = pr.id;
      }

      const updated = await tx.mrpSuggestion.update({
        where: { id: suggestion.id },
        data: {
          status: 'CONVERTED',
          convertedDocType: suggestion.suggestionType,
          convertedDocId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'MRP_SUGGESTION_CONVERTED',
        entityType: 'MRP_SUGGESTION',
        entityId: suggestion.id,
        afterJson: { convertedDocType: suggestion.suggestionType, convertedDocId },
        correlationId,
      });

      return updated;
    });
  }
}
