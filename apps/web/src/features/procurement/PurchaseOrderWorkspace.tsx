import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button, Card, DataTable, PageHeader, PrintLayout, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { Plus, Send, Check, X, BookCheck, Trash2, History, Printer } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';
import { useUiStore } from '../../store/ui.store.js';
import { GrnTab, PurchaseReturnsAndNotesTab, RequisitionsTab, RfqComparisonTab, VendorInvoicesTab } from './ProcurementSubScreens.js';
import { PartyMasterWorkspace } from '../masters/PartyMasterWorkspace.js';

type ProcurementTab = 'po' | 'pr' | 'rfq' | 'grn' | 'invoice' | 'returns' | 'vendors';

interface PurchaseOrderDTO {
  id: string;
  draftNumber: string;
  documentNumber: string | null;
  status: StatusKind;
  totalAmount: string;
  currencyCode: string;
  orderDate: string;
  version: number;
  notes: string | null;
}

interface CompanyDTO {
  id: string;
  code: string;
  name: string;
  branches: Array<{ id: string; code: string; name: string }>;
}

interface PartyDTO {
  id: string;
  code: string;
  name: string;
  partyType: string;
}

interface ItemDTO {
  id: string;
  sku: string;
  name: string;
  uomCode: string;
}

interface TimelineDTO {
  events: Array<{ id: string; action: string; createdAt: string; reason: string | null }>;
  links: Array<{ id: string; targetType: string; targetId: string; linkType: string }>;
}

export function PurchaseOrderWorkspace({ token }: { token: string }) {
  const { t } = useTranslation();
  const density = useUiStore((s) => s.density);
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProcurementTab>('po');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [showCreate, setShowCreate] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Create form state
  const [companyId, setCompanyId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Array<{ itemId: string; quantity: string; unitPrice: string }>>([
    { itemId: '', quantity: '10', unitPrice: '100.00' },
  ]);

  const listQuery = useQuery({
    queryKey: ['purchase-orders', statusFilter],
    queryFn: () =>
      apiFetch<PurchaseOrderDTO[]>(
        `/api/v1/purchase-orders${statusFilter ? `?filter[status]=${statusFilter}` : ''}`,
        { token },
      ),
    enabled: Boolean(token),
  });

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<CompanyDTO[]>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });

  const partiesQuery = useQuery({
    queryKey: ['org-parties'],
    queryFn: () => apiFetch<PartyDTO[]>('/api/v1/org/parties', { token }),
    enabled: Boolean(token),
  });

  const itemsQuery = useQuery({
    queryKey: ['org-items'],
    queryFn: () => apiFetch<ItemDTO[]>('/api/v1/org/items', { token }),
    enabled: Boolean(token),
  });

  const orders = listQuery.data?.data ?? [];
  const selected = orders.find((o) => o.id === selectedId) ?? orders[0] ?? null;

  const timelineQuery = useQuery({
    queryKey: ['po-timeline', selected?.id],
    queryFn: () =>
      apiFetch<TimelineDTO>(`/api/v1/audit/timeline/PURCHASE_ORDER/${selected!.id}`, { token }),
    enabled: Boolean(token && selected?.id),
  });

  const companies = companiesQuery.data?.data ?? [];
  const effectiveCompanyId = companyId || companies[0]?.id || '';
  const selectedCompany = companies.find((c) => c.id === effectiveCompanyId);
  const branches = selectedCompany?.branches ?? [];
  const effectiveBranchId = branchId || branches[0]?.id || '';
  const vendors = (partiesQuery.data?.data ?? []).filter((p) => p.partyType !== 'CUSTOMER');
  const effectiveVendorId = vendorId || vendors[0]?.id || '';
  const items = itemsQuery.data?.data ?? [];

  const createPo = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/purchase-orders', {
        method: 'POST',
        token,
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          companyId: effectiveCompanyId,
          branchId: effectiveBranchId,
          vendorId: effectiveVendorId,
          orderDate: new Date().toISOString(),
          currencyCode: 'INR',
          notes: notes || undefined,
          lines: lines.map((l) => {
            const itemObj = items.find((it) => it.id === (l.itemId || items[0]?.id));
            return {
              itemId: itemObj?.id ?? l.itemId,
              description: itemObj?.name ?? 'Item',
              uomCode: itemObj?.uomCode ?? 'NOS',
              quantity: l.quantity,
              unitPrice: l.unitPrice,
            };
          }),
        }),
      }),
    onSuccess: () => {
      setShowCreate(false);
      setFormError(null);
      setNotes('');
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create Purchase Order.');
    },
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: string; body?: unknown }) =>
      apiFetch(`/api/v1/purchase-orders/${id}/${action}`, {
        method: 'POST',
        token,
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: () => {
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['po-timeline'] });
      void queryClient.invalidateQueries({ queryKey: ['approvals-inbox-count'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.problem.detail : 'Action failed.');
    },
  });

  const estimateTotal = lines.reduce(
    (sum, l) => sum + (Number.parseFloat(l.quantity) || 0) * (Number.parseFloat(l.unitPrice) || 0),
    0,
  );

  const rowPy = density === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={['Procurement', t('po.title')]}
        title={t('po.title')}
        description="Create, approve, and post Purchase Orders with full audit trail, 3-way match, and ledger balance."
        actions={
          activeTab === 'po' ? (
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="APPROVED">Approved</option>
                <option value="POSTED">Posted</option>
              </select>
              <Button variant="primary" onClick={() => setShowCreate((s) => !s)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{showCreate ? 'Close Form' : t('po.newAction')}</span>
              </Button>
            </div>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2" role="tablist" aria-label="Procurement sub-screens">
        {(
          [
            ['po', 'Purchase Orders'],
            ['pr', 'Requisitions (PR)'],
            ['rfq', 'RFQs & Comparison'],
            ['grn', 'Goods Receipts (GRN)'],
            ['invoice', 'Vendor Invoices'],
            ['returns', 'Returns & Debit Notes'],
            ['vendors', 'Vendors / Suppliers'],
          ] as Array<[ProcurementTab, string]>
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            role="tab"
            aria-selected={activeTab === tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={`rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === tabKey
                ? 'bg-[#1F4E9D] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'pr' && <RequisitionsTab token={token} companies={companies} items={items} />}
      {activeTab === 'rfq' && <RfqComparisonTab token={token} companies={companies} parties={vendors} items={items} />}
      {activeTab === 'grn' && <GrnTab token={token} companies={companies} orders={orders} />}
      {activeTab === 'invoice' && <VendorInvoicesTab token={token} companies={companies} parties={vendors} orders={orders} />}
      {activeTab === 'returns' && <PurchaseReturnsAndNotesTab token={token} companies={companies} parties={vendors} orders={orders} />}
      {activeTab === 'vendors' && <PartyMasterWorkspace token={token} mode="VENDOR" />}

      {activeTab === 'po' && (
        <>

      {formError && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {formError}
        </div>
      )}

      {showCreate && (
        <Card title="New Purchase Order">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Company</label>
                <select
                  value={effectiveCompanyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Branch</label>
                <select
                  value={effectiveBranchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Vendor</label>
                <select
                  value={effectiveVendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.name} ({v.code})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Line Items</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setLines([...lines, { itemId: items[0]?.id ?? '', quantity: '1', unitPrice: '0' }])}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Line</span>
                </Button>
              </div>
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <select
                    value={line.itemId || items[0]?.id || ''}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...line, itemId: e.target.value };
                      setLines(next);
                    }}
                    className="col-span-6 rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm"
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.0001"
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...line, quantity: e.target.value };
                      setLines(next);
                    }}
                    placeholder="Qty"
                    className="col-span-2 rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-right text-sm tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={line.unitPrice}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...line, unitPrice: e.target.value };
                      setLines(next);
                    }}
                    placeholder="Unit Price"
                    className="col-span-3 rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-right text-sm tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    className="col-span-1 flex justify-center text-slate-400 hover:text-red-600 disabled:opacity-30"
                    aria-label="Remove line"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional order notes..."
                className="w-full max-w-sm rounded-[6px] border border-slate-200 px-3 py-1.5 text-sm"
              />
              <div className="flex items-center gap-4">
                <span className="text-sm text-slate-600">
                  Estimate Total: <strong className="tabular-nums text-slate-900">INR {estimateTotal.toFixed(2)}</strong>
                </span>
                <Button
                  onClick={() => createPo.mutate()}
                  disabled={!effectiveCompanyId || !effectiveBranchId || !effectiveVendorId || items.length === 0 || createPo.isPending}
                >
                  <span>{createPo.isPending ? 'Saving...' : 'Create Draft PO'}</span>
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Purchase Orders" className="lg:col-span-2">
          <DataTable
            rows={orders}
            loading={listQuery.isLoading}
            selectable
            selectedId={selected?.id ?? null}
            onRowClick={(po) => setSelectedId(po.id)}
            onRefresh={() => void listQuery.refetch()}
            exportFilename="purchase-orders.csv"
            searchPlaceholder="Search PO number or status..."
            searchFilter={(po, q) =>
              (po.documentNumber ?? po.draftNumber).toLowerCase().includes(q) ||
              po.status.toLowerCase().includes(q)
            }
            emptyMessage="No Purchase Orders found. Click New Purchase Order above to create one."
            columns={[
              {
                key: 'number',
                header: 'Number',
                sortable: true,
                sortValue: (po) => po.documentNumber ?? po.draftNumber,
                exportValue: (po) => po.documentNumber ?? po.draftNumber,
                render: (po) => <span className="font-medium text-slate-900">{po.documentNumber ?? po.draftNumber}</span>,
              },
              {
                key: 'status',
                header: 'Status',
                sortable: true,
                sortValue: (po) => po.status,
                exportValue: (po) => po.status,
                render: (po) => <StatusBadge status={po.status} />,
              },
              {
                key: 'total',
                header: 'Total',
                align: 'right',
                sortable: true,
                sortValue: (po) => Number(po.totalAmount),
                exportValue: (po) => `${po.currencyCode} ${po.totalAmount}`,
                render: (po) => (
                  <span className="font-medium text-slate-900">
                    {po.currencyCode} {po.totalAmount}
                  </span>
                ),
              },
            ]}
          />
        </Card>

        <Card title="Document Actions & Timeline">
          {selected ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  {selected.documentNumber ?? selected.draftNumber}
                </span>
                <StatusBadge status={selected.status} />
              </div>
              <div className="text-xs text-slate-600">
                Version: <code>v{selected.version}</code> • Total:{' '}
                <strong className="tabular-nums">
                  {selected.currencyCode} {selected.totalAmount}
                </strong>
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.status === 'DRAFT' && (
                  <Button size="sm" onClick={() => actionMutation.mutate({ id: selected.id, action: 'submit' })}>
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('po.submitAction')}</span>
                  </Button>
                )}
                {selected.status === 'SUBMITTED' && (
                  <>
                    <Button size="sm" onClick={() => actionMutation.mutate({ id: selected.id, action: 'approve' })}>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('po.approveAction')}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        actionMutation.mutate({
                          id: selected.id,
                          action: 'reject',
                          body: { reason: 'Returned for revision' },
                        })
                      }
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('po.rejectAction')}</span>
                    </Button>
                  </>
                )}
                {selected.status === 'APPROVED' && (
                  <Button size="sm" onClick={() => actionMutation.mutate({ id: selected.id, action: 'post' })}>
                    <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('po.postAction')}</span>
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setShowPrint((p) => !p)}>
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showPrint ? 'Hide Print' : 'Print / PDF'}</span>
                </Button>
              </div>

              {showPrint && (
                <PrintLayout
                  companyName={selectedCompany?.name ?? 'Enterprise ERP'}
                  documentTitle="PURCHASE ORDER"
                  documentNumber={selected.documentNumber ?? selected.draftNumber}
                  documentDate={new Date(selected.orderDate).toLocaleDateString()}
                >
                  <p className="text-xs text-slate-700">
                    Status: <strong>{selected.status}</strong> • Total: <strong>{selected.currencyCode} {selected.totalAmount}</strong>
                  </p>
                </PrintLayout>
              )}

              <div className="border-t border-slate-200 pt-3">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Audit Timeline</span>
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                  {(timelineQuery.data?.data?.events ?? []).map((ev) => (
                    <li key={ev.id} className="flex justify-between">
                      <span className="font-medium text-slate-800">{ev.action}</span>
                      <span>{new Date(ev.createdAt).toLocaleTimeString()}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Select a Purchase Order to view actions and audit history.</p>
          )}
        </Card>
      </div>
        </>
      )}
    </div>
  );
}
