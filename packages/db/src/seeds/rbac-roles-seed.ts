/**
 * seed:rbac — Idempotent Banking-Grade Departmental Role Templates
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { newUuidV7 } from '../index.js';
import { REFERENCE_ROLE_TEMPLATES } from './reference.js';

const TENANT_ID = '0193f1a0-0000-7000-8000-000000000001';
const SYSTEM_USER_ID = '0193f1a0-0000-7000-8000-000000000010';

const ALL_ADMIN_PERMS = REFERENCE_ROLE_TEMPLATES.find((r) => r.code === 'TENANT_ADMIN')?.permissions ?? [];

const DEPARTMENT_ROLES: Array<{
  code: string;
  name: string;
  departmentCode: string;
  recordScope: 'OWN' | 'DEPARTMENT' | 'BRANCH' | 'COMPANY' | 'TENANT';
  maxApprovalAmount: string | null;
  description: string;
  permissions: string[];
}> = [
  {
    code: 'SUPERADMIN',
    name: 'Super Administrator (Full Control)',
    departmentCode: 'EXEC',
    recordScope: 'TENANT',
    maxApprovalAmount: null,
    description: 'Unrestricted SuperAdmin authority to control and monitor all ERP modules, users, roles, approvals, and audit trails.',
    permissions: Array.from(new Set([...ALL_ADMIN_PERMS, 'system.superadmin.full_control'])),
  },
  {
    code: 'MD',
    name: 'Managing Director (MD)',
    departmentCode: 'EXEC',
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    description: 'Highest business authority across all plants, departments, and financial thresholds.',
    permissions: ALL_ADMIN_PERMS,
  },
  {
    code: 'CEO',
    name: 'Chief Executive Officer (CEO)',
    departmentCode: 'EXEC',
    recordScope: 'COMPANY',
    maxApprovalAmount: '5000000.0000',
    description: 'Organization-wide operational visibility and executive approvals up to 5M.',
    permissions: ALL_ADMIN_PERMS.filter((p) => !p.includes('read_restricted')),
  },
  {
    code: 'COO',
    name: 'Chief Operating Officer (COO)',
    departmentCode: 'PROD',
    recordScope: 'COMPANY',
    maxApprovalAmount: '2000000.0000',
    description: 'Manufacturing operations, production planning, inventory, QC, and dispatch.',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'inventory.stock.balance.read',
      'inventory.stock.transfer.create',
      'production.orders.production_order.create',
      'production.orders.production_order.complete',
      'qc.inspections.inspection.create',
      'packing.containers.container.create',
      'dispatch.shipments.shipment.create',
      'dispatch.shipments.shipment.update',
      'reporting.datasets.stock_balances.read',
    ],
  },
  {
    code: 'CFO',
    name: 'Chief Financial Officer (CFO)',
    departmentCode: 'FIN',
    recordScope: 'COMPANY',
    maxApprovalAmount: '5000000.0000',
    description: 'Finance, GL, payables/receivables, tax, and payroll financial approval.',
    permissions: [
      'org.companies.company.read',
      'finance.accounts.account.read',
      'finance.accounts.account.create',
      'finance.periods.period.read',
      'finance.periods.period.manage',
      'finance.journals.journal_entry.read',
      'finance.journals.journal_entry.post',
      'finance.journals.journal_entry.reverse',
      'finance.reports.trial_balance.read',
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.approve',
      'sales.invoices.sales_invoice.read',
      'hrms.payroll.payroll_run.read',
      'hrms.payroll.payroll_run.approved',
      'hrms.payroll.payroll_run.locked',
    ],
  },
  {
    code: 'CTO_IT_ADMIN',
    name: 'CTO / IT Administrator',
    departmentCode: 'EXEC',
    recordScope: 'COMPANY',
    maxApprovalAmount: '0.0000',
    description: 'System, user, RBAC, and integration administration without business approval bypass.',
    permissions: [
      'org.companies.company.read',
      'iam.users.user.read',
      'iam.users.user.create',
      'config.custom_fields.definition.read',
      'config.custom_fields.definition.manage',
      'governance.sso.config.manage',
    ],
  },
  {
    code: 'HR_MANAGER',
    name: 'HR Manager',
    departmentCode: 'HR',
    recordScope: 'DEPARTMENT',
    maxApprovalAmount: '250000.0000',
    description: 'Employee onboarding, attendance, leave, and payroll preparation (SoD separated from final lock).',
    permissions: [
      'org.companies.company.read',
      'hrms.payroll.payroll_run.read',
      'hrms.payroll.payroll_run.create',
      'hrms.payroll.payroll_run.calculate',
      'hrms.payroll.payroll_run.reviewed',
    ],
  },
  {
    code: 'PURCHASE_MANAGER',
    name: 'Purchase Manager',
    departmentCode: 'PURCH',
    recordScope: 'DEPARTMENT',
    maxApprovalAmount: '500000.0000',
    description: 'PR, RFQ, vendor comparison, and PO approval up to 500k (maker-checker enforced).',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'org.parties.party.read',
      'org.parties.party.create',
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.create',
      'procurement.orders.purchase_order.update',
      'procurement.orders.purchase_order.submit',
      'procurement.orders.purchase_order.approve',
      'procurement.orders.purchase_order.reject',
      'reporting.datasets.purchase_orders.read',
    ],
  },
  {
    code: 'PURCHASE_EXECUTIVE',
    name: 'Purchase Executive',
    departmentCode: 'PURCH',
    recordScope: 'OWN',
    maxApprovalAmount: '0.0000',
    description: 'Prepares PRs, RFQs, and draft POs; cannot approve or post.',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'org.parties.party.read',
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.create',
      'procurement.orders.purchase_order.submit',
    ],
  },
  {
    code: 'WAREHOUSE_MANAGER',
    name: 'Warehouse Manager',
    departmentCode: 'PURCH',
    recordScope: 'BRANCH',
    maxApprovalAmount: '100000.0000',
    description: 'Warehouse bins, GRN monitoring, stock transfers, and count reconciliation.',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'inventory.stock.balance.read',
      'inventory.stock.transfer.create',
      'procurement.grn.goods_receipt.create',
      'reporting.datasets.stock_balances.read',
    ],
  },
  {
    code: 'STOREKEEPER',
    name: 'Storekeeper',
    departmentCode: 'PURCH',
    recordScope: 'BRANCH',
    maxApprovalAmount: '0.0000',
    description: 'Records GRNs and material issues within assigned warehouse.',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'inventory.stock.balance.read',
      'inventory.stock.transfer.create',
      'procurement.grn.goods_receipt.create',
    ],
  },
  {
    code: 'PRODUCTION_MANAGER',
    name: 'Production Manager',
    departmentCode: 'PROD',
    recordScope: 'BRANCH',
    maxApprovalAmount: '250000.0000',
    description: 'BOMs, MRP, production orders, work centers, and completion.',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'inventory.stock.balance.read',
      'production.orders.production_order.create',
      'production.orders.production_order.complete',
    ],
  },
  {
    code: 'QC_MANAGER',
    name: 'Quality Control Manager',
    departmentCode: 'QC',
    recordScope: 'BRANCH',
    maxApprovalAmount: '0.0000',
    description: 'Inspection criteria, QC lot disposition, and NCR management.',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'inventory.stock.balance.read',
      'qc.inspections.inspection.create',
    ],
  },
  {
    code: 'SALES_MANAGER',
    name: 'Sales Manager',
    departmentCode: 'SALES',
    recordScope: 'DEPARTMENT',
    maxApprovalAmount: '500000.0000',
    description: 'CRM, quotations, sales orders, customer management, and billing.',
    permissions: [
      'org.companies.company.read',
      'org.items.item.read',
      'org.parties.party.read',
      'org.parties.party.create',
      'org.parties.party.update',
      'sales.orders.sales_order.read',
      'sales.orders.sales_order.create',
      'sales.invoices.sales_invoice.read',
      'sales.invoices.sales_invoice.create',
      'sales.receipts.customer_receipt.create',
      'reporting.datasets.sales_invoices.read',
    ],
  },
  {
    code: 'INTERNAL_AUDITOR',
    name: 'Internal Auditor (Read-Only)',
    departmentCode: 'FIN',
    recordScope: 'COMPANY',
    maxApprovalAmount: '0.0000',
    description: 'Independent read-only audit across finance, stock, procurement, sales, and audit logs.',
    permissions: [
      'org.companies.company.read',
      'finance.accounts.account.read',
      'finance.journals.journal_entry.read',
      'finance.reports.trial_balance.read',
      'procurement.orders.purchase_order.read',
      'sales.orders.sales_order.read',
      'sales.invoices.sales_invoice.read',
      'inventory.stock.balance.read',
      'governance.auditor.engagement.create',
      'governance.auditor.finding.create',
      'governance.auditor.engagement.signoff',
    ],
  },
  {
    code: 'RECEPTIONIST',
    name: 'Receptionist & Front Office',
    departmentCode: 'SEC',
    recordScope: 'BRANCH',
    maxApprovalAmount: '0.0000',
    description: 'Visitor registration and meeting room scheduling without payroll or finance access.',
    permissions: ['org.companies.company.read'],
  },
  {
    code: 'EMPLOYEE_ESS',
    name: 'Employee Self-Service',
    departmentCode: 'HR',
    recordScope: 'OWN',
    maxApprovalAmount: '0.0000',
    description: 'Self-service access to own leave, helpdesk, and profile.',
    permissions: ['org.companies.company.read'],
  },
];

export async function runRbacRolesSeed() {
  const prisma = new PrismaClient();
  try {
    for (const r of DEPARTMENT_ROLES) {
      const existing = await prisma.role.findUnique({
        where: { tenantId_code: { tenantId: TENANT_ID, code: r.code } },
      });
      const roleId = existing?.id ?? newUuidV7();
      if (!existing) {
        await prisma.role.create({
          data: {
            id: roleId,
            tenantId: TENANT_ID,
            code: r.code,
            name: r.name,
            departmentCode: r.departmentCode,
            description: r.description,
            recordScope: r.recordScope,
            maxApprovalAmount: r.maxApprovalAmount,
            isSystem: true,
            isActive: true,
            createdBy: SYSTEM_USER_ID,
            updatedBy: SYSTEM_USER_ID,
          },
        });
      }
      await prisma.rolePermission.createMany({
        data: r.permissions.map((permissionKey) => ({
          id: newUuidV7(),
          tenantId: TENANT_ID,
          roleId,
          permissionKey,
          effect: 'ALLOW',
        })),
        skipDuplicates: true,
      });
    }
    console.log(`Seeded ${DEPARTMENT_ROLES.length} banking-grade departmental roles.`);

    const ROLE_USER_EMAILS: Record<string, string> = {
      SUPERADMIN: 'superadmin@dasaerp.com',
      MD: 'md@dasaerp.com',
      CEO: 'ceo@dasaerp.com',
      COO: 'coo@dasaerp.com',
      CFO: 'cfo@dasaerp.com',
      CTO_IT_ADMIN: 'cto@dasaerp.com',
      HR_MANAGER: 'hr@dasaerp.com',
      PURCHASE_MANAGER: 'purchase.mgr@dasaerp.com',
      PURCHASE_EXECUTIVE: 'purchase.exec@dasaerp.com',
      WAREHOUSE_MANAGER: 'warehouse@dasaerp.com',
      STOREKEEPER: 'storekeeper@dasaerp.com',
      PRODUCTION_MANAGER: 'production@dasaerp.com',
      QC_MANAGER: 'qc@dasaerp.com',
      SALES_MANAGER: 'sales@dasaerp.com',
      INTERNAL_AUDITOR: 'auditor@dasaerp.com',
      RECEPTIONIST: 'reception@dasaerp.com',
      EMPLOYEE_ESS: 'employee@dasaerp.com',
    };

    const defaultPasswordHash = await argon2.hash('dasaerp', { type: argon2.argon2id });
    for (const r of DEPARTMENT_ROLES) {
      const email = ROLE_USER_EMAILS[r.code];
      if (!email) continue;
      const roleRow = await prisma.role.findUnique({
        where: { tenantId_code: { tenantId: TENANT_ID, code: r.code } },
      });
      if (!roleRow) continue;

      let user = await prisma.user.findFirst({ where: { tenantId: TENANT_ID, email } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            id: newUuidV7(),
            tenantId: TENANT_ID,
            email,
            fullName: r.name,
            passwordHash: defaultPasswordHash,
            isActive: true,
            createdBy: SYSTEM_USER_ID,
            updatedBy: SYSTEM_USER_ID,
          },
        });
      }
      await prisma.userRole.upsert({
        where: { tenantId_userId_roleId: { tenantId: TENANT_ID, userId: user.id, roleId: roleRow.id } },
        update: {},
        create: { id: newUuidV7(), tenantId: TENANT_ID, userId: user.id, roleId: roleRow.id },
      });
      await prisma.userScope.upsert({
        where: { tenantId_userId: { tenantId: TENANT_ID, userId: user.id } },
        update: {},
        create: {
          id: newUuidV7(),
          tenantId: TENANT_ID,
          userId: user.id,
          departmentCodesJson: [r.departmentCode],
          updatedBy: SYSTEM_USER_ID,
        },
      });
    }
    console.log(`Seeded role-based login accounts (password: dasaerp) for all ${DEPARTMENT_ROLES.length} roles.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('rbac-roles-seed.ts')) {
  runRbacRolesSeed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
