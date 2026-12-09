import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import {
  createPurchaseOrderSchema,
  updatePurchaseOrderSchema,
  workflowActionReasonSchema,
} from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { PurchaseOrderService } from './purchase-order.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Purchase Orders')
@ApiBearerAuth()
@Controller('api/v1/purchase-orders')
export class PurchaseOrderController {
  constructor(private readonly poService: PurchaseOrderService) {}

  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const parsed = createPurchaseOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException(
        'Purchase Order input validation failed.',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.'),
          code: 'INVALID_INPUT',
          message: i.message,
        })),
      );
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.poService.create(req.actor, parsed.data, requestId, idempotencyKey);
    return { data, meta: { requestId } };
  }

  @Get()
  async list(
    @Req() req: AuthenticatedRequest,
    @Query('filter[status]') status?: string,
    @Query('limit') limitStr?: string,
    @Query('cursor') cursor?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const limit = limitStr ? Number.parseInt(limitStr, 10) : 25;
    const result = await this.poService.list(req.actor, { status, limit, cursor });
    return {
      data: result.items,
      meta: {
        requestId,
        cursor: { next: result.nextCursor, hasMore: result.hasMore },
      },
    };
  }

  @Get(':id')
  async getById(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.poService.getById(req.actor, id);
    res.setHeader('ETag', `"v${data.version}"`);
    return { data, meta: { requestId } };
  }

  @Put(':id')
  async updateDraft(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() body: unknown,
  ) {
    const match = ifMatch?.match(/^"?v(\d+)"?$/);
    if (!match) {
      throw new DomainValidationException('If-Match header with ETag version (e.g. "v1") is required.');
    }
    const parsed = updatePurchaseOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid Purchase Order update payload.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.poService.updateDraft(
      req.actor,
      id,
      Number.parseInt(match[1]!, 10),
      parsed.data,
      requestId,
    );
    return { data, meta: { requestId } };
  }

  @Post(':id/submit')
  async submit(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.poService.submit(req.actor, id, requestId);
    return { data, meta: { requestId } };
  }

  @Post(':id/approve')
  async approve(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.poService.approve(req.actor, id, requestId);
    return { data, meta: { requestId } };
  }

  @Post(':id/reject')
  async reject(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = workflowActionReasonSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Rejection requires a valid reason.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.poService.reject(req.actor, id, parsed.data.reason, requestId);
    return { data, meta: { requestId } };
  }

  @Post(':id/post')
  async post(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.poService.post(req.actor, id, requestId);
    return { data, meta: { requestId } };
  }
}
