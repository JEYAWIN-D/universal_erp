import type { ApiSuccessResponse, ProblemDetails } from '@custom-erp/shared-types';

export class ApiClientError extends Error {
  constructor(public readonly problem: ProblemDetails) {
    super(problem.detail);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<ApiSuccessResponse<T>> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    const problem = (await res.json()) as ProblemDetails;
    throw new ApiClientError(problem);
  }
  return (await res.json()) as ApiSuccessResponse<T>;
}
