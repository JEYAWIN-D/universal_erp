import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, DataTable, PageHeader, PrintLayout, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { Banknote, Printer, ChevronRight } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';
import { LeadsTab, QuotationsTab, SalesOrdersTab, SalesReturnsAndNotesTab } from './SalesSubScreens.js';
import { PartyMasterWorkspace } from '../masters/PartyMasterWorkspace.js';

type SalesTab = 'customers' | 'buyers' | 'leads' | 'quotations' | 'orders' | 'invoices' | 'returns';

interface SalesInvoiceDTO {
  id: string;
  companyId: string;
  documentNumber: string;
  status: StatusKind;
  currencyCode: string;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  paidAmount: string;
  invoiceDate: string;
}

const FLOW_STEPS: Array<{ key: SalesTab; step: string; label: string }> = [
  { key: 'customers', step: '1', label: 'Customers' },
  { key: 'buyers', step: '2', label: 'Buyers' },
  { key: 'leads', step: '3', label: 'CRM Leads' },
  { key: 'quotations', step: '4', label: 'Quotations' },
  { key: 'orders', step: '5', label: 'Sales Orders' },
  { key: 'invoices', step: '6', label: 'Invoices & Receipts' },
  { key: 'returns', step: '7', label: 'Returns & Notes' },
];

export function SalesWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SalesTab>('orders');
  const [printInvoice, setPrintInvoice] = useState<SalesInvoiceDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });
  const partiesQuery = useQuery({
    queryKey: ['org-parties'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string; partyType: string }>>('/api/v1/org/parties', { token }),
    enabled: Boolean(token),
  });
  const itemsQuery = useQuery({
    queryKey: ['org-items'],
    queryFn: () => apiFetch<Array<{ id: string; sku: string; name: string }>>('/api/v1/org/items', { token }),
    enabled: Boolean(token),
  });
  const warehousesQuery = useQuery({
    queryKey: ['inventory-warehouses'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/inventory/warehouses', { token }),
    enabled: Boolean(token),
  });

  const invoicesQuery = useQuery({
    queryKey: ['sales-invoices'],
    queryFn: () => apiFetch<SalesInvoiceDTO[]>('/api/v1/sales/invoices', { token }),
    enabled: Boolean(token),
  });

  const recordReceipt = useMutation({
    mutationFn: (inv: SalesInvoiceDTO) => {
      const remaining = (Number(inv.totalAmount) - Number(inv.paidAmount)).toFixed(4);
      return apiFetch('/api/v1/sales/receipts', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: inv.companyId,
          salesInvoiceId: inv.id,
          receiptDate: new Date().toISOString(),
          amount: remaining,
          paymentMethod: 'BANK_TRANSFER',
        }),
      });
    },
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to record receipt.'),
  });

  const invoices = invoicesQuery.data?.data ?? [];
  const companies = companiesQuery.data?.data ?? [];
  const customers = (partiesQuery.data?.data ?? []).filter((p) => p.partyType === 'CUSTOMER' || p.partyType === 'BOTH');
  const items = itemsQuery.data?.data ?? [];
  const warehouses = warehousesQuery.data?.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Sales & CRM', 'Order-to-Cash Workspace']}
        title="Sales, CRM, Billing &amp; Tax"
        description="Follow the complete order-to-cash cycle: Customers &amp; Buyers → CRM Leads → Quotations → Sales Orders → Tax Invoices &amp; Receipts."
      />

      <div
        className="flex flex-wrap items-center gap-1.5 rounded-[8px] border border-slate-200 bg-white p-2"
        role="tablist"
        aria-label="Sales and CRM flow"
      >
        {FLOW_STEPS.map((s, idx) => {
          const isActive = activeTab === s.key;
          return (
            <React.Fragment key={s.key}>
              {idx > 0 && <ChevronRight className="hidden h-4 w-4 text-slate-300 sm:block" aria-hidden="true" />}
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(s.key)}
                className={`inline-flex items-center gap-2 rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#1F4E9D] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                    isActive ? 'bg-white text-[#1F4E9D]' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {s.step}
                </span>
                <span>{s.label}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {activeTab === 'customers' && <PartyMasterWorkspace token={token} mode="CUSTOMER" />}
      {activeTab === 'buyers' && <PartyMasterWorkspace token={token} mode="BUYER" />}
      {activeTab === 'leads' && <LeadsTab token={token} />}
      {activeTab === 'quotations' && <QuotationsTab token={token} companies={companies} customers={customers} />}
      {activeTab === 'orders' && (
        <SalesOrdersTab
          token={token}
          companies={companies}
          customers={customers}
          items={items}
          warehouses={warehouses}
          onGoToInvoices={() => setActiveTab('invoices')}
        />
      )}
      {activeTab === 'returns' && (
        <SalesReturnsAndNotesTab token={token} companies={companies} customers={customers} warehouses={warehouses} />
      )}

      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {error && (
            <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <Card title="Sales Invoices &amp; Customer Receipts">
            <DataTable
              rows={invoices}
              loading={invoicesQuery.isLoading}
              onRefresh={() => void invoicesQuery.refetch()}
              exportFilename="sales-invoices.csv"
              searchPlaceholder="Search invoice # or status..."
              searchFilter={(r, q) =>
                r.documentNumber.toLowerCase().includes(q) || String(r.status).toLowerCase().includes(q)
              }
              emptyMessage="No Sales Invoices posted yet. Create a Sales Order and click 'Generate Invoice'."
              columns={[
                { key: 'docNo', header: 'Invoice #', sortable: true, sortValue: (r) => r.documentNumber, exportValue: (r) => r.documentNumber, render: (r) => <span className="font-medium text-slate-900">{r.documentNumber}</span> },
                { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
                { key: 'subtotal', header: 'Subtotal', align: 'right', exportValue: (r) => r.subtotalAmount, render: (r) => <span className="tabular-nums">{r.subtotalAmount}</span> },
                { key: 'tax', header: 'Tax', align: 'right', exportValue: (r) => r.taxAmount, render: (r) => <span className="tabular-nums">{r.taxAmount}</span> },
                { key: 'total', header: 'Total', align: 'right', sortable: true, sortValue: (r) => Number(r.totalAmount), exportValue: (r) => `${r.currencyCode} ${r.totalAmount}`, render: (r) => <span className="font-medium tabular-nums">{r.currencyCode} {r.totalAmount}</span> },
                { key: 'paid', header: 'Paid', align: 'right', exportValue: (r) => r.paidAmount, render: (r) => <span className="tabular-nums text-emerald-700">{r.paidAmount}</span> },
                {
                  key: 'actions',
                  header: 'Actions',
                  align: 'right',
                  render: (inv) => {
                    const isSettled = Number(inv.paidAmount) >= Number(inv.totalAmount);
                    return (
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => setPrintInvoice(inv)}>
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Print</span>
                        </Button>
                        {!isSettled && (
                          <Button size="sm" onClick={() => recordReceipt.mutate(inv)}>
                            <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Settle Balance</span>
                          </Button>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          </Card>

          {printInvoice && (
            <Card title={`Print Preview — ${printInvoice.documentNumber}`}>
              <div className="mb-2 flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => setPrintInvoice(null)}>Close</Button>
              </div>
              <PrintLayout
                companyName={companies[0]?.name ?? 'Custom ERP'}
                documentTitle="TAX INVOICE"
                documentNumber={printInvoice.documentNumber}
                documentDate={printInvoice.invoiceDate.slice(0, 10)}
              >
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span>Status</span><strong>{printInvoice.status}</strong></div>
                  <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{printInvoice.currencyCode} {printInvoice.subtotalAmount}</span></div>
                  <div className="flex justify-between"><span>Tax Amount</span><span className="tabular-nums">{printInvoice.currencyCode} {printInvoice.taxAmount}</span></div>
                  <div className="flex justify-between"><span>Paid</span><span className="tabular-nums">{printInvoice.currencyCode} {printInvoice.paidAmount}</span></div>
                  <div className="flex justify-between border-t border-slate-300 pt-2 font-bold">
                    <span>Grand Total</span>
                    <span className="tabular-nums">{printInvoice.currencyCode} {printInvoice.totalAmount}</span>
                  </div>
                </div>
              </PrintLayout>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
