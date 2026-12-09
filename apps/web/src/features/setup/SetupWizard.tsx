import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react';
import { apiFetch } from '../../lib/api.js';

const STEPS = [
  'Company Profile',
  'Fiscal Year',
  'Chart of Accounts',
  'Modules & Branch',
  'Admin User',
  'Review & Go-Live',
];

export function SetupWizard({ token }: { token: string }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    companyCode: 'NEPL',
    companyName: 'Nilgiri Estates Pvt Ltd',
    baseCurrency: 'INR',
    timezone: 'Asia/Kolkata',
    fiscalYearCode: 'FY2026-27',
    fiscalYearStart: '2026-04-01T00:00:00.000Z',
    fiscalYearEnd: '2027-03-31T23:59:59.000Z',
    coaTemplateCode: 'IN_STD_COA_V1',
    branchCode: 'HQ',
    branchName: 'Head Office',
    adminEmail: 'admin@nilgiri.example.com',
    adminFullName: 'Estate Administrator',
    adminPassword: '',
  });

  const submitWizard = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/setup/wizard', {
        method: 'POST',
        token,
        body: JSON.stringify(form),
      }),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Client ERP Setup Wizard</h1>
        <p className="text-sm text-slate-600">
          Configure company profile, fiscal year, chart of accounts, branch, and administrator before go-live.
        </p>
      </div>

      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {STEPS.map((label, idx) => (
          <li
            key={label}
            className={`rounded-[6px] border px-2.5 py-2 text-xs font-medium ${
              idx === step
                ? 'border-[#1F4E9D] bg-[#EBF1FA] text-[#1F4E9D]'
                : idx < step
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            {idx + 1}. {label}
          </li>
        ))}
      </ol>

      <Card title={STEPS[step]}>
        {step === 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Company Code</label>
              <input
                value={form.companyCode}
                onChange={(e) => setForm({ ...form, companyCode: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Company Name</label>
              <input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Base Currency</label>
              <input
                value={form.baseCurrency}
                onChange={(e) => setForm({ ...form, baseCurrency: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Timezone</label>
              <input
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Fiscal Year Code</label>
              <input
                value={form.fiscalYearCode}
                onChange={(e) => setForm({ ...form, fiscalYearCode: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2 text-sm text-slate-700">
            <p>Selected Template: <strong>{form.coaTemplateCode}</strong> (marked <em>needs review by a qualified accountant</em>).</p>
          </div>
        )}

        {step === 3 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Primary Branch Code</label>
              <input
                value={form.branchCode}
                onChange={(e) => setForm({ ...form, branchCode: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Primary Branch Name</label>
              <input
                value={form.branchName}
                onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Admin Full Name</label>
              <input
                value={form.adminFullName}
                onChange={(e) => setForm({ ...form, adminFullName: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Admin Email</label>
              <input
                type="email"
                value={form.adminEmail}
                onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Initial Password (min 8 chars)</label>
              <input
                type="password"
                value={form.adminPassword}
                onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-2 text-sm text-slate-700">
            <p><strong>Company:</strong> {form.companyName} ({form.companyCode}) — {form.baseCurrency}</p>
            <p><strong>Fiscal Year:</strong> {form.fiscalYearCode}</p>
            <p><strong>Branch:</strong> {form.branchName} ({form.branchCode})</p>
            <p><strong>Admin:</strong> {form.adminFullName} &lt;{form.adminEmail}&gt;</p>
            {submitWizard.isSuccess && (
              <p className="rounded bg-emerald-50 p-3 text-emerald-800">
                Client ERP workspace provisioned and ready for go-live.
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4">
          <Button
            variant="secondary"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>
              <span>Next</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              disabled={!token || form.adminPassword.length < 8 || submitWizard.isPending}
              onClick={() => submitWizard.mutate()}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Complete Setup &amp; Go Live</span>
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
