import React from 'react';
import { CheckCircle2, Clock, FileText, XCircle, Ban, RotateCcw } from 'lucide-react';

export type StatusKind =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'POSTED'
  | 'CANCELLED'
  | 'REVERSED'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'SUSPENDED'
  | 'PAID'
  | 'NEW'
  | 'SUPERSEDED'
  | 'COMPLETED'
  | 'OPEN'
  | 'CLOSED'
  | (string & {});

const STATUS_CONFIG: Record<string, { label: string; bg: string; fg: string; ring: string; Icon: React.ComponentType<{ className?: string }> }> = {
  DRAFT: { label: 'Draft', bg: 'bg-sky-50', fg: 'text-sky-700', ring: 'ring-sky-600/20', Icon: FileText },
  SUBMITTED: { label: 'Submitted', bg: 'bg-amber-50', fg: 'text-amber-700', ring: 'ring-amber-600/20', Icon: Clock },
  UNDER_REVIEW: { label: 'Under Review', bg: 'bg-amber-50', fg: 'text-amber-700', ring: 'ring-amber-600/20', Icon: Clock },
  APPROVED: { label: 'Approved', bg: 'bg-emerald-50', fg: 'text-emerald-700', ring: 'ring-emerald-600/20', Icon: CheckCircle2 },
  POSTED: { label: 'Posted', bg: 'bg-emerald-50', fg: 'text-emerald-700', ring: 'ring-emerald-600/20', Icon: CheckCircle2 },
  ACTIVE: { label: 'Active', bg: 'bg-emerald-50', fg: 'text-emerald-700', ring: 'ring-emerald-600/20', Icon: CheckCircle2 },
  PAID: { label: 'Paid', bg: 'bg-emerald-50', fg: 'text-emerald-700', ring: 'ring-emerald-600/20', Icon: CheckCircle2 },
  COMPLETED: { label: 'Completed', bg: 'bg-indigo-50', fg: 'text-indigo-700', ring: 'ring-indigo-600/20', Icon: CheckCircle2 },
  OPEN: { label: 'Open', bg: 'bg-sky-50', fg: 'text-sky-700', ring: 'ring-sky-600/20', Icon: FileText },
  NEW: { label: 'New', bg: 'bg-violet-50', fg: 'text-violet-700', ring: 'ring-violet-600/20', Icon: FileText },
  REJECTED: { label: 'Rejected', bg: 'bg-rose-50', fg: 'text-rose-700', ring: 'ring-rose-600/20', Icon: XCircle },
  SUSPENDED: { label: 'Suspended', bg: 'bg-amber-50', fg: 'text-amber-700', ring: 'ring-amber-600/20', Icon: Ban },
  INACTIVE: { label: 'Inactive', bg: 'bg-slate-100', fg: 'text-slate-600', ring: 'ring-slate-500/20', Icon: Ban },
  CANCELLED: { label: 'Cancelled', bg: 'bg-slate-100', fg: 'text-slate-600', ring: 'ring-slate-500/20', Icon: Ban },
  CLOSED: { label: 'Closed', bg: 'bg-slate-100', fg: 'text-slate-600', ring: 'ring-slate-500/20', Icon: Ban },
  SUPERSEDED: { label: 'Superseded', bg: 'bg-slate-100', fg: 'text-slate-600', ring: 'ring-slate-500/20', Icon: RotateCcw },
  REVERSED: { label: 'Reversed', bg: 'bg-rose-50', fg: 'text-rose-700', ring: 'ring-rose-600/20', Icon: RotateCcw },
};

export function StatusBadge({ status }: { status: StatusKind }) {
  const key = String(status ?? '').toUpperCase();
  const cfg = STATUS_CONFIG[key] ?? {
    label: status ? String(status) : 'Unknown',
    bg: 'bg-slate-100',
    fg: 'text-slate-700',
    ring: 'ring-slate-500/20',
    Icon: FileText,
  };
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cfg.bg} ${cfg.fg} ${cfg.ring}`}
      aria-label={`Status: ${cfg.label}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
