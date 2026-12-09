import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { GovernanceService } from './governance.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

describe('GovernanceService (Auditor Workspace, SSO & Mobile Delta Sync)', () => {
  const auditor: any = {
    userId: 'auditor-1',
    tenantId: 'tenant-a',
    email: 'auditor@firm.com',
    permissions: [
      'governance.auditor.engagement.create',
      'governance.auditor.finding.create',
      'governance.auditor.engagement.signoff',
      'governance.sso.config.manage',
      'procurement.orders.purchase_order.read',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('blocks audit sign-off with open S1/S2 findings, configures SSO, and returns mobile delta tombstones', async () => {
    const engagements = new Map<string, any>();
    const findings: any[] = [];

    const mockTx: any = {
      $executeRaw: async () => 1,
      auditEngagement: {
        create: async ({ data }: any) => { engagements.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => {
          const e = engagements.get(where.id);
          return e ? { ...e, findings: findings.filter((f) => f.engagementId === e.id) } : null;
        },
        update: async ({ where, data }: any) => {
          const e = engagements.get(where.id);
          Object.assign(e, data);
          return e;
        },
      },
      auditFinding: {
        create: async ({ data }: any) => { findings.push(data); return data; },
      },
      ssoProviderConfig: {
        upsert: async ({ create }: any) => create,
      },
      purchaseOrder: {
        findMany: async () => [{ id: 'po-1', documentNumber: 'PO-00001', status: 'POSTED', version: 2 }],
      },
      syncTombstone: {
        findMany: async () => [{ entityId: 'po-deleted-1', deletedAt: new Date('2026-12-09T10:00:00Z') }],
      },
    };

    const service = new GovernanceService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      { recordEvent: async () => ({}) } as any,
    );

    const eng = await service.createEngagement(
      auditor,
      { companyId: 'comp-1', periodCode: '2026-12', title: 'Q3 Statutory Audit', scopeModule: 'finance' },
      'corr-1',
    );

    const f1 = await service.addFinding(auditor, eng.id, {
      severity: 'S2',
      title: 'Missing GRN attachment on PO-00002',
      rootCause: 'Manual upload skipped',
      capaAction: 'Enforce attachment before 3-way match',
    });

    // Sign-off blocked while S2 finding is OPEN
    await expect(service.signOffEngagement(auditor, eng.id, 'corr-2')).rejects.toThrow(
      DomainConflictException,
    );

    // Remediate finding -> sign-off succeeds
    f1.status = 'CLOSED';
    const signed = await service.signOffEngagement(auditor, eng.id, 'corr-3');
    expect(signed.status).toBe('SIGNED_OFF');

    // SSO config
    const sso = await service.configureSso(auditor, {
      protocol: 'OIDC',
      issuerUrl: 'https://idp.example.com',
      clientId: 'erp-client',
      isEnabled: true,
    });
    expect(sso.protocol).toBe('OIDC');

    // Mobile delta sync with tombstones
    const delta = await service.getMobileDelta(auditor, '2026-12-01T00:00:00.000Z');
    expect(delta.upserts).toHaveLength(1);
    expect(delta.tombstones).toHaveLength(1);
  });
});
