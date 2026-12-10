import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { Play, Download } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface DatasetDef {
  key: string;
  permission: string;
  allowedColumns: string[];
}

export function ReportsWorkspace({ token }: { token: string }) {
  const [selectedDataset, setSelectedDataset] = useState('purchase_orders_summary');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(['id', 'documentNumber', 'status', 'totalAmount']);
  const [error, setError] = useState<string | null>(null);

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
    </div>
  );
}
