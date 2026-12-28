import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { CreateExchangeRateInput, CreateUomConversionInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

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

  async listParties(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.party.findMany({ where: { tenantId: actor.tenantId }, orderBy: { code: 'asc' }, take: 100 }),
    );
  }

  async createParty(
    actor: AuthenticatedActor,
    input: { code: string; name: string; partyType: 'CUSTOMER' | 'VENDOR' | 'BOTH'; currency?: string; creditLimit?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.party.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          partyType: input.partyType,
          currency: (input.currency ?? 'INR').toUpperCase(),
          creditLimit: input.creditLimit && input.creditLimit.trim() !== '' ? input.creditLimit.trim() : null,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
      }),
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

  async createItem(
    actor: AuthenticatedActor,
    input: {
      sku: string;
      name: string;
      uomCode?: string;
      isStockItem?: boolean;
      category?: string;
      barcode?: string;
      description?: string;
      brand?: string;
      model?: string;
      hsnSacCode?: string;
      taxRate?: string;
      purchasePrice?: string;
      sellingPrice?: string;
      standardCost?: string;
      minStock?: string;
      maxStock?: string;
      reorderLevel?: string;
      trackBatch?: boolean;
      trackSerial?: boolean;
      trackExpiry?: boolean;
      shelfLifeDays?: number;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.create' });
    const sku = input.sku.trim().toUpperCase();
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const dup = await tx.item.findFirst({ where: { tenantId: actor.tenantId, sku } });
      if (dup) throw new DomainConflictException(`SKU '${sku}' already exists.`, undefined, 'DUPLICATE_ITEM_SKU');
      return tx.item.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          sku,
          name: input.name.trim(),
          uomCode: (input.uomCode ?? 'NOS').trim().toUpperCase(),
          isStockItem: input.isStockItem ?? true,
          category: input.category ?? 'TRADING',
          barcode: input.barcode || null,
          description: input.description || null,
          brand: input.brand || null,
          model: input.model || null,
          hsnSacCode: input.hsnSacCode || null,
          taxRate: input.taxRate ?? '0',
          purchasePrice: input.purchasePrice ?? '0',
          sellingPrice: input.sellingPrice ?? '0',
          standardCost: input.standardCost ?? '0',
          minStock: input.minStock ?? '0',
          maxStock: input.maxStock ?? '0',
          reorderLevel: input.reorderLevel ?? '0',
          trackBatch: input.trackBatch ?? false,
          trackSerial: input.trackSerial ?? false,
          trackExpiry: input.trackExpiry ?? false,
          shelfLifeDays: input.shelfLifeDays ?? null,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
      });
    });
  }

  async updateItem(
    actor: AuthenticatedActor,
    id: string,
    input: Partial<{
      name: string;
      uomCode: string;
      isStockItem: boolean;
      category: string;
      barcode: string;
      description: string;
      brand: string;
      model: string;
      hsnSacCode: string;
      taxRate: string;
      purchasePrice: string;
      sellingPrice: string;
      standardCost: string;
      minStock: string;
      maxStock: string;
      reorderLevel: string;
      trackBatch: boolean;
      trackSerial: boolean;
      trackExpiry: boolean;
      shelfLifeDays: number;
      isActive: boolean;
    }>,
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.item.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) throw new NotFoundException({ code: 'ITEM_NOT_FOUND', detail: 'Item was not found.' });
      return tx.item.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.uomCode !== undefined ? { uomCode: input.uomCode.trim().toUpperCase() } : {}),
          ...(input.isStockItem !== undefined ? { isStockItem: input.isStockItem } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.barcode !== undefined ? { barcode: input.barcode || null } : {}),
          ...(input.description !== undefined ? { description: input.description || null } : {}),
          ...(input.brand !== undefined ? { brand: input.brand || null } : {}),
          ...(input.model !== undefined ? { model: input.model || null } : {}),
          ...(input.hsnSacCode !== undefined ? { hsnSacCode: input.hsnSacCode || null } : {}),
          ...(input.taxRate !== undefined ? { taxRate: input.taxRate } : {}),
          ...(input.purchasePrice !== undefined ? { purchasePrice: input.purchasePrice } : {}),
          ...(input.sellingPrice !== undefined ? { sellingPrice: input.sellingPrice } : {}),
          ...(input.standardCost !== undefined ? { standardCost: input.standardCost } : {}),
          ...(input.minStock !== undefined ? { minStock: input.minStock } : {}),
          ...(input.maxStock !== undefined ? { maxStock: input.maxStock } : {}),
          ...(input.reorderLevel !== undefined ? { reorderLevel: input.reorderLevel } : {}),
          ...(input.trackBatch !== undefined ? { trackBatch: input.trackBatch } : {}),
          ...(input.trackSerial !== undefined ? { trackSerial: input.trackSerial } : {}),
          ...(input.trackExpiry !== undefined ? { trackExpiry: input.trackExpiry } : {}),
          ...(input.shelfLifeDays !== undefined ? { shelfLifeDays: input.shelfLifeDays } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });
    });
  }

  async listDepartments(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.department.findMany({ where: { tenantId: actor.tenantId }, orderBy: { code: 'asc' } }),
    );
  }

  async createDepartment(actor: AuthenticatedActor, input: { companyId: string; code: string; name: string }) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.department.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
        },
      }),
    );
  }

  async listDesignations(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.designation.findMany({ where: { tenantId: actor.tenantId }, orderBy: { code: 'asc' } }),
    );
  }

  async createDesignation(actor: AuthenticatedActor, input: { code: string; name: string }) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.designation.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
        },
      }),
    );
  }

  async listCostCentres(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.costCentre.findMany({ where: { tenantId: actor.tenantId }, orderBy: { code: 'asc' } }),
    );
  }

  async createCostCentre(actor: AuthenticatedActor, input: { companyId: string; code: string; name: string }) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.costCentre.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
        },
      }),
    );
  }

  async listFactories(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.factory.findMany({ where: { tenantId: actor.tenantId }, orderBy: { code: 'asc' } }),
    );
  }

  async createFactory(
    actor: AuthenticatedActor,
    input: { companyId: string; code: string; name: string; locationCode: string; gstin?: string; address?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'org.setup.wizard.execute' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.factory.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          locationCode: input.locationCode.trim().toUpperCase(),
          gstin: input.gstin ?? null,
          address: input.address ?? null,
        },
      }),
    );
  }
}
