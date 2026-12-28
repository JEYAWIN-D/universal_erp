import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { SecurityService } from './security.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Security Gate & Reception')
@ApiBearerAuth()
@Controller('api/v1')
export class SecurityController {
  constructor(private readonly security: SecurityService) {}

  @Get('security/gate-passes')
  async listGatePasses(@Req() req: AuthenticatedRequest, @Query('passType') passType?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.security.listGatePasses(req.actor, passType), meta: { requestId } };
  }

  @Post('security/gate-passes')
  async createGatePass(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      factoryId?: string;
      passType: 'VISITOR' | 'EMPLOYEE' | 'VEHICLE' | 'MATERIAL_RETURNABLE' | 'MATERIAL_NON_RETURNABLE';
      direction?: 'INWARD' | 'OUTWARD';
      subjectName: string;
      mobile?: string;
      organization?: string;
      purpose?: string;
      hostEmployeeId?: string;
      vehicleNo?: string;
      materialSummary?: string;
      qty?: string;
      uomCode?: string;
      dueReturnAt?: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.security.createGatePass(req.actor, body, requestId), meta: { requestId } };
  }

  @Post('security/gate-passes/:id/checkout')
  async checkoutGatePass(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.security.checkoutGatePass(req.actor, id, requestId), meta: { requestId } };
  }

  @Get('reception/bookings')
  async listBookings(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.security.listRoomBookings(req.actor), meta: { requestId } };
  }

  @Post('reception/bookings')
  async bookRoom(
    @Req() req: AuthenticatedRequest,
    @Body() body: { roomCode: string; roomName: string; title: string; startAt: string; endAt: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.security.bookMeetingRoom(req.actor, body, requestId), meta: { requestId } };
  }
}
