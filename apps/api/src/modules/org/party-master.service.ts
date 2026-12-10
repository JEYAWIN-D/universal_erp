import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';

export interface CreatePartyMasterInput {
  code: string;
  name: string;
  partyType: 'CUSTOMER' | 'VENDOR' | 'BOTH';
  currency?: string;
  creditLimit?: string | null;
  customerProfile?: {
    customerType?: 'INDIVIDUAL' | 'BUSINESS';
    legalName?: string;
    displayName?: string;
    category?: string;
    industry?: string;
    registrationNo?: string;
    gstin?: string;
    pan?: string;
    website?: string;
    paymentTerms?: string;
    creditDays?: number;
    openingBalance?: string;
    taxCategory?: string;
    priceList?: string;
    discountPolicy?: string;
    customerGroup?: string;
    remarks?: string;
  };
  vendorProfile?: {
    vendorType?: string;
    legalName?: string;
    displayName?: string;
    category?: string;
    industry?: string;
    registrationNo?: string;
    gstin?: string;
    pan?: string;
    website?: string;
    paymentTerms?: string;
    creditDays?: number;
    openingBalance?: string;
    taxCategory?: string;
    suppliedProducts?: string;
    suppliedServices?: string;
    isPreferred?: boolean;
    minOrderValue?: string;
    deliveryDays?: number;
  };
  primaryContact?: {
    fullName: string;
    designation?: string;
    phone?: string;
    altPhone?: string;
    email?: string;
    altEmail?: string;
  };
  primaryAddress?: {
    addressType?: string;
    country?: string;
    state?: string;
    district?: string;
    city?: string;
    line1: string;
    line2?: string;
    postalCode?: string;
  };
  bankAccount?: {
    bankName: string;
    accountHolder: string;
    accountNumber: string;
    ifscSwift?: string;
    branchName?: string;
  };
}

export interface CreateBuyerInput {
  buyerCode: string;
  buyerType?: 'ORGANIZATION' | 'CONTACT' | 'INDIVIDUAL';
  linkedPartyId?: string;
  createCustomerOrg?: boolean;
  organizationName: string;
  contactPerson: string;
  designation?: string;
  phone?: string;
  email?: string;
  billingAddress?: string;
  deliveryAddress?: string;
  purchaseRequirements?: string;
  paymentTerms?: string;
  taxId?: string;
}

@Injectable()
export class PartyMasterService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async listParties(actor: AuthenticatedActor, partyType?: string, q?: string) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.party.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(partyType ? { partyType: { in: [partyType, 'BOTH'] } } : {}),
          ...(q
            ? {
                OR: [
                  { code: { contains: q, mode: 'insensitive' } },
                  { name: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: {
          customerProfile: true,
          vendorProfile: true,
          _count: { select: { contacts: true, addresses: true, bankAccounts: true, documents: true } },
        },
        orderBy: { code: 'asc' },
        take: 200,
      }),
    );
  }

  async getPartyDetail(actor: AuthenticatedActor, id: string) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const party = await tx.party.findFirst({
        where: { tenantId: actor.tenantId, id },
        include: {
          customerProfile: true,
          vendorProfile: true,
          contacts: { orderBy: { createdAt: 'asc' } },
          addresses: { orderBy: { createdAt: 'asc' } },
          bankAccounts: { orderBy: { createdAt: 'asc' } },
          documents: { orderBy: { createdAt: 'desc' } },
          buyerProfiles: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!party) {
        throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });
      }
      return party;
    });
  }

  async createPartyMaster(actor: AuthenticatedActor, input: CreatePartyMasterInput, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.create' });
    if (!input.code?.trim() || !input.name?.trim()) {
      throw new DomainValidationException('Code and name are required.');
    }
    const normalizedCode = input.code.trim().toUpperCase();

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const dup = await tx.party.findFirst({
        where: { tenantId: actor.tenantId, code: normalizedCode },
      });
      if (dup) {
        throw new DomainConflictException(
          `Party code '${normalizedCode}' already exists.`,
          undefined,
          'DUPLICATE_PARTY_CODE',
        );
      }

      const partyId = newUuidV7();
      const party = await tx.party.create({
        data: {
          id: partyId,
          tenantId: actor.tenantId,
          code: normalizedCode,
          name: input.name.trim(),
          partyType: input.partyType,
          currency: (input.currency ?? 'INR').toUpperCase(),
          creditLimit: input.creditLimit && input.creditLimit.trim() !== '' ? input.creditLimit.trim() : null,
          isActive: true,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
      });

      if (input.partyType === 'CUSTOMER' || input.partyType === 'BOTH') {
        const cp = input.customerProfile;
        await tx.customerProfile.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            partyId,
            customerType: cp?.customerType ?? 'BUSINESS',
            legalName: cp?.legalName?.trim() || party.name,
            displayName: cp?.displayName?.trim() || party.name,
            category: cp?.category ?? null,
            industry: cp?.industry ?? null,
            registrationNo: cp?.registrationNo ?? null,
            gstin: cp?.gstin ?? null,
            pan: cp?.pan ?? null,
            website: cp?.website ?? null,
            paymentTerms: cp?.paymentTerms ?? 'NET_30',
            creditDays: cp?.creditDays ?? 30,
            openingBalance: cp?.openingBalance ?? '0',
            taxCategory: cp?.taxCategory ?? null,
            priceList: cp?.priceList ?? null,
            discountPolicy: cp?.discountPolicy ?? null,
            customerGroup: cp?.customerGroup ?? null,
            remarks: cp?.remarks ?? null,
          },
        });
      }

      if (input.partyType === 'VENDOR' || input.partyType === 'BOTH') {
        const vp = input.vendorProfile;
        await tx.vendorProfile.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            partyId,
            vendorType: vp?.vendorType ?? 'BUSINESS',
            legalName: vp?.legalName?.trim() || party.name,
            displayName: vp?.displayName?.trim() || party.name,
            category: vp?.category ?? null,
            industry: vp?.industry ?? null,
            registrationNo: vp?.registrationNo ?? null,
            gstin: vp?.gstin ?? null,
            pan: vp?.pan ?? null,
            website: vp?.website ?? null,
            paymentTerms: vp?.paymentTerms ?? 'NET_30',
            creditDays: vp?.creditDays ?? 30,
            openingBalance: vp?.openingBalance ?? '0',
            taxCategory: vp?.taxCategory ?? null,
            suppliedProducts: vp?.suppliedProducts ?? null,
            suppliedServices: vp?.suppliedServices ?? null,
            isPreferred: vp?.isPreferred ?? false,
            minOrderValue: vp?.minOrderValue ? vp.minOrderValue : null,
            deliveryDays: vp?.deliveryDays ?? null,
          },
        });
      }

      if (input.primaryContact?.fullName?.trim()) {
        await tx.partyContact.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            partyId,
            fullName: input.primaryContact.fullName.trim(),
            designation: input.primaryContact.designation ?? null,
            phone: input.primaryContact.phone ?? null,
            altPhone: input.primaryContact.altPhone ?? null,
            email: input.primaryContact.email ?? null,
            altEmail: input.primaryContact.altEmail ?? null,
            isPrimary: true,
          },
        });
      }

      if (input.primaryAddress?.line1?.trim()) {
        await tx.partyAddress.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            partyId,
            addressType: input.primaryAddress.addressType ?? 'BILLING',
            country: input.primaryAddress.country ?? 'IN',
            state: input.primaryAddress.state ?? null,
            district: input.primaryAddress.district ?? null,
            city: input.primaryAddress.city ?? null,
            line1: input.primaryAddress.line1.trim(),
            line2: input.primaryAddress.line2 ?? null,
            postalCode: input.primaryAddress.postalCode ?? null,
            isDefault: true,
          },
        });
      }

      if (input.bankAccount?.bankName?.trim() && input.bankAccount?.accountNumber?.trim()) {
        await tx.partyBankAccount.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            partyId,
            bankName: input.bankAccount.bankName.trim(),
            accountHolder: input.bankAccount.accountHolder?.trim() || party.name,
            accountNumber: input.bankAccount.accountNumber.trim(),
            ifscSwift: input.bankAccount.ifscSwift ?? null,
            branchName: input.bankAccount.branchName ?? null,
            isDefault: true,
          },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PARTY_CREATED',
        entityType: 'PARTY',
        entityId: party.id,
        afterJson: { code: party.code, name: party.name, partyType: party.partyType },
        correlationId,
      });

      return tx.party.findFirst({
        where: { tenantId: actor.tenantId, id: partyId },
        include: { customerProfile: true, vendorProfile: true, contacts: true, addresses: true, bankAccounts: true },
      });
    });
  }

  async updatePartyMaster(
    actor: AuthenticatedActor,
    id: string,
    input: Partial<CreatePartyMasterInput>,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) {
        throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });
      }

      const updated = await tx.party.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.currency !== undefined ? { currency: input.currency.toUpperCase() } : {}),
          ...(input.creditLimit !== undefined
            ? { creditLimit: input.creditLimit && input.creditLimit.trim() !== '' ? input.creditLimit.trim() : null }
            : {}),
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });

      if (input.customerProfile && (existing.partyType === 'CUSTOMER' || existing.partyType === 'BOTH')) {
        const cp = input.customerProfile;
        await tx.customerProfile.upsert({
          where: { tenantId_partyId: { tenantId: actor.tenantId, partyId: id } },
          create: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            partyId: id,
            legalName: cp.legalName ?? updated.name,
            displayName: cp.displayName ?? updated.name,
            gstin: cp.gstin ?? null,
            pan: cp.pan ?? null,
            paymentTerms: cp.paymentTerms ?? 'NET_30',
            creditDays: cp.creditDays ?? 30,
          },
          update: {
            ...(cp.legalName !== undefined ? { legalName: cp.legalName } : {}),
            ...(cp.displayName !== undefined ? { displayName: cp.displayName } : {}),
            ...(cp.gstin !== undefined ? { gstin: cp.gstin } : {}),
            ...(cp.pan !== undefined ? { pan: cp.pan } : {}),
            ...(cp.paymentTerms !== undefined ? { paymentTerms: cp.paymentTerms } : {}),
            ...(cp.creditDays !== undefined ? { creditDays: cp.creditDays } : {}),
            ...(cp.category !== undefined ? { category: cp.category } : {}),
            ...(cp.industry !== undefined ? { industry: cp.industry } : {}),
            ...(cp.website !== undefined ? { website: cp.website } : {}),
            ...(cp.remarks !== undefined ? { remarks: cp.remarks } : {}),
          },
        });
      }

      if (input.vendorProfile && (existing.partyType === 'VENDOR' || existing.partyType === 'BOTH')) {
        const vp = input.vendorProfile;
        await tx.vendorProfile.upsert({
          where: { tenantId_partyId: { tenantId: actor.tenantId, partyId: id } },
          create: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            partyId: id,
            legalName: vp.legalName ?? updated.name,
            displayName: vp.displayName ?? updated.name,
            gstin: vp.gstin ?? null,
            pan: vp.pan ?? null,
            paymentTerms: vp.paymentTerms ?? 'NET_30',
            creditDays: vp.creditDays ?? 30,
          },
          update: {
            ...(vp.legalName !== undefined ? { legalName: vp.legalName } : {}),
            ...(vp.displayName !== undefined ? { displayName: vp.displayName } : {}),
            ...(vp.gstin !== undefined ? { gstin: vp.gstin } : {}),
            ...(vp.pan !== undefined ? { pan: vp.pan } : {}),
            ...(vp.paymentTerms !== undefined ? { paymentTerms: vp.paymentTerms } : {}),
            ...(vp.creditDays !== undefined ? { creditDays: vp.creditDays } : {}),
            ...(vp.category !== undefined ? { category: vp.category } : {}),
            ...(vp.isPreferred !== undefined ? { isPreferred: vp.isPreferred } : {}),
            ...(vp.suppliedProducts !== undefined ? { suppliedProducts: vp.suppliedProducts } : {}),
          },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PARTY_UPDATED',
        entityType: 'PARTY',
        entityId: id,
        afterJson: { name: updated.name, currency: updated.currency },
        correlationId,
      });

      return this.getPartyDetail(actor, id);
    });
  }

  async setPartyStatus(actor: AuthenticatedActor, id: string, isActive: boolean) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });
      return tx.party.update({ where: { id }, data: { isActive, updatedBy: actor.userId } });
    });
  }

  async addContact(
    actor: AuthenticatedActor,
    partyId: string,
    input: { fullName: string; designation?: string; phone?: string; email?: string; isPrimary?: boolean },
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const party = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id: partyId } });
      if (!party) throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });
      return tx.partyContact.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          partyId,
          fullName: input.fullName.trim(),
          designation: input.designation ?? null,
          phone: input.phone ?? null,
          email: input.email ?? null,
          isPrimary: input.isPrimary ?? false,
        },
      });
    });
  }

  async addAddress(
    actor: AuthenticatedActor,
    partyId: string,
    input: { addressType: string; country?: string; state?: string; city?: string; line1: string; postalCode?: string; isDefault?: boolean },
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const party = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id: partyId } });
      if (!party) throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });
      return tx.partyAddress.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          partyId,
          addressType: input.addressType || 'BILLING',
          country: input.country ?? 'IN',
          state: input.state ?? null,
          city: input.city ?? null,
          line1: input.line1.trim(),
          postalCode: input.postalCode ?? null,
          isDefault: input.isDefault ?? false,
        },
      });
    });
  }

  async addBankAccount(
    actor: AuthenticatedActor,
    partyId: string,
    input: { bankName: string; accountHolder: string; accountNumber: string; ifscSwift?: string; branchName?: string; isDefault?: boolean },
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const party = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id: partyId } });
      if (!party) throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });
      return tx.partyBankAccount.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          partyId,
          bankName: input.bankName.trim(),
          accountHolder: input.accountHolder.trim(),
          accountNumber: input.accountNumber.trim(),
          ifscSwift: input.ifscSwift ?? null,
          branchName: input.branchName ?? null,
          isDefault: input.isDefault ?? false,
        },
      });
    });
  }

  async addDocument(
    actor: AuthenticatedActor,
    partyId: string,
    input: { docType: string; title: string; fileRef: string },
  ) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const party = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id: partyId } });
      if (!party) throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });
      return tx.partyDocument.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          partyId,
          docType: input.docType || 'OTHER',
          title: input.title.trim(),
          fileRef: input.fileRef.trim(),
        },
      });
    });
  }

  async getPartyLedger(actor: AuthenticatedActor, partyId: string) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const party = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id: partyId } });
      if (!party) throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Business party was not found.' });

      const [salesOrders, salesInvoices, salesQuotations, purchaseOrders, vendorInvoices, vendorQuotations] =
        await Promise.all([
          tx.salesOrder.findMany({ where: { tenantId: actor.tenantId, customerId: partyId }, orderBy: { orderDate: 'desc' }, take: 50 }),
          tx.salesInvoice.findMany({ where: { tenantId: actor.tenantId, customerId: partyId }, orderBy: { invoiceDate: 'desc' }, take: 50 }),
          tx.salesQuotation.findMany({ where: { tenantId: actor.tenantId, customerId: partyId }, orderBy: { createdAt: 'desc' }, take: 50 }),
          tx.purchaseOrder.findMany({ where: { tenantId: actor.tenantId, vendorId: partyId }, orderBy: { orderDate: 'desc' }, take: 50 }),
          tx.vendorInvoice.findMany({ where: { tenantId: actor.tenantId, vendorId: partyId }, orderBy: { invoiceDate: 'desc' }, take: 50 }),
          tx.vendorQuotation.findMany({ where: { tenantId: actor.tenantId, vendorId: partyId }, orderBy: { createdAt: 'desc' }, take: 50 }),
        ]);

      const invoiceIds = salesInvoices.map((i) => i.id);
      const vendorInvIds = vendorInvoices.map((i) => i.id);
      const [customerReceipts, vendorPayments] = await Promise.all([
        invoiceIds.length
          ? tx.customerReceipt.findMany({ where: { tenantId: actor.tenantId, salesInvoiceId: { in: invoiceIds } } })
          : Promise.resolve([]),
        vendorInvIds.length
          ? tx.vendorPayment.findMany({ where: { tenantId: actor.tenantId, vendorInvoiceId: { in: vendorInvIds } } })
          : Promise.resolve([]),
      ]);

      return {
        party,
        customer: { salesQuotations, salesOrders, salesInvoices, customerReceipts },
        vendor: { vendorQuotations, purchaseOrders, vendorInvoices, vendorPayments },
      };
    });
  }

  async listBuyers(actor: AuthenticatedActor, q?: string) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.buyerProfile.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(q
            ? {
                OR: [
                  { buyerCode: { contains: q, mode: 'insensitive' } },
                  { organizationName: { contains: q, mode: 'insensitive' } },
                  { contactPerson: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: { linkedParty: { select: { id: true, code: true, name: true, partyType: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }

  async createBuyer(actor: AuthenticatedActor, input: CreateBuyerInput, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.create' });
    if (!input.buyerCode?.trim() || !input.organizationName?.trim() || !input.contactPerson?.trim()) {
      throw new DomainValidationException('buyerCode, organizationName, and contactPerson are required.');
    }
    const normalizedCode = input.buyerCode.trim().toUpperCase();

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const dup = await tx.buyerProfile.findFirst({
        where: { tenantId: actor.tenantId, buyerCode: normalizedCode },
      });
      if (dup) {
        throw new DomainConflictException(
          `Buyer code '${normalizedCode}' already exists.`,
          undefined,
          'DUPLICATE_BUYER_CODE',
        );
      }

      let linkedPartyId = input.linkedPartyId ?? null;
      if (linkedPartyId) {
        const party = await tx.party.findFirst({ where: { tenantId: actor.tenantId, id: linkedPartyId } });
        if (!party) {
          throw new NotFoundException({ code: 'PARTY_NOT_FOUND', detail: 'Linked customer organization not found.' });
        }
      } else if (input.createCustomerOrg) {
        const partyId = newUuidV7();
        const orgCode = `CUST-${normalizedCode}`;
        const existingOrg = await tx.party.findFirst({ where: { tenantId: actor.tenantId, code: orgCode } });
        if (existingOrg) {
          linkedPartyId = existingOrg.id;
        } else {
          await tx.party.create({
            data: {
              id: partyId,
              tenantId: actor.tenantId,
              code: orgCode,
              name: input.organizationName.trim(),
              partyType: 'CUSTOMER',
              currency: 'INR',
              createdBy: actor.userId,
              updatedBy: actor.userId,
            },
          });
          await tx.customerProfile.create({
            data: {
              id: newUuidV7(),
              tenantId: actor.tenantId,
              partyId,
              legalName: input.organizationName.trim(),
              displayName: input.organizationName.trim(),
              paymentTerms: input.paymentTerms ?? 'NET_30',
            },
          });
          linkedPartyId = partyId;
        }
      }

      const buyer = await tx.buyerProfile.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          buyerCode: normalizedCode,
          linkedPartyId,
          buyerType: input.buyerType ?? 'ORGANIZATION',
          organizationName: input.organizationName.trim(),
          contactPerson: input.contactPerson.trim(),
          designation: input.designation ?? null,
          phone: input.phone ?? null,
          email: input.email ?? null,
          billingAddress: input.billingAddress ?? null,
          deliveryAddress: input.deliveryAddress ?? null,
          purchaseRequirements: input.purchaseRequirements ?? null,
          paymentTerms: input.paymentTerms ?? null,
          taxId: input.taxId ?? null,
          status: 'ACTIVE',
        },
        include: { linkedParty: { select: { id: true, code: true, name: true, partyType: true } } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'BUYER_CREATED',
        entityType: 'BUYER_PROFILE',
        entityId: buyer.id,
        afterJson: { buyerCode: buyer.buyerCode, organizationName: buyer.organizationName, linkedPartyId },
        correlationId,
      });

      return buyer;
    });
  }

  async updateBuyer(actor: AuthenticatedActor, id: string, input: Partial<CreateBuyerInput> & { status?: string }) {
    this.policy.assertCan({ actor, permission: 'org.parties.party.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.buyerProfile.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) throw new NotFoundException({ code: 'BUYER_NOT_FOUND', detail: 'Buyer was not found.' });
      return tx.buyerProfile.update({
        where: { id },
        data: {
          ...(input.organizationName !== undefined ? { organizationName: input.organizationName } : {}),
          ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson } : {}),
          ...(input.designation !== undefined ? { designation: input.designation } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.billingAddress !== undefined ? { billingAddress: input.billingAddress } : {}),
          ...(input.deliveryAddress !== undefined ? { deliveryAddress: input.deliveryAddress } : {}),
          ...(input.purchaseRequirements !== undefined ? { purchaseRequirements: input.purchaseRequirements } : {}),
          ...(input.paymentTerms !== undefined ? { paymentTerms: input.paymentTerms } : {}),
          ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
          ...(input.linkedPartyId !== undefined ? { linkedPartyId: input.linkedPartyId } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
        },
        include: { linkedParty: { select: { id: true, code: true, name: true, partyType: true } } },
      });
    });
  }
}
