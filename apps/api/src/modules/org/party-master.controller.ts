import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import {
  PartyMasterService,
  type CreateBuyerInput,
  type CreatePartyMasterInput,
} from './party-master.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Master Data (Customers, Vendors & Buyers)')
@ApiBearerAuth()
@Controller('api/v1/masters')
export class PartyMasterController {
  constructor(private readonly masters: PartyMasterService) {}

  @Get('parties')
  async listParties(
    @Req() req: AuthenticatedRequest,
    @Query('type') type?: string,
    @Query('q') q?: string,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.listParties(req.actor, type, q), meta: { requestId } };
  }

  @Post('parties')
  async createParty(@Req() req: AuthenticatedRequest, @Body() body: CreatePartyMasterInput) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.createPartyMaster(req.actor, body, requestId), meta: { requestId } };
  }

  @Get('parties/:id')
  async getParty(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.getPartyDetail(req.actor, id), meta: { requestId } };
  }

  @Patch('parties/:id')
  async updateParty(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Partial<CreatePartyMasterInput>,
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.updatePartyMaster(req.actor, id, body, requestId), meta: { requestId } };
  }

  @Post('parties/:id/status')
  async setPartyStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.setPartyStatus(req.actor, id, Boolean(body.isActive)), meta: { requestId } };
  }

  @Post('parties/:id/contacts')
  async addContact(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { fullName: string; designation?: string; phone?: string; email?: string; isPrimary?: boolean },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.addContact(req.actor, id, body), meta: { requestId } };
  }

  @Post('parties/:id/addresses')
  async addAddress(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { addressType: string; country?: string; state?: string; city?: string; line1: string; postalCode?: string; isDefault?: boolean },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.addAddress(req.actor, id, body), meta: { requestId } };
  }

  @Post('parties/:id/bank-accounts')
  async addBankAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { bankName: string; accountHolder: string; accountNumber: string; ifscSwift?: string; branchName?: string; isDefault?: boolean },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.addBankAccount(req.actor, id, body), meta: { requestId } };
  }

  @Post('parties/:id/documents')
  async addDocument(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { docType: string; title: string; fileRef: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.addDocument(req.actor, id, body), meta: { requestId } };
  }

  @Get('parties/:id/ledger')
  async getLedger(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.getPartyLedger(req.actor, id), meta: { requestId } };
  }

  @Get('buyers')
  async listBuyers(@Req() req: AuthenticatedRequest, @Query('q') q?: string) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.listBuyers(req.actor, q), meta: { requestId } };
  }

  @Post('buyers')
  async createBuyer(@Req() req: AuthenticatedRequest, @Body() body: CreateBuyerInput) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.createBuyer(req.actor, body, requestId), meta: { requestId } };
  }

  @Patch('buyers/:id')
  async updateBuyer(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Partial<CreateBuyerInput> & { status?: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.masters.updateBuyer(req.actor, id, body), meta: { requestId } };
  }
}
