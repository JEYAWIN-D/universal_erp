import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface WorkflowMatrixStep {
  stepOrder: number;
  requiredPermission: string;
  roleLabel: string;
  slaHours: number;
}

interface WorkflowMatrixRule {
  id: string;
  documentType: string;
  label: string;
  module: string;
  minAmount: string;
  maxAmount: string | null;
  makerChecker: boolean;
  active: boolean;
  steps: WorkflowMatrixStep[];
}

interface MatrixResponse {
  configVersionId: string | null;
  versionNo: number;
  rules: WorkflowMatrixRule[];
  transitions: Record<string, string[]>;
  roles: Array<{ id: string; code: string; name: string; permissions: string[] }>;
  stats: Array<{ documentType: string; status: string; count: number }>;
}

export function WorkflowMatrix({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [rules, setRules] = useState<WorkflowMatrixRule[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matrixQuery = useQuery({
    queryKey: ['workflow-matrix'],
    queryFn: () => apiFetch<MatrixResponse>('/api/v1/approvals/matrix', { token }),
    enabled: Boolean(token),
  });

  useEffect(() => {
    if (matrixQuery.data?.data?.rules) {
      setRules(matrixQuery.data.data.rules);
    }
  }, [matrixQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/approvals/matrix', {
        method: 'PUT',
        token,
        body: JSON.stringify({ rules }),
      }),
    onSuccess: () => {
      setError(null);
      setMessage('Workflow matrix saved to active Configuration Version.');
      void queryClient.invalidateQueries({ queryKey: ['workflow-matrix'] });
    },
    onError: (err) => {
      setMessage(null);
      setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to save workflow matrix.');
    },
  });

  const matrix = matrixQuery.data?.data;
  const transitions = matrix?.transitions ?? {};
  const stats = matrix?.stats ?? [];

  function addRule() {
    setRules((prev) => [
      ...prev,
      {
        id: `wf-custom-${Date.now()}`,
        documentType: 'SALES_ORDER',
        label: 'New Approval Rule',
        module: 'Sales & CRM',
        minAmount: '0',
        maxAmount: null,
        makerChecker: true,
        active: true,
        steps: [
          {
            stepOrder: 1,
            requiredPermission: 'sales.orders.sales_order.create',
            roleLabel: 'Department Manager',
            slaHours: 24,
          },
        ],
      },
    ]);
  }

  function updateRule(idx: number, patch: Partial<WorkflowMatrixRule>) {
    setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function addStep(ruleIdx: number) {
    setRules((prev) =>
      prev.map((r, i) => {
        if (i !== ruleIdx) return r;
        return {
          ...r,
          steps: [
            ...r.steps,
            {
              stepOrder: r.steps.length + 1,
              requiredPermission: 'procurement.orders.purchase_order.approve',
              roleLabel: 'Next Approver',
              slaHours: 24,
            },
          ],
        };
      }),
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Approval Workflow Matrix</h2>
          <p className="text-sm text-slate-600">
            Configure multi-step approval thresholds, SLA hours, and maker-checker enforcement per document type.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={addRule}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Rule</span>
          </Button>
          <Button size="sm" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saveMutation.isPending ? 'Saving...' : 'Save Matrix'}</span>
          </Button>
        </div>
      </div>

      {message && (
        <div className="rounded-[6px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Enforced Document State Machine" className="lg:col-span-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {Object.entries(transitions).map(([from, targets]) => (
              <div key={from} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs">
                <StatusBadge status={from} />
                <span className="text-slate-500">
                  {targets.length > 0 ? `→ ${targets.join(', ')}` : 'Terminal state'}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Live Approval Queue Summary">
          {stats.length === 0 ? (
            <p className="text-sm text-slate-600">No approval instances recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {stats.map((s) => (
                <div key={`${s.documentType}-${s.status}`} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{s.documentType}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={s.status} />
                    <span className="font-mono font-semibold text-slate-900">{s.count}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title={`Configured Approval Rules (${rules.length})`}>
        <div className="space-y-4">
          {rules.map((rule, idx) => (
            <div key={rule.id} className="rounded-[6px] border border-slate-200 p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600">Rule Label</label>
                  <input
                    value={rule.label}
                    onChange={(e) => updateRule(idx, { label: e.target.value })}
                    className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Document Type</label>
                  <input
                    value={rule.documentType}
                    onChange={(e) => updateRule(idx, { documentType: e.target.value })}
                    className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Min Amount</label>
                  <input
                    value={rule.minAmount}
                    onChange={(e) => updateRule(idx, { minAmount: e.target.value })}
                    className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Max Amount</label>
                  <input
                    value={rule.maxAmount ?? ''}
                    placeholder="No limit"
                    onChange={(e) => updateRule(idx, { maxAmount: e.target.value || null })}
                    className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div className="flex items-end justify-between gap-2 pb-1">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={rule.makerChecker}
                      onChange={(e) => updateRule(idx, { makerChecker: e.target.checked })}
                    />
                    <ShieldCheck className="h-3.5 w-3.5 text-[#1F4E9D]" aria-hidden="true" />
                    <span>Maker-Checker</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label="Remove rule"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Approval Steps ({rule.steps.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => addStep(idx)}
                    className="text-xs font-medium text-[#1F4E9D] hover:underline"
                  >
                    + Add Step
                  </button>
                </div>
                {rule.steps.map((step, sIdx) => (
                  <div key={step.stepOrder} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      value={step.roleLabel}
                      onChange={(e) => {
                        const steps = rule.steps.map((st, si) =>
                          si === sIdx ? { ...st, roleLabel: e.target.value } : st,
                        );
                        updateRule(idx, { steps });
                      }}
                      placeholder="Approver Role"
                      className="rounded border border-slate-200 px-2.5 py-1 text-xs"
                    />
                    <input
                      value={step.requiredPermission}
                      onChange={(e) => {
                        const steps = rule.steps.map((st, si) =>
                          si === sIdx ? { ...st, requiredPermission: e.target.value } : st,
                        );
                        updateRule(idx, { steps });
                      }}
                      placeholder="Permission Key"
                      className="sm:col-span-2 rounded border border-slate-200 px-2.5 py-1 font-mono text-xs"
                    />
                    <input
                      type="number"
                      value={step.slaHours}
                      onChange={(e) => {
                        const steps = rule.steps.map((st, si) =>
                          si === sIdx ? { ...st, slaHours: Number(e.target.value) || 24 } : st,
                        );
                        updateRule(idx, { steps });
                      }}
                      placeholder="SLA Hours"
                      className="rounded border border-slate-200 px-2.5 py-1 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
