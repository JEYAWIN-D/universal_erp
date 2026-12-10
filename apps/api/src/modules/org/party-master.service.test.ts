import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PartyMasterService } from './party-master.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

const TENANT_A = '0193f1a0-0000-7000-8000-000000000001';
const USER_A = '0193f1a0-0000-7000-8000-000000000010';

const actorAdmin: AuthenticatedActor = {
  userId: USER_A,
  tenantId: TENANT_A,
  email: 'admin@nilgiri.example.com',
  permissions: ['org.parties.party.read', 'org.parties.party.create', 'org.parties.party.update'],
  recordScope: 'COMPANY',
  maxApprovalAmount: null,
  sessionId: 'sess-1',
};

const actorReadOnly: AuthenticatedActor = {
  ...actorAdmin,
  permissions: ['org.parties.party.read'],
};

describe('PartyMasterService (Phase 2 Master Data)', () => {
  it('creates Customer with CustomerProfile, Contact & Address and prevents duplicate codes', async () => {
    const partyFindFirst = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'p-1', code: 'CUST-101' });
    const tx = {
      $executeRaw: vi.fn(),
      party: {
        findFirst: partyFindFirst,
        create: vi.fn().mockResolvedValue({ id: 'p-1', code: 'CUST-101', name: 'Acme Retail', partyType: 'CUSTOMER' }),
      },
      customerProfile: { create: vi.fn().mockResolvedValue({ id: 'cp-1' }) },
      vendorProfile: { create: vi.fn() },
      partyContact: { create: vi.fn().mockResolvedValue({ id: 'c-1' }) },
      partyAddress: { create: vi.fn().mockResolvedValue({ id: 'a-1' }) },
      partyBankAccount: { create: vi.fn() },
      auditEvent: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn() },
    };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    } as never;

    const svc = new PartyMasterService(prisma, new PolicyService(), new AuditService());
    partyFindFirst
      .mockReset()
      .mockResolvedValueOnce(null) // dup check
      .mockResolvedValueOnce({ id: 'p-1', code: 'CUST-101', name: 'Acme Retail' }); // return detail

    await svc.createPartyMaster(
      actorAdmin,
      {
        code: 'cust-101',
        name: 'Acme Retail',
        partyType: 'CUSTOMER',
        customerProfile: { gstin: '33AAAAA0000A1Z5' },
        primaryContact: { fullName: 'Ravi Kumar', phone: '9876543210' },
        primaryAddress: { addressType: 'BILLING', line1: '10 MG Road', city: 'Coimbatore' },
      },
      'corr-1',
    );

    expect(tx.customerProfile.create).toHaveBeenCalledTimes(1);
    expect(tx.partyContact.create).toHaveBeenCalledTimes(1);
    expect(tx.partyAddress.create).toHaveBeenCalledTimes(1);

    // Duplicate code check throws DomainConflictException
    partyFindFirst.mockResolvedValueOnce({ id: 'p-1', code: 'CUST-101' });
    await expect(
      svc.createPartyMaster(actorAdmin, { code: 'CUST-101', name: 'Dup', partyType: 'CUSTOMER' }, 'corr-2'),
    ).rejects.toBeInstanceOf(DomainConflictException);
  });

  it('creates Buyer linked to Customer org, enforces RBAC (403) and tenant isolation (404)', async () => {
    const tx = {
      $executeRaw: vi.fn(),
      party: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'p-new' }),
      },
      customerProfile: { create: vi.fn() },
      buyerProfile: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'b-1', buyerCode: 'BUY-001', linkedPartyId: 'p-new' }),
      },
      auditEvent: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn() },
    };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    } as never;

    const svc = new PartyMasterService(prisma, new PolicyService(), new AuditService());

    // Unauthorized actor gets 403 Forbidden
    await expect(
      svc.createBuyer(
        actorReadOnly,
        { buyerCode: 'BUY-001', organizationName: 'Metro Mart', contactPerson: 'Anita' },
        'corr-3',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Authorized actor creates Buyer + linked Customer Org
    const buyer = await svc.createBuyer(
      actorAdmin,
      { buyerCode: 'buy-001', organizationName: 'Metro Mart', contactPerson: 'Anita', createCustomerOrg: true },
      'corr-4',
    );
    expect(buyer.buyerCode).toBe('BUY-001');
    expect(tx.party.create).toHaveBeenCalledTimes(1);

    // Cross-tenant detail lookup returns 404 NotFoundException
    await expect(svc.getPartyDetail(actorAdmin, '0193f1a0-0000-7000-8000-999999999999')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
