import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ProblemDetails } from '@custom-erp/shared-types';

export class DomainConflictException extends HttpException {
  constructor(detail: string, currentVersion?: number, code = 'CONFLICT_VERSION_MISMATCH') {
    super({ detail, currentVersion, code }, HttpStatus.CONFLICT);
  }
}

export class DomainValidationException extends HttpException {
  constructor(
    detail: string,
    fieldErrors?: Array<{ field: string; code: string; message: string }>,
    code = 'VALIDATION_ERROR',
  ) {
    super({ detail, fieldErrors, code }, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const traceId =
      (req.headers['x-request-id'] as string | undefined) ?? 'trace-unavailable';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let title = 'Internal Server Error';
    let detail = 'An unexpected error occurred. Please retry or contact support with the traceId.';
    let code = 'INTERNAL_ERROR';
    let currentVersion: number | undefined;
    let fieldErrors: ProblemDetails['fieldErrors'];

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        detail = body;
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        detail = typeof obj['detail'] === 'string'
          ? obj['detail']
          : typeof obj['message'] === 'string'
            ? obj['message']
            : exception.message;
        code = typeof obj['code'] === 'string' ? obj['code'] : `HTTP_${status}`;
        if (typeof obj['currentVersion'] === 'number') {
          currentVersion = obj['currentVersion'];
        }
        if (Array.isArray(obj['fieldErrors'])) {
          fieldErrors = obj['fieldErrors'] as ProblemDetails['fieldErrors'];
        }
      }
      title = HttpStatus[status] ?? 'Request Error';
    } else {
      console.error('[UnhandledException]', traceId, exception);
    }

    const problem: ProblemDetails = {
      type: `https://api.custom-erp.local/errors/${code.toLowerCase()}`,
      title,
      status,
      code,
      detail,
      traceId,
      ...(currentVersion !== undefined ? { currentVersion } : {}),
      ...(fieldErrors ? { fieldErrors } : {}),
    };

    res.status(status).setHeader('Content-Type', 'application/problem+json').json(problem);
  }
}
