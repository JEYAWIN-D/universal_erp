import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { stockTransferSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { InventoryService } from './inventory.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Inventory & Warehouse')
@ApiBearerAuth()
@Controller('api/v1/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('balances')
  async listBalances(
    @Req() req: AuthenticatedRequest,
    @Query('warehouseId') warehouseId?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.inventory.listBalances(req.actor, warehouseId),
      meta: { requestId },
    };
  }

  @Post('transfers')
  async transferStock(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = stockTransferSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException('Invalid stock transfer input.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.inventory.transferStock(req.actor, parsed.data, requestId),
      meta: { requestId },
    };
  }

  @Get('reconcile')
  async reconcile(
    @Req() req: AuthenticatedRequest,
    @Query('warehouseId') warehouseId: string,
    @Query('itemId') itemId: string,
  ) {
    if (!warehouseId || !itemId) {
      throw new DomainValidationException('warehouseId and itemId are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.inventory.reconcileStockToLedger(req.actor, warehouseId, itemId),
      meta: { requestId },
    };
  }
}
