import { describe, it, expect } from 'vitest';
import {
  createBreakGlassSchema,
  createPurchaseOrderSchema,
  createTenantSchema,
  moneySchema,
} from './index.js';

describe('Shared Zod Validation Schemas', () => {
  it('validates money strings with up to 4 decimals and ISO currency', () => {
    expect(moneySchema.safeParse({ amount: '1250.5000', currency: 'INR' }).success).toBe(true);
    expect(moneySchema.safeParse({ amount: '1250.12345', currency: 'INR' }).success).toBe(false);
    expect(moneySchema.safeParse({ amount: '100', currency: 'in' }).success).toBe(false);
  });

  it('requires at least one PO line item with positive quantity', () => {
    const res = createPurchaseOrderSchema.safeParse({
      companyId: '0193f1a0-0000-7000-8000-000000000001',
      branchId: '0193f1a0-0000-7000-8000-000000000002',
      vendorId: '0193f1a0-0000-7000-8000-000000000003',
      orderDate: '2026-12-09T10:00:00.000Z',
      lines: [],
    });
    expect(res.success).toBe(false);
  });

  it('validates tenant slug and break-glass reason', () => {
    expect(
      createTenantSchema.safeParse({
        slug: 'Acme_Corp',
        name: 'Acme',
        enabledModules: ['org'],
      }).success,
    ).toBe(false);
    expect(
      createBreakGlassSchema.safeParse({
        reason: 'too short',
        ticketId: 'INC-101',
      }).success,
    ).toBe(false);
  });
});
