import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { Plus, Scale, PackageCheck, Receipt, Banknote } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface LookupProps {
  token: string;
  companies: Array<{ id: string; code: string; name: string }>;
  parties: Array<{ id: string; code: string; name: string; partyType: string }>;
  items: Array<{ id: string; sku: string; name: string; uomCode: string }>;
  orders: Array<{ id: string; draftNumber: string; documentNumber: string | null; status: string; totalAmount: string }>;
}

interface RequisitionDTO {
  id: string;
  documentNumber: string;
  status: string;
  itemId: string;
  quantity: string;
  neededBy: string;
}

interface RfqDTO {
  id: string;
  documentNumber: string;
  status: string;
  itemId: string;
  quantity: string;
  quotations: Array<{
    id: string;
    vendorId: string;
    revisionNo: number;
    quotedPrice: string;
    currencyCode: string;
    negotiationNote: string | null;
  }>;
}

interface GrnDTO {
  id: string;
  documentNumber: string;
  purchaseOrderId: string;
  warehouseId: string;
  receiptDate: string;
  lines: Array<{ id: string; itemId: string; batchNo: string; receivedQty: string; unitCost: string }>;
}

interface VendorInvoiceDTO {
  id: string;
  companyId: string;
  vendorId: string;
  documentNumber: string;
  status: string;
  currencyCode: string;
  billedAmount: string;
  invoiceDate: string;
}

export function RequisitionsTab({ token, companies, items }: Pick<LookupProps, 'token' | 'companies' | 'items'>) {
  const queryClient = useQueryClient();
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [itemId, setItemId] = useState(items[0]?.id ?? '');
  const [quantity, setQuantity] = useState('10');
  const [neededBy, setNeededBy] = useState(new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);

  const reqQuery = useQuery({
    queryKey: ['procurement-requisitions'],
    queryFn: () => apiFetch<RequisitionDTO[]>('/api/v1/procurement/requisitions', { token }),
    enabled: Boolean(token),
  });

  const createReq = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/procurement/requisitions', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companyId || companies[0]?.id,
          itemId: itemId || items[0]?.id,
          quantity,
          neededBy: new Date(neededBy).toISOString(),
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['procurement-requisitions'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create requisition.'),
  });

  const rows = reqQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="New Purchase Requisition (5-Section Form)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Section A — Company</label>
            <select value={companyId || companies[0]?.id || ''} onChange={(e) => setCompanyId(e.target.value)} className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Section B — Needed By</label>
            <input type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Section C — Item</label>
            <select value={itemId || items[0]?.id || ''} onChange={(e) => setItemId(e.target.value)} className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Quantity</label>
            <div className="mt-1 flex gap-2">
              <input type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
              <Button onClick={() => createReq.mutate()} disabled={createReq.isPending || companies.length === 0 || items.length === 0}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Submit PR</span>
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card title="Purchase Requisitions">
        {rows.length === 0 ? (
          <p className="text-sm text-slate-600">No purchase requisitions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">PR #</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Quantity</th>
                <th className="px-3 py-2">Needed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-medium text-slate-900">{r.documentNumber}</td>
                  <td className="px-3 py-2"><StatusBadge status={r.status as StatusKind} /></td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.quantity}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{r.neededBy.slice(0, 10)}</td>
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

export function RfqComparisonTab({ token, companies, parties, items }: Pick<LookupProps, 'token' | 'companies' | 'parties' | 'items'>) {
  const queryClient = useQueryClient();
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [itemId, setItemId] = useState(items[0]?.id ?? '');
  const [quantity, setQuantity] = useState('25');
  const [selectedRfqId, setSelectedRfqId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [quotedPrice, setQuotedPrice] = useState('95.00');
  const [negotiationNote, setNegotiationNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const vendors = parties.filter((p) => p.partyType === 'VENDOR' || p.partyType === 'BOTH');
  const rfqQuery = useQuery({
    queryKey: ['procurement-rfqs'],
    queryFn: () => apiFetch<RfqDTO[]>('/api/v1/procurement/rfqs', { token }),
    enabled: Boolean(token),
  });

  const createRfq = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/procurement/rfqs', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companyId || companies[0]?.id,
          itemId: itemId || items[0]?.id,
          quantity,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['procurement-rfqs'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create RFQ.'),
  });

  const addQuote = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/procurement/rfqs/${selectedRfqId || rfqs[0]?.id}/quotations`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          vendorId: vendorId || vendors[0]?.id,
          quotedPrice,
          currencyCode: 'INR',
          negotiationNote: negotiationNote || undefined,
        }),
      }),
    onSuccess: () => {
      setError(null);
      setNegotiationNote('');
      void queryClient.invalidateQueries({ queryKey: ['procurement-rfqs'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to record quotation.'),
  });

  const rfqs = rfqQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Create Request for Quotation (RFQ)">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select value={companyId || companies[0]?.id || ''} onChange={(e) => setCompanyId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={itemId || items[0]?.id || ''} onChange={(e) => setItemId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
            </select>
            <div className="flex gap-2">
              <input type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
              <Button onClick={() => createRfq.mutate()} disabled={createRfq.isPending || companies.length === 0 || items.length === 0}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create RFQ</span>
              </Button>
            </div>
          </div>
        </Card>

        <Card title="Record Vendor Quotation / Counteroffer Revision">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select value={selectedRfqId || rfqs[0]?.id || ''} onChange={(e) => setSelectedRfqId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {rfqs.map((r) => <option key={r.id} value={r.id}>{r.documentNumber}</option>)}
            </select>
            <select value={vendorId || vendors[0]?.id || ''} onChange={(e) => setVendorId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <input type="number" step="0.01" value={quotedPrice} onChange={(e) => setQuotedPrice(e.target.value)} placeholder="Quoted Price" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
            <input value={negotiationNote} onChange={(e) => setNegotiationNote(e.target.value)} placeholder="Negotiation note" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          </div>
          <div className="mt-3 flex justify-end">
            <Button onClick={() => addQuote.mutate()} disabled={rfqs.length === 0 || vendors.length === 0}>
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>Add Quotation Revision</span>
            </Button>
          </div>
        </Card>
      </div>

      <Card title="RFQ & Vendor Quotation Comparison">
        {rfqs.length === 0 ? (
          <p className="text-sm text-slate-600">No RFQs created yet.</p>
        ) : (
          <div className="space-y-3">
            {rfqs.map((r) => (
              <div key={r.id} className="rounded-[6px] border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{r.documentNumber}</span>
                  <span className="text-xs text-slate-600">Qty: <strong className="tabular-nums">{r.quantity}</strong> • Quotes: {r.quotations.length}</span>
                </div>
                {r.quotations.length > 0 && (
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {r.quotations.map((q) => (
                      <div key={q.id} className="rounded bg-slate-50 px-2.5 py-1.5 text-xs">
                        <div className="font-medium text-slate-800">Rev #{q.revisionNo} — {q.currencyCode} {q.quotedPrice}</div>
                        {q.negotiationNote && <div className="text-slate-500">{q.negotiationNote}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function GrnTab({ token, companies, orders }: Pick<LookupProps, 'token' | 'companies' | 'orders'>) {
  const queryClient = useQueryClient();
  const eligiblePos = orders.filter((o) => o.status === 'APPROVED' || o.status === 'POSTED');
  const [poId, setPoId] = useState(eligiblePos[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState('');
  const [batchNo, setBatchNo] = useState('BATCH-001');
  const [receivedQty, setReceivedQty] = useState('1');
  const [error, setError] = useState<string | null>(null);

  const grnQuery = useQuery({
    queryKey: ['procurement-grns'],
    queryFn: () => apiFetch<GrnDTO[]>('/api/v1/procurement/goods-receipts', { token }),
    enabled: Boolean(token),
  });
  const whQuery = useQuery({
    queryKey: ['inventory-warehouses'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/inventory/warehouses', { token }),
    enabled: Boolean(token),
  });
  const activePoId = poId || eligiblePos[0]?.id || '';
  const poDetailQuery = useQuery({
    queryKey: ['po-detail-for-grn', activePoId],
    queryFn: () =>
      apiFetch<{ id: string; lines: Array<{ id: string; itemId: string; quantity: string }> }>(
        `/api/v1/purchase-orders/${activePoId}`,
        { token },
      ),
    enabled: Boolean(token && activePoId),
  });

  const warehouses = whQuery.data?.data ?? [];
  const poLines = poDetailQuery.data?.data?.lines ?? [];

  const createGrn = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/procurement/goods-receipts', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          warehouseId: warehouseId || warehouses[0]?.id,
          purchaseOrderId: activePoId,
          receiptDate: new Date().toISOString(),
          lines: poLines.slice(0, 1).map((l) => ({
            purchaseOrderLineId: l.id,
            itemId: l.itemId,
            batchNo,
            receivedQty,
          })),
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['procurement-grns'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to post GRN.'),
  });

  const grns = grnQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="Record Goods Receipt Note (GRN)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <select value={activePoId} onChange={(e) => setPoId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {eligiblePos.length === 0 ? <option value="">No Approved/Posted POs</option> : eligiblePos.map((o) => <option key={o.id} value={o.id}>{o.documentNumber ?? o.draftNumber}</option>)}
          </select>
          <select value={warehouseId || warehouses[0]?.id || ''} onChange={(e) => setWarehouseId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <input value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="Batch #" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input type="number" step="0.01" value={receivedQty} onChange={(e) => setReceivedQty(e.target.value)} placeholder="Received Qty" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
          <Button onClick={() => createGrn.mutate()} disabled={!activePoId || poLines.length === 0 || warehouses.length === 0}>
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            <span>Post GRN</span>
          </Button>
        </div>
      </Card>

      <Card title="Goods Receipt Notes">
        {grns.length === 0 ? (
          <p className="text-sm text-slate-600">No Goods Receipts posted yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">GRN #</th>
                <th className="px-3 py-2">Receipt Date</th>
                <th className="px-3 py-2 text-right">Lines</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {grns.map((g) => (
                <tr key={g.id}>
                  <td className="px-3 py-2 font-medium text-slate-900">{g.documentNumber}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{g.receiptDate.slice(0, 10)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{g.lines.length}</td>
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

export function VendorInvoicesTab({ token, companies, parties, orders }: Pick<LookupProps, 'token' | 'companies' | 'parties' | 'orders'>) {
  const queryClient = useQueryClient();
  const vendors = parties.filter((p) => p.partyType === 'VENDOR' || p.partyType === 'BOTH');
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? '');
  const [poId, setPoId] = useState(orders[0]?.id ?? '');
  const [grnId, setGrnId] = useState('');
  const [billedAmount, setBilledAmount] = useState('1000.0000');
  const [error, setError] = useState<string | null>(null);

  const invQuery = useQuery({
    queryKey: ['procurement-vendor-invoices'],
    queryFn: () => apiFetch<VendorInvoiceDTO[]>('/api/v1/procurement/vendor-invoices', { token }),
    enabled: Boolean(token),
  });
  const grnQuery = useQuery({
    queryKey: ['procurement-grns'],
    queryFn: () => apiFetch<GrnDTO[]>('/api/v1/procurement/goods-receipts', { token }),
    enabled: Boolean(token),
  });

  const grns = grnQuery.data?.data ?? [];
  const invoices = invQuery.data?.data ?? [];

  const createInv = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/procurement/vendor-invoices', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          vendorId: vendorId || vendors[0]?.id,
          purchaseOrderId: poId || orders[0]?.id,
          goodsReceiptId: grnId || grns[0]?.id,
          invoiceDate: new Date().toISOString(),
          currencyCode: 'INR',
          billedAmount,
          tolerancePercent: '2.00',
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['procurement-vendor-invoices'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : '3-Way Match failed.'),
  });

  const payInv = useMutation({
    mutationFn: (inv: VendorInvoiceDTO) =>
      apiFetch('/api/v1/procurement/vendor-payments', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: inv.companyId,
          vendorInvoiceId: inv.id,
          amount: inv.billedAmount,
          paymentDate: new Date().toISOString(),
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['procurement-vendor-invoices'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Payment failed.'),
  });

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="3-Way Match Vendor Invoice (PO + GRN + Invoice)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <select value={vendorId || vendors[0]?.id || ''} onChange={(e) => setVendorId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <select value={poId || orders[0]?.id || ''} onChange={(e) => setPoId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {orders.map((o) => <option key={o.id} value={o.id}>{o.documentNumber ?? o.draftNumber}</option>)}
          </select>
          <select value={grnId || grns[0]?.id || ''} onChange={(e) => setGrnId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {grns.map((g) => <option key={g.id} value={g.id}>{g.documentNumber}</option>)}
          </select>
          <input type="number" step="0.01" value={billedAmount} onChange={(e) => setBilledAmount(e.target.value)} placeholder="Billed Amount" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
          <Button onClick={() => createInv.mutate()} disabled={vendors.length === 0 || orders.length === 0 || grns.length === 0}>
            <Receipt className="h-4 w-4" aria-hidden="true" />
            <span>Match &amp; Post</span>
          </Button>
        </div>
      </Card>

      <Card title="Vendor Invoices & Payments">
        {invoices.length === 0 ? (
          <p className="text-sm text-slate-600">No Vendor Invoices posted yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Invoice #</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Billed</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-3 py-2 font-medium text-slate-900">{inv.documentNumber}</td>
                  <td className="px-3 py-2"><StatusBadge status={inv.status as StatusKind} /></td>
                  <td className="px-3 py-2 text-right tabular-nums">{inv.currencyCode} {inv.billedAmount}</td>
                  <td className="px-3 py-2 text-right">
                    <Button size="sm" variant="secondary" onClick={() => payInv.mutate(inv)} disabled={inv.status === 'PAID'}>
                      <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{inv.status === 'PAID' ? 'Paid' : 'Pay Vendor'}</span>
                    </Button>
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

export function VendorsTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [partyType, setPartyType] = useState<'VENDOR' | 'BOTH'>('VENDOR');
  const [currency, setCurrency] = useState('INR');
  const [error, setError] = useState<string | null>(null);

  const partiesQuery = useQuery({
    queryKey: ['org-parties'],
    queryFn: () =>
      apiFetch<Array<{ id: string; code: string; name: string; partyType: string; currency: string }>>(
        '/api/v1/org/parties',
        { token },
      ),
    enabled: Boolean(token),
  });

  const createVendor = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/org/parties', {
        method: 'POST',
        token,
        body: JSON.stringify({ code, name, partyType, currency }),
      }),
    onSuccess: () => {
      setCode('');
      setName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['org-parties'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create vendor.'),
  });

  const vendors = (partiesQuery.data?.data ?? []).filter((p) => p.partyType === 'VENDOR' || p.partyType === 'BOTH');

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="Add Vendor / Supplier">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (e.g. VEND-002)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Vendor / Supplier Name *" className="sm:col-span-2 rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <select value={partyType} onChange={(e) => setPartyType(e.target.value as 'VENDOR' | 'BOTH')} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            <option value="VENDOR">Vendor / Supplier</option>
            <option value="BOTH">Both (Vendor &amp; Customer)</option>
          </select>
          <div className="flex gap-2">
            <input value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={3} placeholder="INR" className="w-16 rounded-[6px] border border-slate-200 px-2 py-2 text-center text-sm uppercase" />
            <Button onClick={() => createVendor.mutate()} disabled={code.trim().length < 2 || name.trim().length < 2 || createVendor.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </Button>
          </div>
        </div>
      </Card>

      <Card title="Vendors &amp; Suppliers Directory">
        {vendors.length === 0 ? (
          <p className="text-sm text-slate-600">No vendors added yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Currency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td className="px-3 py-2 font-mono text-xs font-medium">{v.code}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{v.name}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{v.partyType}</td>
                  <td className="px-3 py-2 text-xs">{v.currency}</td>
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

export function PurchaseReturnsAndNotesTab({
  token,
  companies,
  parties,
  orders,
}: Pick<LookupProps, 'token' | 'companies' | 'parties' | 'orders'>) {
  const queryClient = useQueryClient();
  const vendors = parties.filter((p) => p.partyType === 'VENDOR' || p.partyType === 'BOTH');
  const [poId, setPoId] = useState(orders[0]?.id ?? '');
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? '');
  const [whId, setWhId] = useState('');
  const [retAmount, setRetAmount] = useState('500.00');
  const [retReason, setRetReason] = useState('Damaged goods received');
  const [dnAmount, setDnAmount] = useState('250.00');
  const [dnReason, setDnReason] = useState('Price difference adjustment');
  const [error, setError] = useState<string | null>(null);

  const whQuery = useQuery({
    queryKey: ['inventory-warehouses'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/api/v1/inventory/warehouses', { token }),
    enabled: Boolean(token),
  });
  const returnsQuery = useQuery({
    queryKey: ['procurement-returns'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string; totalAmount: string; reason: string; status: string }>>('/api/v1/procurement/returns', { token }),
    enabled: Boolean(token),
  });
  const dnQuery = useQuery({
    queryKey: ['procurement-debit-notes'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string; amount: string; reason: string; status: string }>>('/api/v1/procurement/debit-notes', { token }),
    enabled: Boolean(token),
  });

  const warehouses = whQuery.data?.data ?? [];

  const createReturn = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/procurement/returns', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          purchaseOrderId: poId || orders[0]?.id,
          vendorId: vendorId || vendors[0]?.id,
          warehouseId: whId || warehouses[0]?.id,
          totalAmount: retAmount,
          reason: retReason,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['procurement-returns'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to post purchase return.'),
  });

  const createDebitNote = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/procurement/debit-notes', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          partyId: vendorId || vendors[0]?.id,
          amount: dnAmount,
          reason: dnReason,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['procurement-debit-notes'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to post vendor debit note.'),
  });

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Record Purchase Return">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select value={poId || orders[0]?.id || ''} onChange={(e) => setPoId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {orders.map((o) => <option key={o.id} value={o.id}>{o.documentNumber ?? o.draftNumber}</option>)}
            </select>
            <select value={whId || warehouses[0]?.id || ''} onChange={(e) => setWhId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <input type="number" step="0.01" value={retAmount} onChange={(e) => setRetAmount(e.target.value)} placeholder="Return Amount" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
            <input value={retReason} onChange={(e) => setRetReason(e.target.value)} placeholder="Reason" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          </div>
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={() => createReturn.mutate()} disabled={orders.length === 0 || warehouses.length === 0 || vendors.length === 0}>
              Post Purchase Return
            </Button>
          </div>
        </Card>

        <Card title="Issue Vendor Debit Note">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select value={vendorId || vendors[0]?.id || ''} onChange={(e) => setVendorId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <input type="number" step="0.01" value={dnAmount} onChange={(e) => setDnAmount(e.target.value)} placeholder="Amount" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
            <input value={dnReason} onChange={(e) => setDnReason(e.target.value)} placeholder="Reason" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          </div>
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={() => createDebitNote.mutate()} disabled={vendors.length === 0}>
              Post Debit Note
            </Button>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Purchase Returns">
          <ul className="divide-y divide-slate-100 text-xs">
            {(returnsQuery.data?.data ?? []).map((r) => (
              <li key={r.id} className="flex justify-between py-2">
                <span className="font-medium">{r.documentNumber} — {r.reason}</span>
                <span className="font-semibold tabular-nums">{r.totalAmount}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Vendor Debit Notes">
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
