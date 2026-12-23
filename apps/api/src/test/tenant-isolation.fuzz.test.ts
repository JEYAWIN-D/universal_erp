import { describe, it, expect } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../modules/iam/policy.service.js';
import { WorkflowService } from '../modules/workflow/workflow.service.js';
import { PurchaseOrderService } from '../modules/procurement/purchase-order.service.js';
import { PlatformService } from '../modules/platform/platform.service.js';
import { FinanceService } from '../modules/finance/finance.service.js';
import { SalesService } from '../modules/sales/sales.service.js';
import { PayrollService } from '../modules/hrms/payroll.service.js';

/**
 * Mandatory Tenant-Isolation Gate (Part 3):
 * Tenant B calling every endpoint/action against Tenant A's document IDs
 * MUST receive 404 Not Found (never 403 Forbidden, never Tenant A data).
 */
describe('Tenant Isolation Fuzz Gate (Part 3)', () => {
  const tenantAData = new Map<string, any>();
  const tenantAPoId = '0193f1a0-0000-7000-8000-00000000aaaa';

  tenantAData.set(`tenant-a:${tenantAPoId}`, {
    id: tenantAPoId,
    tenantId: 'tenant-a',
    status: 'DRAFT',
    version: 1,
    totalAmount: '1000.0000',
    createdBy: 'user-a',
  });

  const mockRepo: any = {
    runInTenantTx: async (_tenantId: string, fn: (tx: any) => Promise<any>) => fn({}),
    findById: async (_tx: any, tenantId: string, id: string) =>
      tenantAData.get(`${tenantId}:${id}`) ?? null,
  };

  const service = new PurchaseOrderService(
    mockRepo,
    new PolicyService(),
    new WorkflowService({} as never, new PolicyService(), {} as any),
    {} as any,
    {} as any,
    {} as any,
  );

  const tenantBActor: AuthenticatedActor = {
    userId: 'user-b',
    tenantId: 'tenant-b',
    email: 'attacker@tenant-b.com',
    permissions: [
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.update',
      'procurement.orders.purchase_order.submit',
      'procurement.orders.purchase_order.approve',
      'procurement.orders.purchase_order.reject',
      'procurement.orders.purchase_order.post',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: '9999999.0000',
    sessionId: 'sess-b',
  };

  it('returns 404 NotFoundException for all Tenant B operations against Tenant A PO', async () => {
    await expect(service.getById(tenantBActor, tenantAPoId)).rejects.toThrow(NotFoundException);
    await expect(
      service.updateDraft(tenantBActor, tenantAPoId, 1, { notes: 'hijack' }, 'corr'),
    ).rejects.toThrow(NotFoundException);
    await expect(service.submit(tenantBActor, tenantAPoId, 'corr')).rejects.toThrow(NotFoundException);
    await expect(service.approve(tenantBActor, tenantAPoId, 'corr')).rejects.toThrow(NotFoundException);
    await expect(service.reject(tenantBActor, tenantAPoId, 'bad', 'corr')).rejects.toThrow(NotFoundException);
    await expect(service.post(tenantBActor, tenantAPoId, 'corr')).rejects.toThrow(NotFoundException);
  });

  it('denies tenant actors from invoking platform-level Founder endpoints', async () => {
    const platformService = new PlatformService({} as any);
    await expect(platformService.listTenants(tenantBActor)).rejects.toThrow(ForbiddenException);
  });

  it('returns 404 NotFoundException when Tenant B attempts to reverse Tenant A journal', async () => {
    const financeRepo: any = {
      runInTenantTx: async (_t: string, fn: (tx: any) => Promise<any>) => fn({}),
      findJournalById: async () => null,
    };
    const financeService = new FinanceService(
      financeRepo,
      new PolicyService(),
      {} as any,
      {} as any,
    );
    const tenantBFinanceActor: AuthenticatedActor = {
      ...tenantBActor,
      permissions: ['finance.journals.journal_entry.reverse'],
    };
    await expect(
      financeService.reverseJournal(tenantBFinanceActor, '0193f1a0-0000-7000-8000-00000000bbbb', 'hijack', 'corr'),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns 404 NotFoundException when Tenant B attempts to receipt Tenant A Sales Invoice', async () => {
    const mockTx: any = {
      $executeRaw: async () => 1,
      salesInvoice: { findFirst: async () => null },
    };
    const salesService = new SalesService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const tenantBSalesActor: AuthenticatedActor = {
      ...tenantBActor,
      permissions: ['sales.receipts.customer_receipt.create'],
    };
    await expect(
      salesService.createCustomerReceipt(
        tenantBSalesActor,
        {
          companyId: '0193f1a0-0000-7000-8000-000000000001',
          salesInvoiceId: '0193f1a0-0000-7000-8000-00000000cccc',
          receiptDate: '2026-12-09T10:00:00.000Z',
          amount: '100.0000',
          paymentMethod: 'BANK_TRANSFER',
        },
        'corr',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns 404 NotFoundException when Tenant B attempts to access Tenant A restricted employee data', async () => {
    const mockTx: any = {
      $executeRaw: async () => 1,
      employee: { findFirst: async () => null },
    };
    const payrollService = new PayrollService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      {} as any,
    );
    const tenantBHrActor: AuthenticatedActor = {
      ...tenantBActor,
      permissions: ['hrms.payroll.employee_salary.read_restricted'],
    };
    await expect(
      payrollService.getEmployeeRestrictedDetails(
        tenantBHrActor,
        '0193f1a0-0000-7000-8000-00000000dddd',
        'unauthorized lookup',
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
