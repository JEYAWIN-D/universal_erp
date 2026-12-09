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
}

/**
 * Single deny-by-default authorization engine (Part 3).
 * Enforces permission keys, approval amount limits, and maker-checker segregation of duties.
 */
@Injectable()
export class PolicyService {
  assertCan(input: PolicyCheckInput): void {
    const { actor, permission } = input;

    if (!actor.permissions.includes(permission)) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        detail: `Missing required permission: ${permission}`,
      });
    }

    if (
      input.documentCreatorId &&
      input.documentCreatorId === actor.userId &&
      permission.endsWith('.approve')
    ) {
      if (!input.allowMakerCheckerException || !input.makerCheckerJustification?.trim()) {
        throw new ForbiddenException({
          code: 'MAKER_CHECKER_VIOLATION',
          detail: 'Maker-checker policy forbids approving a document you created.',
        });
      }
    }

    if (input.approvalAmount !== undefined && actor.maxApprovalAmount !== null) {
      const requested = new Decimal(input.approvalAmount);
      const limit = new Decimal(actor.maxApprovalAmount);
      if (requested.gt(limit)) {
        throw new ForbiddenException({
          code: 'APPROVAL_LIMIT_EXCEEDED',
          detail: `Approval amount ${requested.toFixed(4)} exceeds your limit of ${limit.toFixed(4)}.`,
        });
      }
    }
  }
}
