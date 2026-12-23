import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { Play, Download, Factory, BellRing } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface ModuleDigest {
  procurement: { purchaseOrders: number; totalPoValue: string; goodsReceipts: number };
  sales: { salesOrders: number; salesInvoices: number; totalBilled: string; totalCollected: string; outstandingReceivables: string };
  inventory: { activeStockLots: number; activeReservations: number };
  financeAndHr: { journalEntries: number; employees: number; payrollRuns: number };
}

interface ManufacturingBiSummary {
  production: { orderCount: number; plannedTotal: number; producedTotal: number; scrapTotal: number };
  quality: { totalInspections: number; passed: number; rejectedOrRework: number; openNcrs: number };
  procurementAndWeighbridge: { weighmentTickets: number; threeWayVarianceOverrides: number };
  alerts: { qcPendingLots: number; openNcrs: number; machineOrCalibrationAlerts: number };
}

interface DatasetDef {
  key: string;
  permission: string;
  allowedColumns: string[];
}

export function ReportsWorkspace({ token }: { token: string }) {
  const [selectedDataset, setSelectedDataset] = useState('purchase_orders_summary');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(['id', 'documentNumber', 'status', 'totalAmount']);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mfgBiQuery = useQuery({
    queryKey: ['reporting-manufacturing', fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const qs = params.toString();
      return apiFetch<ManufacturingBiSummary>(
        `/api/v1/reporting/manufacturing${qs ? `?${qs}` : ''}`,
        { token },
      );
    },
    enabled: Boolean(token),
  });

  const digestQuery = useQuery({
    queryKey: ['reporting-digest', fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const qs = params.toString();
      return apiFetch<ModuleDigest>(
        `/api/v1/reporting/module-digest${qs ? `?${qs}` : ''}`,
        { token },
      );
    },
    enabled: Boolean(token),
  });

  const evalAlertsMutation = useMutation({
    mutationFn: () => apiFetch<{ evaluated: number; created: number }>('/api/v1/notifications/evaluate-alerts', { method: 'POST', token }),
  });

  const datasetsQuery = useQuery({
    queryKey: ['reporting-datasets'],
    queryFn: () => apiFetch<DatasetDef[]>('/api/v1/reporting/datasets', { token }),
    enabled: Boolean(token),
  });

  const runReport = useMutation({
    mutationFn: () =>
      apiFetch<Array<Record<string, unknown>>>('/api/v1/reporting/run', {
        method: 'POST',
        token,
        body: JSON.stringify({ dataset: selectedDataset, columns: selectedColumns, limit: 100 }),
      }),
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to run report.'),
  });

  const datasets = datasetsQuery.data?.data ?? [];
  const activeDef = datasets.find((d) => d.key === selectedDataset) ?? datasets[0];
  const rows = runReport.data?.data ?? [];

  function exportCsv() {
    if (rows.length === 0) return;
    const header = selectedColumns.join(',');
    const body = rows.map((r) => selectedColumns.map((c) => JSON.stringify(r[c] ?? '')).join(',')).join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedDataset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Reports &amp; Curated Report Builder</h1>
        <p className="text-sm text-slate-600">
          Build custom reports strictly from published curated datasets with tenant isolation, field permissions, and CSV export.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <Card title="Report Configuration">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Curated Dataset</label>
            <select
              value={selectedDataset}
              onChange={(e) => {
                const key = e.target.value;
                setSelectedDataset(key);
                const def = datasets.find((d) => d.key === key);
                if (def) setSelectedColumns(def.allowedColumns.slice(0, 4));
              }}
              className="mt-1 rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
            >
              {datasets.map((d) => (
                <option key={d.key} value={d.key}>{d.key}</option>
              ))}
            </select>
          </div>

          {activeDef && (
            <div>
              <label className="block text-xs font-medium text-slate-700">Columns</label>
              <div className="mt-1 flex flex-wrap gap-3 text-xs">
                {activeDef.allowedColumns.map((col) => (
                  <label key={col} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={selectedColumns.includes(col)}
                      onChange={(e) =>
                        setSelectedColumns(
                          e.target.checked
                            ? [...selectedColumns, col]
                            : selectedColumns.filter((c) => c !== col),
                        )
                      }
                    />
                    <span>{col}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <Button onClick={() => { setError(null); runReport.mutate(); }} disabled={selectedColumns.length === 0}>
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Run Report</span>
            </Button>
            <Button variant="secondary" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </Button>
          </div>
        </div>
      </Card>

      <Card title={`Results (${rows.length} rows)`}>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-600">Select columns and click Run Report to view results.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {selectedColumns.map((c) => (
                    <th key={c} className="px-3 py-2">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((r, i) => (
                  <tr key={i}>
                    {selectedColumns.map((c) => (
                      <td key={c} className="px-3 py-2 text-xs text-slate-800">{String(r[c] ?? '—')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Manufacturing BI & Operational Alerts">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <Factory className="h-4 w-4 text-[#1F4E9D]" aria-hidden="true" />
          <label className="text-slate-600">From:</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded border border-slate-200 px-2 py-1"
          />
          <label className="text-slate-600">To:</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded border border-slate-200 px-2 py-1"
          />
        </div>
        {mfgBiQuery.data?.data && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Production Plan vs Actual</div>
              <div className="mt-1 text-slate-600">Orders: {mfgBiQuery.data.data.production.orderCount}</div>
              <div className="text-slate-600">
                Planned: {mfgBiQuery.data.data.production.plannedTotal} | Produced: {mfgBiQuery.data.data.production.producedTotal}
              </div>
              <div className="text-slate-600">Scrap: {mfgBiQuery.data.data.production.scrapTotal}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Quality Control &amp; NCR</div>
              <div className="mt-1 text-slate-600">Inspections: {mfgBiQuery.data.data.quality.totalInspections}</div>
              <div className="text-slate-600">
                Passed: {mfgBiQuery.data.data.quality.passed} | Rejected: {mfgBiQuery.data.data.quality.rejectedOrRework}
              </div>
              <div className="text-slate-600">Open NCRs: {mfgBiQuery.data.data.quality.openNcrs}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Weighbridge &amp; 3-Way Match</div>
              <div className="mt-1 text-slate-600">
                Weighment Tickets: {mfgBiQuery.data.data.procurementAndWeighbridge.weighmentTickets}
              </div>
              <div className="text-slate-600">
                3-Way Overrides: {mfgBiQuery.data.data.procurementAndWeighbridge.threeWayVarianceOverrides}
              </div>
            </div>
            <div className="rounded border border-amber-200 bg-amber-50 p-3">
              <div className="font-semibold text-amber-900">Active Operational Alerts</div>
              <div className="mt-1 text-amber-800">QC Pending Lots: {mfgBiQuery.data.data.alerts.qcPendingLots}</div>
              <div className="text-amber-800">Open NCRs: {mfgBiQuery.data.data.alerts.openNcrs}</div>
              <div className="text-amber-800">
                Machine / Calibration Alerts: {mfgBiQuery.data.data.alerts.machineOrCalibrationAlerts}
              </div>
              <Button
                size="sm"
                variant="secondary"
                className="mt-2"
                onClick={() => evalAlertsMutation.mutate()}
              >
                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Push Alerts to Bell</span>
              </Button>
            </div>
          </div>
        )}
      </Card>

      {digestQuery.data?.data && (
        <Card title="Cross-Module Executive Digest">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Procurement</div>
              <div className="mt-1 text-slate-600">POs: {digestQuery.data.data.procurement.purchaseOrders}</div>
              <div className="text-slate-600">Total Value: {digestQuery.data.data.procurement.totalPoValue}</div>
              <div className="text-slate-600">GRNs: {digestQuery.data.data.procurement.goodsReceipts}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Sales &amp; Receivables</div>
              <div className="mt-1 text-slate-600">Orders: {digestQuery.data.data.sales.salesOrders} | Invoices: {digestQuery.data.data.sales.salesInvoices}</div>
              <div className="text-slate-600">Billed: {digestQuery.data.data.sales.totalBilled}</div>
              <div className="text-slate-600">Outstanding: {digestQuery.data.data.sales.outstandingReceivables}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Inventory &amp; Reservations</div>
              <div className="mt-1 text-slate-600">Active Stock Lots: {digestQuery.data.data.inventory.activeStockLots}</div>
              <div className="text-slate-600">Active Reservations: {digestQuery.data.data.inventory.activeReservations}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Finance &amp; HRMS</div>
              <div className="mt-1 text-slate-600">Journals: {digestQuery.data.data.financeAndHr.journalEntries}</div>
              <div className="text-slate-600">Employees: {digestQuery.data.data.financeAndHr.employees}</div>
              <div className="text-slate-600">Payroll Runs: {digestQuery.data.data.financeAndHr.payrollRuns}</div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
