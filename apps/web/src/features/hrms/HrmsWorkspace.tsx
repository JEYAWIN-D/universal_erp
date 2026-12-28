import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, PrintLayout } from '@custom-erp/ui';
import { Plus, Calculator, Lock, Printer } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';
import { AttendanceTab, EmployeesTab, PaySchemesTab } from './HrmsSubScreens.js';

type HrmsTab = 'payroll' | 'employees' | 'attendance' | 'schemes';

interface PayslipDTO {
  id: string;
  empCode: string;
  fullName: string;
  baseEarnings: string;
  overtimePay: string;
  allowances: string;
  grossPay: string;
  statutoryDeduction: string;
  loanRecovery: string;
  netPay: string;
  currencyCode: string;
}

interface PayrollRunDTO {
  id: string;
  periodCode: string;
  runType: string;
  status: string;
  totalGross: string;
  totalNet: string;
}

export function HrmsWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<HrmsTab>('payroll');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [printSlip, setPrintSlip] = useState<PayslipDTO | null>(null);
  const [periodCode, setPeriodCode] = useState('2026-12');
  const [runType, setRunType] = useState<'REGULAR' | 'SUPPLEMENTARY' | 'ARREARS'>('REGULAR');
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });
  const companyId = companiesQuery.data?.data?.[0]?.id ?? '';

  const runsQuery = useQuery({
    queryKey: ['hrms-payroll-runs'],
    queryFn: () => apiFetch<PayrollRunDTO[]>('/api/v1/hrms/payroll-runs', { token }),
    enabled: Boolean(token),
  });

  const createRun = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/hrms/payroll-runs', {
        method: 'POST',
        token,
        body: JSON.stringify({ companyId, periodCode, runType }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['hrms-payroll-runs'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create payroll run.'),
  });

  const runAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'calculate' | 'lock' }) =>
      apiFetch(`/api/v1/hrms/payroll-runs/${id}/${action}`, { method: 'POST', token }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['hrms-payroll-runs'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Action failed.'),
  });

  const runs = runsQuery.data?.data ?? [];
  const payslipsQuery = useQuery({
    queryKey: ['hrms-payslips', selectedRunId],
    queryFn: () => apiFetch<PayslipDTO[]>(`/api/v1/hrms/payroll-runs/${selectedRunId}/payslips`, { token }),
    enabled: Boolean(token && selectedRunId),
  });
  const payslips = payslipsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">HRMS, Wages &amp; Payroll</h1>
        <p className="text-sm text-slate-600">
          Data-driven employee categories, attendance, piece-rate/weight-based harvest wages, safe formula engine, and Payslip PDFs.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2" role="tablist" aria-label="HRMS sub-screens">
        {(
          [
            ['payroll', 'Payroll & Payslips (PDF)'],
            ['employees', 'Employees'],
            ['attendance', 'Attendance'],
            ['schemes', 'Wage Rules & Formulas'],
          ] as Array<[HrmsTab, string]>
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

      {activeTab === 'employees' && <EmployeesTab token={token} companyId={companyId} />}
      {activeTab === 'attendance' && <AttendanceTab token={token} />}
      {activeTab === 'schemes' && <PaySchemesTab token={token} />}

      {activeTab === 'payroll' && (
        <>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <Card title="Start New Payroll Run">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Period (YYYY-MM)</label>
            <input
              value={periodCode}
              onChange={(e) => setPeriodCode(e.target.value)}
              className="mt-1 rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Run Type</label>
            <select
              value={runType}
              onChange={(e) => setRunType(e.target.value as 'REGULAR' | 'SUPPLEMENTARY' | 'ARREARS')}
              className="mt-1 rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="REGULAR">Regular</option>
              <option value="SUPPLEMENTARY">Supplementary</option>
              <option value="ARREARS">Arrears</option>
            </select>
          </div>
          <Button onClick={() => createRun.mutate()} disabled={!companyId || createRun.isPending}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Payroll Run</span>
          </Button>
        </div>
      </Card>

      <Card title="Payroll Runs">
        {runs.length === 0 ? (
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
                  <th className="px-3 py-2 text-right">Actions</th>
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
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex gap-2">
                        {r.status === 'DRAFT' && (
                          <Button size="sm" onClick={() => runAction.mutate({ id: r.id, action: 'calculate' })}>
                            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Calculate</span>
                          </Button>
                        )}
                        {r.status === 'APPROVED' && (
                          <Button size="sm" variant="secondary" onClick={() => runAction.mutate({ id: r.id, action: 'lock' })}>
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Lock</span>
                          </Button>
                        )}
                        {r.status !== 'DRAFT' && (
                          <Button size="sm" variant="ghost" onClick={() => { setSelectedRunId(r.id); setPrintSlip(null); }}>
                            <span>Payslips</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selectedRunId && (
        <Card title="Generated Payslips">
          {payslips.length === 0 ? (
            <p className="text-sm text-slate-600">No payslips generated for this run yet.</p>
          ) : (
            <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Emp Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2 text-right">Gross Pay</th>
                  <th className="px-3 py-2 text-right">Net Pay</th>
                  <th className="px-3 py-2 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {payslips.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono text-xs">{p.empCode}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{p.fullName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.grossPay}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold">{p.currencyCode} {p.netPay}</td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="secondary" onClick={() => setPrintSlip(p)}>
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Payslip PDF</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </Card>
      )}

      {printSlip && (
        <Card title={`Payslip Print Preview — ${printSlip.empCode}`}>
          <div className="mb-2 flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => setPrintSlip(null)}>Close</Button>
          </div>
          <PrintLayout
            companyName={companiesQuery.data?.data?.[0]?.name ?? 'Custom ERP'}
            documentTitle="EMPLOYEE PAYSLIP"
            documentNumber={printSlip.empCode}
            documentDate={new Date().toISOString().slice(0, 10)}
          >
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Employee</span><strong>{printSlip.fullName}</strong></div>
              <div className="flex justify-between"><span>Base Earnings</span><span className="tabular-nums">{printSlip.currencyCode} {printSlip.baseEarnings}</span></div>
              <div className="flex justify-between"><span>Overtime + Allowances</span><span className="tabular-nums">{printSlip.overtimePay} / {printSlip.allowances}</span></div>
              <div className="flex justify-between"><span>Statutory + Loan Deductions</span><span className="tabular-nums">{printSlip.statutoryDeduction} / {printSlip.loanRecovery}</span></div>
              <div className="flex justify-between border-t border-slate-300 pt-2 font-bold">
                <span>Net Pay</span>
                <span className="tabular-nums">{printSlip.currencyCode} {printSlip.netPay}</span>
              </div>
            </div>
          </PrintLayout>
        </Card>
      )}
        </>
      )}
    </div>
  );
}
