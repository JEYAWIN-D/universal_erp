import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import { evaluateSafeFormula } from '@custom-erp/configuration';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { CreatePayrollRunInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

export type PayrollStatus =
  | 'DRAFT'
  | 'CALCULATED'
  | 'REVIEWED'
  | 'APPROVED'
  | 'LOCKED'
  | 'PAID'
  | 'POSTED';

const PAYROLL_TRANSITIONS: Record<PayrollStatus, PayrollStatus[]> = {
  DRAFT: ['CALCULATED'],
  CALCULATED: ['REVIEWED'],
  REVIEWED: ['APPROVED'],
  APPROVED: ['LOCKED'],
  LOCKED: ['PAID'],
  PAID: ['POSTED'],
  POSTED: [],
};

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async createPayrollRun(
    actor: AuthenticatedActor,
    input: CreatePayrollRunInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.payrollRun.findFirst({
        where: {
          tenantId: actor.tenantId,
          companyId: input.companyId,
          periodCode: input.periodCode,
          runType: input.runType,
        },
      });
      if (existing) {
        throw new DomainConflictException(
          `A ${input.runType} payroll run already exists for period ${input.periodCode}. Use SUPPLEMENTARY or ARREARS for corrections.`,
          undefined,
          'DUPLICATE_PAYROLL_RUN',
        );
      }

      const run = await tx.payrollRun.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          periodCode: input.periodCode,
          runType: input.runType,
          status: 'DRAFT',
          createdBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PAYROLL_RUN_CREATED',
        entityType: 'PAYROLL_RUN',
        entityId: run.id,
        afterJson: { periodCode: input.periodCode, runType: input.runType },
        correlationId,
      });

      return run;
    });
  }

  /**
   * Fixed-order payroll calculation pipeline (Part 8):
   * inputs -> earnings -> overtime -> allowances -> gross -> statutory -> other -> loan recovery -> net pay -> rounding.
   */
  async calculatePayrollRun(
    actor: AuthenticatedActor,
    runId: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.calculate' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const run = await tx.payrollRun.findFirst({
        where: { tenantId: actor.tenantId, id: runId },
      });
      if (!run) {
        throw new NotFoundException({ code: 'PAYROLL_RUN_NOT_FOUND', detail: 'Payroll run was not found.' });
      }
      if (['LOCKED', 'PAID', 'POSTED'].includes(run.status)) {
        throw new DomainConflictException(
          `Payroll run ${run.periodCode} is ${run.status} and cannot be modified.`,
          undefined,
          'PAYROLL_RUN_LOCKED',
        );
      }

      const employees = await tx.employee.findMany({
        where: { tenantId: actor.tenantId, companyId: run.companyId, isActive: true },
      });

      let totalGross = new Decimal(0);
      let totalNet = new Decimal(0);
      const items = [];

      for (const emp of employees) {
        const scheme = await tx.payScheme.findFirst({
          where: { tenantId: actor.tenantId, categoryId: emp.categoryId },
          orderBy: { effectiveFrom: 'desc' },
        });
        if (!scheme) continue;

        const logs = await tx.attendanceLog.findMany({
          where: { tenantId: actor.tenantId, employeeId: emp.id },
        });
        const pieceRecords = await tx.pieceRateRecord.findMany({
          where: { tenantId: actor.tenantId, employeeId: emp.id },
        });

        let presentDays = new Decimal(0);
        let halfDays = new Decimal(0);
        let hoursWorked = new Decimal(0);
        let overtimeHours = new Decimal(0);

        for (const log of logs) {
          if (log.status === 'PRESENT' || log.status === 'HOLIDAY' || log.status === 'WEEKLY_OFF') {
            presentDays = presentDays.plus(1);
          } else if (log.status === 'HALF_DAY') {
            halfDays = halfDays.plus(1);
          }
          hoursWorked = hoursWorked.plus(new Decimal(log.hoursWorked.toString()));
          overtimeHours = overtimeHours.plus(new Decimal(log.overtimeHours.toString()));
        }

        const effectiveDays = presentDays.plus(halfDays.times('0.5'));
        const approvedPieceQty = pieceRecords.reduce(
          (acc, p) => acc.plus(new Decimal(p.approvedQty.toString())),
          new Decimal(0),
        );
        const pieceUnitRate = pieceRecords[0]?.unitRate.toString() ?? scheme.baseRate.toString();

        const vars = {
          base_rate: scheme.baseRate.toString(),
          effective_days: effectiveDays.toFixed(2),
          hours_worked: hoursWorked.toFixed(2),
          overtime_hours: overtimeHours.toFixed(2),
          approved_qty: approvedPieceQty.toFixed(6),
          piece_rate: pieceUnitRate,
        };

        const baseEarnings = new Decimal(evaluateSafeFormula(scheme.earningsFormula, vars));
        const overtimePay = new Decimal(evaluateSafeFormula(scheme.overtimeFormula, vars));
        const allowances = new Decimal(0);
        const grossPay = baseEarnings.plus(overtimePay).plus(allowances);

        // Statutory deduction (12% PF on base earnings when pack is IN_STATUTORY_V1, 0 when EXEMPT)
        const statutoryDeduction =
          scheme.statutoryPack === 'IN_STATUTORY_V1'
            ? baseEarnings.times('0.12').toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
            : new Decimal(0);

        const preLoanNet = grossPay.minus(statutoryDeduction);

        // Advance / loan recovery capped at maxLoanRecoveryPct% of preLoanNet
        let loanRecovery = new Decimal(0);
        const activeAdvance = await tx.employeeAdvance.findFirst({
          where: { tenantId: actor.tenantId, employeeId: emp.id, status: 'ACTIVE' },
        });
        if (activeAdvance && preLoanNet.gt(0)) {
          const maxCap = preLoanNet
            .times(new Decimal(scheme.maxLoanRecoveryPct.toString()))
            .div(100)
            .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
          const requested = Decimal.min(
            new Decimal(activeAdvance.installmentAmt.toString()),
            new Decimal(activeAdvance.balanceAmount.toString()),
          );
          loanRecovery = Decimal.min(requested, maxCap);
        }

        const netPay = preLoanNet.minus(loanRecovery).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

        totalGross = totalGross.plus(grossPay);
        totalNet = totalNet.plus(netPay);

        const item = await tx.payrollItem.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            payrollRunId: run.id,
            employeeId: emp.id,
            baseEarnings: baseEarnings.toFixed(4),
            overtimePay: overtimePay.toFixed(4),
            allowances: allowances.toFixed(4),
            grossPay: grossPay.toFixed(4),
            statutoryDeduction: statutoryDeduction.toFixed(4),
            otherDeduction: '0.0000',
            loanRecovery: loanRecovery.toFixed(4),
            netPay: netPay.toFixed(4),
            currencyCode: emp.currencyCode,
          },
        });
        items.push(item);
      }

      const updatedRun = await tx.payrollRun.update({
        where: { id: run.id },
        data: {
          status: 'CALCULATED',
          totalGross: totalGross.toFixed(4),
          totalNet: totalNet.toFixed(4),
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PAYROLL_CALCULATED',
        entityType: 'PAYROLL_RUN',
        entityId: run.id,
        afterJson: { totalGross: totalGross.toFixed(4), totalNet: totalNet.toFixed(4), count: items.length },
        correlationId,
      });

      return { run: updatedRun, items };
    });
  }

  async transitionPayrollStatus(
    actor: AuthenticatedActor,
    runId: string,
    targetStatus: PayrollStatus,
    correlationId: string,
  ) {
    this.policy.assertCan({
      actor,
      permission: `hrms.payroll.payroll_run.${targetStatus.toLowerCase()}`,
    });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const run = await tx.payrollRun.findFirst({
        where: { tenantId: actor.tenantId, id: runId },
      });
      if (!run) {
        throw new NotFoundException({ code: 'PAYROLL_RUN_NOT_FOUND', detail: 'Payroll run was not found.' });
      }

      const allowed = PAYROLL_TRANSITIONS[run.status as PayrollStatus] ?? [];
      if (!allowed.includes(targetStatus)) {
        throw new DomainConflictException(
          `Cannot transition payroll run from ${run.status} to ${targetStatus}.`,
          undefined,
          'ILLEGAL_PAYROLL_TRANSITION',
        );
      }

      if (targetStatus === 'APPROVE' as never || (targetStatus === 'APPROVED' && run.createdBy === actor.userId)) {
        throw new DomainConflictException(
          'Maker-checker forbids approving a payroll run you created.',
          undefined,
          'MAKER_CHECKER_VIOLATION',
        );
      }

      const updated = await tx.payrollRun.update({
        where: { id: run.id },
        data: { status: targetStatus },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: `PAYROLL_${targetStatus}`,
        entityType: 'PAYROLL_RUN',
        entityId: run.id,
        beforeJson: { status: run.status },
        afterJson: { status: targetStatus },
        correlationId,
      });

      return updated;
    });
  }

  /**
   * Logs every read of restricted employee fields (bank/tax ID) per Part 8 & D-15.
   */
  async getEmployeeRestrictedDetails(
    actor: AuthenticatedActor,
    employeeId: string,
    reason: string,
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.employee_salary.read_restricted' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({
        where: { tenantId: actor.tenantId, id: employeeId },
      });
      if (!emp) {
        throw new NotFoundException({ code: 'EMPLOYEE_NOT_FOUND', detail: 'Employee was not found.' });
      }

      await tx.restrictedReadLog.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          actorId: actor.userId,
          entityType: 'EMPLOYEE',
          entityId: emp.id,
          fieldsAccessed: ['encryptedBank', 'encryptedTaxId'],
          reason,
        },
      });

      return {
        id: emp.id,
        empCode: emp.empCode,
        fullName: emp.fullName,
        encryptedBank: emp.encryptedBank,
        encryptedTaxId: emp.encryptedTaxId,
      };
    });
  }

  async listPayrollRuns(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.payrollRun.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );
  }

  async listEmployees(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [employees, categories] = await Promise.all([
        tx.employee.findMany({
          where: { tenantId: actor.tenantId },
          select: {
            id: true,
            companyId: true,
            categoryId: true,
            empCode: true,
            fullName: true,
            currencyCode: true,
            isActive: true,
          },
          orderBy: { empCode: 'asc' },
          take: 200,
        }),
        tx.employeeCategory.findMany({
          where: { tenantId: actor.tenantId },
          orderBy: { code: 'asc' },
        }),
      ]);
      return { employees, categories };
    });
  }

  async createEmployee(
    actor: AuthenticatedActor,
    input: { companyId: string; categoryId: string; empCode: string; fullName: string; currencyCode?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const emp = await tx.employee.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          categoryId: input.categoryId,
          empCode: input.empCode.trim().toUpperCase(),
          fullName: input.fullName.trim(),
          currencyCode: input.currencyCode ?? 'INR',
          isActive: true,
        },
        select: {
          id: true,
          companyId: true,
          categoryId: true,
          empCode: true,
          fullName: true,
          currencyCode: true,
          isActive: true,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'EMPLOYEE_REGISTERED',
        entityType: 'EMPLOYEE',
        entityId: emp.id,
        afterJson: { empCode: emp.empCode, fullName: emp.fullName },
        correlationId,
      });
      return emp;
    });
  }

  async listAttendance(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.attendanceLog.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { workDate: 'desc' },
        take: 100,
      }),
    );
  }

  async recordAttendance(
    actor: AuthenticatedActor,
    input: { employeeId: string; workDate: string; status: string; hoursWorked?: string; overtimeHours?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const log = await tx.attendanceLog.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          employeeId: input.employeeId,
          workDate: new Date(input.workDate),
          status: input.status,
          hoursWorked: input.hoursWorked ?? '8.00',
          overtimeHours: input.overtimeHours ?? '0.00',
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'ATTENDANCE_RECORDED',
        entityType: 'ATTENDANCE_LOG',
        entityId: log.id,
        afterJson: { employeeId: log.employeeId, status: log.status },
        correlationId,
      });
      return log;
    });
  }

  async listRunPayslips(actor: AuthenticatedActor, runId: string) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const items = await tx.payrollItem.findMany({
        where: { tenantId: actor.tenantId, payrollRunId: runId },
      });
      const employees = await tx.employee.findMany({
        where: { tenantId: actor.tenantId, id: { in: items.map((i) => i.employeeId) } },
        select: { id: true, empCode: true, fullName: true },
      });
      const empMap = new Map(employees.map((e) => [e.id, e]));
      return items.map((i) => ({
        ...i,
        empCode: empMap.get(i.employeeId)?.empCode ?? i.employeeId,
        fullName: empMap.get(i.employeeId)?.fullName ?? 'Employee',
      }));
    });
  }

  async listPaySchemes(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.payScheme.findMany({ where: { tenantId: actor.tenantId }, orderBy: { code: 'asc' } }),
    );
  }

  async createPayScheme(
    actor: AuthenticatedActor,
    input: {
      categoryId: string;
      code: string;
      name: string;
      payBasis: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'HOURLY' | 'PIECE_RATE' | 'CONTRACT';
      baseRate: string;
      earningsFormula: string;
      overtimeFormula?: string;
    },
  ) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.create' });
    // Validate formula before persisting
    evaluateSafeFormula(input.earningsFormula, {
      base_rate: input.baseRate,
      days_worked: '1',
      hours_worked: '8',
      overtime_hours: '0',
      approved_qty: '1',
    });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.payScheme.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          categoryId: input.categoryId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          payBasis: input.payBasis,
          effectiveFrom: new Date(),
          baseRate: input.baseRate,
          earningsFormula: input.earningsFormula,
          overtimeFormula: input.overtimeFormula ?? 'overtime_hours * (base_rate / 8) * 1.5',
        },
      }),
    );
  }

  previewFormula(actor: AuthenticatedActor, formula: string, vars: Record<string, string>) {
    this.policy.assertCan({ actor, permission: 'hrms.payroll.payroll_run.read' });
    const result = evaluateSafeFormula(formula, vars);
    return { formula, result };
  }
}
