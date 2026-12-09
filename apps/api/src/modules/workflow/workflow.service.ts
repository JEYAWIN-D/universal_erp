import { Injectable } from '@nestjs/common';
import type { DocumentStatus } from '@custom-erp/shared-types';
import { DomainValidationException } from '../../common/problem-details.filter.js';

const ALLOWED_TRANSITIONS: Record<DocumentStatus, DocumentStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['POSTED', 'CANCELLED'],
  REJECTED: ['DRAFT', 'CANCELLED'],
  POSTED: ['REVERSED'],
  CANCELLED: [],
  REVERSED: [],
};

@Injectable()
export class WorkflowService {
  assertTransition(from: DocumentStatus, to: DocumentStatus, documentLabel: string): void {
    const allowed = ALLOWED_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new DomainValidationException(
        `Cannot transition ${documentLabel} from ${from} to ${to}. Allowed: ${allowed.join(', ') || 'none'}.`,
        undefined,
        'ILLEGAL_STATE_TRANSITION',
      );
    }
  }
}
