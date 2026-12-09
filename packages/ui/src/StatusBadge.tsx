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
  | 'REVERSED';

const STATUS_CONFIG: Record<StatusKind, { label: string; bg: string; fg: string; Icon: React.ComponentType<{ className?: string }> }> = {
  DRAFT: { label: 'Draft', bg: 'bg-sky-100', fg: 'text-sky-800', Icon: FileText },
  SUBMITTED: { label: 'Submitted', bg: 'bg-amber-100', fg: 'text-amber-800', Icon: Clock },
  UNDER_REVIEW: { label: 'Under Review', bg: 'bg-amber-100', fg: 'text-amber-800', Icon: Clock },
  APPROVED: { label: 'Approved', bg: 'bg-emerald-100', fg: 'text-emerald-800', Icon: CheckCircle2 },
  POSTED: { label: 'Posted', bg: 'bg-emerald-100', fg: 'text-emerald-800', Icon: CheckCircle2 },
  REJECTED: { label: 'Rejected', bg: 'bg-red-100', fg: 'text-red-800', Icon: XCircle },
  CANCELLED: { label: 'Cancelled', bg: 'bg-slate-200', fg: 'text-slate-700', Icon: Ban },
  REVERSED: { label: 'Reversed', bg: 'bg-red-100', fg: 'text-red-800', Icon: RotateCcw },
};

export function StatusBadge({ status }: { status: StatusKind }) {
  const cfg = STATUS_CONFIG[status];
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
