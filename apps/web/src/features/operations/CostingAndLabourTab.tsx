import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { AlertTriangle, Calculator, Users, Wrench } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface CostRollupResult {
  documentNumber: string;
  materialCost: string;
  laborCost: string;
  overheadCost: string;
  packagingCost: string;
  totalActualCost: string;
  actualUnitCost: string;
  varianceAmount: string;
}

export function CostingAndLabourTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [selectedPoId, setSelectedPoId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [hoursWorked, setHoursWorked] = useState('8');
  const [hourlyRate, setHourlyRate] = useState('250');
  const [overheadCost, setOverheadCost] = useState('500');
  const [packagingCost, setPackagingCost] = useState('200');
  const [stdUnitCost, setStdUnitCost] = useState('');
  const [rollup, setRollup] = useState<CostRollupResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const opsSummaryQuery = useQuery({
    queryKey: ['operations-summary'],
    queryFn: () =>
      apiFetch<{ productionOrders: Array<{ id: string; documentNumber: string; status: string }> }>(
        '/api/v1/operations/summary',
        { token },
      ),
    enabled: Boolean(token),
  });

  const employeesQuery = useQuery({
    queryKey: ['hrms-employees'],
    queryFn: () =>
      apiFetch<{ employees: Array<{ id: string; employeeCode: string; fullName: string }> }>(
        '/api/v1/hrms/employees',
        { token },
      ),
    enabled: Boolean(token),
  });

  const machineAlertsQuery = useQuery({
    queryKey: ['machine-alerts'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          code: string;
          name: string;
          status: string;
          calibrationStatus: string;
          calibrationAlert: boolean;
          downtimeAlert: boolean;
        }>
      >('/api/v1/operations/machines/alerts', { token }),
    enabled: Boolean(token),
  });

  const prodOrders = opsSummaryQuery.data?.data?.productionOrders ?? [];
  const employees = employeesQuery.data?.data?.employees ?? [];
  const effectivePoId = selectedPoId || prodOrders[0]?.id || '';
  const effectiveEmpId = employeeId || employees[0]?.id || '';
  const machines = machineAlertsQuery.data?.data ?? [];

  const logLabourMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/operations/production-orders/${effectivePoId}/labour`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          employeeId: effectiveEmpId,
          operationName: 'Shop Floor Execution',
          hoursWorked,
          hourlyRate,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to log labour.'),
  });

  const postCostMutation = useMutation({
    mutationFn: () =>
      apiFetch<CostRollupResult>(`/api/v1/operations/production-orders/${effectivePoId}/cost-rollup`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          machineOverheadCost: overheadCost,
          packagingCost,
          standardUnitCost: stdUnitCost || undefined,
        }),
      }),
    onSuccess: (res) => {
      setError(null);
      setRollup(res.data);
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Cost rollup failed.'),
  });

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Shop-Floor Labour Allocation">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={effectivePoId}
              onChange={(e) => setSelectedPoId(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="">Select Production Order</option>
              {prodOrders.map((po) => (
                <option key={po.id} value={po.id}>
                  {po.documentNumber} ({po.status})
                </option>
              ))}
            </select>
            <select
              value={effectiveEmpId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="">Select Employee</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.employeeCode} — {e.fullName}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={hoursWorked}
              onChange={(e) => setHoursWorked(e.target.value)}
              placeholder="Hours Worked"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              placeholder="Hourly Rate"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button
            className="mt-3 min-h-[44px]"
            disabled={!effectivePoId || !effectiveEmpId}
            onClick={() => logLabourMutation.mutate()}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Allocate Labour to WIP</span>
          </Button>
        </Card>

        <Card title="Manufacturing Costing Rollup & Variance">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="number"
              value={overheadCost}
              onChange={(e) => setOverheadCost(e.target.value)}
              placeholder="Machine / Overhead"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              value={packagingCost}
              onChange={(e) => setPackagingCost(e.target.value)}
              placeholder="Packaging Cost"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              value={stdUnitCost}
              onChange={(e) => setStdUnitCost(e.target.value)}
              placeholder="Std Unit Cost (opt)"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button
            className="mt-3 min-h-[44px]"
            disabled={!effectivePoId}
            onClick={() => postCostMutation.mutate()}
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>Calculate &amp; Post WIP Cost</span>
          </Button>

          {rollup && (
            <div className="mt-3 rounded border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 font-mono">
              <div>Order: <strong>{rollup.documentNumber}</strong></div>
              <div>Material: {rollup.materialCost} | Labour: {rollup.laborCost} | Overhead: {rollup.overheadCost} | Packing: {rollup.packagingCost}</div>
              <div>Total Actual: <strong>{rollup.totalActualCost}</strong> | Unit Cost: <strong>{rollup.actualUnitCost}</strong> | Variance: <strong>{rollup.varianceAmount}</strong></div>
            </div>
          )}
        </Card>
      </div>

      <Card title={`Machine Downtime & Calibration Alerts (${machines.length})`}>
        {machines.length === 0 ? (
          <p className="text-sm text-slate-600">No machines registered.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {machines.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <Wrench className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span className="font-mono font-semibold text-slate-900">{m.code}</span>
                  <span>{m.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={m.status} />
                  <StatusBadge status={m.calibrationStatus} />
                  {(m.calibrationAlert || m.downtimeAlert) && (
                    <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 font-medium text-red-700">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Action Required
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
