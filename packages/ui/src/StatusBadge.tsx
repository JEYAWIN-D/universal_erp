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

const STATUS_CONFIG: Record<string, { label: string; bg: string; fg: string; Icon: React.ComponentType<{ className?: string }> }> = {
  DRAFT: { label: 'Draft', bg: 'bg-sky-100', fg: 'text-sky-800', Icon: FileText },
  SUBMITTED: { label: 'Submitted', bg: 'bg-amber-100', fg: 'text-amber-800', Icon: Clock },
  UNDER_REVIEW: { label: 'Under Review', bg: 'bg-amber-100', fg: 'text-amber-800', Icon: Clock },
  APPROVED: { label: 'Approved', bg: 'bg-emerald-100', fg: 'text-emerald-800', Icon: CheckCircle2 },
  POSTED: { label: 'Posted', bg: 'bg-emerald-100', fg: 'text-emerald-800', Icon: CheckCircle2 },
  ACTIVE: { label: 'Active', bg: 'bg-emerald-100', fg: 'text-emerald-800', Icon: CheckCircle2 },
  PAID: { label: 'Paid', bg: 'bg-emerald-100', fg: 'text-emerald-800', Icon: CheckCircle2 },
  COMPLETED: { label: 'Completed', bg: 'bg-emerald-100', fg: 'text-emerald-800', Icon: CheckCircle2 },
  OPEN: { label: 'Open', bg: 'bg-sky-100', fg: 'text-sky-800', Icon: FileText },
  NEW: { label: 'New', bg: 'bg-sky-100', fg: 'text-sky-800', Icon: FileText },
  REJECTED: { label: 'Rejected', bg: 'bg-red-100', fg: 'text-red-800', Icon: XCircle },
  SUSPENDED: { label: 'Suspended', bg: 'bg-amber-100', fg: 'text-amber-800', Icon: Ban },
  INACTIVE: { label: 'Inactive', bg: 'bg-slate-200', fg: 'text-slate-700', Icon: Ban },
  CANCELLED: { label: 'Cancelled', bg: 'bg-slate-200', fg: 'text-slate-700', Icon: Ban },
  CLOSED: { label: 'Closed', bg: 'bg-slate-200', fg: 'text-slate-700', Icon: Ban },
  SUPERSEDED: { label: 'Superseded', bg: 'bg-slate-200', fg: 'text-slate-700', Icon: RotateCcw },
  REVERSED: { label: 'Reversed', bg: 'bg-red-100', fg: 'text-red-800', Icon: RotateCcw },
};

export function StatusBadge({ status }: { status: StatusKind }) {
  const key = String(status ?? '').toUpperCase();
  const cfg = STATUS_CONFIG[key] ?? {
    label: status ? String(status) : 'Unknown',
    bg: 'bg-slate-100',
    fg: 'text-slate-700',
    Icon: FileText,
  };
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-medium ${cfg.bg} ${cfg.fg}`}
      aria-label={`Status: ${cfg.label}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
