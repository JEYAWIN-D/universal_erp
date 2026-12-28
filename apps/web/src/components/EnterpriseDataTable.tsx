import React, { useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { Button } from '@custom-erp/ui';
import { ArrowUpDown, Download, Search } from 'lucide-react';

/**
 * Prevents CSV/Excel formula injection (Section 38.1) by neutralizing leading =, +, -, @, \t, \r.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function EnterpriseDataTable<T extends Record<string, unknown>>({
  data,
  columns,
  exportFileName = 'export.csv',
}: {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  exportFileName?: string;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnVisibility },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const visibleColumns = useMemo(
    () => table.getAllLeafColumns().filter((c) => c.getIsVisible()),
    [table, columnVisibility],
  );

  function handleExportCsv() {
    const rows = table.getFilteredRowModel().rows;
    if (rows.length === 0) return;
    const header = visibleColumns.map((c) => sanitizeCsvCell(c.id)).join(',');
    const body = rows
      .map((r) => visibleColumns.map((c) => sanitizeCsvCell(r.getValue(c.id))).join(','))
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Filter table rows..."
            className="min-h-[38px] w-full rounded-lg border border-[#E5DDD0] bg-[#FFFDF9] pl-8 pr-3 text-xs text-[#14241E] focus:border-[#B8652B] focus:outline-none focus:ring-2 focus:ring-[#B8652B]/20"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(globalFilter || sorting.length > 0) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setGlobalFilter('');
                setSorting([]);
              }}
            >
              Reset
            </Button>
          )}
          {table.getAllLeafColumns().map((col) => (
            <label key={col.id} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700">
              <input
                type="checkbox"
                checked={col.getIsVisible()}
                onChange={col.getToggleVisibilityHandler()}
              />
              <span>{col.id}</span>
            </label>
          ))}
          <Button size="sm" variant="secondary" onClick={handleExportCsv} disabled={data.length === 0}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Safe CSV</span>
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th key={header.id} className="px-3 py-2">
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                    >
                      <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length || 1} className="px-4 py-8 text-center text-xs text-slate-500">
                  No matching records found.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2.5 text-slate-800">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())} ({table.getFilteredRowModel().rows.length} rows)
        </span>
        <div className="flex items-center gap-2">
          <select
            aria-label="Rows per page"
            value={table.getState().pagination.pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
          >
            {[10, 25, 50].map((sz) => (
              <option key={sz} value={sz}>
                {sz} / page
              </option>
            ))}
          </select>
          <Button size="sm" variant="secondary" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
            Previous
          </Button>
          <Button size="sm" variant="secondary" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
