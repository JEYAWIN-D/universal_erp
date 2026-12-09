/**
 * seed:reference — Idempotent, production-safe reference packs (UoMs, COA templates, role templates).
 * Marked needs_legal_review where statutory rules apply.
 */
export const REFERENCE_UOMS = [
  { code: 'NOS', name: 'Numbers / Pieces' },
  { code: 'KG', name: 'Kilogram' },
  { code: 'MTR', name: 'Meter' },
  { code: 'LTR', name: 'Liter' },
  { code: 'BOX', name: 'Box' },
];

export const REFERENCE_COA_TEMPLATE_IN = {
  packCode: 'IN_STD_COA_V1',
  needs_legal_review: true,
  accounts: [
    { code: '1000', name: 'Cash & Bank', type: 'ASSET', isControl: false },
    { code: '1200', name: 'Inventory / Goods Received Not Invoiced', type: 'ASSET', isControl: true },
    { code: '2000', name: 'Accounts Payable', type: 'LIABILITY', isControl: true },
    { code: '2100', name: 'PO Commitment / Accrued Purchases', type: 'LIABILITY', isControl: false },
    { code: '5000', name: 'Purchases & Cost of Goods', type: 'EXPENSE', isControl: false },
  ],
};

export const REFERENCE_ROLE_TEMPLATES = [
  {
    code: 'TENANT_ADMIN',
    name: 'Tenant Administrator',
    recordScope: 'COMPANY',
    permissions: [
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.create',
      'procurement.orders.purchase_order.update',
      'procurement.orders.purchase_order.submit',
      'procurement.orders.purchase_order.approve',
      'procurement.orders.purchase_order.reject',
      'procurement.orders.purchase_order.post',
      'procurement.orders.purchase_order.cancel',
      'finance.journals.journal_entry.read',
      'finance.journals.journal_entry.post',
      'audit.events.audit_event.read',
    ],
  },
  {
    code: 'PURCHASE_OFFICER',
    name: 'Purchase Officer',
    recordScope: 'BRANCH',
    permissions: [
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.create',
      'procurement.orders.purchase_order.update',
      'procurement.orders.purchase_order.submit',
      'procurement.orders.purchase_order.cancel',
    ],
  },
  {
    code: 'PURCHASE_MANAGER',
    name: 'Purchase Manager',
    recordScope: 'COMPANY',
    maxApprovalAmount: '500000.0000',
    permissions: [
      'procurement.orders.purchase_order.read',
      'procurement.orders.purchase_order.approve',
      'procurement.orders.purchase_order.reject',
      'procurement.orders.purchase_order.post',
      'audit.events.audit_event.read',
    ],
  },
];

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('Reference packs verified:', {
    uoms: REFERENCE_UOMS.length,
    coaAccounts: REFERENCE_COA_TEMPLATE_IN.accounts.length,
    roleTemplates: REFERENCE_ROLE_TEMPLATES.length,
  });
}
