import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@custom-erp/ui';
import { apiFetch } from '../../lib/api.js';

interface PayrollRunDTO {
  id: string;
  periodCode: string;
  runType: string;
  status: string;
  totalGross: string;
  totalNet: string;
}

export function HrmsWorkspace({ token }: { token: string }) {
  const runsQuery = useQuery({
    queryKey: ['hrms-payroll-runs'],
    queryFn: () => apiFetch<PayrollRunDTO[]>('/api/v1/hrms/payroll-runs', { token }),
    enabled: Boolean(token),
  });

  const runs = runsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">HRMS, Wages &amp; Payroll</h1>
        <p className="text-sm text-slate-600">
          Data-driven employee categories, piece-rate/weight-based harvest wages, safe formula engine, and locked payroll runs.
        </p>
      </div>

      <Card title="Payroll Runs">
        {!token ? (
          <p className="text-sm text-slate-600">
            Authenticate with a tenant JWT to view and manage Payroll Runs.
          </p>
        ) : runs.length === 0 ? (
          <p className="text-sm text-slate-600">No payroll runs created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Run Type</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Total Gross</th>
                  <th className="px-3 py-2 text-right">Total Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">{r.periodCode}</td>
                    <td className="px-3 py-2 text-xs text-slate-600">{r.runType}</td>
                    <td className="px-3 py-2 text-xs font-medium">{r.status}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.totalGross}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-medium">{r.totalNet}</td>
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
