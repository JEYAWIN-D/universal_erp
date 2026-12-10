import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, DataTable, FormActionBar, FormSection, PageHeader } from '@custom-erp/ui';
import { Plus, Edit2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

type OrgTab = 'items' | 'departments' | 'designations' | 'costCentres';

interface ItemMasterDTO {
  id: string;
  sku: string;
  name: string;
  uomCode: string;
  isStockItem: boolean;
  category?: string;
  barcode?: string | null;
  brand?: string | null;
  model?: string | null;
  hsnSacCode?: string | null;
  taxRate?: string;
  purchasePrice?: string;
  sellingPrice?: string;
  minStock?: string;
  maxStock?: string;
  reorderLevel?: string;
  trackBatch?: boolean;
  trackSerial?: boolean;
  trackExpiry?: boolean;
  isActive?: boolean;
}

const ITEM_CATEGORIES = [
  'RAW_MATERIAL',
  'SEMI_FINISHED',
  'FINISHED_GOOD',
  'CONSUMABLE',
  'SPARE_PART',
  'TOOL',
  'PACKAGING',
  'TRADING',
  'SERVICE',
  'NON_STOCK',
  'FIXED_ASSET',
];

const inputCls =
  'mt-1 w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1F4E9D] focus:outline-none';
const labelCls = 'block text-xs font-semibold text-slate-700';

export function OrgMastersWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<OrgTab>('items');
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Item fields
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [uomCode, setUomCode] = useState('NOS');
  const [category, setCategory] = useState('TRADING');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [hsnSacCode, setHsnSacCode] = useState('');
  const [taxRate, setTaxRate] = useState('18.00');
  const [purchasePrice, setPurchasePrice] = useState('0.00');
  const [sellingPrice, setSellingPrice] = useState('0.00');
  const [minStock, setMinStock] = useState('0');
  const [maxStock, setMaxStock] = useState('0');
  const [reorderLevel, setReorderLevel] = useState('0');
  const [trackBatch, setTrackBatch] = useState(false);
  const [trackSerial, setTrackSerial] = useState(false);
  const [trackExpiry, setTrackExpiry] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });
  const companyId = companiesQuery.data?.data?.[0]?.id ?? '';

  const itemsQuery = useQuery({
    queryKey: ['org-items'],
    queryFn: () => apiFetch<ItemMasterDTO[]>('/api/v1/org/items', { token }),
    enabled: Boolean(token && tab === 'items'),
  });
  const deptsQuery = useQuery({
    queryKey: ['org-departments'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/org/departments', { token }),
    enabled: Boolean(token && tab === 'departments'),
  });
  const desigQuery = useQuery({
    queryKey: ['org-designations'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/org/designations', { token }),
    enabled: Boolean(token && tab === 'designations'),
  });
  const ccQuery = useQuery({
    queryKey: ['org-cost-centres'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/org/cost-centres', { token }),
    enabled: Boolean(token && tab === 'costCentres'),
  });

  function resetItemForm() {
    setEditingItemId(null);
    setCode('');
    setName('');
    setUomCode('NOS');
    setCategory('TRADING');
    setBarcode('');
    setBrand('');
    setHsnSacCode('');
    setTaxRate('18.00');
    setPurchasePrice('0.00');
    setSellingPrice('0.00');
    setMinStock('0');
    setMaxStock('0');
    setReorderLevel('0');
    setTrackBatch(false);
    setTrackSerial(false);
    setTrackExpiry(false);
  }

  const createMaster = useMutation({
    mutationFn: () => {
      if (tab === 'items') {
        const payload = {
          sku: code,
          name,
          uomCode,
          isStockItem: category !== 'SERVICE' && category !== 'NON_STOCK',
          category,
          barcode,
          brand,
          hsnSacCode,
          taxRate,
          purchasePrice,
          sellingPrice,
          minStock,
          maxStock,
          reorderLevel,
          trackBatch,
          trackSerial,
          trackExpiry,
        };
        if (editingItemId) {
          return apiFetch(`/api/v1/org/items/${editingItemId}`, {
            method: 'PATCH',
            token,
            body: JSON.stringify(payload),
          });
        }
        return apiFetch('/api/v1/org/items', {
          method: 'POST',
          token,
          body: JSON.stringify(payload),
        });
      }
      if (tab === 'departments') {
        return apiFetch('/api/v1/org/departments', {
          method: 'POST',
          token,
          body: JSON.stringify({ companyId, code, name }),
        });
      }
      if (tab === 'designations') {
        return apiFetch('/api/v1/org/designations', {
          method: 'POST',
          token,
          body: JSON.stringify({ code, name }),
        });
      }
      return apiFetch('/api/v1/org/cost-centres', {
        method: 'POST',
        token,
        body: JSON.stringify({ companyId, code, name }),
      });
    },
    onSuccess: () => {
      resetItemForm();
      setShowItemForm(false);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['org-items'] });
      void queryClient.invalidateQueries({ queryKey: ['org-departments'] });
      void queryClient.invalidateQueries({ queryKey: ['org-designations'] });
      void queryClient.invalidateQueries({ queryKey: ['org-cost-centres'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to save master record.'),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={['Governance & Admin', 'Organization & Product Masters']}
        title="Product, Material &amp; Organization Masters"
        description="Manage Products/SKUs (barcodes, HSN/SAC, pricing, reorder levels, batch/serial/expiry), Departments, Designations, and Cost Centres."
        actions={
          tab === 'items' ? (
            <Button
              onClick={() => {
                resetItemForm();
                setShowItemForm((s) => !s);
              }}
              variant={showItemForm ? 'secondary' : 'primary'}
            >
              {showItemForm ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
              <span>{showItemForm ? 'Close Form' : 'New Product / SKU'}</span>
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2" role="tablist">
        {(
          [
            ['items', 'Product & Material Master'],
            ['departments', 'Departments'],
            ['designations', 'Designations'],
            ['costCentres', 'Cost Centres'],
          ] as Array<[OrgTab, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`rounded-[6px] px-3 py-1.5 text-sm font-medium ${
              tab === k ? 'bg-[#1F4E9D] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {tab === 'items' && showItemForm && (
        <div className="space-y-4">
          <FormSection title={editingItemId ? 'Edit Product / Material' : 'Product Identification &amp; Classification'}>
            <div>
              <label htmlFor="item-sku" className={labelCls}>SKU / Product Code <span className="text-red-600">*</span></label>
              <input id="item-sku" value={code} onChange={(e) => setCode(e.target.value)} disabled={Boolean(editingItemId)} placeholder="e.g. TEA-GREEN-1KG" className={`${inputCls} disabled:bg-slate-50`} />
            </div>
            <div>
              <label htmlFor="item-name" className={labelCls}>Product Name <span className="text-red-600">*</span></label>
              <input id="item-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nilgiri Green Tea 1Kg" className={inputCls} />
            </div>
            <div>
              <label htmlFor="item-cat" className={labelCls}>Category</label>
              <select id="item-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="item-uom" className={labelCls}>Unit (UoM)</label>
                <input id="item-uom" value={uomCode} onChange={(e) => setUomCode(e.target.value.toUpperCase())} placeholder="NOS, KG, LTR" className={`${inputCls} uppercase`} />
              </div>
              <div>
                <label htmlFor="item-barcode" className={labelCls}>Barcode / EAN</label>
                <input id="item-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="8901234567890" className={inputCls} />
              </div>
            </div>
            <div>
              <label htmlFor="item-brand" className={labelCls}>Brand</label>
              <input id="item-brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Brand name" className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="item-hsn" className={labelCls}>HSN / SAC Code</label>
                <input id="item-hsn" value={hsnSacCode} onChange={(e) => setHsnSacCode(e.target.value)} placeholder="0902" className={inputCls} />
              </div>
              <div>
                <label htmlFor="item-tax" className={labelCls}>Tax Rate (%)</label>
                <input id="item-tax" type="number" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className={`${inputCls} text-right tabular-nums`} />
              </div>
            </div>
          </FormSection>

          <FormSection title="Pricing, Stock Levels &amp; Tracking Controls">
            <div>
              <label htmlFor="item-pprice" className={labelCls}>Purchase Price</label>
              <input id="item-pprice" type="number" step="0.01" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className={`${inputCls} text-right tabular-nums`} />
            </div>
            <div>
              <label htmlFor="item-sprice" className={labelCls}>Selling Price</label>
              <input id="item-sprice" type="number" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className={`${inputCls} text-right tabular-nums`} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="item-min" className={labelCls}>Min Stock</label>
                <input id="item-min" type="number" value={minStock} onChange={(e) => setMinStock(e.target.value)} className={`${inputCls} text-right tabular-nums`} />
              </div>
              <div>
                <label htmlFor="item-reorder" className={labelCls}>Reorder Level</label>
                <input id="item-reorder" type="number" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} className={`${inputCls} text-right tabular-nums`} />
              </div>
              <div>
                <label htmlFor="item-max" className={labelCls}>Max Stock</label>
                <input id="item-max" type="number" value={maxStock} onChange={(e) => setMaxStock(e.target.value)} className={`${inputCls} text-right tabular-nums`} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-4 text-xs font-medium text-slate-700">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={trackBatch} onChange={(e) => setTrackBatch(e.target.checked)} /> Track Batch</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={trackSerial} onChange={(e) => setTrackSerial(e.target.checked)} /> Track Serial #</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={trackExpiry} onChange={(e) => setTrackExpiry(e.target.checked)} /> Track Expiry</label>
            </div>
          </FormSection>

          <FormActionBar>
            <Button variant="ghost" onClick={() => setShowItemForm(false)}>Cancel</Button>
            <Button onClick={() => createMaster.mutate()} disabled={(!editingItemId && code.trim().length < 2) || name.trim().length < 2 || createMaster.isPending}>
              <span>{editingItemId ? 'Save Product Changes' : 'Create Product'}</span>
            </Button>
          </FormActionBar>
        </div>
      )}

      {tab === 'items' && (
        <Card title="Product &amp; Material Directory">
          <DataTable
            rows={itemsQuery.data?.data ?? []}
            loading={itemsQuery.isLoading}
            onRefresh={() => void itemsQuery.refetch()}
            exportFilename="items.csv"
            searchPlaceholder="Search SKU, name, or category..."
            searchFilter={(r, q) =>
              r.sku.toLowerCase().includes(q) ||
              r.name.toLowerCase().includes(q) ||
              (r.category ?? '').toLowerCase().includes(q)
            }
            columns={[
              { key: 'sku', header: 'SKU', sortable: true, sortValue: (r) => r.sku, exportValue: (r) => r.sku, render: (r) => <span className="font-mono text-xs font-semibold text-[#1F4E9D]">{r.sku}</span> },
              { key: 'name', header: 'Name', sortable: true, sortValue: (r) => r.name, exportValue: (r) => r.name, render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
              { key: 'cat', header: 'Category', exportValue: (r) => r.category ?? 'TRADING', render: (r) => <span className="text-xs text-slate-600">{(r.category ?? 'TRADING').replace('_', ' ')}</span> },
              { key: 'uom', header: 'UoM', exportValue: (r) => r.uomCode, render: (r) => <span className="text-xs">{r.uomCode}</span> },
              { key: 'sprice', header: 'Selling Price', align: 'right', exportValue: (r) => r.sellingPrice ?? '0', render: (r) => <span className="tabular-nums">{r.sellingPrice ?? '0.00'}</span> },
              {
                key: 'actions',
                header: 'Action',
                align: 'right',
                render: (it) => (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingItemId(it.id);
                      setCode(it.sku);
                      setName(it.name);
                      setUomCode(it.uomCode);
                      setCategory(it.category ?? 'TRADING');
                      setBarcode(it.barcode ?? '');
                      setBrand(it.brand ?? '');
                      setHsnSacCode(it.hsnSacCode ?? '');
                      setTaxRate(it.taxRate ?? '0');
                      setPurchasePrice(it.purchasePrice ?? '0');
                      setSellingPrice(it.sellingPrice ?? '0');
                      setMinStock(it.minStock ?? '0');
                      setMaxStock(it.maxStock ?? '0');
                      setReorderLevel(it.reorderLevel ?? '0');
                      setTrackBatch(Boolean(it.trackBatch));
                      setTrackSerial(Boolean(it.trackSerial));
                      setTrackExpiry(Boolean(it.trackExpiry));
                      setShowItemForm(true);
                    }}
                  >
                    <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}

      {tab !== 'items' && (
        <>
          <Card title={`Create ${tab === 'departments' ? 'Department' : tab === 'designations' ? 'Designation' : 'Cost Centre'}`}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="org-code" className={labelCls}>Code <span className="text-red-600">*</span></label>
                <input id="org-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. OPS-01" className={inputCls} />
              </div>
              <div>
                <label htmlFor="org-name" className={labelCls}>Name <span className="text-red-600">*</span></label>
                <input id="org-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className={inputCls} />
              </div>
              <div className="flex items-end">
                <Button onClick={() => createMaster.mutate()} disabled={code.trim().length < 2 || name.trim().length < 2 || createMaster.isPending}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create</span>
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Directory">
            <DataTable
              rows={(tab === 'departments' ? deptsQuery.data?.data : tab === 'designations' ? desigQuery.data?.data : ccQuery.data?.data) ?? []}
              searchFilter={(r, q) => r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)}
              columns={[
                { key: 'code', header: 'Code', sortable: true, sortValue: (r) => r.code, render: (r) => <span className="font-mono text-xs font-semibold">{r.code}</span> },
                { key: 'name', header: 'Name', sortable: true, sortValue: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
              ]}
            />
          </Card>
        </>
      )}
    </div>
  );
}
