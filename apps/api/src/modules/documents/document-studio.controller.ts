import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { DocumentStudioService } from './document-studio.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Document Studio')
@ApiBearerAuth()
@Controller('api/v1/document-studio')
export class DocumentStudioController {
  constructor(private readonly studio: DocumentStudioService) {}

  @Get('templates')
  async listTemplates(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.studio.listTemplates(req.actor), meta: { requestId } };
  }

  @Post('templates')
  async createTemplate(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      code: string;
      name: string;
      category: string;
      language?: 'en' | 'ta';
      pageSize?: 'A4' | 'A5' | 'THERMAL_80MM';
      htmlTemplate: string;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.studio.createTemplate(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('generated')
  async listGenerated(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.studio.listGenerated(req.actor), meta: { requestId } };
  }

  @Post('render')
  async renderDocument(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      templateId: string;
      sourceDocType: string;
      sourceDocId?: string;
      placeholders: Record<string, string>;
    },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.studio.renderDocument(req.actor, body, requestId), meta: { requestId } };
  }
}
