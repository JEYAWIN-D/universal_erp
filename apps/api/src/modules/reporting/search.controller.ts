import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { SearchService } from './search.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Universal Global Search')
@ApiBearerAuth()
@Controller('api/v1/search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  async search(@Req() req: AuthenticatedRequest, @Query('q') q = '') {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.searchService.search(req.actor, q),
      meta: { requestId },
    };
  }
}
