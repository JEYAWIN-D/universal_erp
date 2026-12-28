import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { FileText, Plus, Printer } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface TemplateDTO {
  id: string;
  code: string;
  name: string;
  category: string;
  language: string;
  pageSize: string;
  htmlTemplate: string;
}

interface GeneratedDocDTO {
  id: string;
  documentNumber: string;
  sourceDocType: string;
  renderedContent: string;
  generatedAt: string;
}

export function DocumentStudioWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState('EMP-APPT-01');
  const [name, setName] = useState('Appointment Letter');
  const [category, setCategory] = useState('HRMS');
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [htmlTemplate, setHtmlTemplate] = useState(
    '<h2>{{company_name}}</h2><p>Ref: {{document_number}} | Date: {{document_date}}</p><p>Dear {{employee_name}}, welcome to {{factory_name}}.</p>',
  );
  const [selectedTplId, setSelectedTplId] = useState('');
  const [companyName, setCompanyName] = useState('DASA TECH Manufacturing');
  const [employeeName, setEmployeeName] = useState('Arun Kumar');
  const [factoryName, setFactoryName] = useState('FACTORY-01');
  const [previewDoc, setPreviewDoc] = useState<GeneratedDocDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const templatesQuery = useQuery({
    queryKey: ['doc-studio-templates'],
    queryFn: () => apiFetch<TemplateDTO[]>('/api/v1/document-studio/templates', { token }),
    enabled: Boolean(token),
  });

  const generatedQuery = useQuery({
    queryKey: ['doc-studio-generated'],
    queryFn: () => apiFetch<GeneratedDocDTO[]>('/api/v1/document-studio/generated', { token }),
    enabled: Boolean(token),
  });

  const createTemplate = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/document-studio/templates', {
        method: 'POST',
        token,
        body: JSON.stringify({ code, name, category, language, pageSize: 'A4', htmlTemplate }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['doc-studio-templates'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to save template.'),
  });

  const templates = templatesQuery.data?.data ?? [];
  const effectiveTplId = selectedTplId || templates[0]?.id || '';

  const renderDoc = useMutation({
    mutationFn: () =>
      apiFetch<GeneratedDocDTO>('/api/v1/document-studio/render', {
        method: 'POST',
        token,
        body: JSON.stringify({
          templateId: effectiveTplId,
          sourceDocType: category,
          placeholders: {
            company_name: companyName,
            employee_name: employeeName,
            factory_name: factoryName,
          },
        }),
      }),
    onSuccess: (res) => {
      setError(null);
      setPreviewDoc(res.data);
      void queryClient.invalidateQueries({ queryKey: ['doc-studio-generated'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Render failed.'),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Document Studio</h1>
        <p className="text-sm text-slate-600">
          Centralized template engine with safe placeholders (English &amp; Tamil), unique numbering, and print preview.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Design Document Template">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Template Name"
              className="min-h-[44px] sm:col-span-2 rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'ta')}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="en">English (en)</option>
              <option value="ta">Tamil (ta)</option>
            </select>
          </div>
          <textarea
            rows={4}
            value={htmlTemplate}
            onChange={(e) => setHtmlTemplate(e.target.value)}
            className="mt-2 w-full rounded-[6px] border border-slate-200 p-2.5 font-mono text-xs"
          />
          <Button className="mt-2 min-h-[44px]" disabled={!code || !name} onClick={() => createTemplate.mutate()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Save Template</span>
          </Button>
        </Card>

        <Card title="Generate & Print Document">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={effectiveTplId}
              onChange={(e) => setSelectedTplId(e.target.value)}
              className="min-h-[44px] sm:col-span-2 rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="">Select Template</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name} ({t.language})
                </option>
              ))}
            </select>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Company Name"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={employeeName}
              onChange={(e) => setEmployeeName(e.target.value)}
              placeholder="Employee / Party Name"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={factoryName}
              onChange={(e) => setFactoryName(e.target.value)}
              placeholder="Factory Name"
              className="min-h-[44px] sm:col-span-2 rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <div className="mt-3 flex gap-2">
            <Button className="min-h-[44px]" disabled={!effectiveTplId} onClick={() => renderDoc.mutate()}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Generate Document</span>
            </Button>
            {previewDoc && (
              <Button variant="secondary" className="min-h-[44px]" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print</span>
              </Button>
            )}
          </div>
          {previewDoc && (
            <div className="mt-3 rounded border border-slate-200 bg-white p-4 text-sm">
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1 text-xs">
                <span className="font-mono font-semibold">{previewDoc.documentNumber}</span>
                <StatusBadge status="GENERATED" />
              </div>
              <div dangerouslySetInnerHTML={{ __html: previewDoc.renderedContent }} />
            </div>
          )}
        </Card>
      </div>

      <Card title={`Generated Documents Archive (${generatedQuery.data?.data?.length ?? 0})`}>
        <div className="divide-y divide-slate-200 text-xs">
          {(generatedQuery.data?.data ?? []).map((d) => (
            <div key={d.id} className="flex items-center justify-between py-2">
              <span className="font-mono font-semibold text-slate-900">{d.documentNumber}</span>
              <span className="text-slate-600">{d.sourceDocType}</span>
              <span className="font-mono text-slate-500">{new Date(d.generatedAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
