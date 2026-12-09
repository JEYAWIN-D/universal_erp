import { Controller, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { EInvoiceWebhookService } from './einvoice-webhook.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Integrations & E-Invoicing')
@ApiBearerAuth()
@Controller('api/v1/integrations')
export class IntegrationsController {
  constructor(private readonly integrations: EInvoiceWebhookService) {}

  @Post('einvoice/:salesInvoiceId/sandbox')
  async generateSandbox(@Req() req: AuthenticatedRequest, @Param('salesInvoiceId') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return {
      data: await this.integrations.generateEInvoiceSandbox(req.actor, id, requestId),
      meta: { requestId },
    };
  }
}
