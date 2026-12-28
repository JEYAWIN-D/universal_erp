import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  DomainConflictException,
  DomainValidationException,
} from '../../common/problem-details.filter.js';

@Injectable()
export class SecurityService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async listGatePasses(actor: AuthenticatedActor, passType?: string) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    const now = Date.now();
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const passes = await tx.gatePass.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(passType ? { passType } : {}),
        },
        orderBy: { entryAt: 'desc' },
        take: 100,
      });

      return passes.map((p) => ({
        ...p,
        isOverdueReturnable:
          p.passType === 'MATERIAL_RETURNABLE' &&
          p.status === 'INSIDE' &&
          p.dueReturnAt !== null &&
          p.dueReturnAt.getTime() < now,
      }));
    });
  }

  async createGatePass(
    actor: AuthenticatedActor,
    input: {
      factoryId?: string;
      passType: 'VISITOR' | 'EMPLOYEE' | 'VEHICLE' | 'MATERIAL_RETURNABLE' | 'MATERIAL_NON_RETURNABLE';
      direction?: 'INWARD' | 'OUTWARD';
      subjectName: string;
      mobile?: string;
      organization?: string;
      purpose?: string;
      hostEmployeeId?: string;
      vehicleNo?: string;
      materialSummary?: string;
      qty?: string;
      uomCode?: string;
      dueReturnAt?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    if (!input.subjectName?.trim()) {
      throw new DomainValidationException('Subject / visitor / driver name is required.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const id = newUuidV7();
      const passNumber = `GP-${Date.now().toString().slice(-6)}`;
      const qrToken = `QR-${id.slice(0, 8).toUpperCase()}`;

      const created = await tx.gatePass.create({
        data: {
          id,
          tenantId: actor.tenantId,
          factoryId: input.factoryId ?? null,
          passNumber,
          passType: input.passType,
          direction: input.direction ?? 'INWARD',
          subjectName: input.subjectName.trim(),
          mobile: input.mobile ?? null,
          organization: input.organization ?? null,
          purpose: input.purpose ?? null,
          hostEmployeeId: input.hostEmployeeId ?? null,
          vehicleNo: input.vehicleNo?.trim().toUpperCase() ?? null,
          materialSummary: input.materialSummary ?? null,
          qty: input.qty ?? null,
          uomCode: input.uomCode ?? null,
          dueReturnAt: input.dueReturnAt ? new Date(input.dueReturnAt) : null,
          qrToken,
          status: 'INSIDE',
          verifiedBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'GATE_PASS_CREATED',
        entityType: 'GATE_PASS',
        entityId: created.id,
        afterJson: { passNumber, passType: input.passType, subjectName: input.subjectName },
        correlationId,
      });

      return created;
    });
  }

  async checkoutGatePass(actor: AuthenticatedActor, id: string, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.gatePass.findFirst({
        where: { tenantId: actor.tenantId, id },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'GATE_PASS_NOT_FOUND', detail: 'Gate pass was not found.' });
      }
      const nextStatus = existing.passType === 'MATERIAL_RETURNABLE' ? 'RETURNED' : 'EXITED';
      const updated = await tx.gatePass.update({
        where: { id: existing.id },
        data: { status: nextStatus, exitAt: new Date() },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'GATE_PASS_CHECKOUT',
        entityType: 'GATE_PASS',
        entityId: updated.id,
        afterJson: { status: nextStatus },
        correlationId,
      });
      return updated;
    });
  }

  async listRoomBookings(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.meetingRoomBooking.findMany({
        where: { tenantId: actor.tenantId, status: 'CONFIRMED' },
        orderBy: { startAt: 'asc' },
        take: 100,
      }),
    );
  }

  /**
   * Reception Meeting Room booking with double-booking overlap guard.
   */
  async bookMeetingRoom(
    actor: AuthenticatedActor,
    input: { roomCode: string; roomName: string; title: string; startAt: string; endAt: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });
    const start = new Date(input.startAt);
    const end = new Date(input.endAt);
    if (end <= start) {
      throw new DomainValidationException('Booking end time must be after start time.');
    }

    const roomCode = input.roomCode.trim().toUpperCase();

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const overlap = await tx.meetingRoomBooking.findFirst({
        where: {
          tenantId: actor.tenantId,
          roomCode,
          status: 'CONFIRMED',
          startAt: { lt: end },
          endAt: { gt: start },
        },
      });
      if (overlap) {
        throw new DomainConflictException(
          `Room ${roomCode} is already booked (${overlap.title}) during this time window.`,
          1,
          'ROOM_DOUBLE_BOOKED',
        );
      }

      const created = await tx.meetingRoomBooking.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          roomCode,
          roomName: input.roomName,
          title: input.title,
          organizerId: actor.userId,
          startAt: start,
          endAt: end,
          status: 'CONFIRMED',
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'MEETING_ROOM_BOOKED',
        entityType: 'MEETING_ROOM_BOOKING',
        entityId: created.id,
        afterJson: { roomCode, title: input.title },
        correlationId,
      });

      return created;
    });
  }
}
