import { describe, it, expect, vi } from 'vitest';
import { SecurityService } from './security.service.js';
import { DocumentStudioService } from '../documents/document-studio.service.js';
import { PolicyService } from '../iam/policy.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

vi.mock('@custom-erp/db', async () => {
  const actual = await vi.importActual<typeof import('@custom-erp/db')>('@custom-erp/db');
  return {
    ...actual,
    withTenantTransaction: vi.fn(async (_prisma: unknown, _tenantId: string, fn: (tx: unknown) => unknown) => {
      const tx = {
        meetingRoomBooking: {
          findFirst: vi.fn().mockResolvedValue({ id: 'b-1', title: 'Existing Board Meeting' }),
        },
      };
      return fn(tx);
    }),
  };
});

describe('SecurityService & DocumentStudioService (Phase 2)', () => {
  it('blocks double-booking of overlapping meeting room slots', async () => {
    const service = new SecurityService(
      {} as never,
      new PolicyService(),
      { recordEvent: vi.fn() } as never,
    );

    await expect(
      service.bookMeetingRoom(
        {
          userId: 'rec-1',
          tenantId: 'tenant-1',
          email: 'reception@nilgiri.example.com',
          permissions: ['org.companies.company.read'],
          recordScope: 'COMPANY',
          maxApprovalAmount: null,
          sessionId: 's-1',
        },
        {
          roomCode: 'CONF-A',
          roomName: 'Conference Room A',
          title: 'Vendor Review',
          startAt: '2026-12-29T10:00:00.000Z',
          endAt: '2026-12-29T11:00:00.000Z',
        },
        'corr-room',
      ),
    ).rejects.toThrow(DomainConflictException);
  });

  it('safely interpolates Document Studio placeholders and escapes HTML injection', () => {
    const studio = new DocumentStudioService({} as never, new PolicyService(), {} as never);
    const out = studio.interpolateTemplate(
      '<div>{{company_name}} - {{document_number}}</div>',
      { company_name: 'DASA <script>alert(1)</script>', document_number: 'DOC-001' },
    );
    expect(out).toBe('<div>DASA &lt;script&gt;alert(1)&lt;/script&gt; - DOC-001</div>');
  });
});
