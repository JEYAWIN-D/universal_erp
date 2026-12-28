import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { CalendarService } from './calendar.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Calendar Engine')
@ApiBearerAuth()
@Controller('api/v1/calendar')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('events')
  async listEvents(
    @Req() req: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('factoryId') factoryId?: string,
    @Query('eventType') eventType?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.calendar.listEvents(req.actor, { from, to, factoryId, eventType }),
      meta: { requestId },
    };
  }

  @Post('events')
  async createEvent(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      title: string;
      eventType: string;
      startAt: string;
      endAt: string;
      factoryId?: string;
      departmentId?: string;
      isAllDay?: boolean;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.calendar.createEvent(req.actor, body, requestId),
      meta: { requestId },
    };
  }

  @Patch('events/:id/reschedule')
  async rescheduleEvent(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { startAt: string; endAt: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.calendar.rescheduleEvent(req.actor, id, body, requestId),
      meta: { requestId },
    };
  }
}
