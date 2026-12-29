import { ForbiddenException, Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import type { AuthenticatedActor } from '@custom-erp/shared-types';

export interface PolicyCheckInput {
  actor: AuthenticatedActor;
  permission: string;
  documentCreatorId?: string;
  approvalAmount?: string;
  allowMakerCheckerException?: boolean;
  makerCheckerJustification?: string;
  recordScope?: 'OWN' | 'DEPARTMENT' | 'BRANCH' | 'COMPANY' | 'TENANT';
  targetOwnerId?: string;
  targetBranchId?: string;
  allowedBranchIds?: string[];
}

export interface SodConflict {
  code: string;
  severity: 'HIGH' | 'CRITICAL';
  description: string;
  conflictingPermissions: string[];
}

export interface AccessExplanation {
  allowed: boolean;
  permission: string;
  policyRule: 'ALLOW' | 'PERMISSION_DENIED' | 'MAKER_CHECKER_VIOLATION' | 'APPROVAL_LIMIT_EXCEEDED' | 'RECORD_SCOPE_VIOLATION' | 'BRANCH_SCOPE_VIOLATION';
  reason: string;
}

const SOD_RULES: Array<{ code: string; severity: 'HIGH' | 'CRITICAL'; description: string; allOf: string[] }> = [
  {
    code: 'SOD_PO_MAKER_CHECKER',
    severity: 'HIGH',
    description: 'Purchase Order creator also holds Purchase Order approval authority.',
    allOf: ['procurement.orders.purchase_order.create', 'procurement.orders.purchase_order.approve'],
  },
  {
    code: 'SOD_PAYMENT_MAKER_APPROVER',
    severity: 'CRITICAL',
    description: 'User can both create vendor/purchase invoices and approve/post payments.',
    allOf: ['procurement.invoices.vendor_invoice.create', 'finance.journals.journal_entry.post'],
  },
  {
    code: 'SOD_PAYROLL_PREPARE_APPROVE',
    severity: 'CRITICAL',
    description: 'Payroll preparer also holds final payroll approval authority.',
    allOf: ['hrms.payroll.payroll_run.create', 'hrms.payroll.payroll_run.approved'],
  },
  {
    code: 'SOD_AUDITOR_MUTATION',
    severity: 'CRITICAL',
    description: 'Internal Auditor sign-off combined with financial posting authority.',
    allOf: ['governance.auditor.engagement.signoff', 'finance.journals.journal_entry.post'],
  },
];

/**
 * Single deny-by-default authorization engine (Part 3).
 * Enforces permission keys, approval amount limits, scope isolation, and maker-checker segregation of duties.
 */
@Injectable()
export class PolicyService {
  evaluateAccess(input: PolicyCheckInput): AccessExplanation {
    const { actor, permission } = input;

    // SuperAdmin holds full platform control and monitoring authority across all modules and scopes.
    if (
      actor.permissions.includes('system.superadmin.full_control') ||
      actor.permissions.includes('*')
    ) {
      return {
        allowed: true,
        permission,
        policyRule: 'ALLOW',
        reason: 'Allowed: SUPERADMIN full-control authority.',
      };
    }

    if (!actor.permissions.includes(permission)) {
      return {
        allowed: false,
        permission,
        policyRule: 'PERMISSION_DENIED',
        reason: `Denied: user lacks required permission "${permission}" (or it is explicitly denied).`,
      };
    }

    if (
      input.documentCreatorId &&
      input.documentCreatorId === actor.userId &&
      permission.endsWith('.approve')
    ) {
      if (!input.allowMakerCheckerException || !input.makerCheckerJustification?.trim()) {
        return {
          allowed: false,
          permission,
          policyRule: 'MAKER_CHECKER_VIOLATION',
          reason: 'Denied: Maker-Checker Segregation of Duties forbids approving a document you created.',
        };
      }
    }

    if (input.approvalAmount !== undefined && actor.maxApprovalAmount !== null) {
      const requested = new Decimal(input.approvalAmount);
      const limit = new Decimal(actor.maxApprovalAmount);
      if (requested.gt(limit)) {
        return {
          allowed: false,
          permission,
          policyRule: 'APPROVAL_LIMIT_EXCEEDED',
          reason: `Denied: requested amount ${requested.toFixed(4)} exceeds approval limit ${limit.toFixed(4)}.`,
        };
      }
    }

    if (input.recordScope === 'OWN' && input.targetOwnerId && input.targetOwnerId !== actor.userId) {
      return {
        allowed: false,
        permission,
        policyRule: 'RECORD_SCOPE_VIOLATION',
        reason: 'Denied: role record scope is restricted to OWN records.',
      };
    }

    if (
      input.recordScope === 'BRANCH' &&
      input.targetBranchId &&
      input.allowedBranchIds &&
      !input.allowedBranchIds.includes(input.targetBranchId)
    ) {
      return {
        allowed: false,
        permission,
        policyRule: 'BRANCH_SCOPE_VIOLATION',
        reason: `Denied: user branch scope does not include branch "${input.targetBranchId}".`,
      };
    }

    return {
      allowed: true,
      permission,
      policyRule: 'ALLOW',
      reason: `Allowed: granted via effective role/temporary/delegated permissions within scope (${actor.recordScope}).`,
    };
  }

  assertCan(input: PolicyCheckInput): void {
    const res = this.evaluateAccess(input);
    if (!res.allowed) {
      throw new ForbiddenException({
        code: res.policyRule,
        detail: res.reason,
      });
    }
  }

  detectSodConflicts(permissions: string[]): SodConflict[] {
    const set = new Set(permissions);
    return SOD_RULES.filter((rule) => rule.allOf.every((p) => set.has(p))).map((rule) => ({
      code: rule.code,
      severity: rule.severity,
      description: rule.description,
      conflictingPermissions: rule.allOf,
    }));
  }
}
