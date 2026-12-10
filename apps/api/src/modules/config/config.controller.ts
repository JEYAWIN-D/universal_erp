import { Body, Controller, Get, Param, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { createCustomFieldSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { CustomFieldsService } from './custom-fields.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Configuration & Tier 3 Custom Fields')
@ApiBearerAuth()
@Controller('api/v1/config')
export class ConfigController {
  constructor(private readonly customFields: CustomFieldsService) {}

  @Post('custom-fields')
  async defineField(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = createCustomFieldSchema.safeParse(body);
    if (!parsed.success) throw new DomainValidationException('Invalid custom field definition.');
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.customFields.defineField(req.actor, parsed.data), meta: { requestId } };
  }

  @Get('custom-fields/:entityType')
  async listFields(@Req() req: AuthenticatedRequest, @Param('entityType') entityType: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.customFields.listFields(req.actor, entityType), meta: { requestId } };
  }

  @Put('custom-field-values/:entityType/:entityId')
  async setValues(
    @Req() req: AuthenticatedRequest,
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Body() body: { values: Array<{ definitionId: string; valueText?: string; valueNumber?: string; valueDate?: string; valueBool?: boolean; valueRef?: string }> },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.customFields.setFieldValues(req.actor, entityType, entityId, body.values ?? []),
      meta: { requestId },
    };
  }
}
