import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { DynamicFormField } from './productionTypes.js';

function evalCondition(field: DynamicFormField, values: Record<string, unknown>): boolean {
  if (!field.conditionalFieldKey) return true;
  const current = String(values[field.conditionalFieldKey] ?? '');
  const expected = field.conditionalValue ?? '';
  if (field.conditionalOperator === 'not_equals') return current !== expected;
  if (field.conditionalOperator === 'contains') return current.toLowerCase().includes(expected.toLowerCase());
  return current === expected;
}

function evalFormula(formula: string | undefined, values: Record<string, unknown>): string {
  if (!formula) return '';
  try {
    const expr = formula.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, k) => {
      const n = Number(values[k] ?? 0);
      return Number.isNaN(n) ? '0' : String(n);
    });
    if (!/^[0-9+\-*/().\s]+$/.test(expr)) return '';
    // Safe arithmetic-only evaluation
    const res = Function(`"use strict"; return (${expr});`)();
    return Number.isFinite(res) ? String(Number(res.toFixed(4))) : '';
  } catch {
    return '';
  }
}

export function DynamicFormRenderer({
  fields,
  values,
  onChange,
  machines = [],
  items = [],
}: {
  fields: DynamicFormField[];
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  machines?: Array<{ id: string; code: string; name: string }>;
  items?: Array<{ id: string; sku: string; name: string }>;
}) {
  const sorted = [...fields].sort((a, b) => a.displayOrder - b.displayOrder);

  function setVal(key: string, val: unknown) {
    onChange({ ...values, [key]: val });
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {sorted.map((f) => {
        if (!evalCondition(f, values)) return null;

        if (f.type === 'section_heading') {
          return (
            <div key={f.key} className="sm:col-span-2 border-b border-[#E5DDD0] pb-1 pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#064E3B]">{f.label}</h4>
            </div>
          );
        }

        if (f.type === 'info_text') {
          return (
            <div key={f.key} className="sm:col-span-2 rounded-lg border border-[#E5DDD0] bg-[#FDF4EC] px-3 py-2 text-xs text-[#9A4D1A]">
              {f.helpText || f.label}
            </div>
          );
        }

        if (f.type === 'repeatable_table') {
          const cols = f.repeatableColumns && f.repeatableColumns.length > 0 ? f.repeatableColumns : ['Parameter', 'Value'];
          const rows = Array.isArray(values[f.key]) ? (values[f.key] as Array<Record<string, string>>) : [];
          return (
            <div key={f.key} className="sm:col-span-2 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#14241E]">{f.label}</span>
                <button
                  type="button"
                  onClick={() => setVal(f.key, [...rows, {}])}
                  className="inline-flex items-center gap-1 rounded bg-[#064E3B] px-2 py-1 text-[11px] font-medium text-[#FAF7F2]"
                >
                  <Plus className="h-3 w-3" /> Add Row
                </button>
              </div>
              <div className="space-y-1.5">
                {rows.map((r, rIdx) => (
                  <div key={rIdx} className="flex flex-wrap items-center gap-1.5">
                    {cols.map((col) => (
                      <input
                        key={col}
                        placeholder={col}
                        value={r[col] ?? ''}
                        onChange={(e) => {
                          const next = [...rows];
                          next[rIdx] = { ...r, [col]: e.target.value };
                          setVal(f.key, next);
                        }}
                        className="flex-1 rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => setVal(f.key, rows.filter((_, i) => i !== rIdx))}
                      className="rounded p-1 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        const isReq = Boolean(f.required || (f.conditionalRequired && f.conditionalFieldKey && evalCondition(f, values)));
        const val = f.type === 'calculated' ? evalFormula(f.formula, values) : values[f.key] ?? f.defaultValue ?? '';

        return (
          <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-semibold text-[#14241E]">
              {f.label} {f.unit ? `(${f.unit})` : ''}
              {isReq && <span className="ml-1 text-rose-600">*</span>}
            </label>

            {f.type === 'textarea' ? (
              <textarea
                rows={2}
                value={String(val)}
                placeholder={f.placeholder}
                onChange={(e) => setVal(f.key, e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#14241E]"
              />
            ) : f.type === 'dropdown' || f.type === 'yes_no' ? (
              <select
                value={String(val)}
                onChange={(e) => setVal(f.key, e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#14241E]"
              >
                <option value="">Select...</option>
                {(f.type === 'yes_no' ? ['Yes', 'No'] : f.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : f.type === 'machine_select' ? (
              <select
                value={String(val)}
                onChange={(e) => setVal(f.key, e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#14241E]"
              >
                <option value="">Select Machine...</option>
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            ) : f.type === 'product_select' || f.type === 'material_select' ? (
              <select
                value={String(val)}
                onChange={(e) => setVal(f.key, e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#14241E]"
              >
                <option value="">Select Item...</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} — {it.name}
                  </option>
                ))}
              </select>
            ) : f.type === 'checkbox' || f.type === 'toggle' ? (
              <label className="mt-1.5 flex items-center gap-2 text-xs text-[#465952]">
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) => setVal(f.key, e.target.checked)}
                />
                <span>{f.helpText || 'Confirm'}</span>
              </label>
            ) : f.type === 'radio' ? (
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
                {(f.options ?? ['Pass', 'Fail']).map((opt) => (
                  <label key={opt} className="flex items-center gap-1">
                    <input
                      type="radio"
                      name={f.key}
                      checked={String(val) === opt}
                      onChange={() => setVal(f.key, opt)}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : (
              <input
                type={
                  f.type === 'number' || f.type === 'decimal' || f.type === 'currency' || f.type === 'percentage' || f.type === 'measurement'
                    ? 'number'
                    : f.type === 'date'
                      ? 'date'
                      : f.type === 'time'
                        ? 'time'
                        : f.type === 'datetime'
                          ? 'datetime-local'
                          : 'text'
                }
                step={f.type === 'decimal' || f.type === 'currency' ? '0.01' : undefined}
                readOnly={f.type === 'calculated' || f.type === 'readonly'}
                value={String(val)}
                placeholder={f.placeholder}
                onChange={(e) => setVal(f.key, e.target.value)}
                className={`mt-1 w-full rounded-lg border border-[#E5DDD0] px-3 py-2 text-xs text-[#14241E] ${
                  f.type === 'calculated' || f.type === 'readonly' ? 'bg-[#F4EFE6] font-semibold' : 'bg-[#FAF7F2]'
                }`}
              />
            )}
            {f.helpText && f.type !== 'checkbox' && f.type !== 'toggle' && (
              <div className="mt-0.5 text-[10px] text-[#7A8C84]">{f.helpText}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
