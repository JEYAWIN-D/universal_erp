import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@custom-erp/ui';
import { apiFetch } from '../../lib/api.js';

interface AccountDTO {
  id: string;
  code: string;
  name: string;
  type: string;
  isControl: boolean;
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
  const [tab, setTab] = useState<'trial-balance' | 'coa'>('trial-balance');
  const [companyId, setCompanyId] = useState('');

  const accountsQuery = useQuery({
    queryKey: ['finance-accounts'],
    queryFn: () => apiFetch<AccountDTO[]>('/api/v1/finance/accounts', { token }),
    enabled: Boolean(token),
  });

  const tbQuery = useQuery({
    queryKey: ['finance-trial-balance', companyId],
    queryFn: () =>
      apiFetch<TrialBalanceDTO>(`/api/v1/finance/reports/trial-balance?companyId=${companyId}`, {
        token,
      }),
    enabled: Boolean(token && companyId),
  });

  const tb = tbQuery.data?.data;
  const accounts = accountsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Finance Core &amp; Ledger Reports</h1>
          <p className="text-sm text-slate-600">
            Double-entry Chart of Accounts, immutable journals, and ledger-derived Trial Balance.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('trial-balance')}
            className={`rounded-[6px] px-3 py-1.5 text-sm font-medium ${
              tab === 'trial-balance'
                ? 'bg-[#1F4E9D] text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            Trial Balance
          </button>
          <button
            type="button"
            onClick={() => setTab('coa')}
            className={`rounded-[6px] px-3 py-1.5 text-sm font-medium ${
              tab === 'coa'
                ? 'bg-[#1F4E9D] text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            Chart of Accounts
          </button>
        </div>
      </div>

      {tab === 'trial-balance' && (
        <Card
          title="Trial Balance (Ledger-Derived)"
          actions={
            <input
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              placeholder="Company UUID"
              className="rounded-[6px] border border-slate-200 px-2.5 py-1 text-xs"
            />
          }
        >
          {!token || !companyId ? (
            <p className="text-sm text-slate-600">
              Authenticate and enter a Company UUID to compute the live Trial Balance from posted journal lines.
            </p>
          ) : tb ? (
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
            <p className="text-sm text-slate-500">Loading Trial Balance...</p>
          )}
        </Card>
      )}

      {tab === 'coa' && (
        <Card title="Chart of Accounts">
          {accounts.length === 0 ? (
            <p className="text-sm text-slate-600">No accounts loaded.</p>
          ) : (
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
          )}
        </Card>
      )}
    </div>
  );
}
