import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

@Injectable()
export class EhsWorkplaceService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async listSafetyIncidents(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.safetyIncident.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { occurredAt: 'desc' },
        take: 100,
      }),
    );
  }

  async createSafetyIncident(
    actor: AuthenticatedActor,
    input: {
      factoryId?: string;
      incidentType: 'INCIDENT' | 'NEAR_MISS' | 'WORK_PERMIT' | 'DRILL';
      severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      title: string;
      description?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    if (!input.title?.trim()) {
      throw new DomainValidationException('Incident title is required.');
    }
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const incidentNumber = `EHS-${Date.now().toString().slice(-6)}`;
      const created = await tx.safetyIncident.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          factoryId: input.factoryId ?? null,
          incidentNumber,
          incidentType: input.incidentType,
          severity: input.severity ?? 'LOW',
          title: input.title.trim(),
          description: input.description ?? null,
          reportedBy: actor.userId,
          status: 'OPEN',
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'SAFETY_INCIDENT_REPORTED',
        entityType: 'SAFETY_INCIDENT',
        entityId: created.id,
        afterJson: { incidentNumber, incidentType: input.incidentType, severity: created.severity },
        correlationId,
      });
      return created;
    });
  }

  async closeSafetyIncident(
    actor: AuthenticatedActor,
    id: string,
    correctiveAction: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.safetyIncident.findFirst({
        where: { tenantId: actor.tenantId, id },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'INCIDENT_NOT_FOUND', detail: 'Safety incident not found.' });
      }
      const updated = await tx.safetyIncident.update({
        where: { id: existing.id },
        data: {
          correctiveAction,
          status: 'CLOSED',
          closedAt: new Date(),
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'SAFETY_INCIDENT_CLOSED',
        entityType: 'SAFETY_INCIDENT',
        entityId: updated.id,
        afterJson: { correctiveAction },
        correlationId,
      });
      return updated;
    });
  }

  async listUtilityReadings(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.utilityMeterLog.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { recordedAt: 'desc' },
        take: 100,
      }),
    );
  }

  async recordUtilityReading(
    actor: AuthenticatedActor,
    input: {
      factoryId?: string;
      meterCode: string;
      meterType: 'ELECTRICITY' | 'WATER' | 'STEAM' | 'FUEL' | 'GAS';
      readingValue: string;
      unitCode: string;
      costAmount?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const created = await tx.utilityMeterLog.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          factoryId: input.factoryId ?? null,
          meterCode: input.meterCode.trim().toUpperCase(),
          meterType: input.meterType,
          readingValue: input.readingValue,
          unitCode: input.unitCode.trim().toUpperCase(),
          costAmount: input.costAmount ?? '0.0000',
          recordedBy: actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'UTILITY_READING_RECORDED',
        entityType: 'UTILITY_METER_LOG',
        entityId: created.id,
        afterJson: { meterCode: created.meterCode, readingValue: input.readingValue },
        correlationId,
      });
      return created;
    });
  }

  async listTrainingRecords(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    const now = Date.now();
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const rows = await tx.trainingRecord.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { issuedAt: 'desc' },
        take: 100,
      });
      return rows.map((r) => ({
        ...r,
        isExpired: r.expiresAt !== null && r.expiresAt.getTime() < now,
      }));
    });
  }

  async createTrainingRecord(
    actor: AuthenticatedActor,
    input: {
      employeeId: string;
      courseName: string;
      certificateNo?: string;
      machineId?: string;
      issuedAt: string;
      expiresAt?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    const expires = input.expiresAt ? new Date(input.expiresAt) : null;
    const status = expires && expires.getTime() < Date.now() ? 'EXPIRED' : 'VALID';
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const created = await tx.trainingRecord.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          employeeId: input.employeeId,
          courseName: input.courseName.trim(),
          certificateNo: input.certificateNo ?? null,
          machineId: input.machineId ?? null,
          issuedAt: new Date(input.issuedAt),
          expiresAt: expires,
          status,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'TRAINING_RECORD_CREATED',
        entityType: 'TRAINING_RECORD',
        entityId: created.id,
        afterJson: { courseName: created.courseName, status },
        correlationId,
      });
      return created;
    });
  }

  async listHelpdeskTickets(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.helpdeskTicket.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async createHelpdeskTicket(
    actor: AuthenticatedActor,
    input: { category: string; priority?: string; subject: string; description?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const ticketNumber = `HD-${Date.now().toString().slice(-6)}`;
      const created = await tx.helpdeskTicket.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          ticketNumber,
          category: input.category,
          priority: input.priority ?? 'MEDIUM',
          subject: input.subject.trim(),
          description: input.description ?? null,
          requesterId: actor.userId,
          slaDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          status: 'OPEN',
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'HELPDESK_TICKET_CREATED',
        entityType: 'HELPDESK_TICKET',
        entityId: created.id,
        afterJson: { ticketNumber, category: input.category },
        correlationId,
      });
      return created;
    });
  }

  async updateHelpdeskStatus(
    actor: AuthenticatedActor,
    id: string,
    status: 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED',
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.helpdeskTicket.update({ where: { id }, data: { status } }),
    );
  }

  async getEssSummary(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [leaves, advances, trainings, tickets] = await Promise.all([
        tx.leaveApplication.findMany({ where: { tenantId: actor.tenantId }, take: 10, orderBy: { fromDate: 'desc' } }),
        tx.employeeAdvance.findMany({ where: { tenantId: actor.tenantId }, take: 10, orderBy: { id: 'desc' } }),
        tx.trainingRecord.findMany({ where: { tenantId: actor.tenantId }, take: 10, orderBy: { issuedAt: 'desc' } }),
        tx.helpdeskTicket.findMany({ where: { tenantId: actor.tenantId, requesterId: actor.userId }, take: 10, orderBy: { createdAt: 'desc' } }),
      ]);
      return {
        userEmail: actor.email,
        leaves,
        advances,
        trainings,
        myTickets: tickets,
      };
    });
  }

  async listContractors(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    const now = Date.now();
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const rows = await tx.contractor.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { name: 'asc' },
      });
      return rows.map((c) => ({
        ...c,
        isLicenceExpired: c.licenceExpiryAt !== null && c.licenceExpiryAt.getTime() < now,
      }));
    });
  }

  async createContractor(
    actor: AuthenticatedActor,
    input: {
      code: string;
      name: string;
      licenceNo?: string;
      licenceExpiryAt?: string;
      pfCode?: string;
      esiCode?: string;
      workerCount?: number;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const created = await tx.contractor.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          licenceNo: input.licenceNo ?? null,
          licenceExpiryAt: input.licenceExpiryAt ? new Date(input.licenceExpiryAt) : null,
          pfCode: input.pfCode ?? null,
          esiCode: input.esiCode ?? null,
          workerCount: input.workerCount ?? 0,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'CONTRACTOR_CREATED',
        entityType: 'CONTRACTOR',
        entityId: created.id,
        afterJson: { code: created.code, name: created.name },
        correlationId,
      });
      return created;
    });
  }
}
