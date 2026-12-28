import { Injectable } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';

@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly numberSeries: NumberSeriesService,
  ) {}

  async createLead(
    actor: AuthenticatedActor,
    input: { name: string; company?: string; email?: string; estValue?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.crmLead.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          name: input.name,
          company: input.company ?? null,
          email: input.email ?? null,
          estValue: input.estValue ?? '0',
          ownerId: actor.userId,
        },
      }),
    );
  }

  /**
   * Preserves immutable Sales Quotation revisions (Part 7: never overwrite accepted revision).
   */
  async createQuotationRevision(
    actor: AuthenticatedActor,
    input: { companyId: string; customerId: string; documentNumber?: string; totalAmount: string; currencyCode?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      let docNo = input.documentNumber;
      let nextRev = 1;

      if (docNo) {
        const latest = await tx.salesQuotation.findFirst({
          where: { tenantId: actor.tenantId, documentNumber: docNo },
          orderBy: { revisionNo: 'desc' },
        });
        if (latest) {
          nextRev = latest.revisionNo + 1;
          await tx.salesQuotation.updateMany({
            where: { tenantId: actor.tenantId, documentNumber: docNo, status: { not: 'ACCEPTED' } },
            data: { status: 'SUPERSEDED' },
          });
        }
      } else {
        const fy = await tx.fiscalYear.findFirst({
          where: { tenantId: actor.tenantId, companyId: input.companyId },
          orderBy: { startsAt: 'desc' },
        });
        docNo = fy
          ? await this.numberSeries.allocateNext(tx, {
              tenantId: actor.tenantId,
              companyId: input.companyId,
              documentType: 'SALES_QUOTATION',
              fiscalYearId: fy.id,
            })
          : `SQ-${Date.now()}`;
      }

      return tx.salesQuotation.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          customerId: input.customerId,
          documentNumber: docNo,
          revisionNo: nextRev,
          status: 'DRAFT',
          totalAmount: input.totalAmount,
          currencyCode: input.currencyCode ?? 'INR',
        },
      });
    });
  }

  async listLeads(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.crmLead.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async listQuotations(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.salesQuotation.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: [{ documentNumber: 'asc' }, { revisionNo: 'desc' }],
        take: 100,
      }),
    );
  }

  async listPriceLists(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.priceList.findMany({
        where: { tenantId: actor.tenantId },
        include: { items: true },
        orderBy: { effectiveFrom: 'desc' },
        take: 50,
      }),
    );
  }

  async createPriceList(
    actor: AuthenticatedActor,
    input: {
      code: string;
      name: string;
      currencyCode?: string;
      customerId?: string;
      effectiveFrom: string;
      items?: Array<{ itemId: string; unitPrice: string; discountPct?: string }>;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'sales.orders.sales_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.priceList.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          currencyCode: input.currencyCode ?? 'INR',
          customerId: input.customerId ?? null,
          effectiveFrom: new Date(input.effectiveFrom),
          items: input.items?.length
            ? {
                create: input.items.map((it) => ({
                  id: newUuidV7(),
                  tenantId: actor.tenantId,
                  itemId: it.itemId,
                  unitPrice: it.unitPrice,
                  discountPct: it.discountPct ?? '0',
                })),
              }
            : undefined,
        },
        include: { items: true },
      }),
    );
  }
}
