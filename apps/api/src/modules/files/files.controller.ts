import { Body, Controller, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { fileUploadIntentSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { FilesService } from './files.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Files & Data Imports')
@ApiBearerAuth()
@Controller('api/v1')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('files/upload-intent')
  async uploadIntent(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = fileUploadIntentSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException(
        'Invalid file upload intent.',
        parsed.error.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID_INPUT', message: i.message })),
      );
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.files.createUploadIntent(req.actor, parsed.data), meta: { requestId } };
  }

  @Post('files/:id/confirm')
  async confirmUpload(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.files.confirmUpload(req.actor, id), meta: { requestId } };
  }

  @Post('imports/items/dry-run')
  async dryRunItems(
    @Req() req: AuthenticatedRequest,
    @Body() body: { rows: Array<{ sku?: string; name?: string; uomCode?: string }> },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.files.dryRunImportItems(req.actor, body.rows ?? []), meta: { requestId } };
  }

  @Post('imports/:id/commit')
  async commitBatch(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { rows: Array<{ sku: string; name: string; uomCode: string }> },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.files.commitImportBatch(req.actor, id, body.rows ?? [], requestId), meta: { requestId } };
  }

  @Post('imports/:id/rollback')
  async rollbackBatch(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.files.rollbackImportBatch(req.actor, id, requestId), meta: { requestId } };
  }
}
