import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { UserPlus, CalendarCheck } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface EmployeeDTO {
  id: string;
  companyId: string;
  categoryId: string;
  empCode: string;
  fullName: string;
  currencyCode: string;
  isActive: boolean;
}

interface EmployeeCategoryDTO {
  id: string;
  code: string;
  name: string;
}

interface AttendanceDTO {
  id: string;
  employeeId: string;
  workDate: string;
  status: string;
  hoursWorked: string;
  overtimeHours: string;
}

export function EmployeesTab({ token, companyId }: { token: string; companyId: string }) {
  const queryClient = useQueryClient();
  const [empCode, setEmpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const empQuery = useQuery({
    queryKey: ['hrms-employees'],
    queryFn: () =>
      apiFetch<{ employees: EmployeeDTO[]; categories: EmployeeCategoryDTO[] }>('/api/v1/hrms/employees', { token }),
    enabled: Boolean(token),
  });

  const employees = empQuery.data?.data?.employees ?? [];
  const categories = empQuery.data?.data?.categories ?? [];

  const registerEmployee = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/hrms/employees', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId,
          categoryId: categoryId || categories[0]?.id,
          empCode,
          fullName,
          currencyCode: 'INR',
        }),
      }),
    onSuccess: () => {
      setEmpCode('');
      setFullName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['hrms-employees'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to register employee.'),
  });

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="Register Employee">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input value={empCode} onChange={(e) => setEmpCode(e.target.value)} placeholder="Emp Code (e.g. EMP-001)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <select value={categoryId || categories[0]?.id || ''} onChange={(e) => setCategoryId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {categories.length === 0 ? <option value="">No categories seeded</option> : categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Button onClick={() => registerEmployee.mutate()} disabled={!companyId || categories.length === 0 || empCode.trim().length < 2 || fullName.trim().length < 2}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Register</span>
          </Button>
        </div>
      </Card>

      <Card title="Employee Directory (Restricted Bank/Tax Fields Masked)">
        {employees.length === 0 ? (
          <p className="text-sm text-slate-600">No employees registered yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Full Name</th>
                <th className="px-3 py-2">Currency</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {employees.map((e) => (
                <tr key={e.id}>
                  <td className="px-3 py-2 font-mono text-xs font-medium">{e.empCode}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{e.fullName}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{e.currencyCode}</td>
                  <td className="px-3 py-2 text-xs font-medium text-emerald-700">{e.isActive ? 'ACTIVE' : 'INACTIVE'}</td>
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

export function AttendanceTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [employeeId, setEmployeeId] = useState('');
  const [workDate, setWorkDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState('PRESENT');
  const [hoursWorked, setHoursWorked] = useState('8.00');
  const [overtimeHours, setOvertimeHours] = useState('0.00');
  const [error, setError] = useState<string | null>(null);

  const empQuery = useQuery({
    queryKey: ['hrms-employees'],
    queryFn: () =>
      apiFetch<{ employees: EmployeeDTO[]; categories: EmployeeCategoryDTO[] }>('/api/v1/hrms/employees', { token }),
    enabled: Boolean(token),
  });
  const attQuery = useQuery({
    queryKey: ['hrms-attendance'],
    queryFn: () => apiFetch<AttendanceDTO[]>('/api/v1/hrms/attendance', { token }),
    enabled: Boolean(token),
  });

  const employees = empQuery.data?.data?.employees ?? [];
  const logs = attQuery.data?.data ?? [];

  const recordAtt = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/hrms/attendance', {
        method: 'POST',
        token,
        body: JSON.stringify({
          employeeId: employeeId || employees[0]?.id,
          workDate: new Date(workDate).toISOString(),
          status,
          hoursWorked,
          overtimeHours,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['hrms-attendance'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to record attendance.'),
  });

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="Record Attendance">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <select value={employeeId || employees[0]?.id || ''} onChange={(e) => setEmployeeId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {employees.map((e) => <option key={e.id} value={e.id}>{e.empCode} — {e.fullName}</option>)}
          </select>
          <input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            <option value="PRESENT">PRESENT</option>
            <option value="HALF_DAY">HALF_DAY</option>
            <option value="ABSENT">ABSENT</option>
            <option value="HOLIDAY">HOLIDAY</option>
            <option value="WEEKLY_OFF">WEEKLY_OFF</option>
          </select>
          <input type="number" step="0.5" value={hoursWorked} onChange={(e) => setHoursWorked(e.target.value)} placeholder="Hours" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
          <input type="number" step="0.5" value={overtimeHours} onChange={(e) => setOvertimeHours(e.target.value)} placeholder="OT Hours" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
          <Button onClick={() => recordAtt.mutate()} disabled={employees.length === 0}>
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            <span>Log</span>
          </Button>
        </div>
      </Card>

      <Card title="Attendance Logs">
        {logs.length === 0 ? (
          <p className="text-sm text-slate-600">No attendance logs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Hours</th>
                <th className="px-3 py-2 text-right">Overtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 text-xs text-slate-700">{l.workDate.slice(0, 10)}</td>
                  <td className="px-3 py-2 text-xs font-medium">{l.status}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{l.hoursWorked}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{l.overtimeHours}</td>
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

export function PaySchemesTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [categoryId, setCategoryId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [payBasis, setPayBasis] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY' | 'HOURLY' | 'PIECE_RATE' | 'CONTRACT'>('DAILY');
  const [baseRate, setBaseRate] = useState('500.00');
  const [earningsFormula, setEarningsFormula] = useState('days_worked * base_rate');
  const [previewOut, setPreviewOut] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const empQuery = useQuery({
    queryKey: ['hrms-employees'],
    queryFn: () =>
      apiFetch<{ employees: EmployeeDTO[]; categories: EmployeeCategoryDTO[] }>('/api/v1/hrms/employees', { token }),
    enabled: Boolean(token),
  });
  const schemesQuery = useQuery({
    queryKey: ['hrms-pay-schemes'],
    queryFn: () =>
      apiFetch<Array<{ id: string; code: string; name: string; payBasis: string; baseRate: string; earningsFormula: string }>>(
        '/api/v1/hrms/pay-schemes',
        { token },
      ),
    enabled: Boolean(token),
  });

  const categories = empQuery.data?.data?.categories ?? [];
  const schemes = schemesQuery.data?.data ?? [];

  const previewFormula = async () => {
    try {
      const res = await apiFetch<{ result: string }>('/api/v1/hrms/formula-preview', {
        method: 'POST',
        token,
        body: JSON.stringify({
          formula: earningsFormula,
          vars: { base_rate: baseRate, days_worked: '22', hours_worked: '176', overtime_hours: '4', approved_qty: '100' },
        }),
      });
      setPreviewOut(res.data.result);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.problem.detail : 'Formula syntax invalid.');
    }
  };

  const createScheme = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/hrms/pay-schemes', {
        method: 'POST',
        token,
        body: JSON.stringify({
          categoryId: categoryId || categories[0]?.id,
          code,
          name,
          payBasis,
          baseRate,
          earningsFormula,
        }),
      }),
    onSuccess: () => {
      setCode('');
      setName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['hrms-pay-schemes'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create wage scheme.'),
  });

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <Card title="Wage Rule &amp; Safe Formula Builder">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select value={categoryId || categories[0]?.id || ''} onChange={(e) => setCategoryId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Scheme Code (DAILY-ESTATE)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Scheme Name" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <select value={payBasis} onChange={(e) => setPayBasis(e.target.value as typeof payBasis)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            <option value="DAILY">Daily Wages</option>
            <option value="WEEKLY">Weekly Wages</option>
            <option value="MONTHLY">Monthly Salary</option>
            <option value="HOURLY">Hourly Wages</option>
            <option value="PIECE_RATE">Piece-Rate Wages</option>
            <option value="CONTRACT">Contract / Task</option>
          </select>
          <input type="number" step="0.01" value={baseRate} onChange={(e) => setBaseRate(e.target.value)} placeholder="Base Rate" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
          <input value={earningsFormula} onChange={(e) => setEarningsFormula(e.target.value)} placeholder="Formula (e.g. days_worked * base_rate)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 font-mono text-xs" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600">
            {previewOut !== null && <span>Dry-run Preview (22d / 176h / 100u): <strong className="tabular-nums text-emerald-700">{previewOut}</strong></span>}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={previewFormula}>Dry-Run Formula</Button>
            <Button size="sm" onClick={() => createScheme.mutate()} disabled={categories.length === 0 || code.trim().length < 2 || name.trim().length < 2}>
              Save Wage Rule
            </Button>
          </div>
        </div>
      </Card>

      <Card title="Configured Wage Schemes">
        {schemes.length === 0 ? (
          <p className="text-sm text-slate-600">No wage schemes configured yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-3 py-2">Code</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Basis</th><th className="px-3 py-2 text-right">Base Rate</th><th className="px-3 py-2">Formula</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {schemes.map((s) => (
                <tr key={s.id}>
                  <td className="px-3 py-2 font-mono text-xs font-medium">{s.code}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{s.name}</td>
                  <td className="px-3 py-2 text-xs">{s.payBasis}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{s.baseRate}</td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-600">{s.earningsFormula}</td>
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
