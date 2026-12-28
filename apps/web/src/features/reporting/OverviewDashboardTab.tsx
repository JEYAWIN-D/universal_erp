import React from 'react';
import { Card, Button } from '@custom-erp/ui';
import {
  Factory,
  Package,
  ShoppingCart,
  TrendingUp,
  ShieldCheck,
  Wrench,
  Truck,
  AlertTriangle,
  RefreshCw,
  Download,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import type { OverviewAnalytics } from './reportingTypes.js';

const CHART_COLORS = ['#065F46', '#C26D2D', '#0D9488', '#D97706', '#047857'];

export function OverviewDashboardTab({
  overview,
  loading,
  fromDate,
  toDate,
  onFromChange,
  onToChange,
  onRefresh,
  onOpenDataset,
}: {
  overview?: OverviewAnalytics;
  loading: boolean;
  fromDate: string;
  toDate: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
  onRefresh: () => void;
  onOpenDataset: (datasetKey: string) => void;
}) {
  const kpis = overview?.kpis;
  const perms = overview?.permissions;

  const cards = [
    ...(perms?.canStock
      ? [
          {
            label: 'Total Production',
            value: kpis ? `${kpis.totalProduced.toLocaleString()} / ${kpis.totalPlanned.toLocaleString()}` : '—',
            sub: `${kpis?.achievementPct ?? 0}% Plan Achievement • ${kpis?.rejectionPct ?? 0}% Scrap`,
            icon: Factory,
            dataset: 'production_orders_summary',
            tone: 'bg-emerald-50 text-[#065F46] ring-emerald-700/15',
          },
          {
            label: 'Inventory Valuation',
            value: kpis ? `₹${kpis.stockValue.toLocaleString()}` : '—',
            sub: `${kpis?.lowStockCount ?? 0} Low Stock Lots`,
            icon: Package,
            dataset: 'stock_balances_summary',
            tone: 'bg-[#FDF4EC] text-[#B8652B] ring-[#B8652B]/20',
          },
          {
            label: 'QC Pass Rate',
            value: kpis ? `${kpis.qcPassRate}%` : '—',
            sub: `${kpis?.openNcrs ?? 0} Open NCRs`,
            icon: ShieldCheck,
            dataset: 'qc_inspections_register',
            tone: 'bg-teal-50 text-teal-800 ring-teal-700/15',
          },
          {
            label: 'Machine Downtime',
            value: kpis ? `${kpis.downtimeHours} hrs` : '—',
            sub: `${kpis?.machineCount ?? 0} Registered Machines`,
            icon: Wrench,
            dataset: 'maintenance_work_orders',
            tone: 'bg-amber-50 text-amber-800 ring-amber-700/15',
          },
        ]
      : []),
    ...(perms?.canPo
      ? [
          {
            label: 'Total Purchase Value',
            value: kpis ? `₹${kpis.totalPoValue.toLocaleString()}` : '—',
            sub: `${kpis?.pendingPos ?? 0} Pending PO Approvals`,
            icon: ShoppingCart,
            dataset: 'purchase_orders_summary',
            tone: 'bg-[#F4EFE6] text-[#064E3B] ring-[#064E3B]/20',
          },
        ]
      : []),
    ...(perms?.canSales
      ? [
          {
            label: 'Total Sales Billed',
            value: kpis ? `₹${kpis.totalSalesValue.toLocaleString()}` : '—',
            sub: `₹${(kpis?.outstandingReceivables ?? 0).toLocaleString()} Receivables`,
            icon: TrendingUp,
            dataset: 'sales_invoices_summary',
            tone: 'bg-emerald-50 text-[#065F46] ring-emerald-700/15',
          },
          {
            label: 'Pending Dispatches',
            value: kpis ? `${kpis.delayedDispatches}` : '—',
            sub: `${kpis?.pendingSos ?? 0} Pending Sales Orders`,
            icon: Truck,
            dataset: 'dispatch_shipments_register',
            tone: 'bg-[#FDF4EC] text-[#9A4D1A] ring-[#9A4D1A]/20',
          },
        ]
      : []),
  ];

  function exportOverviewCsv() {
    if (!kpis) return;
    const rows = Object.entries(kpis).map(([k, v]) => `${k},${v}`);
    const blob = new Blob([`Metric,Value\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `erp-bi-overview-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold text-[#14241E]">Reporting Period:</span>
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => onFromChange(e.target.value)}
            className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
          />
          <span className="text-[#7A8C84]">to</span>
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => onToChange(e.target.value)}
            className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#14241E]"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                onFromChange('');
                onToChange('');
              }}
              className="text-xs font-medium text-[#9A4D1A] hover:underline"
            >
              Reset
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button variant="primary" size="sm" onClick={exportOverviewCsv} disabled={!kpis}>
            <Download className="h-3.5 w-3.5" />
            <span>Export Dashboard</span>
          </Button>
        </div>
      </div>

      {/* Clickable Live KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onOpenDataset(c.dataset)}
              className="group flex flex-col justify-between rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#B8652B] hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ring-inset ${c.tone}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#D8C5B0] group-hover:text-[#B8652B]" aria-hidden="true" />
              </div>
              <div className="mt-3">
                <div className="text-xs font-medium text-[#465952]">{c.label}</div>
                <div className="mt-1 text-xl font-bold tracking-tight tabular-nums text-[#14241E]">{c.value}</div>
                <div className="mt-1 text-[11px] text-[#7A8C84]">{c.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {perms?.canStock && (
          <Card
            title="Production Analytics — Planned vs Produced vs Scrap"
            actions={
              <button
                type="button"
                onClick={() => onOpenDataset('production_orders_summary')}
                className="text-xs font-medium text-[#9A4D1A] hover:underline"
              >
                Open Report →
              </button>
            }
          >
            <div className="h-64 w-full">
              {(overview?.charts.productionSeries.length ?? 0) === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-[#7A8C84]">
                  No production orders in selected period.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview?.charts.productionSeries ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#465952' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#465952' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="planned" name="Planned" fill="#064E3B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="produced" name="Produced" fill="#C26D2D" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="scrap" name="Scrap" fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        )}

        {(perms?.canPo || perms?.canSales) && (
          <Card
            title="Financial Analytics — Purchase vs Sales & Receivables"
            actions={
              <button
                type="button"
                onClick={() => onOpenDataset(perms?.canSales ? 'sales_invoices_summary' : 'purchase_orders_summary')}
                className="text-xs font-medium text-[#9A4D1A] hover:underline"
              >
                Open Report →
              </button>
            }
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview?.charts.financeComparison ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#465952' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#465952' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#065F46" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        {perms?.canStock && (
          <Card
            title="Inventory Analytics — Stock Value by Bucket"
            actions={
              <button
                type="button"
                onClick={() => onOpenDataset('stock_balances_summary')}
                className="text-xs font-medium text-[#9A4D1A] hover:underline"
              >
                Open Stock Report →
              </button>
            }
          >
            <div className="h-64 w-full">
              {(overview?.charts.stockByStatus.length ?? 0) === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-[#7A8C84]">
                  No active stock balances found.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={overview?.charts.stockByStatus ?? []}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={4}
                    >
                      {(overview?.charts.stockByStatus ?? []).map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        )}

        {perms?.canStock && (
          <Card
            title="Quality Analytics — QC Pass vs Rejection & NCRs"
            actions={
              <button
                type="button"
                onClick={() => onOpenDataset('ncr_register')}
                className="text-xs font-medium text-[#9A4D1A] hover:underline"
              >
                Open NCR Register →
              </button>
            }
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overview?.charts.qcBreakdown ?? []}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {(overview?.charts.qcBreakdown ?? []).map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </div>

      {!loading && cards.length === 0 && (
        <Card>
          <div className="flex items-center gap-2 text-sm text-[#465952]">
            <AlertTriangle className="h-4 w-4 text-[#B8652B]" />
            <span>No overview analytics datasets are authorized for your current role.</span>
          </div>
        </Card>
      )}
    </div>
  );
}
