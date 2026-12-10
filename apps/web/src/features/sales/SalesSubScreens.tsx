import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, DataTable, FormActionBar, FormSection, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { Plus, FileText, Trash2, UserPlus, Receipt, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface SalesLookupProps {
  token: string;
  companies: Array<{ id: string; code: string; name: string }>;
  customers: Array<{ id: string; code: string; name: string }>;
  items: Array<{ id: string; sku: string; name: string }>;
  warehouses: Array<{ id: string; code: string; name: string }>;
  onGoToInvoices?: () => void;
}

interface LeadDTO {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  estValue: string;
  status: string;
}

interface QuotationDTO {
  id: string;
  companyId: string;
  customerId: string;
  documentNumber: string;
  revisionNo: number;
  status: string;
  totalAmount: string;
  currencyCode: string;
}

interface SalesOrderDTO {
  id: string;
  companyId: string;
  customerId: string;
  documentNumber: string;
  status: string;
  currencyCode: string;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  orderDate: string;
}

const inputCls =
  'mt-1 w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1F4E9D] focus:outline-none';
const labelCls = 'block text-xs font-semibold text-slate-700';

export function LeadsTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [estValue, setEstValue] = useState('50000.00');
  const [error, setError] = useState<string | null>(null);

  const leadsQuery = useQuery({
    queryKey: ['sales-leads'],
    queryFn: () => apiFetch<LeadDTO[]>('/api/v1/sales/leads', { token }),
    enabled: Boolean(token),
  });

  const createLead = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/sales/leads', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name,
          company: company || undefined,
          email: email || undefined,
          estValue,
        }),
      }),
    onSuccess: () => {
      setName('');
      setCompany('');
      setEmail('');
      setShowForm(false);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create lead.'),
  });

  const leads = leadsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">CRM Leads &amp; Enquiries</h2>
          <p className="text-xs text-slate-500">Step 3: Capture incoming enquiries and estimated deal values.</p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)} variant={showForm ? 'secondary' : 'primary'}>
          {showForm ? <X className="h-4 w-4" aria-hidden="true" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />}
          <span>{showForm ? 'Close Form' : 'New Lead'}</span>
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {showForm && (
        <div className="space-y-4">
          <FormSection title="Lead Information" description="Enter the prospect contact and estimated deal value.">
            <div>
              <label htmlFor="lead-name" className={labelCls}>
                Contact / Lead Name <span className="text-red-600">*</span>
              </label>
              <input
                id="lead-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya Nair"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="lead-company" className={labelCls}>Company / Organization</label>
              <input
                id="lead-company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Malabar Traders Pvt Ltd"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="lead-email" className={labelCls}>Email Address</label>
              <input
                id="lead-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@malabar.example.com"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="lead-value" className={labelCls}>Estimated Deal Value (INR)</label>
              <input
                id="lead-value"
                type="number"
                step="0.01"
                value={estValue}
                onChange={(e) => setEstValue(e.target.value)}
                className={`${inputCls} text-right tabular-nums`}
              />
            </div>
          </FormSection>

          <FormActionBar>
            <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={() => createLead.mutate()} disabled={name.trim().length < 2 || createLead.isPending}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{createLead.isPending ? 'Saving...' : 'Save Lead'}</span>
            </Button>
          </FormActionBar>
        </div>
      )}

      <Card title="CRM Leads Directory">
        <DataTable
          rows={leads}
          loading={leadsQuery.isLoading}
          onRefresh={() => void leadsQuery.refetch()}
          exportFilename="crm-leads.csv"
          searchPlaceholder="Search lead or company..."
          searchFilter={(r, q) =>
            r.name.toLowerCase().includes(q) || (r.company ?? '').toLowerCase().includes(q)
          }
          emptyMessage="No CRM leads recorded yet. Click 'New Lead' above to add one."
          columns={[
            { key: 'name', header: 'Lead Name', sortable: true, sortValue: (r) => r.name, exportValue: (r) => r.name, render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
            { key: 'company', header: 'Company', exportValue: (r) => r.company ?? '', render: (r) => <span className="text-slate-600">{r.company ?? '—'}</span> },
            { key: 'email', header: 'Email', exportValue: (r) => r.email ?? '', render: (r) => <span className="text-slate-600">{r.email ?? '—'}</span> },
            { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <StatusBadge status={r.status as StatusKind} /> },
            { key: 'value', header: 'Est. Value', align: 'right', sortable: true, sortValue: (r) => Number(r.estValue), exportValue: (r) => r.estValue, render: (r) => <span className="font-medium tabular-nums">{r.estValue}</span> },
          ]}
        />
      </Card>
    </div>
  );
}

export function QuotationsTab({ token, companies, customers }: Pick<SalesLookupProps, 'token' | 'companies' | 'customers'>) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [documentNumber, setDocumentNumber] = useState('');
  const [totalAmount, setTotalAmount] = useState('25000.0000');
  const [error, setError] = useState<string | null>(null);

  const quotesQuery = useQuery({
    queryKey: ['sales-quotations'],
    queryFn: () => apiFetch<QuotationDTO[]>('/api/v1/sales/quotations', { token }),
    enabled: Boolean(token),
  });

  const createQuote = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/sales/quotations', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companyId || companies[0]?.id,
          customerId: customerId || customers[0]?.id,
          documentNumber: documentNumber.trim() || undefined,
          totalAmount,
          currencyCode: 'INR',
        }),
      }),
    onSuccess: () => {
      setDocumentNumber('');
      setShowForm(false);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sales-quotations'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create quotation.'),
  });

  const quotes = quotesQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Sales Quotations &amp; Revisions</h2>
          <p className="text-xs text-slate-500">Step 4: Prepare customer quotes. Revisions never overwrite accepted history.</p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)} variant={showForm ? 'secondary' : 'primary'}>
          {showForm ? <X className="h-4 w-4" aria-hidden="true" /> : <FileText className="h-4 w-4" aria-hidden="true" />}
          <span>{showForm ? 'Close Form' : 'New Quotation'}</span>
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {showForm && (
        <div className="space-y-4">
          <FormSection title="Quotation Details" description="Select company and customer, or enter an existing quote # to create a new revision.">
            <div>
              <label htmlFor="quote-company" className={labelCls}>Company <span className="text-red-600">*</span></label>
              <select id="quote-company" value={companyId || companies[0]?.id || ''} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="quote-customer" className={labelCls}>Customer <span className="text-red-600">*</span></label>
              <select id="quote-customer" value={customerId || customers[0]?.id || ''} onChange={(e) => setCustomerId(e.target.value)} className={inputCls}>
                {customers.length === 0 ? <option value="">No customers found — add one in Customers tab</option> : customers.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="quote-docno" className={labelCls}>Existing Quotation # (Optional for Revision)</label>
              <input
                id="quote-docno"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="Leave blank for auto-number"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="quote-amount" className={labelCls}>Quoted Total Amount (INR) <span className="text-red-600">*</span></label>
              <input
                id="quote-amount"
                type="number"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className={`${inputCls} text-right tabular-nums`}
              />
            </div>
          </FormSection>

          <FormActionBar>
            <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={() => createQuote.mutate()} disabled={companies.length === 0 || customers.length === 0 || createQuote.isPending}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>{createQuote.isPending ? 'Saving...' : 'Save Quotation'}</span>
            </Button>
          </FormActionBar>
        </div>
      )}

      <Card title="Sales Quotations &amp; Revision History">
        <DataTable
          rows={quotes}
          loading={quotesQuery.isLoading}
          onRefresh={() => void quotesQuery.refetch()}
          exportFilename="sales-quotations.csv"
          searchPlaceholder="Search quotation #..."
          searchFilter={(r, q) => r.documentNumber.toLowerCase().includes(q)}
          emptyMessage="No sales quotations yet. Click 'New Quotation' above to create one."
          columns={[
            { key: 'docNo', header: 'Quotation #', sortable: true, sortValue: (r) => r.documentNumber, exportValue: (r) => r.documentNumber, render: (r) => <span className="font-medium text-slate-900">{r.documentNumber}</span> },
            { key: 'rev', header: 'Revision', exportValue: (r) => `v${r.revisionNo}`, render: (r) => <span className="tabular-nums">v{r.revisionNo}</span> },
            { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <StatusBadge status={r.status as StatusKind} /> },
            { key: 'amount', header: 'Amount', align: 'right', sortable: true, sortValue: (r) => Number(r.totalAmount), exportValue: (r) => `${r.currencyCode} ${r.totalAmount}`, render: (r) => <span className="font-medium tabular-nums">{r.currencyCode} {r.totalAmount}</span> },
          ]}
        />
      </Card>
    </div>
  );
}

export function SalesOrdersTab({ token, companies, customers, items, warehouses, onGoToInvoices }: SalesLookupProps) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [lines, setLines] = useState<Array<{ itemId: string; quantity: string; unitPrice: string; discountPct: string }>>([
    { itemId: items[0]?.id ?? '', quantity: '5', unitPrice: '200.00', discountPct: '0' },
  ]);
  const [error, setError] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ['sales-orders'],
    queryFn: () => apiFetch<SalesOrderDTO[]>('/api/v1/sales/orders', { token }),
    enabled: Boolean(token),
  });

  const createOrder = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/sales/orders', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companyId || companies[0]?.id,
          warehouseId: warehouseId || warehouses[0]?.id,
          customerId: customerId || customers[0]?.id,
          orderDate: new Date(orderDate).toISOString(),
          currencyCode,
          lines: lines.map((l) => ({
            itemId: l.itemId || items[0]?.id,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            discountPct: l.discountPct || '0',
          })),
        }),
      }),
    onSuccess: () => {
      setShowForm(false);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create Sales Order.'),
  });

  const generateInvoice = useMutation({
    mutationFn: (so: SalesOrderDTO) =>
      apiFetch('/api/v1/sales/invoices', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: so.companyId,
          salesOrderId: so.id,
          invoiceDate: new Date().toISOString(),
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      onGoToInvoices?.();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to generate invoice.'),
  });

  const orders = ordersQuery.data?.data ?? [];

  const estimatedSubtotal = lines.reduce((acc, l) => {
    const gross = Number(l.quantity || 0) * Number(l.unitPrice || 0);
    const disc = gross * (Number(l.discountPct || 0) / 100);
    return acc + (gross - disc);
  }, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Sales Orders</h2>
          <p className="text-xs text-slate-500">Step 5: Confirm customer orders (with credit-limit check) and generate Tax Invoices.</p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)} variant={showForm ? 'secondary' : 'primary'}>
          {showForm ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          <span>{showForm ? 'Close Form' : 'New Sales Order'}</span>
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {showForm && (
        <div className="space-y-4">
          <FormSection title="Section A — Order &amp; Customer Details" description="Select the selling company, dispatch warehouse, and customer.">
            <div>
              <label htmlFor="so-company" className={labelCls}>Company <span className="text-red-600">*</span></label>
              <select id="so-company" value={companyId || companies[0]?.id || ''} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="so-warehouse" className={labelCls}>Fulfillment Warehouse <span className="text-red-600">*</span></label>
              <select id="so-warehouse" value={warehouseId || warehouses[0]?.id || ''} onChange={(e) => setWarehouseId(e.target.value)} className={inputCls}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="so-customer" className={labelCls}>Customer <span className="text-red-600">*</span></label>
              <select id="so-customer" value={customerId || customers[0]?.id || ''} onChange={(e) => setCustomerId(e.target.value)} className={inputCls}>
                {customers.length === 0 ? <option value="">No customers found — add one in Customers tab</option> : customers.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="so-date" className={labelCls}>Order Date</label>
                <input id="so-date" type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="so-currency" className={labelCls}>Currency</label>
                <input id="so-currency" value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())} maxLength={3} className={`${inputCls} uppercase`} />
              </div>
            </div>
          </FormSection>

          <section className="space-y-3 rounded-[8px] border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Section B — Line Items</h3>
                <p className="text-xs text-slate-500">Add products, quantities, unit prices, and optional line discounts.</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setLines((prev) => [...prev, { itemId: items[0]?.id ?? '', quantity: '1', unitPrice: '100.00', discountPct: '0' }])
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Line Item</span>
              </Button>
            </div>

            <div className="hidden grid-cols-12 gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
              <div className="col-span-5">Item / SKU</div>
              <div className="col-span-2 text-right">Quantity</div>
              <div className="col-span-2 text-right">Unit Price</div>
              <div className="col-span-1 text-right">Disc %</div>
              <div className="col-span-2 text-right">Line Total</div>
            </div>

            <div className="space-y-2">
              {lines.map((line, idx) => {
                const gross = Number(line.quantity || 0) * Number(line.unitPrice || 0);
                const lineNet = gross - gross * (Number(line.discountPct || 0) / 100);
                return (
                  <div key={idx} className="grid grid-cols-1 items-center gap-2 rounded-[6px] border border-slate-100 bg-slate-50/60 p-2 sm:grid-cols-12 sm:border-0 sm:bg-transparent sm:p-0">
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 sm:hidden">Item / SKU</label>
                      <select
                        aria-label={`Line ${idx + 1} item`}
                        value={line.itemId || items[0]?.id || ''}
                        onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, itemId: e.target.value } : l)))}
                        className="w-full rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 sm:hidden">Quantity</label>
                      <input
                        aria-label={`Line ${idx + 1} quantity`}
                        type="number"
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)))}
                        className="w-full rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-right text-sm tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 sm:hidden">Unit Price</label>
                      <input
                        aria-label={`Line ${idx + 1} unit price`}
                        type="number"
                        step="0.01"
                        value={line.unitPrice}
                        onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l)))}
                        className="w-full rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-right text-sm tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 sm:hidden">Discount %</label>
                      <input
                        aria-label={`Line ${idx + 1} discount percent`}
                        type="number"
                        step="0.01"
                        value={line.discountPct}
                        onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, discountPct: e.target.value } : l)))}
                        className="w-full rounded-[6px] border border-slate-300 bg-white px-2 py-1.5 text-right text-sm tabular-nums"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1.5 sm:col-span-2">
                      <span className="text-sm font-semibold tabular-nums text-slate-900">
                        {currencyCode} {lineNet.toFixed(2)}
                      </span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove line ${idx + 1}`}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3 text-sm">
              <div className="text-right">
                <span className="text-slate-600">Estimated Subtotal (before TaxEngine): </span>
                <strong className="text-base tabular-nums text-slate-900">
                  {currencyCode} {estimatedSubtotal.toFixed(2)}
                </strong>
              </div>
            </div>
          </section>

          <FormActionBar>
            <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button
              onClick={() => createOrder.mutate()}
              disabled={companies.length === 0 || warehouses.length === 0 || customers.length === 0 || items.length === 0 || createOrder.isPending}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{createOrder.isPending ? 'Creating...' : 'Create Sales Order'}</span>
            </Button>
          </FormActionBar>
        </div>
      )}

      <Card title="Sales Orders">
        <DataTable
          rows={orders}
          loading={ordersQuery.isLoading}
          onRefresh={() => void ordersQuery.refetch()}
          exportFilename="sales-orders.csv"
          searchPlaceholder="Search order # or status..."
          searchFilter={(r, q) =>
            r.documentNumber.toLowerCase().includes(q) || r.status.toLowerCase().includes(q)
          }
          emptyMessage="No Sales Orders created yet. Click 'New Sales Order' above to create one."
          columns={[
            { key: 'orderNo', header: 'Order #', sortable: true, sortValue: (r) => r.documentNumber, exportValue: (r) => r.documentNumber, render: (r) => <span className="font-medium text-slate-900">{r.documentNumber}</span> },
            { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <StatusBadge status={r.status as StatusKind} /> },
            { key: 'subtotal', header: 'Subtotal', align: 'right', exportValue: (r) => r.subtotalAmount, render: (r) => <span className="tabular-nums">{r.subtotalAmount}</span> },
            { key: 'tax', header: 'Tax', align: 'right', exportValue: (r) => r.taxAmount, render: (r) => <span className="tabular-nums">{r.taxAmount}</span> },
            { key: 'total', header: 'Total', align: 'right', sortable: true, sortValue: (r) => Number(r.totalAmount), exportValue: (r) => `${r.currencyCode} ${r.totalAmount}`, render: (r) => <span className="font-semibold tabular-nums">{r.currencyCode} {r.totalAmount}</span> },
            {
              key: 'action',
              header: 'Next Step',
              align: 'right',
              render: (so) => (
                <Button size="sm" variant="secondary" onClick={() => generateInvoice.mutate(so)} disabled={generateInvoice.isPending}>
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Generate Invoice</span>
                </Button>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function SalesReturnsAndNotesTab({
  token,
  companies,
  customers,
  warehouses,
}: Pick<SalesLookupProps, 'token' | 'companies' | 'customers' | 'warehouses'>) {
  const queryClient = useQueryClient();
  const [invId, setInvId] = useState('');
  const [custId, setCustId] = useState(customers[0]?.id ?? '');
  const [whId, setWhId] = useState(warehouses[0]?.id ?? '');
  const [retAmount, setRetAmount] = useState('500.00');
  const [retReason, setRetReason] = useState('Damaged in transit');
  const [dnAmount, setDnAmount] = useState('250.00');
  const [dnReason, setDnReason] = useState('Freight recovery debit');
  const [error, setError] = useState<string | null>(null);

  const invoicesQuery = useQuery({
    queryKey: ['sales-invoices'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string }>>('/api/v1/sales/invoices', { token }),
    enabled: Boolean(token),
  });
  const returnsQuery = useQuery({
    queryKey: ['sales-returns'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string; totalAmount: string; reason: string }>>('/api/v1/sales/returns', { token }),
    enabled: Boolean(token),
  });
  const dnQuery = useQuery({
    queryKey: ['sales-debit-notes'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string; amount: string; reason: string }>>('/api/v1/sales/debit-notes', { token }),
    enabled: Boolean(token),
  });

  const invoices = invoicesQuery.data?.data ?? [];

  const createReturn = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/sales/returns', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          salesInvoiceId: invId || invoices[0]?.id,
          customerId: custId || customers[0]?.id,
          warehouseId: whId || warehouses[0]?.id,
          totalAmount: retAmount,
          reason: retReason,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sales-returns'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to post sales return.'),
  });

  const createDebitNote = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/sales/debit-notes', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          partyId: custId || customers[0]?.id,
          amount: dnAmount,
          reason: dnReason,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sales-debit-notes'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to post customer debit note.'),
  });

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Record Sales Return">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select value={invId || invoices[0]?.id || ''} onChange={(e) => setInvId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {invoices.length === 0 ? <option value="">No Invoices</option> : invoices.map((i) => <option key={i.id} value={i.id}>{i.documentNumber}</option>)}
            </select>
            <select value={whId || warehouses[0]?.id || ''} onChange={(e) => setWhId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <input type="number" step="0.01" value={retAmount} onChange={(e) => setRetAmount(e.target.value)} placeholder="Return Amount" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
            <input value={retReason} onChange={(e) => setRetReason(e.target.value)} placeholder="Reason" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          </div>
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={() => createReturn.mutate()} disabled={invoices.length === 0 || warehouses.length === 0 || customers.length === 0}>
              Post Sales Return
            </Button>
          </div>
        </Card>

        <Card title="Issue Customer Debit Note">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select value={custId || customers[0]?.id || ''} onChange={(e) => setCustId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="number" step="0.01" value={dnAmount} onChange={(e) => setDnAmount(e.target.value)} placeholder="Amount" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
            <input value={dnReason} onChange={(e) => setDnReason(e.target.value)} placeholder="Reason" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          </div>
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={() => createDebitNote.mutate()} disabled={customers.length === 0}>
              Post Debit Note
            </Button>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Sales Returns">
          <ul className="divide-y divide-slate-100 text-xs">
            {(returnsQuery.data?.data ?? []).map((r) => (
              <li key={r.id} className="flex justify-between py-2">
                <span className="font-medium">{r.documentNumber} — {r.reason}</span>
                <span className="font-semibold tabular-nums">{r.totalAmount}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Customer Debit Notes">
          <ul className="divide-y divide-slate-100 text-xs">
            {(dnQuery.data?.data ?? []).map((d) => (
              <li key={d.id} className="flex justify-between py-2">
                <span className="font-medium">{d.documentNumber} — {d.reason}</span>
                <span className="font-semibold tabular-nums">{d.amount}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
