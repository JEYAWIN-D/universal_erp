import { PrismaClient, Prisma } from '@prisma/client';
import { v7 as uuidv7 } from 'uuid';

export { PrismaClient, Prisma };
export {
  REFERENCE_COA_TEMPLATE_IN,
  REFERENCE_ROLE_TEMPLATES,
  REFERENCE_UOMS,
} from './seeds/reference.js';
export type {
  Tenant,
  ConfigVersion,
  BreakGlassGrant,
  Company,
  Branch,
  User,
  Role,
  RolePermission,
  UserRole,
  DeviceSession,
  NumberSeries,
  FiscalYear,
  AccountingPeriod,
  Account,
  Party,
  Item,
  PurchaseOrder,
  PurchaseOrderLine,
  JournalEntry,
  JournalLine,
  ApprovalInstance,
  ApprovalStep,
  OutboxEvent,
  IdempotencyKey,
  AuditEvent,
  RestrictedReadLog,
  DocumentLink,
} from '@prisma/client';

export function newUuidV7(): string {
  return uuidv7();
}

export type TenantTransactionClient = Prisma.TransactionClient;

/**
 * Runs a database callback inside a transaction with PostgreSQL RLS
 * `SET LOCAL app.tenant_id = '<tenantId>'` (D-2).
 */
export async function withTenantTransaction<T>(
  prisma: PrismaClient,
  tenantId: string,
  fn: (tx: TenantTransactionClient) => Promise<T>,
): Promise<T> {
  if (!tenantId) {
    throw new Error('withTenantTransaction requires a non-empty tenantId');
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  });
}
