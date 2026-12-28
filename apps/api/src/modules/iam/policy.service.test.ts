import { describe, it, expect } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from './policy.service.js';

const baseActor: AuthenticatedActor = {
  userId: 'user-1',
  tenantId: 'tenant-a',
  email: 'officer@example.com',
  permissions: ['procurement.orders.purchase_order.create', 'procurement.orders.purchase_order.approve'],
  recordScope: 'COMPANY',
  maxApprovalAmount: '100000.0000',
  sessionId: 'sess-1',
};

describe('PolicyService (RBAC, Maker-Checker, Approval Limits)', () => {
  const policy = new PolicyService();

  it('denies by default when permission is missing', () => {
    expect(() =>
      policy.assertCan({
        actor: baseActor,
        permission: 'finance.journals.journal_entry.post',
      }),
    ).toThrow(ForbiddenException);
  });

  it('enforces maker-checker segregation of duties on approve', () => {
    expect(() =>
      policy.assertCan({
        actor: baseActor,
        permission: 'procurement.orders.purchase_order.approve',
        documentCreatorId: 'user-1',
        approvalAmount: '5000.0000',
      }),
    ).toThrow(ForbiddenException);
  });

  it('enforces approval amount limits', () => {
    expect(() =>
      policy.assertCan({
        actor: baseActor,
        permission: 'procurement.orders.purchase_order.approve',
        documentCreatorId: 'user-2',
        approvalAmount: '150000.0000',
      }),
    ).toThrow(ForbiddenException);
  });

  it('allows valid approval within limit by a different user', () => {
    expect(() =>
      policy.assertCan({
        actor: baseActor,
        permission: 'procurement.orders.purchase_order.approve',
        documentCreatorId: 'user-2',
        approvalAmount: '50000.0000',
      }),
    ).not.toThrow();
  });

  it('explains why access is allowed or denied', () => {
    const denied = policy.evaluateAccess({
      actor: baseActor,
      permission: 'procurement.orders.purchase_order.approve',
      documentCreatorId: 'user-1',
    });
    expect(denied.allowed).toBe(false);
    expect(denied.policyRule).toBe('MAKER_CHECKER_VIOLATION');

    const allowed = policy.evaluateAccess({
      actor: baseActor,
      permission: 'procurement.orders.purchase_order.create',
    });
    expect(allowed.allowed).toBe(true);
    expect(allowed.policyRule).toBe('ALLOW');
  });

  it('detects toxic Segregation of Duties conflicts', () => {
    const conflicts = policy.detectSodConflicts([
      'procurement.orders.purchase_order.create',
      'procurement.orders.purchase_order.approve',
      'governance.auditor.engagement.signoff',
      'finance.journals.journal_entry.post',
    ]);
    expect(conflicts.map((c) => c.code)).toContain('SOD_PO_MAKER_CHECKER');
    expect(conflicts.map((c) => c.code)).toContain('SOD_AUDITOR_MUTATION');
  });
});
