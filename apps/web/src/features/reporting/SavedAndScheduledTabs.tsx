import React, { useState } from 'react';
import { Button, Card } from '@custom-erp/ui';
import { Play, Trash2, CalendarClock, Lock, CheckCircle2, Plus } from 'lucide-react';
import type { DatasetDef, SavedReportConfig, ScheduledReportConfig } from './reportingTypes.js';

export function SavedReportsTab({
  savedReports,
  onRunSaved,
  onDeleteSaved,
}: {
  savedReports: SavedReportConfig[];
  onRunSaved: (report: SavedReportConfig) => void;
  onDeleteSaved: (id: string) => void;
}) {
  return (
    <Card title={`Saved & Custom Reports (${savedReports.length})`}>
      {savedReports.length === 0 ? (
        <p className="py-6 text-sm text-[#465952]">
          No saved reports yet. Configure a report in the <strong>Report Builder</strong> and click <strong>Save Configuration</strong>.
        </p>
      ) : (
        <div className="divide-y divide-[#E5DDD0]/70">
          {savedReports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#14241E]">{r.name}</span>
                  <span className="rounded-full bg-[#FDF4EC] px-2 py-0.5 text-[10px] font-semibold text-[#9A4D1A]">
                    {r.visibility}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                    {r.chartType.toUpperCase()}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#465952]">
                  {r.description || r.dataset} • {r.columns.length} columns • Owner: {r.ownerEmail}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" onClick={() => onRunSaved(r)}>
                  <Play className="h-3.5 w-3.5" />
                  <span>Run</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onDeleteSaved(r.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function ScheduledReportsTab({
  datasets,
  scheduledReports,
  onCreateSchedule,
  onDeleteSchedule,
}: {
  datasets: DatasetDef[];
  scheduledReports: ScheduledReportConfig[];
  onCreateSchedule: (payload: {
    name: string;
    dataset: string;
    frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
    cronOrTime: string;
    recipients: string[];
    format: 'PDF' | 'EXCEL' | 'CSV';
    active: boolean;
  }) => void;
  onDeleteSchedule: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [dataset, setDataset] = useState(datasets[0]?.key ?? 'production_orders_summary');
  const [frequency, setFrequency] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM'>('DAILY');
  const [cronOrTime, setCronOrTime] = useState('08:00 AM IST');
  const [recipients, setRecipients] = useState('dasaerp@dasaerp.com');
  const [format, setFormat] = useState<'PDF' | 'EXCEL' | 'CSV'>('PDF');

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateSchedule({
      name: name.trim(),
      dataset,
      frequency,
      cronOrTime,
      recipients: recipients
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      format,
      active: true,
    });
    setName('');
  }

  return (
    <div className="space-y-4">
      <Card title="Create Scheduled Report Delivery">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Schedule Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Daily Production Digest"
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Report Dataset</label>
            <select
              value={dataset}
              onChange={(e) => setDataset(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs"
            >
              {datasets.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Frequency &amp; Time</label>
            <div className="mt-1 flex gap-1.5">
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM')}
                className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-2 text-xs"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="CUSTOM">Custom</option>
              </select>
              <input
                value={cronOrTime}
                onChange={(e) => setCronOrTime(e.target.value)}
                className="flex-1 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Authorized Recipients (comma-separated)</label>
            <input
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14241E]">Export Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'PDF' | 'EXCEL' | 'CSV')}
              className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs"
            >
              <option value="PDF">PDF (A4 Formatted)</option>
              <option value="EXCEL">Excel (.xls)</option>
              <option value="CSV">CSV</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" variant="primary" className="w-full">
              <Plus className="h-4 w-4" />
              <span>Schedule Delivery</span>
            </Button>
          </div>
        </form>
      </Card>

      <Card title={`Active Schedules (${scheduledReports.length})`}>
        {scheduledReports.length === 0 ? (
          <p className="py-4 text-xs text-[#7A8C84]">No scheduled reports configured yet.</p>
        ) : (
          <div className="divide-y divide-[#E5DDD0]/70">
            {scheduledReports.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-start gap-2.5">
                  <CalendarClock className="mt-0.5 h-4 w-4 text-[#065F46]" />
                  <div>
                    <div className="text-sm font-semibold text-[#14241E]">{s.name}</div>
                    <div className="text-xs text-[#465952]">
                      {s.frequency} ({s.cronOrTime}) • {s.format} • Recipients: {s.recipients.join(', ')}
                    </div>
                  </div>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onDeleteSchedule(s.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function ReportAccessTab({
  datasets,
  permissions,
}: {
  datasets: DatasetDef[];
  permissions: string[];
}) {
  const permSet = new Set(permissions);
  return (
    <Card title="Role-Based Report Access &amp; Dataset Security Matrix">
      <p className="mb-3 text-xs text-[#465952]">
        All curated datasets enforce PostgreSQL Row-Level Security, backend RBAC policies, and field-level allowlists.
        Sensitive HR fields (bank account, tax IDs) are excluded from reporting schemas.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5DDD0] bg-[#FAF7F2] text-[#465952]">
            <tr>
              <th className="px-3 py-2 font-semibold">Category</th>
              <th className="px-3 py-2 font-semibold">Report Dataset</th>
              <th className="px-3 py-2 font-semibold">Required Permission</th>
              <th className="px-3 py-2 font-semibold">Your Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5DDD0]/60">
            {datasets.map((d) => {
              const granted = permSet.size === 0 || permSet.has(d.permission);
              return (
                <tr key={d.key}>
                  <td className="px-3 py-2 font-medium text-[#9A4D1A]">{d.category}</td>
                  <td className="px-3 py-2 font-semibold text-[#14241E]">{d.label}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#465952]">{d.permission}</td>
                  <td className="px-3 py-2">
                    {granted ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                        <CheckCircle2 className="h-3 w-3" /> Granted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                        <Lock className="h-3 w-3" /> Restricted
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
