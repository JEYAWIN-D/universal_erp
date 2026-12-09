import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { PayrollService } from './payroll.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

/**
 * Payroll Golden Cases (Part 8 & Part 10).
 * Marked needs_accountant_signoff: true — figures must be reviewed by a qualified accountant.
 */
describe('PayrollService Golden Cases (needs_accountant_signoff: true)', () => {
  const hrMaker: any = {
    userId: 'hr-maker',
    tenantId: 'tenant-a',
    email: 'hr@a.com',
    permissions: [
      'hrms.payroll.payroll_run.create',
      'hrms.payroll.payroll_run.calculate',
      'hrms.payroll.payroll_run.reviewed',
      'hrms.payroll.payroll_run.approved',
      'hrms.payroll.payroll_run.locked',
      'hrms.payroll.employee_salary.read_restricted',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  const hrChecker: any = { ...hrMaker, userId: 'hr-checker' };

  function createPayrollHarness() {
    const runs = new Map<string, any>();
    const restrictedLogs: any[] = [];

    const schemes = new Map<string, any>([
      [
        'cat-daily',
        {
          categoryId: 'cat-daily',
          payBasis: 'DAILY',
          baseRate: '500.0000',
          earningsFormula: 'effective_days * base_rate',
          overtimeFormula: 'overtime_hours * (base_rate / 8) * 1.5',
          statutoryPack: 'EXEMPT',
          maxLoanRecoveryPct: '50.00',
        },
      ],
      [
        'cat-piece',
        {
          categoryId: 'cat-piece',
          payBasis: 'PIECE_RATE',
          baseRate: '20.0000',
          earningsFormula: 'approved_qty * piece_rate',
          overtimeFormula: '0',
          statutoryPack: 'EXEMPT',
          maxLoanRecoveryPct: '50.00',
        },
      ],
      [
        'cat-monthly',
        {
          categoryId: 'cat-monthly',
          payBasis: 'MONTHLY',
          baseRate: '30000.0000',
          earningsFormula: 'base_rate',
          overtimeFormula: '0',
          statutoryPack: 'IN_STATUTORY_V1',
          maxLoanRecoveryPct: '50.00',
        },
      ],
    ]);

    const employees = [
      { id: 'emp-daily', tenantId: 'tenant-a', companyId: 'comp-1', categoryId: 'cat-daily', empCode: 'E001', fullName: 'Ramesh (Daily)', currencyCode: 'INR', isActive: true, encryptedBank: 'enc:SBI-1234', encryptedTaxId: 'enc:PAN-1' },
      { id: 'emp-piece', tenantId: 'tenant-a', companyId: 'comp-1', categoryId: 'cat-piece', empCode: 'E002', fullName: 'Lakshmi (Plucker)', currencyCode: 'INR', isActive: true, encryptedBank: 'enc:SBI-5678', encryptedTaxId: 'enc:PAN-2' },
      { id: 'emp-monthly', tenantId: 'tenant-a', companyId: 'comp-1', categoryId: 'cat-monthly', empCode: 'E003', fullName: 'Suresh (Manager)', currencyCode: 'INR', isActive: true, encryptedBank: 'enc:HDFC-9999', encryptedTaxId: 'enc:PAN-3' },
    ];

    const attendanceByEmp: Record<string, any[]> = {
      'emp-daily': [
        { status: 'PRESENT', hoursWorked: '8', overtimeHours: '2' },
        { status: 'HALF_DAY', hoursWorked: '4', overtimeHours: '0' },
      ],
      'emp-piece': [{ status: 'PRESENT', hoursWorked: '8', overtimeHours: '0' }],
      'emp-monthly': [{ status: 'PRESENT', hoursWorked: '8', overtimeHours: '0' }],
    };

    const pieceByEmp: Record<string, any[]> = {
      'emp-piece': [{ approvedQty: '45.500000', unitRate: '22.0000' }],
    };

    const advancesByEmp: Record<string, any> = {
      // Requesting 1000 installment, but capped at 50% of pre-loan net
      'emp-daily': { balanceAmount: '5000.0000', installmentAmt: '1000.0000', status: 'ACTIVE' },
    };

    const mockTx: any = {
      $executeRaw: async () => 1,
      payrollRun: {
        findFirst: async ({ where }: any) => {
          if (where.id) return runs.get(where.id) ?? null;
          for (const r of runs.values()) {
            if (r.companyId === where.companyId && r.periodCode === where.periodCode && r.runType === where.runType) {
              return r;
            }
          }
          return null;
        },
        create: async ({ data }: any) => {
          runs.set(data.id, data);
          return data;
        },
        update: async ({ where, data }: any) => {
          const r = runs.get(where.id);
          Object.assign(r, data);
          return r;
        },
      },
      employee: {
        findMany: async () => employees,
        findFirst: async ({ where }: any) => employees.find((e) => e.id === where.id) ?? null,
      },
      payScheme: {
        findFirst: async ({ where }: any) => schemes.get(where.categoryId) ?? null,
      },
      attendanceLog: {
        findMany: async ({ where }: any) => attendanceByEmp[where.employeeId] ?? [],
      },
      pieceRateRecord: {
        findMany: async ({ where }: any) => pieceByEmp[where.employeeId] ?? [],
      },
      employeeAdvance: {
        findFirst: async ({ where }: any) => advancesByEmp[where.employeeId] ?? null,
      },
      payrollItem: { create: async ({ data }: any) => data },
      restrictedReadLog: {
        create: async ({ data }: any) => {
          restrictedLogs.push(data);
          return data;
        },
      },
    };

    const mockPrisma: any = { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) };
    const service = new PayrollService(mockPrisma, new PolicyService(), {
      recordEvent: async () => ({}),
    } as any);

    return { service, restrictedLogs };
  }

  it('calculates daily + overtime + loan cap, piece-rate kg, monthly statutory, duplicate guard, locking, and restricted read logs', async () => {
    const { service, restrictedLogs } = createPayrollHarness();

    const run = await service.createPayrollRun(
      hrMaker,
      { companyId: 'comp-1', periodCode: '2026-12', runType: 'REGULAR' },
      'corr-1',
    );

    // Duplicate REGULAR run for same period is blocked
    await expect(
      service.createPayrollRun(
        hrMaker,
        { companyId: 'comp-1', periodCode: '2026-12', runType: 'REGULAR' },
        'corr-2',
      ),
    ).rejects.toThrow(DomainConflictException);

    // Calculate
    const calc = await service.calculatePayrollRun(hrMaker, run.id, 'corr-3');
    expect(calc.items).toHaveLength(3);

    const dailyItem = calc.items.find((i) => i.employeeId === 'emp-daily')!;
    // 1.5 days * 500 = 750.0000; OT = 2 * (500/8) * 1.5 = 187.5000; gross = 937.5000; loan cap 50% = 468.7500; net = 468.7500
    expect(dailyItem.baseEarnings).toBe('750.0000');
    expect(dailyItem.overtimePay).toBe('187.5000');
    expect(dailyItem.loanRecovery).toBe('468.7500');
    expect(dailyItem.netPay).toBe('468.7500');

    const pieceItem = calc.items.find((i) => i.employeeId === 'emp-piece')!;
    // 45.5 kg * 22 = 1001.0000
    expect(pieceItem.baseEarnings).toBe('1001.0000');
    expect(pieceItem.netPay).toBe('1001.0000');

    const monthlyItem = calc.items.find((i) => i.employeeId === 'emp-monthly')!;
    // 30000 - 12% (3600) = 26400.0000
    expect(monthlyItem.statutoryDeduction).toBe('3600.0000');
    expect(monthlyItem.netPay).toBe('26400.0000');

    // State transitions + maker-checker on approval + lock immutability
    await service.transitionPayrollStatus(hrMaker, run.id, 'REVIEWED', 'corr-4');
    await expect(
      service.transitionPayrollStatus(hrMaker, run.id, 'APPROVED', 'corr-5'),
    ).rejects.toThrow(DomainConflictException);
    await service.transitionPayrollStatus(hrChecker, run.id, 'APPROVED', 'corr-6');
    await service.transitionPayrollStatus(hrChecker, run.id, 'LOCKED', 'corr-7');

    // Locked run cannot be recalculated
    await expect(
      service.calculatePayrollRun(hrMaker, run.id, 'corr-8'),
    ).rejects.toThrow(DomainConflictException);

    // Restricted-field read logs access
    const restricted = await service.getEmployeeRestrictedDetails(hrMaker, 'emp-daily', 'Bank verification');
    expect(restricted.encryptedBank).toBe('enc:SBI-1234');
    expect(restrictedLogs).toHaveLength(1);
  });
});
