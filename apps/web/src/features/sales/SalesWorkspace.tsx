import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { apiFetch } from '../../lib/api.js';

interface SalesInvoiceDTO {
  id: string;
  documentNumber: string;
  status: StatusKind;
  currencyCode: string;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  paidAmount: string;
  invoiceDate: string;
}

export function SalesWorkspace({ token }: { token: string }) {
  const invoicesQuery = useQuery({
    queryKey: ['sales-invoices'],
    queryFn: () => apiFetch<SalesInvoiceDTO[]>('/api/v1/sales/invoices', { token }),
    enabled: Boolean(token),
  });

  const invoices = invoicesQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Sales, Billing &amp; Tax</h1>
        <p className="text-sm text-slate-600">
          Sales Orders, country-pack TaxEngine calculations, Sales Invoices, Credit Notes, and Customer Receipts.
        </p>
      </div>

      <Card title="Sales Invoices">
        {!token ? (
          <p className="text-sm text-slate-600">
            Authenticate with a tenant JWT to view Sales Invoices and Receipts.
          </p>
        ) : invoices.length === 0 ? (
          <p className="text-sm text-slate-600">No Sales Invoices posted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Invoice #</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Subtotal</th>
                  <th className="px-3 py-2 text-right">Tax</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">{inv.documentNumber}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{inv.subtotalAmount}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{inv.taxAmount}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-medium">
                      {inv.currencyCode} {inv.totalAmount}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                      {inv.paidAmount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
