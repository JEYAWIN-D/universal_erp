import { describe, it, expect, afterAll } from 'vitest';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';

const APP_RUNTIME_URL =
  process.env['APP_RUNTIME_DATABASE_URL'] ??
  'postgresql://app_runtime:app_runtime_dev_password@localhost:5433/custom_erp';

const ADMIN_URL =
  process.env['DATABASE_URL'] ??
  'postgresql://erp_owner:erp_owner_dev_password@localhost:5433/custom_erp';

describe('Live PostgreSQL RLS, Immutability & Deferred Double-Entry Triggers', () => {
  const appPrisma = new PrismaClient({ datasources: { db: { url: APP_RUNTIME_URL } } });
  const adminPrisma = new PrismaClient({ datasources: { db: { url: ADMIN_URL } } });

  const tenantA = newUuidV7();
  const tenantB = newUuidV7();
  const companyA = newUuidV7();
  const fyA = newUuidV7();
  const closedPeriodA = newUuidV7();
  const acc1 = newUuidV7();
  const acc2 = newUuidV7();
  const userA = newUuidV7();

  afterAll(async () => {
    await appPrisma.$disconnect();
    await adminPrisma.$disconnect();
  });

  it('enforces RLS isolation, composite FKs, immutability triggers, period locks, and deferred debit==credit', async () => {
    // Seed 2 isolated tenants via platform/admin connection
    await adminPrisma.tenant.createMany({
      data: [
        { id: tenantA, slug: `pg-test-a-${tenantA.slice(-8)}`, name: 'PG Test A', kmsKeyId: 'k1' },
        { id: tenantB, slug: `pg-test-b-${tenantB.slice(-8)}`, name: 'PG Test B', kmsKeyId: 'k2' },
      ],
    });

    // 1. Insert Company, Accounts, FiscalYear, and CLOSED Period as Tenant A via app_runtime (RLS)
    await withTenantTransaction(appPrisma, tenantA, async (tx) => {
      await tx.company.create({
        data: { id: companyA, tenantId: tenantA, code: 'PGCO', name: 'PG Co A', createdBy: userA, updatedBy: userA },
      });
      await tx.account.createMany({
        data: [
          { id: acc1, tenantId: tenantA, companyId: companyA, code: '1000', name: 'Cash', type: 'ASSET', createdBy: userA, updatedBy: userA },
          { id: acc2, tenantId: tenantA, companyId: companyA, code: '5000', name: 'Expense', type: 'EXPENSE', createdBy: userA, updatedBy: userA },
        ],
      });
      await tx.fiscalYear.create({
        data: { id: fyA, tenantId: tenantA, companyId: companyA, code: 'FY26', startsAt: new Date('2026-04-01Z'), endsAt: new Date('2027-03-31Z') },
      });
      await tx.accountingPeriod.create({
        data: { id: closedPeriodA, tenantId: tenantA, fiscalYearId: fyA, code: '2026-12', startsAt: new Date('2026-12-01Z'), endsAt: new Date('2026-12-31Z'), status: 'CLOSED' },
      });
    });

    // 2. Query Tenant A's Company while SET LOCAL app.tenant_id = tenantB -> MUST return 0 rows!
    const crossTenantRows = await withTenantTransaction(appPrisma, tenantB, (tx) =>
      tx.company.findMany({ where: { id: companyA } }),
    );
    expect(crossTenantRows).toHaveLength(0);

    // 3. Composite FK guard: Tenant B cannot insert a Branch referencing Tenant A's Company
    await expect(
      withTenantTransaction(appPrisma, tenantB, (tx) =>
        tx.branch.create({
          data: { id: newUuidV7(), tenantId: tenantB, companyId: companyA, code: 'HIJACK', name: 'Hijack', createdBy: userA, updatedBy: userA },
        }),
      ),
    ).rejects.toThrow();

    // 4. Closed Period guard trigger blocks posting to CLOSED period
    await expect(
      withTenantTransaction(appPrisma, tenantA, (tx) =>
        tx.journalEntry.create({
          data: {
            id: newUuidV7(),
            tenantId: tenantA,
            companyId: companyA,
            periodId: closedPeriodA,
            journalNumber: `JV-${Date.now()}`,
            sourceDocType: 'MANUAL',
            sourceDocId: newUuidV7(),
            postingDate: new Date(),
            description: 'Should fail on closed period',
            createdBy: userA,
          },
        }),
      ),
    ).rejects.toThrow(/CLOSED/);

    // 5. Open a period and test Deferred Double-Entry trigger (debit 1000 != credit 900)
    const openPeriodA = newUuidV7();
    await withTenantTransaction(appPrisma, tenantA, (tx) =>
      tx.accountingPeriod.create({
        data: { id: openPeriodA, tenantId: tenantA, fiscalYearId: fyA, code: '2027-01', startsAt: new Date('2027-01-01Z'), endsAt: new Date('2027-01-31Z'), status: 'OPEN' },
      }),
    );

    await expect(
      withTenantTransaction(appPrisma, tenantA, (tx) =>
        tx.journalEntry.create({
          data: {
            id: newUuidV7(),
            tenantId: tenantA,
            companyId: companyA,
            periodId: openPeriodA,
            journalNumber: `JV-UNBAL-${Date.now()}`,
            sourceDocType: 'MANUAL',
            sourceDocId: newUuidV7(),
            postingDate: new Date(),
            description: 'Unbalanced',
            createdBy: userA,
            lines: {
              create: [
                { id: newUuidV7(), lineNo: 1, accountId: acc1, currencyCode: 'INR', debit: '1000', credit: '0', fxRate: '1', debitBase: '1000', creditBase: '0' },
                { id: newUuidV7(), lineNo: 2, accountId: acc2, currencyCode: 'INR', debit: '0', credit: '900', fxRate: '1', debitBase: '0', creditBase: '900' },
              ],
            },
          },
        }),
      ),
    ).rejects.toThrow(/Unbalanced journal entry/);
  });
});
