import React, { useState } from 'react';
import { Button } from '@custom-erp/ui';
import {
  Play,
  Save,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Database,
  Sliders,
  Eye,
  Lock,
} from 'lucide-react';
import type {
  DatasetDef,
  FilterOperator,
  ReportFilterCondition,
  ReportQueryInput,
} from './reportingTypes.js';

const OPERATORS: Array<{ value: FilterOperator; label: string }> = [
  { value: 'equals', label: 'Equals' },
  { value: 'not_equals', label: 'Not equals' },
  { value: 'contains', label: 'Contains' },
  { value: 'not_contains', label: 'Does not contain' },
  { value: 'starts_with', label: 'Starts with' },
  { value: 'ends_with', label: 'Ends with' },
  { value: 'gt', label: 'Greater than' },
  { value: 'lt', label: 'Less than' },
  { value: 'between', label: 'Between' },
  { value: 'before', label: 'Before date' },
  { value: 'after', label: 'After date' },
  { value: 'is_empty', label: 'Is empty' },
  { value: 'is_not_empty', label: 'Is not empty' },
  { value: 'in', label: 'In list (comma)' },
  { value: 'not_in', label: 'Not in list' },
];

export function ReportBuilderTab({
  datasets,
  selectedDataset,
  onSelectDataset,
  selectedColumns,
  onChangeColumns,
  groupBy,
  onChangeGroupBy,
  sortBy,
  onChangeSortBy,
  filterLogic,
  onChangeFilterLogic,
  conditions,
  onChangeConditions,
  fromDate,
  toDate,
  onChangeFromDate,
  onChangeToDate,
  chartType,
  onChangeChartType,
  reportTitle,
  onChangeReportTitle,
  reportDescription,
  onChangeReportDescription,
  running,
  onRunReport,
  onSaveReport,
}: {
  datasets: DatasetDef[];
  selectedDataset: string;
  onSelectDataset: (key: string) => void;
  selectedColumns: string[];
  onChangeColumns: (cols: string[]) => void;
  groupBy: string;
  onChangeGroupBy: (col: string) => void;
  sortBy: { field: string; direction: 'asc' | 'desc' } | undefined;
  onChangeSortBy: (s: { field: string; direction: 'asc' | 'desc' } | undefined) => void;
  filterLogic: 'AND' | 'OR';
  onChangeFilterLogic: (l: 'AND' | 'OR') => void;
  conditions: ReportFilterCondition[];
  onChangeConditions: (c: ReportFilterCondition[]) => void;
  fromDate: string;
  toDate: string;
  onChangeFromDate: (d: string) => void;
  onChangeToDate: (d: string) => void;
  chartType: 'table' | 'bar' | 'line' | 'pie';
  onChangeChartType: (t: 'table' | 'bar' | 'line' | 'pie') => void;
  reportTitle: string;
  onChangeReportTitle: (t: string) => void;
  reportDescription: string;
  onChangeReportDescription: (d: string) => void;
  running: boolean;
  onRunReport: (query: ReportQueryInput) => void;
  onSaveReport: (visibility: 'PRIVATE' | 'DEPARTMENT' | 'ORGANIZATION') => void;
}) {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [visibility, setVisibility] = useState<'PRIVATE' | 'DEPARTMENT' | 'ORGANIZATION'>('DEPARTMENT');

  const activeDef = datasets.find((d) => d.key === selectedDataset) ?? datasets[0];

  function moveColumn(idx: number, dir: -1 | 1) {
    const next = [...selectedColumns];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    onChangeColumns(next);
  }

  function addFilter() {
    if (!activeDef || activeDef.fields.length === 0) return;
    onChangeConditions([
      ...conditions,
      { field: activeDef.fields[0]!.key, operator: 'equals', value: '' },
    ]);
  }

  function triggerRun() {
    if (!activeDef) return;
    onRunReport({
      dataset: activeDef.key,
      columns: selectedColumns.length > 0 ? selectedColumns : activeDef.allowedColumns.slice(0, 5),
      dateRange: fromDate || toDate ? { from: fromDate || undefined, to: toDate || undefined } : undefined,
      filters: conditions.length > 0 ? { logic: filterLogic, conditions } : undefined,
      sortBy,
      groupBy: groupBy || undefined,
      page: 1,
      pageSize: 25,
    });
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* LEFT PANEL: DATA SOURCE */}
      <div className="space-y-4 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs lg:col-span-3">
        <div className="flex items-center gap-2 border-b border-[#E5DDD0] pb-2.5">
          <Database className="h-4 w-4 text-[#065F46]" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#14241E]">1. Data Source</h2>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#14241E]">Curated Dataset</label>
          <select
            value={activeDef?.key ?? ''}
            onChange={(e) => onSelectDataset(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#14241E]"
          >
            {datasets.map((d) => (
              <option key={d.key} value={d.key}>
                [{d.category}] {d.label}
              </option>
            ))}
          </select>
        </div>

        {activeDef && (
          <>
            <div className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-2.5 text-[11px] text-[#465952]">
              <div className="font-semibold text-[#14241E]">{activeDef.label}</div>
              <p className="mt-1">{activeDef.description}</p>
              <div className="mt-2 inline-flex items-center gap-1 rounded bg-[#FDF4EC] px-2 py-0.5 text-[10px] font-medium text-[#9A4D1A]">
                <Lock className="h-3 w-3" />
                <span>{activeDef.permission}</span>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#14241E]">
                <span>Available Fields ({activeDef.fields.length})</span>
                <button
                  type="button"
                  onClick={() => onChangeColumns(activeDef.allowedColumns)}
                  className="text-[11px] font-medium text-[#9A4D1A] hover:underline"
                >
                  Select all
                </button>
              </div>
              <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                {activeDef.fields.map((fld) => {
                  const checked = selectedColumns.includes(fld.key);
                  return (
                    <label
                      key={fld.key}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-xs transition-colors ${
                        checked
                          ? 'border-[#065F46]/40 bg-emerald-50/60'
                          : 'border-[#E5DDD0] bg-[#FAF7F2] hover:bg-[#F4EFE6]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            onChangeColumns([...selectedColumns, fld.key]);
                          } else {
                            onChangeColumns(selectedColumns.filter((c) => c !== fld.key));
                          }
                        }}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-medium text-[#14241E]">{fld.label}</span>
                          <span className="rounded bg-[#FFFDF9] px-1.5 py-0.5 text-[10px] font-mono text-[#7A8C84] border border-[#E5DDD0]">
                            {fld.type}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-[#7A8C84]">{fld.description}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* CENTER PANEL: REPORT CONFIGURATION */}
      <div className="space-y-4 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs lg:col-span-6">
        <div className="flex items-center gap-2 border-b border-[#E5DDD0] pb-2.5">
          <Sliders className="h-4 w-4 text-[#B8652B]" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#14241E]">2. Columns, Grouping &amp; Filters</h2>
        </div>

        {/* Column Order */}
        <div>
          <div className="mb-1.5 text-xs font-semibold text-[#14241E]">
            Selected Columns &amp; Order ({selectedColumns.length})
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-2.5">
            {selectedColumns.map((col, idx) => {
              const meta = activeDef?.fields.find((f) => f.key === col);
              return (
                <div
                  key={col}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs text-[#14241E]"
                >
                  <span className="font-medium">{meta?.label ?? col}</span>
                  <button type="button" onClick={() => moveColumn(idx, -1)} aria-label="Move left" className="text-[#7A8C84] hover:text-[#14241E]">
                    <ArrowUp className="h-3 w-3 -rotate-90" />
                  </button>
                  <button type="button" onClick={() => moveColumn(idx, 1)} aria-label="Move right" className="text-[#7A8C84] hover:text-[#14241E]">
                    <ArrowDown className="h-3 w-3 -rotate-90" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Date Range, Group By, Sort By */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Date Range (From)</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => onChangeFromDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Date Range (To)</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => onChangeToDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Group By (Subtotals)</label>
            <select
              value={groupBy}
              onChange={(e) => onChangeGroupBy(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
            >
              <option value="">No grouping</option>
              {activeDef?.fields
                .filter((f) => f.groupable)
                .map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Sort By</label>
            <div className="mt-1 flex gap-1.5">
              <select
                value={sortBy?.field ?? ''}
                onChange={(e) =>
                  onChangeSortBy(
                    e.target.value
                      ? { field: e.target.value, direction: sortBy?.direction ?? 'desc' }
                      : undefined,
                  )
                }
                className="flex-1 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
              >
                <option value="">Default order</option>
                {activeDef?.fields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
              {sortBy && (
                <select
                  value={sortBy.direction}
                  onChange={(e) =>
                    onChangeSortBy({ ...sortBy, direction: e.target.value as 'asc' | 'desc' })
                  }
                  className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs text-[#14241E]"
                >
                  <option value="desc">Desc</option>
                  <option value="asc">Asc</option>
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Advanced AND/OR Filters */}
        <div className="space-y-2.5 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#14241E]">Advanced Filters</span>
              <select
                value={filterLogic}
                onChange={(e) => onChangeFilterLogic(e.target.value as 'AND' | 'OR')}
                className="rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-0.5 text-[11px] font-semibold text-[#064E3B]"
              >
                <option value="AND">Match ALL (AND)</option>
                <option value="OR">Match ANY (OR)</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              {conditions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeConditions([])}
                  className="text-[11px] font-medium text-[#9A4D1A] hover:underline"
                >
                  Clear all
                </button>
              )}
              <Button variant="secondary" size="sm" onClick={addFilter}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Condition</span>
              </Button>
            </div>
          </div>

          {conditions.length === 0 ? (
            <p className="text-[11px] text-[#7A8C84]">
              No active filter conditions. Add a condition to filter server-side results.
            </p>
          ) : (
            <div className="space-y-2">
              {conditions.map((c, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2">
                  <select
                    value={c.field}
                    onChange={(e) => {
                      const next = [...conditions];
                      next[idx] = { ...c, field: e.target.value };
                      onChangeConditions(next);
                    }}
                    className="rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                  >
                    {activeDef?.fields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={c.operator}
                    onChange={(e) => {
                      const next = [...conditions];
                      next[idx] = { ...c, operator: e.target.value as FilterOperator };
                      onChangeConditions(next);
                    }}
                    className="rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                  >
                    {OPERATORS.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                  {c.operator !== 'is_empty' && c.operator !== 'is_not_empty' && (
                    <input
                      value={c.value ?? ''}
                      onChange={(e) => {
                        const next = [...conditions];
                        next[idx] = { ...c, value: e.target.value };
                        onChangeConditions(next);
                      }}
                      placeholder="Value..."
                      className="min-w-[110px] flex-1 rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                    />
                  )}
                  {c.operator === 'between' && (
                    <input
                      value={c.valueTo ?? ''}
                      onChange={(e) => {
                        const next = [...conditions];
                        next[idx] = { ...c, valueTo: e.target.value };
                        onChangeConditions(next);
                      }}
                      placeholder="To..."
                      className="w-24 rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onChangeConditions(conditions.filter((_, i) => i !== idx))}
                    aria-label="Remove condition"
                    className="rounded p-1 text-[#7A8C84] hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT PANEL: PREVIEW & SETTINGS */}
      <div className="space-y-4 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs lg:col-span-3">
        <div className="flex items-center gap-2 border-b border-[#E5DDD0] pb-2.5">
          <Eye className="h-4 w-4 text-[#065F46]" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#14241E]">3. Output &amp; Settings</h2>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#14241E]">Report Title</label>
          <input
            value={reportTitle}
            onChange={(e) => onChangeReportTitle(e.target.value)}
            placeholder={activeDef?.label ?? 'Custom Report'}
            className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#14241E]">Description</label>
          <textarea
            rows={2}
            value={reportDescription}
            onChange={(e) => onChangeReportDescription(e.target.value)}
            placeholder="Optional business notes..."
            className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Default View</label>
            <select
              value={chartType}
              onChange={(e) => onChangeChartType(e.target.value as 'table' | 'bar' | 'line' | 'pie')}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs"
            >
              <option value="table">Data Table</option>
              <option value="bar">Bar Chart</option>
              <option value="line">Trend Line</option>
              <option value="pie">Donut Chart</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">PDF Layout</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs"
            >
              <option value="landscape">A4 Landscape</option>
              <option value="portrait">A4 Portrait</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#14241E]">Save Visibility</label>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as 'PRIVATE' | 'DEPARTMENT' | 'ORGANIZATION')}
            className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs"
          >
            <option value="PRIVATE">Private (Only Me)</option>
            <option value="DEPARTMENT">Department Team</option>
            <option value="ORGANIZATION">Organization-Wide</option>
          </select>
        </div>

        <div className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-2.5 text-[11px] text-[#465952]">
          <div><strong>Dataset:</strong> {activeDef?.label}</div>
          <div><strong>Columns:</strong> {selectedColumns.length} selected</div>
          <div><strong>Grouping:</strong> {groupBy || 'None'}</div>
          <div><strong>Filters:</strong> {conditions.length} active</div>
        </div>

        <div className="space-y-2 pt-1">
          <Button variant="primary" className="w-full" onClick={triggerRun} disabled={running}>
            <Play className="h-4 w-4" />
            <span>{running ? 'Running Query...' : 'Run Report'}</span>
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => onSaveReport(visibility)}
          >
            <Save className="h-4 w-4" />
            <span>Save Configuration</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
