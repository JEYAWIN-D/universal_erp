import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@custom-erp/ui';
import { apiFetch } from '../../lib/api.js';

interface CustomFieldDefDTO {
  id: string;
  fieldKey: string;
  label: string;
  fieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'BOOL' | 'REF';
  isRequired: boolean;
}

/**
 * Tier 3 Dynamic Custom Field Renderer (D-3).
 */
export function DynamicCustomFields({
  token,
  entityType,
  entityId,
}: {
  token: string;
  entityType: string;
  entityId?: string;
}) {
  const [values, setValues] = useState<Record<string, string | boolean>>({});

  const defsQuery = useQuery({
    queryKey: ['custom-fields', entityType],
    queryFn: () => apiFetch<CustomFieldDefDTO[]>(`/api/v1/config/custom-fields/${entityType}`, { token }),
    enabled: Boolean(token),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/config/custom-field-values/${entityType}/${entityId}`, {
        method: 'PUT',
        token,
        body: JSON.stringify({
          values: (defsQuery.data?.data ?? []).map((d) => {
            const raw = values[d.id];
            return {
              definitionId: d.id,
              ...(d.fieldType === 'TEXT' ? { valueText: String(raw ?? '') } : {}),
              ...(d.fieldType === 'NUMBER' ? { valueNumber: String(raw ?? '0') } : {}),
              ...(d.fieldType === 'BOOL' ? { valueBool: Boolean(raw) } : {}),
            };
          }),
        }),
      }),
  });

  const defs = defsQuery.data?.data ?? [];
  if (defs.length === 0) return null;

  return (
    <div className="space-y-3 border-t border-slate-200 pt-3">
      <div className="text-xs font-semibold uppercase text-slate-500">Custom Fields ({entityType})</div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {defs.map((d) => (
          <div key={d.id}>
            <label className="block text-xs font-medium text-slate-700">
              {d.label} {d.isRequired ? '*' : ''}
            </label>
            {d.fieldType === 'BOOL' ? (
              <input
                type="checkbox"
                checked={Boolean(values[d.id])}
                onChange={(e) => setValues({ ...values, [d.id]: e.target.checked })}
                className="mt-2 h-4 w-4"
              />
            ) : (
              <input
                type={d.fieldType === 'NUMBER' ? 'number' : d.fieldType === 'DATE' ? 'date' : 'text'}
                value={String(values[d.id] ?? '')}
                onChange={(e) => setValues({ ...values, [d.id]: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm"
              />
            )}
          </div>
        ))}
      </div>
      {entityId && (
        <Button size="sm" variant="secondary" onClick={() => saveMutation.mutate()}>
          Save Custom Fields
        </Button>
      )}
    </div>
  );
}
