import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { Plus, Edit2, Building2, Users, MapPin, Landmark, FileText, BookOpen, Power } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface PartySummaryDTO {
  id: string;
  code: string;
  name: string;
  partyType: 'CUSTOMER' | 'VENDOR' | 'BOTH';
  currency: string;
  creditLimit: string | null;
  isActive: boolean;
  customerProfile?: {
    customerType: string;
    legalName: string;
    gstin: string | null;
    pan: string | null;
    paymentTerms: string | null;
    creditDays: number;
    category: string | null;
    industry: string | null;
    website: string | null;
  } | null;
  vendorProfile?: {
    vendorType: string;
    legalName: string;
    gstin: string | null;
    pan: string | null;
    paymentTerms: string | null;
    creditDays: number;
    category: string | null;
    isPreferred: boolean;
    suppliedProducts: string | null;
  } | null;
  _count?: { contacts: number; addresses: number; bankAccounts: number; documents: number };
}

interface PartyDetailDTO extends PartySummaryDTO {
  contacts: Array<{ id: string; fullName: string; designation: string | null; phone: string | null; email: string | null; isPrimary: boolean }>;
  addresses: Array<{ id: string; addressType: string; country: string; state: string | null; city: string | null; line1: string; postalCode: string | null; isDefault: boolean }>;
  bankAccounts: Array<{ id: string; bankName: string; accountHolder: string; accountNumber: string; ifscSwift: string | null; branchName: string | null }>;
  documents: Array<{ id: string; docType: string; title: string; fileRef: string }>;
}

interface PartyLedgerDTO {
  customer: {
    salesQuotations: Array<{ id: string; documentNumber: string; revisionNo: number; status: string; totalAmount: string }>;
    salesOrders: Array<{ id: string; documentNumber: string; status: string; totalAmount: string }>;
    salesInvoices: Array<{ id: string; documentNumber: string; status: string; totalAmount: string; paidAmount: string }>;
    customerReceipts: Array<{ id: string; documentNumber: string; amount: string; paymentMethod: string }>;
  };
  vendor: {
    vendorQuotations: Array<{ id: string; quotedPrice: string; currencyCode: string; revisionNo: number }>;
    purchaseOrders: Array<{ id: string; draftNumber: string; documentNumber: string | null; status: string; totalAmount: string }>;
    vendorInvoices: Array<{ id: string; documentNumber: string; status: string; billedAmount: string }>;
    vendorPayments: Array<{ id: string; documentNumber: string; amount: string }>;
  };
}

interface BuyerDTO {
  id: string;
  buyerCode: string;
  linkedPartyId: string | null;
  buyerType: string;
  organizationName: string;
  contactPerson: string;
  designation: string | null;
  phone: string | null;
  email: string | null;
  billingAddress: string | null;
  deliveryAddress: string | null;
  purchaseRequirements: string | null;
  paymentTerms: string | null;
  taxId: string | null;
  status: string;
  linkedParty?: { id: string; code: string; name: string; partyType: string } | null;
}

type DetailTab = 'overview' | 'contacts' | 'addresses' | 'bank' | 'documents' | 'ledger';

export function PartyMasterWorkspace({
  token,
  mode,
}: {
  token: string;
  mode: 'CUSTOMER' | 'VENDOR' | 'BUYER';
}) {
  if (mode === 'BUYER') {
    return <BuyerMasterView token={token} />;
  }
  return <OrgPartyMasterView token={token} mode={mode} />;
}

function OrgPartyMasterView({ token, mode }: { token: string; mode: 'CUSTOMER' | 'VENDOR' }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create/Edit fields
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [partyType, setPartyType] = useState<'CUSTOMER' | 'VENDOR' | 'BOTH'>(mode);
  const [currency, setCurrency] = useState('INR');
  const [creditLimit, setCreditLimit] = useState('100000.00');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [category, setCategory] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET_30');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressCity, setAddressCity] = useState('');
  const [addressState, setAddressState] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscSwift, setIfscSwift] = useState('');

  // Sub-record inline forms
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newAddrType, setNewAddrType] = useState('BILLING');
  const [newAddrLine1, setNewAddrLine1] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('');
  const [newBankName, setNewBankName] = useState('');
  const [newAccNo, setNewAccNo] = useState('');
  const [newIfsc, setNewIfsc] = useState('');
  const [newDocType, setNewDocType] = useState('GST_CERT');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocRef, setNewDocRef] = useState('');

  const listQuery = useQuery({
    queryKey: ['masters-parties', mode, search],
    queryFn: () =>
      apiFetch<PartySummaryDTO[]>(
        `/api/v1/masters/parties?type=${mode}${search ? `&q=${encodeURIComponent(search)}` : ''}`,
        { token },
      ),
    enabled: Boolean(token),
  });

  const parties = listQuery.data?.data ?? [];
  const activeId = selectedId ?? parties[0]?.id ?? null;

  const detailQuery = useQuery({
    queryKey: ['masters-party-detail', activeId],
    queryFn: () => apiFetch<PartyDetailDTO>(`/api/v1/masters/parties/${activeId}`, { token }),
    enabled: Boolean(token && activeId),
  });

  const ledgerQuery = useQuery({
    queryKey: ['masters-party-ledger', activeId],
    queryFn: () => apiFetch<PartyLedgerDTO>(`/api/v1/masters/parties/${activeId}/ledger`, { token }),
    enabled: Boolean(token && activeId && detailTab === 'ledger'),
  });

  const resetForm = () => {
    setCode('');
    setName('');
    setPartyType(mode);
    setCurrency('INR');
    setCreditLimit('100000.00');
    setGstin('');
    setPan('');
    setCategory('');
    setPaymentTerms('NET_30');
    setContactName('');
    setContactPhone('');
    setContactEmail('');
    setAddressLine1('');
    setAddressCity('');
    setAddressState('');
    setBankName('');
    setAccountNumber('');
    setIfscSwift('');
    setEditingId(null);
  };

  const saveParty = useMutation({
    mutationFn: () => {
      const profilePayload = { legalName: name, displayName: name, gstin, pan, category, paymentTerms };
      if (editingId) {
        return apiFetch(`/api/v1/masters/parties/${editingId}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify({
            name,
            currency,
            creditLimit,
            ...(mode === 'CUSTOMER' ? { customerProfile: profilePayload } : { vendorProfile: profilePayload }),
          }),
        });
      }
      return apiFetch('/api/v1/masters/parties', {
        method: 'POST',
        token,
        body: JSON.stringify({
          code,
          name,
          partyType,
          currency,
          creditLimit,
          ...(partyType === 'CUSTOMER' || partyType === 'BOTH' ? { customerProfile: profilePayload } : {}),
          ...(partyType === 'VENDOR' || partyType === 'BOTH' ? { vendorProfile: profilePayload } : {}),
          ...(contactName.trim() ? { primaryContact: { fullName: contactName, phone: contactPhone, email: contactEmail } } : {}),
          ...(addressLine1.trim() ? { primaryAddress: { addressType: 'BILLING', line1: addressLine1, city: addressCity, state: addressState } } : {}),
          ...(bankName.trim() && accountNumber.trim() ? { bankAccount: { bankName, accountHolder: name, accountNumber, ifscSwift } } : {}),
        }),
      });
    },
    onSuccess: () => {
      setError(null);
      setShowForm(false);
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['masters-parties'] });
      void queryClient.invalidateQueries({ queryKey: ['masters-party-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['org-parties'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to save record.'),
  });

  const toggleStatus = useMutation({
    mutationFn: (p: PartySummaryDTO) =>
      apiFetch(`/api/v1/masters/parties/${p.id}/status`, {
        method: 'POST',
        token,
        body: JSON.stringify({ isActive: !p.isActive }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['masters-parties'] });
      void queryClient.invalidateQueries({ queryKey: ['masters-party-detail'] });
    },
  });

  const addSubRecord = useMutation({
    mutationFn: ({ endpoint, body }: { endpoint: string; body: Record<string, unknown> }) =>
      apiFetch(`/api/v1/masters/parties/${activeId}/${endpoint}`, {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      setNewContactName('');
      setNewContactPhone('');
      setNewContactEmail('');
      setNewAddrLine1('');
      setNewAddrCity('');
      setNewBankName('');
      setNewAccNo('');
      setNewIfsc('');
      setNewDocTitle('');
      setNewDocRef('');
      void queryClient.invalidateQueries({ queryKey: ['masters-party-detail', activeId] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to add detail record.'),
  });

  const detail = detailQuery.data?.data;
  const ledger = ledgerQuery.data?.data;
  const label = mode === 'CUSTOMER' ? 'Customer' : 'Vendor';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${label.toLowerCase()}s by code or name...`}
            className="w-72 rounded-[6px] border border-slate-200 bg-white px-3 py-1.5 text-sm"
          />
        </div>
        <Button
          onClick={() => {
            resetForm();
            setShowForm((s) => !s);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showForm ? 'Close Form' : `Add ${label}`}</span>
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {showForm && (
        <Card title={editingId ? `Edit ${label}` : `Create ${label} Master`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input value={code} onChange={(e) => setCode(e.target.value)} disabled={Boolean(editingId)} placeholder={`${label} Code *`} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm disabled:bg-slate-50" />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Legal / Display Name *`} className="sm:col-span-2 rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
            <select value={partyType} onChange={(e) => setPartyType(e.target.value as 'CUSTOMER' | 'VENDOR' | 'BOTH')} disabled={Boolean(editingId)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm disabled:bg-slate-50">
              <option value={mode}>{label} Only</option>
              <option value="BOTH">Both (Customer &amp; Vendor)</option>
            </select>
            <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="GSTIN / Tax ID" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
            <input value={pan} onChange={(e) => setPan(e.target.value)} placeholder="PAN" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} list="partner-categories" placeholder="Partner Category (Distributor, Transporter, etc.)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
            <datalist id="partner-categories">
              <option value="Distributor" />
              <option value="Dealer" />
              <option value="Wholesaler" />
              <option value="Retailer" />
              <option value="Manufacturer" />
              <option value="Transporter" />
              <option value="Subcontractor" />
              <option value="Contractor" />
              <option value="Service Provider" />
            </datalist>
            <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="Payment Terms (e.g. NET_30)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
            <input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={3} placeholder="Currency" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm uppercase" />
            <input type="number" step="0.01" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="Credit Limit" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
            {!editingId && (
              <>
                <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Primary Contact Person" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="Phone" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="Email" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                <input value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="Billing Address Line 1" className="sm:col-span-2 rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                <input value={addressCity} onChange={(e) => setAddressCity(e.target.value)} placeholder="City" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                <input value={addressState} onChange={(e) => setAddressState(e.target.value)} placeholder="State" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                {mode === 'VENDOR' && (
                  <>
                    <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Bank Name" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                    <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Bank Account #" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                    <input value={ifscSwift} onChange={(e) => setIfscSwift(e.target.value)} placeholder="IFSC / SWIFT" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
                  </>
                )}
              </>
            )}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={() => saveParty.mutate()} disabled={(!editingId && code.trim().length < 2) || name.trim().length < 2 || saveParty.isPending}>
              <span>{editingId ? 'Save Changes' : `Save ${label}`}</span>
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title={`${label} Directory (${parties.length})`}>
          {parties.length === 0 ? (
            <p className="text-sm text-slate-600">No {label.toLowerCase()}s found.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {parties.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full px-2 py-2.5 text-left transition-colors ${
                      p.id === activeId ? 'bg-blue-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#1F4E9D]">{p.code}</span>
                      <span className={`text-[11px] font-medium ${p.isActive ? 'text-emerald-700' : 'text-slate-400'}`}>
                        {p.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </div>
                    <div className="mt-0.5 font-medium text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      {p.currency} • Contacts: {p._count?.contacts ?? 0} • Addresses: {p._count?.addresses ?? 0}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="lg:col-span-2">
          <Card title={detail ? `${detail.code} — ${detail.name}` : `${label} Workspace`}>
            {!detail ? (
              <p className="text-sm text-slate-500">Select a {label.toLowerCase()} from the directory to view or manage details.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['overview', 'Overview', Building2],
                        ['contacts', `Contacts (${detail.contacts.length})`, Users],
                        ['addresses', `Addresses (${detail.addresses.length})`, MapPin],
                        ['bank', `Bank (${detail.bankAccounts.length})`, Landmark],
                        ['documents', `Docs (${detail.documents.length})`, FileText],
                        ['ledger', 'Transactions & Ledger', BookOpen],
                      ] as Array<[DetailTab, string, React.ElementType]>
                    ).map(([key, title, Icon]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setDetailTab(key)}
                        className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                          detailTab === key ? 'bg-[#1F4E9D] text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{title}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingId(detail.id);
                        setCode(detail.code);
                        setName(detail.name);
                        setCurrency(detail.currency);
                        setCreditLimit(detail.creditLimit ?? '');
                        const prof = mode === 'CUSTOMER' ? detail.customerProfile : detail.vendorProfile;
                        setGstin(prof?.gstin ?? '');
                        setPan(prof?.pan ?? '');
                        setCategory(prof?.category ?? '');
                        setPaymentTerms(prof?.paymentTerms ?? 'NET_30');
                        setShowForm(true);
                      }}
                    >
                      <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => toggleStatus.mutate(detail)}>
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{detail.isActive ? 'Deactivate' : 'Activate'}</span>
                    </Button>
                  </div>
                </div>

                {detailTab === 'overview' && (
                  <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div><span className="text-xs text-slate-500">Party Type</span><div className="font-medium">{detail.partyType}</div></div>
                    <div><span className="text-xs text-slate-500">Currency</span><div className="font-medium">{detail.currency}</div></div>
                    <div><span className="text-xs text-slate-500">Credit Limit</span><div className="font-medium tabular-nums">{detail.creditLimit ?? 'Unlimited'}</div></div>
                    <div><span className="text-xs text-slate-500">GSTIN / Tax ID</span><div className="font-medium">{(detail.customerProfile ?? detail.vendorProfile)?.gstin ?? '—'}</div></div>
                    <div><span className="text-xs text-slate-500">PAN</span><div className="font-medium">{(detail.customerProfile ?? detail.vendorProfile)?.pan ?? '—'}</div></div>
                    <div><span className="text-xs text-slate-500">Payment Terms</span><div className="font-medium">{(detail.customerProfile ?? detail.vendorProfile)?.paymentTerms ?? 'NET_30'}</div></div>
                  </div>
                )}

                {detailTab === 'contacts' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <input value={newContactName} onChange={(e) => setNewContactName(e.target.value)} placeholder="Contact Name *" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <input value={newContactPhone} onChange={(e) => setNewContactPhone(e.target.value)} placeholder="Phone" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <input value={newContactEmail} onChange={(e) => setNewContactEmail(e.target.value)} placeholder="Email" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <Button size="sm" onClick={() => addSubRecord.mutate({ endpoint: 'contacts', body: { fullName: newContactName, phone: newContactPhone, email: newContactEmail } })} disabled={newContactName.trim().length < 2}>
                        Add Contact
                      </Button>
                    </div>
                    <ul className="divide-y divide-slate-100 text-xs">
                      {detail.contacts.map((c) => (
                        <li key={c.id} className="flex justify-between py-2">
                          <span className="font-medium text-slate-900">{c.fullName} {c.isPrimary ? '(Primary)' : ''}</span>
                          <span className="text-slate-600">{c.phone ?? ''} {c.email ? `• ${c.email}` : ''}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {detailTab === 'addresses' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <select value={newAddrType} onChange={(e) => setNewAddrType(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm">
                        <option value="BILLING">BILLING</option>
                        <option value="SHIPPING">SHIPPING</option>
                        <option value="REGISTERED">REGISTERED</option>
                        <option value="OFFICE">OFFICE</option>
                      </select>
                      <input value={newAddrLine1} onChange={(e) => setNewAddrLine1(e.target.value)} placeholder="Address Line 1 *" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <input value={newAddrCity} onChange={(e) => setNewAddrCity(e.target.value)} placeholder="City" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <Button size="sm" onClick={() => addSubRecord.mutate({ endpoint: 'addresses', body: { addressType: newAddrType, line1: newAddrLine1, city: newAddrCity } })} disabled={newAddrLine1.trim().length < 3}>
                        Add Address
                      </Button>
                    </div>
                    <ul className="divide-y divide-slate-100 text-xs">
                      {detail.addresses.map((a) => (
                        <li key={a.id} className="flex justify-between py-2">
                          <span className="font-medium text-slate-900">{a.addressType}: {a.line1}</span>
                          <span className="text-slate-600">{a.city ?? ''} {a.state ?? ''} {a.country}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {detailTab === 'bank' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <input value={newBankName} onChange={(e) => setNewBankName(e.target.value)} placeholder="Bank Name *" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <input value={newAccNo} onChange={(e) => setNewAccNo(e.target.value)} placeholder="Account # *" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <input value={newIfsc} onChange={(e) => setNewIfsc(e.target.value)} placeholder="IFSC / SWIFT" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <Button size="sm" onClick={() => addSubRecord.mutate({ endpoint: 'bank-accounts', body: { bankName: newBankName, accountHolder: detail.name, accountNumber: newAccNo, ifscSwift: newIfsc } })} disabled={newBankName.trim().length < 2 || newAccNo.trim().length < 4}>
                        Add Bank
                      </Button>
                    </div>
                    <ul className="divide-y divide-slate-100 text-xs">
                      {detail.bankAccounts.map((b) => (
                        <li key={b.id} className="flex justify-between py-2">
                          <span className="font-medium text-slate-900">{b.bankName} — {b.accountNumber}</span>
                          <span className="text-slate-600">{b.ifscSwift ?? ''}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {detailTab === 'documents' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <select value={newDocType} onChange={(e) => setNewDocType(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm">
                        <option value="GST_CERT">GST Certificate</option>
                        <option value="PAN">PAN Card</option>
                        <option value="AGREEMENT">Agreement</option>
                        <option value="OTHER">Other</option>
                      </select>
                      <input value={newDocTitle} onChange={(e) => setNewDocTitle(e.target.value)} placeholder="Document Title *" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <input value={newDocRef} onChange={(e) => setNewDocRef(e.target.value)} placeholder="File Ref / URL *" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
                      <Button size="sm" onClick={() => addSubRecord.mutate({ endpoint: 'documents', body: { docType: newDocType, title: newDocTitle, fileRef: newDocRef } })} disabled={newDocTitle.trim().length < 2 || newDocRef.trim().length < 2}>
                        Attach Doc
                      </Button>
                    </div>
                    <ul className="divide-y divide-slate-100 text-xs">
                      {detail.documents.map((d) => (
                        <li key={d.id} className="flex justify-between py-2">
                          <span className="font-medium text-slate-900">{d.docType}: {d.title}</span>
                          <span className="font-mono text-slate-600">{d.fileRef}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {detailTab === 'ledger' && (
                  <div className="space-y-3 text-xs">
                    {mode === 'CUSTOMER' ? (
                      <>
                        <div className="font-semibold text-slate-700">Sales Orders ({ledger?.customer.salesOrders.length ?? 0}) &amp; Invoices ({ledger?.customer.salesInvoices.length ?? 0})</div>
                        <ul className="divide-y divide-slate-100">
                          {(ledger?.customer.salesInvoices ?? []).map((inv) => (
                            <li key={inv.id} className="flex justify-between py-1.5">
                              <span className="font-medium">{inv.documentNumber} ({inv.status})</span>
                              <span className="tabular-nums">Total: {inv.totalAmount} • Paid: {inv.paidAmount}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-slate-700">Purchase Orders ({ledger?.vendor.purchaseOrders.length ?? 0}) &amp; Vendor Invoices ({ledger?.vendor.vendorInvoices.length ?? 0})</div>
                        <ul className="divide-y divide-slate-100">
                          {(ledger?.vendor.purchaseOrders ?? []).map((po) => (
                            <li key={po.id} className="flex justify-between py-1.5">
                              <span className="font-medium">{po.documentNumber ?? po.draftNumber} ({po.status})</span>
                              <span className="tabular-nums">{po.totalAmount}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function BuyerMasterView({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [buyerCode, setBuyerCode] = useState('');
  const [buyerType, setBuyerType] = useState<'ORGANIZATION' | 'CONTACT' | 'INDIVIDUAL'>('ORGANIZATION');
  const [linkedPartyId, setLinkedPartyId] = useState('');
  const [createCustomerOrg, setCreateCustomerOrg] = useState(true);
  const [organizationName, setOrganizationName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const buyersQuery = useQuery({
    queryKey: ['masters-buyers', search],
    queryFn: () => apiFetch<BuyerDTO[]>(`/api/v1/masters/buyers${search ? `?q=${encodeURIComponent(search)}` : ''}`, { token }),
    enabled: Boolean(token),
  });
  const customersQuery = useQuery({
    queryKey: ['masters-parties', 'CUSTOMER', ''],
    queryFn: () => apiFetch<PartySummaryDTO[]>('/api/v1/masters/parties?type=CUSTOMER', { token }),
    enabled: Boolean(token),
  });

  const createBuyer = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/masters/buyers', {
        method: 'POST',
        token,
        body: JSON.stringify({
          buyerCode,
          buyerType,
          linkedPartyId: linkedPartyId || undefined,
          createCustomerOrg: !linkedPartyId && createCustomerOrg,
          organizationName,
          contactPerson,
          phone: phone || undefined,
          email: email || undefined,
        }),
      }),
    onSuccess: () => {
      setBuyerCode('');
      setOrganizationName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['masters-buyers'] });
      void queryClient.invalidateQueries({ queryKey: ['masters-parties'] });
      void queryClient.invalidateQueries({ queryKey: ['org-parties'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create buyer.'),
  });

  const buyers = buyersQuery.data?.data ?? [];
  const customers = customersQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="Add Buyer (Link to Existing Customer or Create Customer Organization)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input value={buyerCode} onChange={(e) => setBuyerCode(e.target.value)} placeholder="Buyer Code (e.g. BUY-001) *" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <select value={buyerType} onChange={(e) => setBuyerType(e.target.value as 'ORGANIZATION' | 'CONTACT' | 'INDIVIDUAL')} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            <option value="ORGANIZATION">Organization</option>
            <option value="CONTACT">Purchasing Contact</option>
            <option value="INDIVIDUAL">Individual</option>
          </select>
          <select value={linkedPartyId} onChange={(e) => setLinkedPartyId(e.target.value)} className="sm:col-span-2 rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            <option value="">— Link to Existing Customer (Optional) —</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
          </select>
          <input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} placeholder="Buyer Organization *" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Contact Person *" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {!linkedPartyId ? (
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={createCustomerOrg} onChange={(e) => setCreateCustomerOrg(e.target.checked)} />
              <span>Automatically create linked Customer Organization (no duplicates)</span>
            </label>
          ) : <span />}
          <Button onClick={() => createBuyer.mutate()} disabled={buyerCode.trim().length < 2 || organizationName.trim().length < 2 || contactPerson.trim().length < 2 || createBuyer.isPending}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Save Buyer</span>
          </Button>
        </div>
      </Card>

      <Card title="Buyers Directory">
        <div className="mb-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search buyers..." className="w-72 rounded-[6px] border border-slate-200 px-3 py-1.5 text-sm" />
        </div>
        {buyers.length === 0 ? (
          <p className="text-sm text-slate-600">No buyers registered yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Organization</th>
                <th className="px-3 py-2">Contact Person</th>
                <th className="px-3 py-2">Linked Customer</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {buyers.map((b) => (
                <tr key={b.id}>
                  <td className="px-3 py-2 font-mono text-xs font-medium">{b.buyerCode}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{b.organizationName}</td>
                  <td className="px-3 py-2 text-slate-700">{b.contactPerson}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{b.linkedParty ? `${b.linkedParty.code} — ${b.linkedParty.name}` : 'Standalone'}</td>
                  <td className="px-3 py-2"><StatusBadge status={b.status as StatusKind} /></td>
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
