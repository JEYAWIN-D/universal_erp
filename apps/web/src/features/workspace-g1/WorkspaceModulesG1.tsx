import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { Plus, FolderKanban, ReceiptIndianRupee, FileText } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

export function WorkspaceModulesG1({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'expenses' | 'projects' | 'documents'>('expenses');
  const [error, setError] = useState<string | null>(null);

  // Project form state
  const [projCode, setProjCode] = useState('');
  const [projName, setProjName] = useState('');
  const [projBudget, setProjBudget] = useState('100000');

  // Document form state
  const [docNo, setDocNo] = useState('');
  const [docTitle, setDocTitle] = useState('');

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });
  const companyId = companiesQuery.data?.data?.[0]?.id ?? '';

  const expensesQuery = useQuery({
    queryKey: ['g1-expenses'],
    queryFn: () =>
      apiFetch<Array<{ id: string; documentNumber: string; category: string; amount: string; currencyCode: string; status: StatusKind }>>('/api/v1/expenses', { token }),
    enabled: Boolean(token),
  });

  const projectsQuery = useQuery({
    queryKey: ['g1-projects'],
    queryFn: () =>
      apiFetch<Array<{ id: string; code: string; name: string; budgetAmount: string; status: string; tasks: unknown[] }>>('/api/v1/projects', { token }),
    enabled: Boolean(token),
  });

  const docsQuery = useQuery({
    queryKey: ['g1-documents'],
    queryFn: () =>
      apiFetch<Array<{ id: string; documentNumber: string; title: string; category: string; versionNo: number; ownerModule: string }>>('/api/v1/documents', { token }),
    enabled: Boolean(token),
  });

  const createProject = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/projects', {
        method: 'POST',
        token,
        body: JSON.stringify({ companyId, code: projCode, name: projName, budgetAmount: projBudget }),
      }),
    onSuccess: () => {
      setProjCode('');
      setProjName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['g1-projects'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create project.'),
  });

  const registerDoc = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/documents', {
        method: 'POST',
        token,
        body: JSON.stringify({
          documentNumber: docNo,
          category: 'POLICY',
          title: docTitle,
          ownerModule: 'org',
        }),
      }),
    onSuccess: () => {
      setDocNo('');
      setDocTitle('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['g1-documents'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to register document.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Expenses, Projects &amp; Document Register</h1>
          <p className="text-sm text-slate-600">
            Modules 14–18: Expense Claims, Project Budgets &amp; Timesheets, Maintenance, Leave, and Versioned Documents.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === 'expenses' ? 'primary' : 'secondary'} onClick={() => setTab('expenses')}>
            <ReceiptIndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Expenses</span>
          </Button>
          <Button size="sm" variant={tab === 'projects' ? 'primary' : 'secondary'} onClick={() => setTab('projects')}>
            <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Projects</span>
          </Button>
          <Button size="sm" variant={tab === 'documents' ? 'primary' : 'secondary'} onClick={() => setTab('documents')}>
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Documents</span>
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {tab === 'expenses' && (
        <Card title="Expense Claims">
          {(expensesQuery.data?.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-600">No expense claims submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-200 text-sm">
              {(expensesQuery.data?.data ?? []).map((ex) => (
                <div key={ex.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-mono font-medium">{ex.documentNumber}</span>
                    <span className="ml-3 text-slate-600">{ex.category}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums font-medium">{ex.currencyCode} {ex.amount}</span>
                    <StatusBadge status={ex.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'projects' && (
        <div className="space-y-4">
          <Card title="Create Project">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input value={projCode} onChange={(e) => setProjCode(e.target.value)} placeholder="Code (e.g. PRJ-01)" className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm" />
              <input value={projName} onChange={(e) => setProjName(e.target.value)} placeholder="Project Name" className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm" />
              <input type="number" value={projBudget} onChange={(e) => setProjBudget(e.target.value)} placeholder="Budget" className="rounded-[6px] border border-slate-200 px-3 py-2 text-right text-sm tabular-nums" />
              <Button onClick={() => createProject.mutate()} disabled={!companyId || !projCode || !projName}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Project</span>
              </Button>
            </div>
          </Card>

          <Card title="Active Projects">
            {(projectsQuery.data?.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-600">No projects created yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 text-sm">
                {(projectsQuery.data?.data ?? []).map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-mono font-medium">{p.code}</span>
                      <span className="ml-3 text-slate-900">{p.name}</span>
                    </div>
                    <span className="text-xs text-slate-600">Budget: <strong className="tabular-nums">{p.budgetAmount}</strong> • Tasks: {p.tasks.length}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-4">
          <Card title="Register Versioned Document">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input value={docNo} onChange={(e) => setDocNo(e.target.value)} placeholder="Document # (e.g. DOC-ISO-01)" className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm" />
              <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document Title" className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm" />
              <Button onClick={() => registerDoc.mutate()} disabled={!docNo || !docTitle}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Register Version</span>
              </Button>
            </div>
          </Card>

          <Card title="Document Register">
            {(docsQuery.data?.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-600">No documents registered yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 text-sm">
                {(docsQuery.data?.data ?? []).map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-mono font-medium">{d.documentNumber}</span>
                      <span className="ml-3 text-slate-900">{d.title}</span>
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium">v{d.versionNo} • {d.category}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
