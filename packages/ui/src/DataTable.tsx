import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Printer, RefreshCw, Columns3, Search } from 'lucide-react';
import { Button } from './primitives.js';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T extends { id: string }> {
  rows: T[];
  columns: DataTableColumn<T>[];
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  filterSlot?: React.ReactNode;
  onRefresh?: () => void;
  onPrint?: () => void;
  exportFilename?: string;
  selectable?: boolean;
  onRowClick?: (row: T) => void;
  selectedId?: string | null;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  loading,
  error,
  emptyMessage = 'No records found.',
  searchPlaceholder = 'Search records...',
  searchFilter,
  filterSlot,
  onRefresh,
  onPrint,
  exportFilename,
  selectable = false,
  onRowClick,
  selectedId,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);
  const [showColMenu, setShowColMenu] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.includes(c.key)),
    [columns, hiddenCols],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = q && searchFilter ? rows.filter((r) => searchFilter(r, q)) : rows;
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        list = [...list].sort((a, b) => {
          const av = col.sortValue!(a);
          const bv = col.sortValue!(b);
          const cmp = av < bv ? -1 : av > bv ? 1 : 0;
          return sortDir === 'asc' ? cmp : -cmp;
        });
      }
    }
    return list;
  }, [rows, query, searchFilter, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  function handleExportCsv() {
    if (!exportFilename) return;
    const safeCsv = (val: unknown) => {
      const s = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const headers = visibleColumns.map((c) => safeCsv(c.header)).join(',');
    const lines = filtered.map((r) =>
      visibleColumns
        .map((c) => safeCsv(c.exportValue ? c.exportValue(r) : ''))
        .join(','),
    );
    const blob = new Blob([[headers, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFilename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {searchFilter && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                className="w-56 rounded-lg border border-[#E5DDD0] bg-[#FFFDF9] py-1.5 pl-8 pr-2.5 text-sm text-[#14241E] placeholder:text-[#73827C] focus:border-[#B8652B] focus:outline-none focus:ring-2 focus:ring-[#B8652B]/20"
              />
            </div>
          )}
          {filterSlot}
          {(query || sortKey) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery('');
                setSortKey(null);
                setPage(1);
              }}
            >
              Reset
            </Button>
          )}
        </div>

        <div className="relative flex flex-wrap items-center gap-1.5">
          {selectable && selectedIds.length > 0 && (
            <span className="rounded-full bg-[#FDF4EC] px-2.5 py-1 text-xs font-medium text-[#9A4D1A]">
              {selectedIds.length} selected
            </span>
          )}
          <Button size="sm" variant="ghost" onClick={() => setShowColMenu((v) => !v)} title="Column visibility">
            <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Columns</span>
          </Button>
          {showColMenu && (
            <div className="absolute right-0 top-9 z-20 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              {columns.map((c) => (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={!hiddenCols.includes(c.key)}
                    onChange={(e) =>
                      setHiddenCols((prev) =>
                        e.target.checked ? prev.filter((k) => k !== c.key) : [...prev, c.key],
                      )
                    }
                  />
                  <span>{c.header}</span>
                </label>
              ))}
            </div>
          )}
          {exportFilename && (
            <Button size="sm" variant="secondary" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
            </Button>
          )}
          {onPrint && (
            <Button size="sm" variant="secondary" onClick={onPrint}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Print</span>
            </Button>
          )}
          {onRefresh && (
            <Button size="sm" variant="ghost" onClick={onRefresh} title="Refresh">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading records...
        </div>
      ) : paged.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
          {emptyMessage}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                {selectable && (
                  <th className="w-8 px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all rows"
                      checked={paged.length > 0 && paged.every((r) => selectedIds.includes(r.id))}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? paged.map((r) => r.id) : [])
                      }
                    />
                  </th>
                )}
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3 py-2.5 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (sortKey === col.key) {
                            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                          } else {
                            setSortKey(col.key);
                            setSortDir('asc');
                          }
                        }}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        <span>{col.header}</span>
                        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onRowClick?.(row)}
                  className={`${onRowClick ? 'cursor-pointer hover:bg-slate-50' : ''} ${
                    selectedId === row.id ? 'bg-blue-50/70' : ''
                  }`}
                >
                  {selectable && (
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select row ${row.id}`}
                        checked={selectedIds.includes(row.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, row.id] : prev.filter((id) => id !== row.id),
                          )
                        }
                      />
                    </td>
                  )}
                  {visibleColumns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3 py-2.5 ${col.align === 'right' ? 'text-right tabular-nums' : ''}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div>
          Showing <strong className="tabular-nums">{paged.length}</strong> of{' '}
          <strong className="tabular-nums">{filtered.length}</strong> records
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
          >
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
          <Button size="sm" variant="ghost" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Prev
          </Button>
          <span className="tabular-nums">
            Page {safePage} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
