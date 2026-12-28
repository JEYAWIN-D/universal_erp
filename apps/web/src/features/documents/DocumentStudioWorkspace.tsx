import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, PageHeader, StatusBadge } from '@custom-erp/ui';
import { FileText, Plus, Printer, Pencil, Trash2, Upload, Sparkles, Search, Image as ImageIcon, X } from 'lucide-react';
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

const CATEGORIES = ['ALL', 'SALES', 'FINANCE', 'PURCHASE', 'PRODUCTION', 'QC', 'DISPATCH', 'HRMS', 'SECURITY'];

export function DocumentStudioWorkspace({ token }: { token: string }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'library' | 'designer' | 'generate'>('library');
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
    setTab('designer');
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
      setSuccess(editingId ? 'Template & letterhead branding updated.' : 'New document template created.');
      resetForm();
      void qc.invalidateQueries({ queryKey: ['doc-templates'] });
      setTab('library');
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
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to delete template.'),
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
      setError(null);
      setPreviewHtml(res.data.renderedContent);
      setSuccess(`Generated ${res.data.documentNumber} with letterhead, signature & seal.`);
      void qc.invalidateQueries({ queryKey: ['doc-generated'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to generate document.'),
  });

  const queryErrorMsg =
    templatesQuery.error instanceof ApiClientError
      ? templatesQuery.error.problem.detail
      : templatesQuery.isError
        ? 'Unable to load document templates. Ensure API server is running and you have permission.'
        : null;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Governance & Admin', 'Document Studio']}
        title="Document Studio & Letterhead Designer"
        description="Predefined templates for every ERP document with company logo, address, GSTIN, digital signature, and company seal."
        actions={
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant={tab === 'library' ? 'primary' : 'secondary'} onClick={() => setTab('library')}>
              Template Library ({templates.length})
            </Button>
            <Button
              size="sm"
              variant={tab === 'designer' ? 'primary' : 'secondary'}
              onClick={() => {
                if (!editingId) resetForm();
                setTab('designer');
              }}
            >
              {editingId ? `Editing: ${code}` : 'New / Brand Template'}
            </Button>
            <Button size="sm" variant={tab === 'generate' ? 'primary' : 'secondary'} onClick={() => setTab('generate')}>
              Generate &amp; Print ({generatedQuery.data?.data?.length ?? 0})
            </Button>
          </div>
        }
      />

      {(error || queryErrorMsg) && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error || queryErrorMsg}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {success}
        </div>
      )}

      {tab === 'library' && (
        <Card
          title={`Predefined & Custom Templates (${filteredTemplates.length})`}
          actions={
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search template code or name..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
          }
        >
          <div className="mb-4 flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  catFilter === c ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {templatesQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading document templates...</p>
          ) : filteredTemplates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              No templates match your current filter. Click &ldquo;New / Brand Template&rdquo; to create one.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTemplates.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:border-emerald-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-emerald-700">{t.code}</span>
                      <StatusBadge status={t.category} />
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{t.name}</h3>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Page: {t.pageSize} • Language: {t.language.toUpperCase()}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                      <span className={`rounded-full px-2 py-0.5 ${t.logoDataUrl ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {t.logoDataUrl ? 'Logo Attached' : 'Default Header'}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 ${t.signatureDataUrl ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {t.signatureDataUrl ? 'Digital Sign ✓' : 'No Sign'}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 ${t.sealDataUrl ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {t.sealDataUrl ? 'Seal ✓' : 'No Seal'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Button
                      size="sm"
                      onClick={() => {
                        setSelectedTplId(t.id);
                        setTab('generate');
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Use &amp; Print</span>
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => loadForEdit(t)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => deleteTemplate.mutate(t.id)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'designer' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card
            title={editingId ? `Edit Template — ${code}` : 'Template Metadata & Body'}
            actions={
              editingId ? (
                <Button size="sm" variant="ghost" onClick={resetForm}>
                  Cancel Edit
                </Button>
              ) : undefined
            }
          >
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Template Code *</label>
                  <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. PO-STD-01" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Template Name *</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Purchase Order" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Module Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs">
                    {CATEGORIES.filter((c) => c !== 'ALL').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Page Size</label>
                    <select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'A4' | 'A5' | 'THERMAL_80MM')} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                      <option value="A4">A4</option>
                      <option value="A5">A5</option>
                      <option value="THERMAL_80MM">80mm</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Language</label>
                    <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'ta')} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                      <option value="en">English</option>
                      <option value="ta">Tamil</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Document Body HTML (Placeholders: {'{{party_name}}'}, {'{{item_summary}}'}, {'{{total_amount}}'}, {'{{employee_name}}'}, {'{{factory_name}}'})
                </label>
                <textarea
                  value={htmlTemplate}
                  onChange={(e) => setHtmlTemplate(e.target.value)}
                  rows={6}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </div>

              <Button onClick={() => saveTemplate.mutate()} disabled={!code.trim() || !name.trim() || saveTemplate.isPending}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{editingId ? 'Save Template & Branding' : 'Create Template'}</span>
              </Button>
            </div>
          </Card>

          <Card title="Company Letterhead, Logo, Digital Signature &amp; Seal">
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Legal Company Name</label>
                  <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">GSTIN / Tax Registration</label>
                  <input value={gstin} onChange={(e) => setGstin(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Registered Address</label>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Phone</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email</label>
                  <input value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Authorized Signatory Name</label>
                  <input value={signatoryName} onChange={(e) => setSignatoryName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Signatory Designation</label>
                  <input value={signatoryTitle} onChange={(e) => setSignatoryTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                {[
                  { label: 'Company Logo', value: logoDataUrl, setter: setLogoDataUrl },
                  { label: 'Digital Signature', value: signatureDataUrl, setter: setSignatureDataUrl },
                  { label: 'Company Seal', value: sealDataUrl, setter: setSealDataUrl },
                ].map((asset) => (
                  <div key={asset.label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                    <div className="mb-2 text-xs font-semibold text-slate-700">{asset.label}</div>
                    {asset.value ? (
                      <div className="space-y-2">
                        <img src={asset.value} alt={asset.label} className="mx-auto h-14 max-w-full rounded bg-white object-contain p-1" />
                        <button
                          type="button"
                          onClick={() => asset.setter(null)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:underline"
                        >
                          <X className="h-3 w-3" /> Remove
                        </button>
                      </div>
                    ) : (
                      <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white py-3 text-[11px] text-slate-600 hover:border-emerald-400">
                        <ImageIcon className="mb-1 h-4 w-4 text-emerald-600" aria-hidden="true" />
                        <span>Upload Image</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && readImageAsDataUrl(e.target.files[0], asset.setter)}
                        />
                      </label>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'generate' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Fill Document Fields &amp; Generate">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Selected Document Template</label>
                <select
                  value={activeTplId}
                  onChange={(e) => setSelectedTplId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.name} ({t.category})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Customer / Vendor / Visitor Name</label>
                  <input value={partyName} onChange={(e) => setPartyName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Employee / Host Name</label>
                  <input value={employeeName} onChange={(e) => setEmployeeName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Plant / Factory</label>
                  <input value={factoryName} onChange={(e) => setFactoryName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Total Amount</label>
                  <input value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Item / Material Summary</label>
                  <input value={itemSummary} onChange={(e) => setItemSummary(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Remarks / Terms</label>
                  <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button onClick={() => renderDoc.mutate()} disabled={!activeTplId || renderDoc.isPending}>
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
            </div>
          </Card>

          <Card title="Live Document Preview (Letterhead, Signature &amp; Seal)">
            {previewHtml ? (
              <div
                className="rounded-xl border border-slate-300 bg-white p-6 text-sm shadow-sm"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-xs text-slate-500">
                Select a template and click <strong>Generate Document</strong> to preview with letterhead, digital signature, and company seal.
              </div>
            )}
          </Card>

          <Card title={`Generated Documents Archive (${generatedQuery.data?.data?.length ?? 0})`} className="lg:col-span-2">
            <div className="divide-y divide-slate-100 text-xs">
              {(generatedQuery.data?.data ?? []).map((doc) => (
                <div key={doc.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-mono font-semibold text-emerald-700">{doc.documentNumber}</span>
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
      )}
    </div>
  );
}
