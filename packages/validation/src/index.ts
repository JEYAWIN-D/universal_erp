import { z } from 'zod';

export const uuidSchema = z.string().uuid();

export const decimalStringSchema = (maxDecimals: number) =>
  z
    .string()
    .regex(new RegExp(`^\\d+(\\.\\d{1,${maxDecimals}})?$`), `Must be a valid non-negative decimal with up to ${maxDecimals} places`);

export const positiveDecimalStringSchema = (maxDecimals: number) =>
  decimalStringSchema(maxDecimals).refine((val) => Number(val) > 0, {
    message: 'Must be greater than 0',
  });

export const moneySchema = z.object({
  amount: decimalStringSchema(4),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Must be a 3-letter ISO currency code'),
});

export const loginSchema = z.object({
  tenantSlug: z.string().min(2).max(64).optional(),
  email: z.string().email(),
  password: z.string().min(6),
  totpCode: z.string().length(6).optional(),
  deviceName: z.string().min(1).max(100).default('Web Browser'),
});

export const purchaseOrderLineInputSchema = z.object({
  itemId: uuidSchema,
  description: z.string().min(1).max(300),
  uomCode: z.string().min(1).max(16),
  quantity: positiveDecimalStringSchema(6),
  unitPrice: decimalStringSchema(4),
});

export const createPurchaseOrderSchema = z.object({
  companyId: uuidSchema,
  branchId: uuidSchema,
  vendorId: uuidSchema,
  orderDate: z.string().datetime(),
  expectedDate: z.string().datetime().optional(),
  currencyCode: z.string().regex(/^[A-Z]{3}$/).default('INR'),
  notes: z.string().max(2000).optional(),
  lines: z.array(purchaseOrderLineInputSchema).min(1, 'At least one line item is required'),
});

export const updatePurchaseOrderSchema = createPurchaseOrderSchema.partial().extend({
  lines: z.array(purchaseOrderLineInputSchema).min(1).optional(),
});

export const workflowActionReasonSchema = z.object({
  reason: z.string().min(3, 'Please provide a reason (at least 3 characters)').max(1000),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type UpdatePurchaseOrderInput = z.infer<typeof updatePurchaseOrderSchema>;
export type WorkflowActionReasonInput = z.infer<typeof workflowActionReasonSchema>;

// ============================================================================
// PHASE 2 — FOUNDER PANEL & SETUP WIZARD SCHEMAS
// ============================================================================

export const erpModuleCodeSchema = z.enum([
  'org',
  'config',
  'workflow',
  'audit',
  'finance',
  'procurement',
  'inventory',
  'sales',
  'hrms',
  'reporting',
  'files',
  'notifications',
]);

export const createTenantSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(48)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  name: z.string().min(2).max(160),
  clientCode: z.string().max(32).optional(),
  displayName: z.string().max(160).optional(),
  industry: z.string().max(80).optional(),
  businessType: z.string().max(80).optional(),
  registrationNo: z.string().max(80).optional(),
  taxRegistrationNo: z.string().max(80).optional(),
  website: z.string().max(255).optional(),
  logoUrl: z.string().max(500).optional(),
  description: z.string().max(1000).optional(),
  primaryContactName: z.string().max(120).optional(),
  contactDesignation: z.string().max(80).optional(),
  phone: z.string().max(40).optional(),
  altPhone: z.string().max(40).optional(),
  email: z.string().email().optional().or(z.literal('')),
  altEmail: z.string().email().optional().or(z.literal('')),
  state: z.string().max(80).optional(),
  district: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  addressLine1: z.string().max(240).optional(),
  addressLine2: z.string().max(240).optional(),
  postalCode: z.string().max(24).optional(),
  financialYear: z.string().max(24).optional(),
  language: z.string().max(16).optional(),
  dateFormat: z.string().max(24).optional(),
  numberFormat: z.string().max(24).optional(),
  primaryCountry: z.string().regex(/^[A-Z]{2}$/).default('IN'),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/).default('INR'),
  timezone: z.string().min(2).max(64).default('Asia/Kolkata'),
  planCode: z.enum(['STARTER', 'GROWTH', 'ENTERPRISE']).default('GROWTH'),
  enabledModules: z.array(erpModuleCodeSchema).min(1),
});

export const updateTenantSchema = createTenantSchema
  .omit({ slug: true, enabledModules: true, planCode: true })
  .partial();

export const createConfigVersionSchema = z.object({
  effectiveFrom: z.string().datetime(),
  enabledModules: z.array(erpModuleCodeSchema).min(1),
  featureFlags: z.record(z.boolean()).default({}),
  confirmDisableWithDependencies: z.boolean().default(false),
});

export const createBreakGlassSchema = z.object({
  reason: z.string().min(10, 'Provide a detailed written reason (min 10 characters)').max(500),
  ticketId: z.string().min(3).max(64),
  durationHours: z.number().int().min(1).max(24).default(4),
  allowRestrictedFields: z.boolean().default(false),
});

export const setupWizardSchema = z.object({
  companyCode: z.string().min(2).max(20),
  companyName: z.string().min(2).max(160),
  baseCurrency: z.string().regex(/^[A-Z]{3}$/).default('INR'),
  timezone: z.string().min(2).max(64).default('Asia/Kolkata'),
  fiscalYearCode: z.string().min(3).max(32),
  fiscalYearStart: z.string().datetime(),
  fiscalYearEnd: z.string().datetime(),
  coaTemplateCode: z.string().min(2).max(64).default('IN_STD_COA_V1'),
  branchCode: z.string().min(2).max(20).default('HQ'),
  branchName: z.string().min(2).max(120).default('Head Office'),
  adminEmail: z.string().email(),
  adminFullName: z.string().min(2).max(120),
  adminPassword: z.string().min(8),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
export type CreateConfigVersionInput = z.infer<typeof createConfigVersionSchema>;
export type CreateBreakGlassInput = z.infer<typeof createBreakGlassSchema>;
export type SetupWizardInput = z.infer<typeof setupWizardSchema>;

// ============================================================================
// PHASE 3 — MASTER DATA & FINANCE CORE SCHEMAS
// ============================================================================

export const accountTypeSchema = z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE']);

export const createAccountSchema = z.object({
  companyId: uuidSchema,
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(160),
  type: accountTypeSchema,
  isControl: z.boolean().default(false),
});

export const createExchangeRateSchema = z.object({
  fromCurrency: z.string().regex(/^[A-Z]{3}$/),
  toCurrency: z.string().regex(/^[A-Z]{3}$/),
  rate: positiveDecimalStringSchema(8),
  effectiveAt: z.string().datetime(),
  source: z.string().min(2).max(40).default('MANUAL'),
});

export const createUomConversionSchema = z.object({
  fromUom: z.string().min(1).max(16),
  toUom: z.string().min(1).max(16),
  factor: positiveDecimalStringSchema(6),
});

export const journalLineInputSchema = z.object({
  accountId: uuidSchema,
  currencyCode: z.string().regex(/^[A-Z]{3}$/).default('INR'),
  debit: decimalStringSchema(4),
  credit: decimalStringSchema(4),
  fxRate: positiveDecimalStringSchema(8).default('1'),
});

export const createManualJournalSchema = z.object({
  companyId: uuidSchema,
  periodId: uuidSchema,
  postingDate: z.string().datetime(),
  description: z.string().min(3).max(500),
  lines: z.array(journalLineInputSchema).min(2, 'At least two journal lines are required'),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type CreateExchangeRateInput = z.infer<typeof createExchangeRateSchema>;
export type CreateUomConversionInput = z.infer<typeof createUomConversionSchema>;
export type CreateManualJournalInput = z.infer<typeof createManualJournalSchema>;

// ============================================================================
// PHASE 4 — INVENTORY, GRN & 3-WAY MATCH SCHEMAS
// ============================================================================

export const stockStatusSchema = z.enum(['AVAILABLE', 'QUARANTINE', 'REJECTED', 'IN_TRANSIT']);

export const createGrnSchema = z.object({
  companyId: uuidSchema,
  warehouseId: uuidSchema,
  purchaseOrderId: uuidSchema,
  receiptDate: z.string().datetime(),
  lines: z
    .array(
      z.object({
        purchaseOrderLineId: uuidSchema,
        itemId: uuidSchema,
        batchNo: z.string().max(64).default(''),
        receivedQty: positiveDecimalStringSchema(6),
      }),
    )
    .min(1),
});

export const stockTransferSchema = z.object({
  fromWarehouseId: uuidSchema,
  toWarehouseId: uuidSchema,
  itemId: uuidSchema,
  batchNo: z.string().max(64).default(''),
  quantity: positiveDecimalStringSchema(6),
});

export const createVendorInvoiceSchema = z.object({
  companyId: uuidSchema,
  vendorId: uuidSchema,
  purchaseOrderId: uuidSchema,
  goodsReceiptId: uuidSchema,
  invoiceDate: z.string().datetime(),
  currencyCode: z.string().regex(/^[A-Z]{3}$/).default('INR'),
  billedAmount: positiveDecimalStringSchema(4),
  tolerancePercent: decimalStringSchema(2).default('2.00'),
});

export type CreateGrnInput = z.infer<typeof createGrnSchema>;
export type StockTransferInput = z.infer<typeof stockTransferSchema>;
export type CreateVendorInvoiceInput = z.infer<typeof createVendorInvoiceSchema>;

// ============================================================================
// PHASE 5 — SALES, TAX ENGINE, CREDIT NOTES & RECEIPTS SCHEMAS
// ============================================================================

export const createSalesOrderSchema = z.object({
  companyId: uuidSchema,
  warehouseId: uuidSchema,
  customerId: uuidSchema,
  orderDate: z.string().datetime(),
  currencyCode: z.string().regex(/^[A-Z]{3}$/).default('INR'),
  lines: z
    .array(
      z.object({
        itemId: uuidSchema,
        taxCodeId: uuidSchema.optional(),
        quantity: positiveDecimalStringSchema(6),
        unitPrice: decimalStringSchema(4),
        discountPct: decimalStringSchema(2).default('0'),
      }),
    )
    .min(1),
});

export const createSalesInvoiceSchema = z.object({
  companyId: uuidSchema,
  salesOrderId: uuidSchema,
  invoiceDate: z.string().datetime(),
});

export const createCreditNoteSchema = z.object({
  companyId: uuidSchema,
  salesInvoiceId: uuidSchema,
  amount: positiveDecimalStringSchema(4),
  reason: z.string().min(5).max(500),
});

export const createCustomerReceiptSchema = z.object({
  companyId: uuidSchema,
  salesInvoiceId: uuidSchema,
  receiptDate: z.string().datetime(),
  amount: positiveDecimalStringSchema(4),
  paymentMethod: z.enum(['BANK_TRANSFER', 'CASH', 'CHEQUE', 'UPI', 'CARD']).default('BANK_TRANSFER'),
});

export type CreateSalesOrderInput = z.infer<typeof createSalesOrderSchema>;
export type CreateSalesInvoiceInput = z.infer<typeof createSalesInvoiceSchema>;
export type CreateCreditNoteInput = z.infer<typeof createCreditNoteSchema>;
export type CreateCustomerReceiptInput = z.infer<typeof createCustomerReceiptSchema>;

// ============================================================================
// PHASE 6 — HRMS, ATTENDANCE & PAYROLL SCHEMAS
// ============================================================================

export const createPayrollRunSchema = z.object({
  companyId: uuidSchema,
  periodCode: z.string().regex(/^\d{4}-\d{2}$/, 'Period code must be YYYY-MM'),
  runType: z.enum(['REGULAR', 'SUPPLEMENTARY', 'ARREARS']).default('REGULAR'),
});

export type CreatePayrollRunInput = z.infer<typeof createPayrollRunSchema>;

// ============================================================================
// PHASE 7 — R2 OPERATIONS: PRODUCTION, QC, PACKING & DISPATCH SCHEMAS
// ============================================================================

export const createProductionOrderSchema = z.object({
  companyId: uuidSchema,
  warehouseId: uuidSchema,
  bomVersionId: uuidSchema,
  plannedQty: positiveDecimalStringSchema(6),
});

export const completeProductionOrderSchema = z.object({
  producedQty: positiveDecimalStringSchema(6),
  scrapQty: decimalStringSchema(6).default('0'),
  laborCost: decimalStringSchema(4).default('0'),
  overheadCost: decimalStringSchema(4).default('0'),
});

export const createQcInspectionSchema = z.object({
  warehouseId: uuidSchema,
  itemId: uuidSchema,
  batchNo: z.string().max(64).default(''),
  sampleQty: positiveDecimalStringSchema(6),
  result: z.enum(['PASSED', 'REJECTED']),
  capaNote: z.string().max(1000).optional(),
});

export const createPackingContainerSchema = z.object({
  parentId: uuidSchema.optional(),
  containerType: z.enum(['CARTON', 'PALLET']),
  serialNo: z.string().min(4).max(64),
  salesOrderId: uuidSchema.optional(),
  labelFormat: z.enum(['PDF', 'ZPL']).default('ZPL'),
});

export const createDispatchSchema = z.object({
  companyId: uuidSchema,
  salesOrderId: uuidSchema,
});

export type CreateProductionOrderInput = z.infer<typeof createProductionOrderSchema>;
export type CompleteProductionOrderInput = z.infer<typeof completeProductionOrderSchema>;
export type CreateQcInspectionInput = z.infer<typeof createQcInspectionSchema>;
export type CreatePackingContainerInput = z.infer<typeof createPackingContainerSchema>;
export type CreateDispatchInput = z.infer<typeof createDispatchSchema>;

// ============================================================================
// SLICE C — CUSTOM FIELDS, FILES & IMPORT BATCH SCHEMAS
// ============================================================================

export const createCustomFieldSchema = z.object({
  entityType: z.string().min(2).max(64),
  fieldKey: z.string().regex(/^[a-z][a-z0-9_]{1,48}$/, 'Must be lowercase snake_case'),
  label: z.string().min(1).max(120),
  fieldType: z.enum(['TEXT', 'NUMBER', 'DATE', 'BOOL', 'REF']),
  isRequired: z.boolean().default(false),
});

export const fileUploadIntentSchema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.enum([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ]),
  sizeBytes: z.number().int().min(1).max(25 * 1024 * 1024), // 25 MB max
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'Must be a valid 64-char hex SHA-256 checksum'),
});

export type CreateCustomFieldInput = z.infer<typeof createCustomFieldSchema>;
export type FileUploadIntentInput = z.infer<typeof fileUploadIntentSchema>;

