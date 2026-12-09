export * from './money.js';

export type DocumentStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'POSTED'
  | 'CANCELLED'
  | 'REVERSED';

export type RecordScope =
  | 'OWN'
  | 'DEPARTMENT'
  | 'BRANCH'
  | 'WAREHOUSE'
  | 'COMPANY'
  | 'ALL_COMPANIES';

export interface ApiSuccessResponse<T> {
  data: T;
  meta: {
    requestId: string;
    cursor?: {
      next: string | null;
      hasMore: boolean;
    };
  };
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: string;
  detail: string;
  traceId: string;
  currentVersion?: number;
  fieldErrors?: Array<{
    field: string;
    code: string;
    message: string;
  }>;
}

export interface AuthenticatedActor {
  userId: string;
  tenantId: string;
  email: string;
  permissions: string[];
  recordScope: RecordScope;
  maxApprovalAmount: string | null;
  sessionId: string;
}
