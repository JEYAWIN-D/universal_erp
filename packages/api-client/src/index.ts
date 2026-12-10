import type { ApiSuccessResponse, ProblemDetails } from '@custom-erp/shared-types';
import type { CreatePurchaseOrderInput, LoginInput } from '@custom-erp/validation';

export class ErpApiError extends Error {
  constructor(public readonly problem: ProblemDetails) {
    super(problem.detail);
  }
}

export class ErpApiClient {
  constructor(
    private readonly baseUrl: string,
    private accessToken?: string,
  ) {}

  setAccessToken(token: string) {
    this.accessToken = token;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<ApiSuccessResponse<T>> {
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    if (this.accessToken) {
      headers.set('Authorization', `Bearer ${this.accessToken}`);
    }
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    if (!res.ok) {
      const problem = (await res.json()) as ProblemDetails;
      throw new ErpApiError(problem);
    }
    return (await res.json()) as ApiSuccessResponse<T>;
  }

  login(input: LoginInput) {
    return this.request<{ accessToken: string; refreshToken: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  listPurchaseOrders(status?: string) {
    const qs = status ? `?filter[status]=${encodeURIComponent(status)}` : '';
    return this.request<unknown[]>(`/api/v1/purchase-orders${qs}`);
  }

  createPurchaseOrder(input: CreatePurchaseOrderInput, idempotencyKey: string) {
    return this.request<unknown>('/api/v1/purchase-orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    });
  }

  getMobileDelta(updatedSinceIso: string) {
    return this.request<{ syncTimestamp: string; upserts: unknown[]; tombstones: unknown[] }>(
      `/api/v1/mobile/delta?updatedSince=${encodeURIComponent(updatedSinceIso)}`,
    );
  }
}
