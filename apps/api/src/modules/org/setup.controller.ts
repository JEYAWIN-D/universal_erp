import { Body, Controller, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { setupWizardSchema } from '@custom-erp/validation';
import { DomainValidationException } from '../../common/problem-details.filter.js';
import { SetupService } from './setup.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Organization Setup')
@ApiBearerAuth()
@Controller('api/v1/setup')
export class SetupController {
  constructor(private readonly setup: SetupService) {}

  @Post('wizard')
  async runWizard(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = setupWizardSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationException(
        'Setup wizard validation failed.',
        parsed.error.issues.map((i) => ({ field: i.path.join('.'), code: 'INVALID_INPUT', message: i.message })),
      );
    }
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    const data = await this.setup.executeSetupWizard(req.actor, parsed.data, requestId);
    return { data, meta: { requestId } };
  }
}
