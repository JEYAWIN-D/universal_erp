import React, { useMemo, useState } from 'react';
import { Button, Card } from '@custom-erp/ui';
import {
  Table,
  BarChart3,
  Layers,
  LayoutList,
  Download,
  Printer,
  FileSpreadsheet,
  Search,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { DatasetDef, ReportQueryResult } from './reportingTypes.js';

const CHART_COLORS = ['#065F46', '#C26D2D', '#0D9488', '#D97706', '#047857'];

export function ReportViewerTab({
  result,
  datasetDef,
  initialViewMode,
  onChangePage,
  onOpenBuilder,
  onDrillDown,
}: {
  result?: ReportQueryResult;
  datasetDef?: DatasetDef;
  initialViewMode: 'table' | 'bar' | 'line' | 'pie';
  onChangePage: (page: number, pageSize: number) => void;
  onOpenBuilder: () => void;
  onDrillDown: (viewKey: string) => void;
}) {
  const [viewMode, setViewMode] = useState<'table' | 'chart' | 'summary' | 'detailed'>(
    initialViewMode === 'table' ? 'table' : 'chart',
  );
  const [chartKind, setChartKind] = useState<'bar' | 'line' | 'pie'>(
    initialViewMode === 'table' ? 'bar' : initialViewMode,
  );
  const [localSearch, setLocalSearch] = useState('');
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);

  const visibleColumns = useMemo(
    () => (result?.columns ?? []).filter((c) => !hiddenCols.includes(c)),
    [result?.columns, hiddenCols],
  );

  const filteredRows = useMemo(() => {
    const rows = result?.rows ?? [];
    const q = localSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      visibleColumns.some((c) => String(r[c] ?? '').toLowerCase().includes(q)),
    );
  }, [result?.rows, localSearch, visibleColumns]);

  const chartData = useMemo(() => {
    if (!result) return [];
    if (result.summary.groupedRows.length > 0) {
      return result.summary.groupedRows.map((g) => ({
        name: g.groupKey,
        count: g.count,
        ...g.totals,
      }));
    }
    return filteredRows.slice(0, 12).map((r, idx) => {
      const labelCol = visibleColumns.find((c) => typeof r[c] === 'string') ?? visibleColumns[0] ?? 'id';
      const entry: Record<string, unknown> = {
        name: String(r[labelCol] ?? `Row ${idx + 1}`).slice(0, 18),
      };
      for (const c of visibleColumns) {
        const num = Number(r[c]);
        if (!Number.isNaN(num) && r[c] !== '' && r[c] !== null && typeof r[c] !== 'boolean') {
          entry[c] = num;
        }
      }
      return entry;
    });
  }, [result, filteredRows, visibleColumns]);

  const primaryNumericKey = useMemo(() => {
    if (!result) return 'count';
    const totalsKeys = Object.keys(result.summary.grandTotals);
    return totalsKeys[0] ?? 'count';
  }, [result]);

  if (!result) {
    return (
      <Card title="Report Viewer">
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <p className="text-sm text-[#465952]">
            No report has been executed yet. Select a report from the Report Library or configure one in the Report Builder.
          </p>
          <Button variant="primary" size="sm" onClick={onOpenBuilder}>
            <SlidersHorizontal className="h-4 w-4" />
            <span>Open Report Builder</span>
          </Button>
        </div>
      </Card>
    );
  }

  function exportCsv() {
    if (!result) return;
    const header = visibleColumns.join(',');
    const body = filteredRows
      .map((r) => visibleColumns.map((c) => JSON.stringify(r[c] ?? '')).join(','))
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.dataset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportExcelHtml() {
    if (!result) return;
    const ths = visibleColumns.map((c) => `<th>${c}</th>`).join('');
    const trs = filteredRows
      .map((r) => `<tr>${visibleColumns.map((c) => `<td>${String(r[c] ?? '')}</td>`).join('')}</tr>`)
      .join('');
    const html = `<html><head><meta charset="utf-8"/></head><body><h3>${result.label}</h3><table border="1"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.dataset}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <div className="space-y-4">
      {/* Report Header & Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[#14241E]">{result.label}</h2>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
              {result.total} records • {result.executionMs}ms
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#7A8C84]">
            Generated {new Date(result.generatedAt).toLocaleString()} • Click any row to drill down into{' '}
            <button
              type="button"
              onClick={() => onDrillDown(result.drillDownView)}
              className="font-semibold text-[#9A4D1A] hover:underline"
            >
              {result.drillDownView.toUpperCase()} module
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onOpenBuilder}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Modify</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={exportExcelHtml}>
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Excel</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            <span>Print / PDF</span>
          </Button>
        </div>
      </div>

      {/* KPI Grand Totals Strip */}
      {Object.keys(result.summary.grandTotals).length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(result.summary.grandTotals).map(([key, val]) => {
            const label = datasetDef?.fields.find((f) => f.key === key)?.label ?? key;
            return (
              <div key={key} className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-3 shadow-xs">
                <div className="text-[11px] font-medium text-[#7A8C84]">Total {label}</div>
                <div className="mt-1 text-lg font-bold tabular-nums text-[#064E3B]">{val.toLocaleString()}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Switcher & Table Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['table', 'Table View', Table],
              ['chart', 'Chart View', BarChart3],
              ['summary', 'Summary View', Layers],
              ['detailed', 'Detailed View', LayoutList],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => setViewMode(k)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === k
                  ? 'bg-[#064E3B] text-[#FAF7F2]'
                  : 'bg-[#FAF7F2] text-[#465952] hover:bg-[#F4EFE6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#7A8C84]" />
            <input
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search in results..."
              className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] py-1.5 pl-8 pr-2.5 text-xs"
            />
          </div>
          <select
            aria-label="Rows per page"
            value={result.pageSize}
            onChange={(e) => onChangePage(1, Number(e.target.value))}
            className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs"
          >
            {[10, 25, 50, 100].map((sz) => (
              <option key={sz} value={sz}>
                {sz} / page
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Column Visibility Pills */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-semibold text-[#465952]">Columns:</span>
        {result.columns.map((col) => {
          const visible = !hiddenCols.includes(col);
          return (
            <button
              key={col}
              type="button"
              onClick={() =>
                setHiddenCols((prev) =>
                  prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
                )
              }
              className={`rounded-full border px-2 py-0.5 ${
                visible
                  ? 'border-[#065F46]/30 bg-emerald-50 text-[#065F46]'
                  : 'border-[#E5DDD0] bg-[#FAF7F2] text-[#7A8C84] line-through'
              }`}
            >
              {datasetDef?.fields.find((f) => f.key === col)?.label ?? col}
            </button>
          );
        })}
      </div>

      {/* VIEW 1: CHART VIEW */}
      {(viewMode === 'chart' || viewMode === 'detailed') && (
        <Card
          title="Visual Analytics"
          actions={
            <div className="flex gap-1">
              {(['bar', 'line', 'pie'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setChartKind(k)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium uppercase ${
                    chartKind === k ? 'bg-[#064E3B] text-[#FAF7F2]' : 'bg-[#F4EFE6] text-[#465952]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartKind === 'bar' ? (
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#465952' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#465952' }} />
                  <Tooltip />
                  <Bar dataKey={primaryNumericKey} fill="#065F46" radius={[6, 6, 0, 0]} />
                </BarChart>
              ) : chartKind === 'line' ? (
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#465952' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#465952' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey={primaryNumericKey} stroke="#C26D2D" strokeWidth={2.5} />
                </LineChart>
              ) : (
                <PieChart>
                  <Pie data={chartData} dataKey={primaryNumericKey} nameKey="name" innerRadius={48} outerRadius={84} paddingAngle={3}>
                    {chartData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              )}
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* VIEW 2: SUMMARY VIEW (GROUPED SUBTOTALS) */}
      {(viewMode === 'summary' || viewMode === 'detailed') && (
        <Card title="Grouped Summary &amp; Subtotals">
          {result.summary.groupedRows.length === 0 ? (
            <p className="text-xs text-[#7A8C84]">
              Select a <strong>Group By</strong> field in the Report Builder to see grouped subtotals.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5DDD0] bg-[#FAF7F2] text-[#465952]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Group</th>
                    <th className="px-3 py-2 font-semibold">Records</th>
                    {Object.keys(result.summary.grandTotals).map((k) => (
                      <th key={k} className="px-3 py-2 font-semibold text-right">
                        Sum({k})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DDD0]/60">
                  {result.summary.groupedRows.map((g) => (
                    <tr key={g.groupKey} className="hover:bg-[#FAF7F2]">
                      <td className="px-3 py-2 font-semibold text-[#14241E]">{g.groupKey}</td>
                      <td className="px-3 py-2 tabular-nums">{g.count}</td>
                      {Object.keys(result.summary.grandTotals).map((k) => (
                        <td key={k} className="px-3 py-2 text-right font-medium tabular-nums">
                          {(g.totals[k] ?? 0).toLocaleString()}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* VIEW 3: DATA TABLE */}
      {(viewMode === 'table' || viewMode === 'detailed') && (
        <div className="overflow-hidden rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-[#E5DDD0] bg-[#FAF7F2] text-[#465952]">
                <tr>
                  {visibleColumns.map((c) => (
                    <th key={c} className="whitespace-nowrap px-3.5 py-2.5 font-semibold">
                      {datasetDef?.fields.find((f) => f.key === c)?.label ?? c}
                    </th>
                  ))}
                  <th className="px-3.5 py-2.5 text-right font-semibold">Drill-Down</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DDD0]/60">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length + 1} className="px-4 py-8 text-center text-[#7A8C84]">
                      No matching records found.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, rIdx) => (
                    <tr
                      key={String(row.id ?? rIdx)}
                      onClick={() => onDrillDown(result.drillDownView)}
                      className="cursor-pointer transition-colors hover:bg-[#FDF4EC]/50"
                    >
                      {visibleColumns.map((c) => (
                        <td key={c} className="whitespace-nowrap px-3.5 py-2.5 text-[#14241E] tabular-nums">
                          {row[c] === null || row[c] === undefined ? '—' : String(row[c])}
                        </td>
                      ))}
                      <td className="px-3.5 py-2.5 text-right">
                        <span className="inline-flex items-center gap-1 font-medium text-[#9A4D1A]">
                          Open <ExternalLink className="h-3 w-3" />
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DDD0] bg-[#FAF7F2] px-4 py-2.5 text-xs text-[#465952]">
            <span>
              Page {result.page} of {totalPages} ({result.total} total records)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={result.page <= 1}
                onClick={() => onChangePage(result.page - 1, result.pageSize)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={result.page >= totalPages}
                onClick={() => onChangePage(result.page + 1, result.pageSize)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
