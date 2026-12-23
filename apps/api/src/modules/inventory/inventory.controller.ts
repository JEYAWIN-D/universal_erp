import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { stockTransferSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { InventoryService } from './inventory.service.js';
import { ReservationService, type ReserveStockInput } from './reservation.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Inventory & Warehouse')
@ApiBearerAuth()
@Controller('api/v1/inventory')
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly reservations: ReservationService,
  ) {}

  @Get('atp')
  async getAtp(
    @Req() req: AuthenticatedRequest,
    @Query('warehouseId') warehouseId: string,
    @Query('itemId') itemId: string,
    @Query('batchNo') batchNo?: string,
  ) {
    if (!warehouseId || !itemId) {
      throw new DomainValidationException('warehouseId and itemId are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reservations.getAvailableToPromise(req.actor, warehouseId, itemId, batchNo),
      meta: { requestId },
    };
  }

  @Get('reservations')
  async listReservations(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('itemId') itemId?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reservations.listReservations(req.actor, { status, warehouseId, itemId }),
      meta: { requestId },
    };
  }

  @Post('reservations')
  async reserveStock(@Req() req: AuthenticatedRequest, @Body() body: ReserveStockInput) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reservations.reserveStock(req.actor, body, requestId),
      meta: { requestId },
    };
  }

  @Post('reservations/:id/release')
  async releaseReservation(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.reservations.releaseReservation(
        req.actor,
        id,
        body?.reason ?? 'Released manually',
        requestId,
      ),
      meta: { requestId },
    };
  }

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

  @Get('warehouses')
  async listWarehouses(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.inventory.listWarehouses(req.actor),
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

  @Post('adjustments')
  async adjustStock(
    @Req() req: AuthenticatedRequest,
    @Body() body: { warehouseId: string; itemId: string; batchNo?: string; qtyDelta: string; unitCost?: string; reason: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.inventory.adjustStock(req.actor, body, requestId),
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

  @Get('bins')
  async listBins(@Req() req: AuthenticatedRequest, @Query('warehouseId') warehouseId?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.inventory.listBins(req.actor, warehouseId), meta: { requestId } };
  }

  @Post('bins')
  async createBin(
    @Req() req: AuthenticatedRequest,
    @Body() body: { warehouseId: string; zoneCode: string; aisleCode?: string; rackCode?: string; binCode: string },
  ) {
    if (!body?.warehouseId || !body?.zoneCode || !body?.binCode) {
      throw new DomainValidationException('warehouseId, zoneCode, and binCode are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.inventory.createBin(req.actor, body), meta: { requestId } };
  }

  @Get('pick-lists')
  async listPickLists(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.inventory.listPickLists(req.actor), meta: { requestId } };
  }

  @Post('pick-lists')
  async createPickList(
    @Req() req: AuthenticatedRequest,
    @Body() body: { warehouseId: string; salesOrderId: string },
  ) {
    if (!body?.warehouseId || !body?.salesOrderId) {
      throw new DomainValidationException('warehouseId and salesOrderId are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.inventory.createPickList(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('pick-lists/:id/complete')
  async completePickList(@Req() req: AuthenticatedRequest, @Body() _body: unknown, @Query('id') _qId?: string) {
    const id = (req.params as { id: string }).id;
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.inventory.completePickList(req.actor, id, requestId), meta: { requestId } };
  }

  @Get('batches/suggest')
  async suggestBatches(
    @Req() req: AuthenticatedRequest,
    @Query('warehouseId') warehouseId: string,
    @Query('itemId') itemId: string,
    @Query('requiredQty') requiredQty: string,
    @Query('strategy') strategy?: 'FIFO' | 'FEFO',
  ) {
    if (!warehouseId || !itemId || !requiredQty) {
      throw new DomainValidationException('warehouseId, itemId, and requiredQty are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.inventory.suggestBatchesFifoFefo(req.actor, {
        warehouseId,
        itemId,
        requiredQty,
        strategy,
      }),
      meta: { requestId },
    };
  }

  @Post('cycle-count')
  async recordCycleCount(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      warehouseId: string;
      itemId: string;
      batchNo?: string;
      countedQty: string;
      reason: string;
    },
  ) {
    if (!body?.warehouseId || !body?.itemId || body.countedQty === undefined || !body?.reason) {
      throw new DomainValidationException('warehouseId, itemId, countedQty, and reason are required.');
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.inventory.recordCycleCount(req.actor, body, requestId),
      meta: { requestId },
    };
  }
}
