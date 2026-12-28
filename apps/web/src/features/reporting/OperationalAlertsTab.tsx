import React, { useMemo, useState } from 'react';
import { Button, Card } from '@custom-erp/ui';
import { AlertTriangle, BellRing, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import type { OperationalAlert } from './reportingTypes.js';

export function OperationalAlertsTab({
  alerts,
  loading,
  pushing,
  pushedMessage,
  onRefresh,
  onPushToBell,
  onOpenTarget,
}: {
  alerts: OperationalAlert[];
  loading: boolean;
  pushing: boolean;
  pushedMessage: string | null;
  onRefresh: () => void;
  onPushToBell: () => void;
  onOpenTarget: (viewKey: string) => void;
}) {
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(alerts.map((a) => a.category)))],
    [alerts],
  );

  const filtered = useMemo(
    () =>
      alerts.filter((a) => {
        if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
        if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
        return true;
      }),
    [alerts, severityFilter, categoryFilter],
  );

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length;
  const highCount = alerts.filter((a) => a.severity === 'HIGH').length;
  const mediumCount = alerts.filter((a) => a.severity === 'MEDIUM').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs">
          <div className="text-xs font-medium text-[#465952]">Total Active Alerts</div>
          <div className="mt-1 text-2xl font-bold text-[#14241E]">{alerts.length}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 shadow-xs">
          <div className="text-xs font-medium text-rose-800">Critical (NCR / Machine Down)</div>
          <div className="mt-1 text-2xl font-bold text-rose-900">{criticalCount}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="text-xs font-medium text-amber-800">High (QC Pending / Calibration)</div>
          <div className="mt-1 text-2xl font-bold text-amber-900">{highCount}</div>
        </div>
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FDF4EC] p-4 shadow-xs">
          <div className="text-xs font-medium text-[#9A4D1A]">Medium (Stock / PO / Dispatch)</div>
          <div className="mt-1 text-2xl font-bold text-[#9A4D1A]">{mediumCount}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'CRITICAL', 'HIGH', 'MEDIUM'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                severityFilter === sev
                  ? 'bg-[#064E3B] text-[#FAF7F2]'
                  : 'bg-[#F4EFE6] text-[#465952] hover:bg-[#FDF4EC]'
              }`}
            >
              {sev}
            </button>
          ))}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1 text-xs"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-evaluate</span>
          </Button>
          <Button variant="primary" size="sm" onClick={onPushToBell} disabled={pushing}>
            <BellRing className="h-3.5 w-3.5" />
            <span>{pushing ? 'Pushing...' : 'Push Alerts to Bell'}</span>
          </Button>
        </div>
      </div>

      {pushedMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {pushedMessage}
        </div>
      )}

      <Card title={`Live Operational Exceptions (${filtered.length})`}>
        {filtered.length === 0 ? (
          <div className="flex items-center gap-2 py-6 text-sm text-[#465952]">
            <ShieldAlert className="h-4 w-4 text-[#065F46]" />
            <span>No operational exceptions match the selected filter.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#E5DDD0]/70">
            {filtered.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      a.severity === 'CRITICAL'
                        ? 'text-rose-600'
                        : a.severity === 'HIGH'
                          ? 'text-amber-600'
                          : 'text-[#B8652B]'
                    }`}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#14241E]">{a.title}</span>
                      <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-semibold text-[#465952] border border-[#E5DDD0]">
                        {a.category}
                      </span>
                      <span className="rounded-full bg-[#FDF4EC] px-2 py-0.5 text-[10px] font-semibold text-[#9A4D1A]">
                        Owner: {a.ownerRole}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#465952]">{a.detail}</p>
                  </div>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onOpenTarget(a.targetView)}>
                  <span>Resolve</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
