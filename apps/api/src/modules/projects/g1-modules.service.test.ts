import { describe, it, expect } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { PolicyService } from '../iam/policy.service.js';
import { LeavePerformanceService } from '../hrms/leave-performance.service.js';
import { ExpenseService } from '../finance/expense.service.js';
import { ProjectsService } from './projects.service.js';
import { MaintenanceDocsService } from '../operations/maintenance-docs.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

describe('Gap Phase G1 (Modules 14-18: Leave, Expense, Projects, Maintenance, Docs)', () => {
  const maker: any = {
    userId: 'emp-user-1',
    tenantId: 'tenant-a',
    email: 'emp@a.com',
    permissions: [
      'hrms.leave.application.create',
      'hrms.leave.application.approve',
      'finance.expenses.claim.create',
      'finance.expenses.claim.approve',
      'projects.projects.project.create',
      'projects.tasks.task.create',
      'projects.tasks.task.update',
      'maintenance.work_orders.wo.create',
      'maintenance.work_orders.wo.update',
      'documents.register.doc.create',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: '50000.0000',
    sessionId: 's1',
  };
  const checker: any = { ...maker, userId: 'mgr-user-2' };

  it('enforces leave balance and maker-checker approval', async () => {
    let balance = 5;
    const apps = new Map<string, any>();

    const mockTx: any = {
      $executeRaw: async () => 1,
      leaveBalance: {
        findFirst: async () => ({ balanceDays: balance }),
        updateMany: async ({ data }: any) => { balance -= data.balanceDays.decrement; },
      },
      leaveApplication: {
        create: async ({ data }: any) => { apps.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => apps.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const a = apps.get(where.id);
          Object.assign(a, data);
          return a;
        },
      },
    };

    const svc = new LeavePerformanceService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      { recordEvent: async () => ({}) } as any,
    );

    await expect(
      svc.applyLeave(maker, {
        employeeId: 'e1',
        leaveTypeId: 'lt1',
        fromDate: '2026-12-15T00:00:00Z',
        toDate: '2026-12-22T00:00:00Z',
        days: '7',
        reason: 'Vacation',
      }, 'c1'),
    ).rejects.toThrow(DomainConflictException);

    const app = await svc.applyLeave(maker, {
      employeeId: 'e1',
      leaveTypeId: 'lt1',
      fromDate: '2026-12-15T00:00:00Z',
      toDate: '2026-12-16T00:00:00Z',
      days: '2',
      reason: 'Family event',
    }, 'c2');

    // Maker cannot approve own leave
    await expect(svc.approveLeave(maker, app.id, 'c3')).rejects.toThrow(ForbiddenException);

    const approved = await svc.approveLeave(checker, app.id, 'c4');
    expect(approved.status).toBe('APPROVED');
    expect(balance).toBe(3);
  });

  it('posts approved expense claims to Finance, logs project timesheets, completes maintenance WOs, and versions documents', async () => {
    const claims = new Map<string, any>();
    const tasks = new Map<string, any>();
    const wos = new Map<string, any>();
    const docs: any[] = [];
    let seq = 1;

    const mockTx: any = {
      $executeRaw: async () => 1,
      fiscalYear: { findFirst: async () => ({ id: 'fy-1' }) },
      accountingPeriod: { findFirst: async () => ({ id: 'per-1', fiscalYearId: 'fy-1' }) },
      account: { findFirst: async ({ where }: any) => ({ id: `acc-${where.code}` }) },
      expenseClaim: {
        create: async ({ data }: any) => { claims.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => claims.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const c = claims.get(where.id);
          Object.assign(c, data);
          return c;
        },
      },
      project: {
        create: async ({ data }: any) => data,
        findFirst: async () => ({ id: 'proj-1' }),
      },
      projectTask: {
        create: async ({ data }: any) => { const t = { loggedHours: 0, ...data }; tasks.set(t.id, t); return t; },
        findFirst: async ({ where }: any) => tasks.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const t = tasks.get(where.id);
          t.loggedHours += data.loggedHours.increment;
          t.status = data.status;
          return t;
        },
      },
      maintenanceWorkOrder: {
        create: async ({ data }: any) => { wos.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => wos.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const w = wos.get(where.id);
          Object.assign(w, data);
          return w;
        },
      },
      documentRecord: {
        findFirst: async ({ where }: any) =>
          docs.filter((d) => d.documentNumber === where.documentNumber).sort((a, b) => b.versionNo - a.versionNo)[0] ?? null,
        create: async ({ data }: any) => { docs.push(data); return data; },
      },
    };

    const mockPrisma: any = { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) };
    const policy = new PolicyService();
    const audit: any = { recordEvent: async () => ({}) };
    const numSeries: any = { allocateNext: async () => `DOC-${seq++}` };

    const expenseSvc = new ExpenseService(mockPrisma, policy, audit, numSeries, {
      postJournal: async () => ({ id: 'je-exp-1' }),
    } as any);
    const claim = await expenseSvc.submitExpense(
      maker,
      { companyId: 'c1', employeeId: 'e1', category: 'Travel', expenseDate: '2026-12-10T00:00:00Z', amount: '1250.0000', description: 'Estate visit' },
      'c1',
    );
    const posted = await expenseSvc.approveAndPostExpense(checker, claim.id, 'c2');
    expect(posted.claim.status).toBe('POSTED');
    expect(posted.journalId).toBe('je-exp-1');

    const projSvc = new ProjectsService(mockPrisma, policy);
    const proj: any = await projSvc.createProject(maker, { companyId: 'c1', code: 'PRJ-01', name: 'Tea Dryer Install', budgetAmount: '500000' });
    const task = await projSvc.addTask(maker, proj.id, { title: 'Electrical Wiring', plannedHours: '40' });
    const updatedTask = await projSvc.logTimesheetHours(maker, task.id, '8.5');
    expect(updatedTask.loggedHours).toBe(8.5);

    const maintDocsSvc = new MaintenanceDocsService(mockPrisma, policy, audit, numSeries);
    const wo = await maintDocsSvc.createWorkOrder(maker, { companyId: 'c1', assetId: 'fa-1', type: 'PREVENTIVE' }, 'c3');
    const doneWo = await maintDocsSvc.completeWorkOrder(maker, wo.id, { downtimeHours: '2.5', spareCost: '1500.0000' });
    expect(doneWo.status).toBe('COMPLETED');

    const d1 = await maintDocsSvc.registerDocumentVersion(maker, { documentNumber: 'SOP-01', category: 'QC', title: 'Tea Grading SOP', ownerModule: 'qc' });
    const d2 = await maintDocsSvc.registerDocumentVersion(maker, { documentNumber: 'SOP-01', category: 'QC', title: 'Tea Grading SOP Rev2', ownerModule: 'qc' });
    expect(d1.versionNo).toBe(1);
    expect(d2.versionNo).toBe(2);
  });
});
