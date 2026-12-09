import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { CreateExchangeRateInput, CreateUomConversionInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';

@Injectable()
export class OrgMasterService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  async listCompanies(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.company.findMany({ where: { tenantId: actor.tenantId }, include: { branches: true } }),
    );
  }

  async createExchangeRate(actor: AuthenticatedActor, input: CreateExchangeRateInput) {
    this.policy.assertCan({ actor, permission: 'org.currencies.exchange_rate.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.exchangeRate.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          fromCurrency: input.fromCurrency,
          toCurrency: input.toCurrency,
          rate: input.rate,
          effectiveAt: new Date(input.effectiveAt),
          source: input.source,
          createdBy: actor.userId,
        },
      }),
    );
  }

  async listExchangeRates(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.currencies.exchange_rate.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.exchangeRate.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { effectiveAt: 'desc' },
        take: 100,
      }),
    );
  }

  async createUomConversion(actor: AuthenticatedActor, input: CreateUomConversionInput) {
    this.policy.assertCan({ actor, permission: 'org.uoms.uom_conversion.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.uomConversion.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          fromUom: input.fromUom,
          toUom: input.toUom,
          factor: input.factor,
        },
      }),
    );
  }

  async listItems(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.items.item.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.item.findMany({ where: { tenantId: actor.tenantId }, orderBy: { sku: 'asc' }, take: 100 }),
    );
  }

  async getItemById(actor: AuthenticatedActor, id: string) {
    this.policy.assertCan({ actor, permission: 'org.items.item.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const item = await tx.item.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!item) {
        throw new NotFoundException({ code: 'ITEM_NOT_FOUND', detail: 'Item was not found.' });
      }
      return item;
    });
  }
}
