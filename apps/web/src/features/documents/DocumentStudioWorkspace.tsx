import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, PageHeader, StatusBadge } from '@custom-erp/ui';
import { FileText, Plus, Printer, Pencil, Trash2, Upload, Sparkles } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface BrandingDetails {
  companyName?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  signatoryName?: string;
  signatoryTitle?: string;
}

interface TemplateDTO {
  id: string;
  code: string;
  name: string;
  category: string;
  language: string;
  pageSize: string;
  htmlTemplate: string;
  logoDataUrl?: string | null;
  signatureDataUrl?: string | null;
  sealDataUrl?: string | null;
  companyDetails?: BrandingDetails;
  isActive: boolean;
}

interface GeneratedDocDTO {
  id: string;
  documentNumber: string;
  sourceDocType: string;
  renderedContent: string;
  generatedAt: string;
}

function readImageAsDataUrl(file: File, onLoad: (dataUrl: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') onLoad(reader.result);
  };
  reader.readAsDataURL(file);
}

export function DocumentStudioWorkspace({ token }: { token: string }) {
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('SALES');
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [pageSize, setPageSize] = useState<'A4' | 'A5' | 'THERMAL_80MM'>('A4');
  const [htmlTemplate, setHtmlTemplate] = useState(
    '<h3>{{company_name}}</h3><p>Party: <strong>{{party_name}}</strong></p><p>Items: {{item_summary}}</p><p>Total: <strong>{{total_amount}}</strong></p>',
  );

  // Branding, Logo, Digital Signature & Seal
  const [companyName, setCompanyName] = useState('DASA TECH Manufacturing Pvt Ltd');
  const [address, setAddress] = useState('Plot 14, Industrial Estate, Coimbatore, TN 641021');
  const [gstin, setGstin] = useState('33AABCN1234F1Z5');
  const [phone, setPhone] = useState('+91-422-2401122');
  const [email, setEmail] = useState('info@dasaerp.com');
  const [signatoryName, setSignatoryName] = useState('Authorized Signatory');
  const [signatoryTitle, setSignatoryTitle] = useState('Managing Director');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [sealDataUrl, setSealDataUrl] = useState<string | null>(null);

  // Filter & Generate state
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [selectedTplId, setSelectedTplId] = useState('');
  const [partyName, setPartyName] = useState('HydroFlow Industrial Systems');
  const [employeeName, setEmployeeName] = useState('Arun Kumar');
  const [factoryName, setFactoryName] = useState('FACTORY-01');
  const [itemSummary, setItemSummary] = useState('Industrial Centrifugal Pump 5HP (2 NOS)');
  const [totalAmount, setTotalAmount] = useState('INR 29,000.00');
  const [remarks, setRemarks] = useState('Approved for immediate dispatch.');
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const templatesQuery = useQuery({
    queryKey: ['doc-templates'],
    queryFn: () => apiFetch<TemplateDTO[]>('/api/v1/document-studio/templates', { token }),
    enabled: Boolean(token),
  });

  const generatedQuery = useQuery({
    queryKey: ['doc-generated'],
    queryFn: () => apiFetch<GeneratedDocDTO[]>('/api/v1/document-studio/generated', { token }),
    enabled: Boolean(token),
  });

  const templates = templatesQuery.data?.data ?? [];
  const filteredTemplates = templates.filter((t) => {
    const matchesCat = catFilter === 'ALL' || t.category === catFilter;
    const q = search.trim().toLowerCase();
    const matchesQ = !q || t.code.toLowerCase().includes(q) || t.name.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });
  const activeTplId = selectedTplId || templates[0]?.id || '';

  function resetForm() {
    setEditingId(null);
    setCode('');
    setName('');
    setCategory('SALES');
    setLanguage('en');
    setPageSize('A4');
    setHtmlTemplate(
      '<h3>{{company_name}}</h3><p>Party: <strong>{{party_name}}</strong></p><p>Items: {{item_summary}}</p><p>Total: <strong>{{total_amount}}</strong></p>',
    );
    setLogoDataUrl(null);
    setSignatureDataUrl(null);
    setSealDataUrl(null);
  }

  function loadForEdit(t: TemplateDTO) {
    setEditingId(t.id);
    setCode(t.code);
    setName(t.name);
    setCategory(t.category);
    setLanguage((t.language as 'en' | 'ta') || 'en');
    setPageSize((t.pageSize as 'A4' | 'A5' | 'THERMAL_80MM') || 'A4');
    setHtmlTemplate(t.htmlTemplate);
    setLogoDataUrl(t.logoDataUrl ?? null);
    setSignatureDataUrl(t.signatureDataUrl ?? null);
    setSealDataUrl(t.sealDataUrl ?? null);
    if (t.companyDetails) {
      setCompanyName(t.companyDetails.companyName || 'DASA TECH Manufacturing Pvt Ltd');
      setAddress(t.companyDetails.address || '');
      setGstin(t.companyDetails.gstin || '');
      setPhone(t.companyDetails.phone || '');
      setEmail(t.companyDetails.email || '');
      setSignatoryName(t.companyDetails.signatoryName || 'Authorized Signatory');
      setSignatoryTitle(t.companyDetails.signatoryTitle || '');
    }
    setSelectedTplId(t.id);
  }

  const saveTemplate = useMutation({
    mutationFn: () => {
      const payload = {
        code,
        name,
        category,
        language,
        pageSize,
        htmlTemplate,
        logoDataUrl,
        signatureDataUrl,
        sealDataUrl,
        companyDetails: { companyName, address, gstin, phone, email, signatoryName, signatoryTitle },
      };
      if (editingId) {
        return apiFetch(`/api/v1/document-studio/templates/${editingId}`, {
          method: 'PUT',
          token,
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/api/v1/document-studio/templates', {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setError(null);
      setSuccess(editingId ? 'Template & branding updated.' : 'New document template created.');
      resetForm();
      void qc.invalidateQueries({ queryKey: ['doc-templates'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to save template.'),
  });

  const deleteTemplate = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/document-studio/templates/${id}`, { method: 'DELETE', token }),
    onSuccess: () => {
      setSuccess('Template deleted.');
      if (editingId) resetForm();
      void qc.invalidateQueries({ queryKey: ['doc-templates'] });
    },
  });

  const renderDoc = useMutation({
    mutationFn: () =>
      apiFetch<GeneratedDocDTO>('/api/v1/document-studio/render', {
        method: 'POST',
        token,
        body: JSON.stringify({
          templateId: activeTplId,
          sourceDocType: 'CUSTOM',
          placeholders: {
            party_name: partyName,
            employee_name: employeeName,
            factory_name: factoryName,
            item_summary: itemSummary,
            total_amount: totalAmount,
            remarks,
          },
        }),
      }),
    onSuccess: (res) => {
      setPreviewHtml(res.data.renderedContent);
      setSuccess(`Generated ${res.data.documentNumber} with letterhead, signature & seal.`);
      void qc.invalidateQueries({ queryKey: ['doc-generated'] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Governance & Admin', 'Document Studio']}
        title="Document Studio & Letterhead Designer"
        description="Full CRUD for predefined ERP templates with company logo, address, GSTIN, digital signature, and company seal."
      />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {success}
        </div>
      )}

      {/* Predefined Templates Library (CRUD) */}
      <Card
        title={`Document Templates Library (${filteredTemplates.length})`}
        actions={
          <div className="flex flex-wrap gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or name..."
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
            />
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              {['ALL', 'SALES', 'FINANCE', 'PURCHASE', 'PRODUCTION', 'QC', 'DISPATCH', 'HRMS', 'SECURITY'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTemplates.map((t) => (
            <div
              key={t.id}
              className={`flex flex-col justify-between rounded-xl border p-3.5 transition-all ${
                editingId === t.id ? 'border-indigo-500 bg-indigo-50/40' : 'border-slate-200 hover:border-indigo-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-indigo-700">{t.code}</span>
                  <StatusBadge status={t.category} />
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{t.name}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Page: {t.pageSize} • Lang: {t.language.toUpperCase()}
                  {t.logoDataUrl ? ' • Logo ✓' : ''}
                  {t.signatureDataUrl ? ' • Sign ✓' : ''}
                  {t.sealDataUrl ? ' • Seal ✓' : ''}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setSelectedTplId(t.id)}>
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>Use</span>
                </Button>
                <Button size="sm" variant="secondary" onClick={() => loadForEdit(t)}>
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span>Edit</span>
                </Button>
                <Button size="sm" variant="danger" onClick={() => deleteTemplate.mutate(t.id)}>
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Delete</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Create / Edit Template + Company Branding + Signature + Seal */}
        <Card
          title={editingId ? `Edit Template (${code})` : 'Create / Customize Document Template'}
          actions={
            editingId ? (
              <Button size="sm" variant="ghost" onClick={resetForm}>
                Cancel Edit
              </Button>
            ) : undefined
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (e.g. PO-01)" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono" />
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Template Name" className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-2" />
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                {['SALES', 'FINANCE', 'PURCHASE', 'PRODUCTION', 'QC', 'DISPATCH', 'HRMS', 'SECURITY'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'A4' | 'A5' | 'THERMAL_80MM')} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                <option value="A4">Page Size: A4</option>
                <option value="A5">Page Size: A5</option>
                <option value="THERMAL_80MM">Thermal 80mm</option>
              </select>
              <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'ta')} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                <option value="en">English (en)</option>
                <option value="ta">Tamil (ta)</option>
              </select>
            </div>

            {/* Company Letterhead Details */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="text-xs font-semibold text-slate-700">Company Letterhead &amp; Signatory Details</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Legal Company Name" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs" />
                <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="GSTIN / Tax ID" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs" />
                <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Company Address" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-2" />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs" />
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs" />
                <input value={signatoryName} onChange={(e) => setSignatoryName(e.target.value)} placeholder="Signatory Name" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs" />
                <input value={signatoryTitle} onChange={(e) => setSignatoryTitle(e.target.value)} placeholder="Signatory Designation" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs" />
              </div>

              {/* Image Uploads: Logo, Digital Signature, Company Seal */}
              <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-2 text-center text-[11px] text-slate-600 hover:border-indigo-400">
                  <Upload className="mb-1 h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  <span>{logoDataUrl ? 'Logo Attached ✓' : 'Attach Logo'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && readImageAsDataUrl(e.target.files[0], setLogoDataUrl)} />
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-2 text-center text-[11px] text-slate-600 hover:border-indigo-400">
                  <Upload className="mb-1 h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  <span>{signatureDataUrl ? 'Signature Attached ✓' : 'Digital Signature'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && readImageAsDataUrl(e.target.files[0], setSignatureDataUrl)} />
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-2 text-center text-[11px] text-slate-600 hover:border-indigo-400">
                  <Upload className="mb-1 h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  <span>{sealDataUrl ? 'Company Seal ✓' : 'Company Seal'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && readImageAsDataUrl(e.target.files[0], setSealDataUrl)} />
                </label>
              </div>
            </div>

            <textarea
              value={htmlTemplate}
              onChange={(e) => setHtmlTemplate(e.target.value)}
              rows={4}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
            />
            <Button onClick={() => saveTemplate.mutate()} disabled={!code.trim() || !name.trim()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{editingId ? 'Save Changes' : 'Create Template'}</span>
            </Button>
          </div>
        </Card>

        {/* Generate & Print Document */}
        <Card title="Generate &amp; Print Document">
          <div className="space-y-3">
            <select
              value={activeTplId}
              onChange={(e) => setSelectedTplId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name} ({t.category})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input value={partyName} onChange={(e) => setPartyName(e.target.value)} placeholder="Customer / Vendor Name" className="rounded-lg border border-slate-200 px-3 py-2 text-xs" />
              <input value={employeeName} onChange={(e) => setEmployeeName(e.target.value)} placeholder="Employee / Host Name" className="rounded-lg border border-slate-200 px-3 py-2 text-xs" />
              <input value={factoryName} onChange={(e) => setFactoryName(e.target.value)} placeholder="Plant / Factory" className="rounded-lg border border-slate-200 px-3 py-2 text-xs" />
              <input value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} placeholder="Total Amount" className="rounded-lg border border-slate-200 px-3 py-2 text-xs" />
              <input value={itemSummary} onChange={(e) => setItemSummary(e.target.value)} placeholder="Item / Material Summary" className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-2" />
              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks / Terms" className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-2" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => renderDoc.mutate()} disabled={!activeTplId}>
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Generate Document</span>
              </Button>
              {previewHtml && (
                <Button variant="secondary" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>Print / Save PDF</span>
                </Button>
              )}
            </div>

            {previewHtml && (
              <div
                className="mt-3 rounded-xl border border-slate-300 bg-white p-5 text-sm shadow-sm"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            )}
          </div>
        </Card>
      </div>

      <Card title={`Generated Documents Archive (${generatedQuery.data?.data?.length ?? 0})`}>
        <div className="divide-y divide-slate-100 text-xs">
          {(generatedQuery.data?.data ?? []).map((doc) => (
            <div key={doc.id} className="flex items-center justify-between py-2.5">
              <div>
                <span className="font-mono font-semibold text-indigo-700">{doc.documentNumber}</span>
                <span className="ml-2 text-slate-500">• {doc.sourceDocType} • {doc.generatedAt.slice(0, 16)}</span>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setPreviewHtml(doc.renderedContent)}>
                View &amp; Print
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
