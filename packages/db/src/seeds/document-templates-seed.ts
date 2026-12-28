/**
 * seed:templates — Pre-defined enterprise document templates for all ERP modules
 */
import { PrismaClient } from '@prisma/client';
import { newUuidV7 } from '../index.js';

const TENANT_ID = '0193f1a0-0000-7000-8000-000000000001';

const DEFAULT_BRANDING = {
  companyName: 'DASA TECH Manufacturing Pvt Ltd',
  address: 'Plot 14, Industrial Estate, Coimbatore, Tamil Nadu 641021',
  phone: '+91-422-2401122',
  email: 'info@dasaerp.com',
  gstin: '33AABCN1234F1Z5',
  signatoryName: 'Authorized Signatory',
  signatoryTitle: 'DASA TECH Manufacturing Pvt Ltd',
};

const PREDEFINED_TEMPLATES = [
  {
    code: 'QUOTATION-01',
    name: 'Sales Quotation',
    category: 'SALES',
    pageSize: 'A4',
    htmlTemplate: `<h3>Quotation to {{party_name}}</h3><p>Dear {{party_name}}, please find our quotation for <strong>{{item_summary}}</strong>.</p><p><strong>Quoted Amount:</strong> {{total_amount}} | <strong>Valid Until:</strong> {{valid_until}}</p><p><strong>Terms:</strong> {{terms}}</p>`,
  },
  {
    code: 'SALES-ORDER-01',
    name: 'Sales Order Confirmation',
    category: 'SALES',
    pageSize: 'A4',
    htmlTemplate: `<h3>Sales Order Confirmation</h3><p><strong>Customer:</strong> {{party_name}}</p><p><strong>Items:</strong> {{item_summary}}</p><p><strong>Order Value:</strong> {{total_amount}} | <strong>Delivery Date:</strong> {{delivery_date}}</p>`,
  },
  {
    code: 'SALES-INV-01',
    name: 'Tax Invoice (GST)',
    category: 'FINANCE',
    pageSize: 'A4',
    htmlTemplate: `<h3>Tax Invoice</h3><p><strong>Billed To:</strong> {{party_name}} ({{party_gstin}})</p><p><strong>Description:</strong> {{item_summary}}</p><p><strong>Subtotal:</strong> {{subtotal}} | <strong>Tax:</strong> {{tax_amount}} | <strong>Grand Total:</strong> {{total_amount}}</p>`,
  },
  {
    code: 'DELIVERY-CHALLAN-01',
    name: 'Delivery Challan / Dispatch Note',
    category: 'DISPATCH',
    pageSize: 'A4',
    htmlTemplate: `<h3>Delivery Challan</h3><p><strong>Consignee:</strong> {{party_name}}</p><p><strong>Vehicle No:</strong> {{vehicle_no}} | <strong>Driver:</strong> {{driver_name}}</p><p><strong>Dispatched Goods:</strong> {{item_summary}}</p>`,
  },
  {
    code: 'PACKING-LIST-01',
    name: 'Packing List',
    category: 'DISPATCH',
    pageSize: 'A4',
    htmlTemplate: `<h3>Packing List</h3><p><strong>Customer:</strong> {{party_name}}</p><p><strong>Cartons / Pallets:</strong> {{container_count}} | <strong>Gross Weight:</strong> {{gross_weight}}</p><p><strong>Contents:</strong> {{item_summary}}</p>`,
  },
  {
    code: 'PO-STD-01',
    name: 'Purchase Order',
    category: 'PURCHASE',
    pageSize: 'A4',
    htmlTemplate: `<h3>Purchase Order</h3><p><strong>Vendor:</strong> {{party_name}}</p><p><strong>Deliver To:</strong> {{factory_name}}</p><p><strong>Ordered Items:</strong> {{item_summary}}</p><p><strong>Order Total:</strong> {{total_amount}}</p>`,
  },
  {
    code: 'GRN-01',
    name: 'Goods Receipt Note (GRN)',
    category: 'PURCHASE',
    pageSize: 'A4',
    htmlTemplate: `<h3>Goods Receipt Note</h3><p><strong>Supplier:</strong> {{party_name}} | <strong>Warehouse:</strong> {{warehouse_name}}</p><p><strong>Received Items &amp; Batches:</strong> {{item_summary}}</p><p><strong>QC Status:</strong> {{qc_status}}</p>`,
  },
  {
    code: 'PROD-WO-01',
    name: 'Production Work Order & Job Card',
    category: 'PRODUCTION',
    pageSize: 'A4',
    htmlTemplate: `<h3>Production Work Order / Job Card</h3><p><strong>Plant:</strong> {{factory_name}} | <strong>Work Centre:</strong> {{work_centre}}</p><p><strong>Product:</strong> {{item_summary}} | <strong>Planned Qty:</strong> {{planned_qty}}</p><p><strong>Supervisor:</strong> {{employee_name}}</p>`,
  },
  {
    code: 'MAT-ISSUE-01',
    name: 'Material Issue Slip',
    category: 'PRODUCTION',
    pageSize: 'A5',
    htmlTemplate: `<h3>Material Issue Slip</h3><p><strong>Issued From:</strong> {{warehouse_name}} | <strong>Issued To:</strong> {{factory_name}}</p><p><strong>Materials Issued:</strong> {{item_summary}}</p><p><strong>Receiver:</strong> {{employee_name}}</p>`,
  },
  {
    code: 'QC-REPORT-01',
    name: 'Quality Control Inspection Certificate',
    category: 'QC',
    pageSize: 'A4',
    htmlTemplate: `<h3>Quality Control Certificate</h3><p><strong>Product / Material:</strong> {{item_summary}} | <strong>Batch:</strong> {{batch_no}}</p><p><strong>Sample Qty:</strong> {{sample_qty}} | <strong>Result:</strong> <strong>{{qc_result}}</strong></p><p><strong>Inspector Remarks:</strong> {{remarks}}</p>`,
  },
  {
    code: 'EMP-APPT-01',
    name: 'Employee Appointment Letter',
    category: 'HRMS',
    pageSize: 'A4',
    htmlTemplate: `<h3>Appointment Letter</h3><p>Dear <strong>{{employee_name}}</strong>,</p><p>We are pleased to appoint you at <strong>{{factory_name}}</strong> as <strong>{{designation}}</strong> effective {{joining_date}}.</p><p><strong>Compensation:</strong> {{salary_details}}</p>`,
  },
  {
    code: 'EMP-PAYSLIP-01',
    name: 'Employee Salary Payslip',
    category: 'HRMS',
    pageSize: 'A4',
    htmlTemplate: `<h3>Salary Payslip — {{period_code}}</h3><p><strong>Employee:</strong> {{employee_name}} ({{emp_code}})</p><p><strong>Gross Pay:</strong> {{gross_pay}} | <strong>Deductions:</strong> {{deductions}} | <strong>Net Pay:</strong> <strong>{{net_pay}}</strong></p>`,
  },
  {
    code: 'EMP-ID-01',
    name: 'Employee ID Card',
    category: 'HRMS',
    pageSize: 'A5',
    htmlTemplate: `<h3>Employee Identity Card</h3><p><strong>Name:</strong> {{employee_name}}</p><p><strong>Emp Code:</strong> {{emp_code}} | <strong>Department:</strong> {{department}}</p><p><strong>Plant:</strong> {{factory_name}}</p>`,
  },
  {
    code: 'GATE-PASS-01',
    name: 'Visitor / Material Gate Pass',
    category: 'SECURITY',
    pageSize: 'THERMAL_80MM',
    htmlTemplate: `<h3>Security Gate Pass</h3><p><strong>Visitor / Driver:</strong> {{party_name}} | <strong>Vehicle:</strong> {{vehicle_no}}</p><p><strong>Purpose / Material:</strong> {{purpose}}</p><p><strong>Host:</strong> {{employee_name}}</p>`,
  },
  {
    code: 'PAYMENT-RCPT-01',
    name: 'Payment Receipt / Expense Voucher',
    category: 'FINANCE',
    pageSize: 'A5',
    htmlTemplate: `<h3>Payment Receipt / Voucher</h3><p><strong>Party:</strong> {{party_name}}</p><p><strong>Amount:</strong> <strong>{{total_amount}}</strong> | <strong>Mode:</strong> {{payment_mode}}</p><p><strong>Reference:</strong> {{remarks}}</p>`,
  },
];

export async function runDocumentTemplatesSeed() {
  const prisma = new PrismaClient();
  try {
    for (const t of PREDEFINED_TEMPLATES) {
      const row = await prisma.documentTemplate.upsert({
        where: { tenantId_code: { tenantId: TENANT_ID, code: t.code } },
        update: {},
        create: {
          id: newUuidV7(),
          tenantId: TENANT_ID,
          code: t.code,
          name: t.name,
          category: t.category,
          language: 'en',
          pageSize: t.pageSize,
          htmlTemplate: t.htmlTemplate,
          isActive: true,
        },
      });
      await prisma.$executeRaw`
        UPDATE app.document_templates
           SET company_details_json = ${JSON.stringify(DEFAULT_BRANDING)}::jsonb
         WHERE id = ${row.id}::uuid AND company_details_json = '{}'::jsonb
      `;
    }
    console.log(`Seeded ${PREDEFINED_TEMPLATES.length} predefined ERP document templates.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('document-templates-seed.ts')) {
  runDocumentTemplatesSeed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
