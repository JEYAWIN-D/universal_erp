/**
 * seed:manufacturing — Idempotent, non-destructive realistic manufacturing dataset
 * for Phase 5 & End-to-End Business Use Case validation.
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { newUuidV7 } from '../index.js';

const TENANT_ID = '0193f1a0-0000-7000-8000-000000000001';
const SYSTEM_USER_ID = '0193f1a0-0000-7000-8000-000000000010';

export async function runManufacturingSeed() {
  const prisma = new PrismaClient();
  try {
    const company = await prisma.company.findFirst({
      where: { tenantId: TENANT_ID },
      orderBy: { createdAt: 'asc' },
    });
    if (!company) {
      throw new Error('No company found in app.companies. Run seed:dev first.');
    }

    const branch = await prisma.branch.findFirst({
      where: { tenantId: TENANT_ID, companyId: company.id },
    });
    if (!branch) {
      throw new Error('No branch found for primary company.');
    }

    // 1. Two Manufacturing Plants (Factories)
    const factoriesData = [
      { code: 'FACTORY-01', name: 'Plant 1 — Fabrication & CNC Machining', locationCode: 'PLT-01-FAB', gstin: '33AABCN1234F1Z5', address: 'Plot 14, Industrial Estate, Coimbatore' },
      { code: 'FACTORY-02', name: 'Plant 2 — Assembly, QC & Dispatch', locationCode: 'PLT-02-ASM', gstin: '33AABCN1234F1Z5', address: 'Plot 15, Industrial Estate, Coimbatore' },
    ];
    for (const f of factoriesData) {
      await prisma.factory.upsert({
        where: { tenantId_code: { tenantId: TENANT_ID, code: f.code } },
        update: {},
        create: { id: newUuidV7(), tenantId: TENANT_ID, companyId: company.id, ...f, isActive: true },
      });
    }

    // 2. Warehouses & Bins
    const warehousesData = [
      { code: 'RM-WH-01', name: 'Raw Material Store (Plant 1)', bins: [{ zoneCode: 'Z-RM', aisleCode: 'A1', rackCode: 'R1', binCode: 'RM-A1-01' }] },
      { code: 'FG-WH-01', name: 'Finished Goods Store (Plant 2)', bins: [{ zoneCode: 'Z-FG', aisleCode: 'B1', rackCode: 'R1', binCode: 'FG-B1-01' }] },
      { code: 'QC-QUAR-01', name: 'QC Quarantine & Rejection Store', bins: [{ zoneCode: 'Z-QC', aisleCode: 'Q1', rackCode: 'R1', binCode: 'QC-Q1-01' }] },
    ];
    for (const wh of warehousesData) {
      const existingWh = await prisma.warehouse.findFirst({ where: { tenantId: TENANT_ID, code: wh.code } });
      const warehouseId = existingWh?.id ?? newUuidV7();
      if (!existingWh) {
        await prisma.warehouse.create({
          data: {
            id: warehouseId,
            tenantId: TENANT_ID,
            branchId: branch.id,
            code: wh.code,
            name: wh.name,
            allowNegativeStock: false,
            createdBy: SYSTEM_USER_ID,
            updatedBy: SYSTEM_USER_ID,
          },
        });
      }
      for (const b of wh.bins) {
        await prisma.warehouseBin.upsert({
          where: { tenantId_warehouseId_binCode: { tenantId: TENANT_ID, warehouseId, binCode: b.binCode } },
          update: {},
          create: { id: newUuidV7(), tenantId: TENANT_ID, warehouseId, ...b, isActive: true },
        });
      }
    }

    // 3. Departments & Designations
    const depts = [
      { code: 'EXEC', name: 'Executive & Management' },
      { code: 'PROD', name: 'Production & Manufacturing' },
      { code: 'PURCH', name: 'Procurement & Stores' },
      { code: 'QC', name: 'Quality Control & Assurance' },
      { code: 'FIN', name: 'Finance & Accounts' },
      { code: 'HR', name: 'Human Resources' },
      { code: 'SALES', name: 'Sales & Dispatch' },
      { code: 'SEC', name: 'Security & Front Office' },
    ];
    for (const d of depts) {
      await prisma.department.upsert({
        where: { tenantId_companyId_code: { tenantId: TENANT_ID, companyId: company.id, code: d.code } },
        update: {},
        create: { id: newUuidV7(), tenantId: TENANT_ID, companyId: company.id, ...d },
      });
    }

    const designations = [
      { code: 'MD', name: 'Managing Director' },
      { code: 'CFO', name: 'Chief Financial Officer' },
      { code: 'MGR', name: 'Department Manager' },
      { code: 'SUPV', name: 'Shop Floor Supervisor' },
      { code: 'OP', name: 'Machine Operator' },
      { code: 'INSP', name: 'QC Inspector' },
      { code: 'STORE', name: 'Storekeeper' },
      { code: 'SEC_OFF', name: 'Security Officer' },
      { code: 'RECEP', name: 'Receptionist' },
    ];
    for (const des of designations) {
      await prisma.designation.upsert({
        where: { tenantId_code: { tenantId: TENANT_ID, code: des.code } },
        update: {},
        create: { id: newUuidV7(), tenantId: TENANT_ID, ...des },
      });
    }

    // 4. Employee Categories & Pay Schemes
    const staffCat = await prisma.employeeCategory.upsert({
      where: { tenantId_code: { tenantId: TENANT_ID, code: 'STAFF-MONTHLY' } },
      update: {},
      create: { id: newUuidV7(), tenantId: TENANT_ID, code: 'STAFF-MONTHLY', name: 'Monthly Salaried Staff' },
    });
    const workerCat = await prisma.employeeCategory.upsert({
      where: { tenantId_code: { tenantId: TENANT_ID, code: 'PROD-DAILY' } },
      update: {},
      create: { id: newUuidV7(), tenantId: TENANT_ID, code: 'PROD-DAILY', name: 'Production Daily-Wage Workforce' },
    });

    const effFrom = new Date('2026-04-01T00:00:00Z');
    await prisma.payScheme.upsert({
      where: { tenantId_code_effectiveFrom: { tenantId: TENANT_ID, code: 'SCH-MONTHLY-STD', effectiveFrom: effFrom } },
      update: {},
      create: {
        id: newUuidV7(),
        tenantId: TENANT_ID,
        categoryId: staffCat.id,
        code: 'SCH-MONTHLY-STD',
        name: 'Standard Monthly Salary',
        payBasis: 'MONTHLY',
        effectiveFrom: effFrom,
        baseRate: 45000,
        overtimeFormula: 'overtime_hours * 350',
        earningsFormula: 'base_rate',
      },
    });
    await prisma.payScheme.upsert({
      where: { tenantId_code_effectiveFrom: { tenantId: TENANT_ID, code: 'SCH-DAILY-OP', effectiveFrom: effFrom } },
      update: {},
      create: {
        id: newUuidV7(),
        tenantId: TENANT_ID,
        categoryId: workerCat.id,
        code: 'SCH-DAILY-OP',
        name: 'Operator Daily Wage',
        payBasis: 'DAILY',
        effectiveFrom: effFrom,
        baseRate: 850,
        overtimeFormula: 'overtime_hours * 150',
        earningsFormula: 'effective_days * base_rate',
      },
    });

    // 5. Realistic Workforce Employees
    const employees = [
      { empCode: 'TEST-EMP-001', fullName: 'Arvind Krishnan (MD)', categoryId: staffCat.id },
      { empCode: 'TEST-EMP-002', fullName: 'Meenakshi Sundaram (CFO)', categoryId: staffCat.id },
      { empCode: 'TEST-EMP-003', fullName: 'Karthik Rajan (Production Manager)', categoryId: staffCat.id },
      { empCode: 'TEST-EMP-004', fullName: 'Divya Bharathi (Purchase Manager)', categoryId: staffCat.id },
      { empCode: 'TEST-EMP-005', fullName: 'Senthil Kumar (Warehouse Storekeeper)', categoryId: workerCat.id },
      { empCode: 'TEST-EMP-006', fullName: 'Anitha Devi (QC Inspector)', categoryId: staffCat.id },
      { empCode: 'TEST-EMP-007', fullName: 'Murugan P (CNC Machine Operator)', categoryId: workerCat.id },
      { empCode: 'TEST-EMP-008', fullName: 'Ramesh Babu (Security Officer)', categoryId: workerCat.id },
      { empCode: 'TEST-EMP-009', fullName: 'Kavitha S (Receptionist)', categoryId: staffCat.id },
    ];
    for (const emp of employees) {
      await prisma.employee.upsert({
        where: { tenantId_empCode: { tenantId: TENANT_ID, empCode: emp.empCode } },
        update: {},
        create: { id: newUuidV7(), tenantId: TENANT_ID, companyId: company.id, ...emp, currencyCode: 'INR', isActive: true },
      });
    }

    // 6. RBAC Test Role & User (SECURITY_GUARD — denied payroll & finance)
    let secRole = await prisma.role.findFirst({ where: { tenantId: TENANT_ID, code: 'SECURITY_GUARD' } });
    if (!secRole) {
      secRole = await prisma.role.create({
        data: { id: newUuidV7(), tenantId: TENANT_ID, code: 'SECURITY_GUARD', name: 'Security & Gate Officer', recordScope: 'BRANCH', createdBy: SYSTEM_USER_ID, updatedBy: SYSTEM_USER_ID },
      });
      await prisma.rolePermission.createMany({
        data: [
          { id: newUuidV7(), tenantId: TENANT_ID, roleId: secRole.id, permissionKey: 'org.companies.company.read' },
          { id: newUuidV7(), tenantId: TENANT_ID, roleId: secRole.id, permissionKey: 'inventory.stock.transfer.create' },
        ],
        skipDuplicates: true,
      });
    }
    const existingSecUser = await prisma.user.findFirst({ where: { tenantId: TENANT_ID, email: 'security.test@nilgiri.example.com' } });
    if (!existingSecUser) {
      const passwordHash = await argon2.hash('Password123!', { type: argon2.argon2id });
      const secUserId = newUuidV7();
      await prisma.user.create({
        data: {
          id: secUserId,
          tenantId: TENANT_ID,
          email: 'security.test@nilgiri.example.com',
          fullName: 'Ramesh Babu (Security Test)',
          passwordHash,
          createdBy: SYSTEM_USER_ID,
          updatedBy: SYSTEM_USER_ID,
        },
      });
      await prisma.userRole.create({
        data: { id: newUuidV7(), tenantId: TENANT_ID, userId: secUserId, roleId: secRole.id },
      });
    }

    // Second Approver User for Segregation of Duties (SoD) testing
    const existingApprover = await prisma.user.findFirst({ where: { tenantId: TENANT_ID, email: 'approver.test@nilgiri.example.com' } });
    if (!existingApprover) {
      const adminRole = await prisma.role.findFirst({ where: { tenantId: TENANT_ID, code: 'TENANT_ADMIN' } });
      if (adminRole) {
        const passwordHash = await argon2.hash('Password123!', { type: argon2.argon2id });
        const appUserId = newUuidV7();
        await prisma.user.create({
          data: {
            id: appUserId,
            tenantId: TENANT_ID,
            email: 'approver.test@nilgiri.example.com',
            fullName: 'Meenakshi Sundaram (CFO / Approver)',
            passwordHash,
            createdBy: SYSTEM_USER_ID,
            updatedBy: SYSTEM_USER_ID,
          },
        });
        await prisma.userRole.create({
          data: { id: newUuidV7(), tenantId: TENANT_ID, userId: appUserId, roleId: adminRole.id },
        });
      }
    }

    // 7. Items (Raw Materials, Subassembly, Finished Good)
    const rmSteel = await prisma.item.upsert({
      where: { tenantId_sku: { tenantId: TENANT_ID, sku: 'RM-STEEL-01' } },
      update: {},
      create: {
        id: newUuidV7(),
        tenantId: TENANT_ID,
        sku: 'RM-STEEL-01',
        name: 'Cold Rolled Steel Sheet (3mm)',
        uomCode: 'KG',
        category: 'RAW_MATERIAL',
        hsnSacCode: '7209',
        taxRate: 18,
        purchasePrice: 95,
        sellingPrice: 0,
        standardCost: 95,
        minStock: 200,
        reorderLevel: 300,
        trackBatch: true,
        isStockItem: true,
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
      },
    });
    const rmBolt = await prisma.item.upsert({
      where: { tenantId_sku: { tenantId: TENANT_ID, sku: 'RM-BOLT-01' } },
      update: {},
      create: {
        id: newUuidV7(),
        tenantId: TENANT_ID,
        sku: 'RM-BOLT-01',
        name: 'M8 High-Tensile Fastener Kit',
        uomCode: 'NOS',
        category: 'RAW_MATERIAL',
        hsnSacCode: '7318',
        taxRate: 18,
        purchasePrice: 12,
        sellingPrice: 0,
        standardCost: 12,
        minStock: 500,
        reorderLevel: 800,
        isStockItem: true,
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
      },
    });
    const fgPump = await prisma.item.upsert({
      where: { tenantId_sku: { tenantId: TENANT_ID, sku: 'FG-PUMP-500' } },
      update: {},
      create: {
        id: newUuidV7(),
        tenantId: TENANT_ID,
        sku: 'FG-PUMP-500',
        name: 'Industrial Centrifugal Pump 5HP',
        uomCode: 'NOS',
        category: 'FINISHED_GOOD',
        hsnSacCode: '8413',
        taxRate: 18,
        purchasePrice: 0,
        sellingPrice: 14500,
        standardCost: 8500,
        minStock: 10,
        reorderLevel: 15,
        trackBatch: true,
        trackSerial: true,
        isStockItem: true,
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
      },
    });

    // 8. BOM v1 for FG-PUMP-500
    const existingBom = await prisma.bomVersion.findUnique({
      where: { tenantId_finishedItemId_versionCode: { tenantId: TENANT_ID, finishedItemId: fgPump.id, versionCode: 'V1.0' } },
    });
    if (!existingBom) {
      const bomId = newUuidV7();
      await prisma.bomVersion.create({
        data: {
          id: bomId,
          tenantId: TENANT_ID,
          finishedItemId: fgPump.id,
          versionCode: 'V1.0',
          effectiveFrom: new Date('2026-04-01T00:00:00Z'),
          isActive: true,
          lines: {
            create: [
              { id: newUuidV7(), rawItemId: rmSteel.id, qtyPerUnit: 15, scrapPct: 2 },
              { id: newUuidV7(), rawItemId: rmBolt.id, qtyPerUnit: 12, scrapPct: 0 },
            ],
          },
        },
      });
    }

    // 9. Work Centre, Machine & Routing
    const wc = await prisma.workCentre.upsert({
      where: { tenantId_code: { tenantId: TENANT_ID, code: 'WC-FAB-01' } },
      update: {},
      create: { id: newUuidV7(), tenantId: TENANT_ID, companyId: company.id, code: 'WC-FAB-01', name: 'CNC & Fabrication Bay 1', hourlyRate: 450 },
    });
    await prisma.machine.upsert({
      where: { tenantId_code: { tenantId: TENANT_ID, code: 'MCH-CNC-01' } },
      update: {},
      create: { id: newUuidV7(), tenantId: TENANT_ID, workCentreId: wc.id, code: 'MCH-CNC-01', name: 'Haas VF-2 CNC Mill', status: 'ACTIVE', calibrationStatus: 'CALIBRATED' },
    });

    // 10. Tax Code GST-18 (Optional Tax Rule)
    const taxCode = await prisma.taxCode.upsert({
      where: { tenantId_countryCode_code: { tenantId: TENANT_ID, countryCode: 'IN', code: 'GST-18' } },
      update: {},
      create: { id: newUuidV7(), tenantId: TENANT_ID, countryCode: 'IN', code: 'GST-18', name: 'GST 18% (CGST 9% + SGST 9%)', isActive: true },
    });
    const existingRule = await prisma.taxRule.findFirst({ where: { tenantId: TENANT_ID, taxCodeId: taxCode.id } });
    if (!existingRule) {
      await prisma.taxRule.create({
        data: {
          id: newUuidV7(),
          tenantId: TENANT_ID,
          taxCodeId: taxCode.id,
          effectiveFrom: new Date('2026-04-01T00:00:00Z'),
          ratePercent: 18,
          componentsJson: [
            { code: 'CGST', rate: '9' },
            { code: 'SGST', rate: '9' },
          ],
        },
      });
    }

    // 11. Realistic Vendor & Customer Parties
    await prisma.party.upsert({
      where: { tenantId_code: { tenantId: TENANT_ID, code: 'TEST-VEND-01' } },
      update: {},
      create: {
        id: newUuidV7(),
        tenantId: TENANT_ID,
        code: 'TEST-VEND-01',
        name: 'Apex Metals & Alloys Pvt Ltd (TEST)',
        partyType: 'VENDOR',
        currency: 'INR',
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
      },
    });
    await prisma.party.upsert({
      where: { tenantId_code: { tenantId: TENANT_ID, code: 'TEST-CUST-01' } },
      update: {},
      create: {
        id: newUuidV7(),
        tenantId: TENANT_ID,
        code: 'TEST-CUST-01',
        name: 'HydroFlow Industrial Systems (TEST)',
        partyType: 'CUSTOMER',
        currency: 'INR',
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
      },
    });

    console.log('Manufacturing realistic test seed completed successfully.');
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('manufacturing-seed.ts')) {
  runManufacturingSeed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
