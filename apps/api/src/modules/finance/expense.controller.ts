import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { ExpenseService } from './expense.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Expense Management')
@ApiBearerAuth()
@Controller('api/v1/expenses')
export class ExpenseController {
  constructor(private readonly expenses: ExpenseService) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.expenses.listExpenses(req.actor), meta: { requestId } };
  }

  @Post()
  async submit(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; employeeId: string; category: string; expenseDate: string; amount: string; currencyCode?: string; description: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.expenses.submitExpense(req.actor, body, requestId), meta: { requestId } };
  }

  @Post(':id/approve-post')
  async approveAndPost(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.expenses.approveAndPostExpense(req.actor, id, requestId), meta: { requestId } };
  }
}
