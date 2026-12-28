import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { Plus, Lock, RotateCcw } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface AccountDTO {
  id: string;
  companyId: string;
  code: string;
  name: string;
  type: string;
  isControl: boolean;
}

interface PeriodDTO {
  id: string;
  code: string;
  status: string;
}

interface JournalDTO {
  id: string;
  journalNumber: string;
  description: string;
  postingDate: string;
}

interface TrialBalanceDTO {
  companyId: string;
  rows: Array<{
    accountId: string;
    accountCode: string;
    accountName: string;
    accountType: string;
    debitTotal: string;
    creditTotal: string;
    netBalance: string;
  }>;
  totals: {
    debitTotal: string;
    creditTotal: string;
    isBalanced: boolean;
  };
}

export function FinanceWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'trial-balance' | 'journals' | 'periods' | 'coa' | 'fixed-assets' | 'ageing'>('trial-balance');
  const [assetCode, setAssetCode] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetCost, setAssetCost] = useState('50000.00');
  const [companyId, setCompanyId] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [desc, setDesc] = useState('');
  const [debitAccId, setDebitAccId] = useState('');
  const [creditAccId, setCreditAccId] = useState('');
  const [amount, setAmount] = useState('1000.00');
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });

  const effectiveCompanyId = companyId || companiesQuery.data?.data?.[0]?.id || '';

  const accountsQuery = useQuery({
    queryKey: ['finance-accounts'],
    queryFn: () => apiFetch<AccountDTO[]>('/api/v1/finance/accounts', { token }),
    enabled: Boolean(token),
  });

  const periodsQuery = useQuery({
    queryKey: ['finance-periods'],
    queryFn: () => apiFetch<PeriodDTO[]>('/api/v1/finance/periods', { token }),
    enabled: Boolean(token),
  });

  const journalsQuery = useQuery({
    queryKey: ['finance-journals', effectiveCompanyId],
    queryFn: () => apiFetch<JournalDTO[]>(`/api/v1/finance/journal-entries?companyId=${effectiveCompanyId}`, { token }),
    enabled: Boolean(token && effectiveCompanyId),
  });

  const tbQuery = useQuery({
    queryKey: ['finance-trial-balance', effectiveCompanyId],
    queryFn: () =>
      apiFetch<TrialBalanceDTO>(`/api/v1/finance/reports/trial-balance?companyId=${effectiveCompanyId}`, {
        token,
      }),
    enabled: Boolean(token && effectiveCompanyId),
  });

  const accounts = accountsQuery.data?.data ?? [];
  const periods = periodsQuery.data?.data ?? [];
  const journals = journalsQuery.data?.data ?? [];
  const tb = tbQuery.data?.data;

  const postJournal = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/finance/journal-entries', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: effectiveCompanyId,
          periodId: periodId || periods[0]?.id,
          postingDate: new Date().toISOString(),
          description: desc || 'Manual Journal Entry',
          lines: [
            { accountId: debitAccId || accounts[0]?.id, currencyCode: 'INR', debit: amount, credit: '0', fxRate: '1' },
            { accountId: creditAccId || accounts[1]?.id || accounts[0]?.id, currencyCode: 'INR', debit: '0', credit: amount, fxRate: '1' },
          ],
        }),
      }),
    onSuccess: () => {
      setDesc('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['finance-journals'] });
      void queryClient.invalidateQueries({ queryKey: ['finance-trial-balance'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to post journal.'),
  });

  const reverseJournal = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/finance/journal-entries/${id}/reverse`, {
        method: 'POST',
        token,
        body: JSON.stringify({ reason: 'Manual reversal from Finance Workspace' }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['finance-journals'] });
      void queryClient.invalidateQueries({ queryKey: ['finance-trial-balance'] });
    },
  });

  const lockPeriod = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'lock' | 'close' }) =>
      apiFetch(`/api/v1/finance/periods/${id}/${action}`, { method: 'POST', token }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['finance-periods'] }),
  });

  const assetsQuery = useQuery({
    queryKey: ['finance-fixed-assets'],
    queryFn: () =>
      apiFetch<Array<{ id: string; assetCode: string; name: string; acquisitionCost: string; usefulLifeMonths: number }>>(
        '/api/v1/finance/fixed-assets',
        { token },
      ),
    enabled: Boolean(token && tab === 'fixed-assets'),
  });

  const ageingQuery = useQuery({
    queryKey: ['finance-ageing'],
    queryFn: () =>
      apiFetch<{
        receivables: Array<{ id: string; documentNumber: string; outstanding: string; bucket: string }>;
        payables: Array<{ id: string; documentNumber: string; outstanding: string; bucket: string }>;
      }>('/api/v1/finance/reports/ageing', { token }),
    enabled: Boolean(token && tab === 'ageing'),
  });

  const createAsset = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/finance/fixed-assets', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companyId || companiesQuery.data?.data?.[0]?.id,
          assetCode,
          name: assetName,
          acquisitionCost: assetCost,
          salvageValue: '0',
          usefulLifeMonths: 60,
        }),
      }),
    onSuccess: () => {
      setAssetCode('');
      setAssetName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['finance-fixed-assets'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create asset.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Finance Core &amp; Ledger Reports</h1>
          <p className="text-sm text-slate-600">
            Double-entry Chart of Accounts, immutable journals, reversals, period locks, and ledger-derived Trial Balance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['trial-balance', 'journals', 'periods', 'coa', 'fixed-assets', 'ageing'] as const).map((tKey) => (
            <button
              key={tKey}
              type="button"
              onClick={() => setTab(tKey)}
              className={`rounded-[6px] px-3 py-1.5 text-sm font-medium capitalize ${
                tab === tKey ? 'bg-[#1F4E9D] text-white' : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              {tKey.replace('-', ' ')}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {tab === 'trial-balance' && (
        <Card
          title="Trial Balance (Ledger-Derived)"
          actions={
            <select
              value={effectiveCompanyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="rounded-[6px] border border-slate-200 px-2.5 py-1 text-xs"
            >
              {(companiesQuery.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          }
        >
          {tb ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Account</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Debit</th>
                    <th className="px-3 py-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {tb.rows.map((r) => (
                    <tr key={r.accountId}>
                      <td className="px-3 py-2 font-mono text-xs">{r.accountCode}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{r.accountName}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">{r.accountType}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.debitTotal}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.creditTotal}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                  <tr>
                    <td colSpan={3} className="px-3 py-2">
                      Totals ({tb.totals.isBalanced ? 'Reconciled' : 'Out of Balance'})
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{tb.totals.debitTotal}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{tb.totals.creditTotal}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No journal lines posted yet for this company.</p>
          )}
        </Card>
      )}

      {tab === 'journals' && (
        <div className="space-y-4">
          <Card title="Post Balanced Manual Journal Entry">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Description"
                className="sm:col-span-2 rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={debitAccId || accounts[0]?.id || ''}
                onChange={(e) => setDebitAccId(e.target.value)}
                className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>Dr: {a.code} {a.name}</option>
                ))}
              </select>
              <select
                value={creditAccId || accounts[1]?.id || ''}
                onChange={(e) => setCreditAccId(e.target.value)}
                className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>Cr: {a.code} {a.name}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-28 rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums"
                />
                <Button onClick={() => postJournal.mutate()} disabled={!effectiveCompanyId || accounts.length < 2}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Post</span>
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Posted Journal Entries">
            <div className="divide-y divide-slate-200">
              {journals.map((j) => (
                <div key={j.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <span className="font-mono font-medium text-slate-900">{j.journalNumber}</span>
                    <span className="ml-3 text-slate-600">{j.description}</span>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => reverseJournal.mutate(j.id)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reverse</span>
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'periods' && (
        <Card title="Accounting Periods">
          <div className="divide-y divide-slate-200">
            {periods.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <span className="font-medium text-slate-900">{p.code}</span>
                  <span className="ml-3 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium">{p.status}</span>
                </div>
                {p.status === 'OPEN' && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => lockPeriod.mutate({ id: p.id, action: 'lock' })}>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Lock</span>
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => lockPeriod.mutate({ id: p.id, action: 'close' })}>
                      <span>Close Period</span>
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'coa' && (
        <Card title="Chart of Accounts">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {accounts.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 font-mono text-xs">{a.code}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{a.name}</td>
                    <td className="px-3 py-2 text-xs text-slate-600">{a.type}</td>
                    <td className="px-3 py-2 text-xs">{a.isControl ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'fixed-assets' && (
        <div className="space-y-4">
          <Card title="Register Fixed Asset">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)} placeholder="Asset Code (FA-001)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
              <input value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="Asset Name" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
              <input type="number" step="0.01" value={assetCost} onChange={(e) => setAssetCost(e.target.value)} placeholder="Cost" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
              <Button onClick={() => createAsset.mutate()} disabled={assetCode.trim().length < 2 || assetName.trim().length < 2}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Asset</span>
              </Button>
            </div>
          </Card>
          <Card title="Fixed Assets Register">
            <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2 text-right">Acquisition Cost</th>
                  <th className="px-3 py-2 text-right">Life (Months)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(assetsQuery.data?.data ?? []).map((fa) => (
                  <tr key={fa.id}>
                    <td className="px-3 py-2 font-mono text-xs">{fa.assetCode}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{fa.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fa.acquisitionCost}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fa.usefulLifeMonths}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'ageing' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card title="Accounts Receivable (AR) Ageing">
            {(ageingQuery.data?.data?.receivables ?? []).length === 0 ? (
              <p className="text-sm text-slate-600">No open receivables.</p>
            ) : (
              <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr><th className="px-3 py-2">Invoice #</th><th className="px-3 py-2">Bucket</th><th className="px-3 py-2 text-right">Outstanding</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(ageingQuery.data?.data?.receivables ?? []).map((r) => (
                    <tr key={r.id}><td className="px-3 py-2 font-medium">{r.documentNumber}</td><td className="px-3 py-2 text-xs">{r.bucket}</td><td className="px-3 py-2 text-right tabular-nums">{r.outstanding}</td></tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </Card>
          <Card title="Accounts Payable (AP) Ageing">
            {(ageingQuery.data?.data?.payables ?? []).length === 0 ? (
              <p className="text-sm text-slate-600">No open payables.</p>
            ) : (
              <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr><th className="px-3 py-2">Vendor Inv #</th><th className="px-3 py-2">Bucket</th><th className="px-3 py-2 text-right">Outstanding</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(ageingQuery.data?.data?.payables ?? []).map((p) => (
                    <tr key={p.id}><td className="px-3 py-2 font-medium">{p.documentNumber}</td><td className="px-3 py-2 text-xs">{p.bucket}</td><td className="px-3 py-2 text-right tabular-nums">{p.outstanding}</td></tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
