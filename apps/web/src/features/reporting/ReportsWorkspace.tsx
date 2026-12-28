import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@custom-erp/ui';
import {
  LayoutDashboard,
  Library,
  SlidersHorizontal,
  Table2,
  BellRing,
  Bookmark,
  CalendarClock,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';
import type {
  DatasetDef,
  OperationalAlert,
  OverviewAnalytics,
  ReportFilterCondition,
  ReportQueryInput,
  ReportQueryResult,
  ReportingTab,
  SavedReportConfig,
  ScheduledReportConfig,
} from './reportingTypes.js';
import { OverviewDashboardTab } from './OverviewDashboardTab.js';
import { ReportLibraryTab } from './ReportLibraryTab.js';
import { ReportBuilderTab } from './ReportBuilderTab.js';
import { ReportViewerTab } from './ReportViewerTab.js';
import { OperationalAlertsTab } from './OperationalAlertsTab.js';
import {
  ReportAccessTab,
  SavedReportsTab,
  ScheduledReportsTab,
} from './SavedAndScheduledTabs.js';

export function ReportsWorkspace({
  token,
  actor,
  onNavigate,
}: {
  token: string;
  actor?: { permissions?: string[] };
  onNavigate?: (viewKey: string) => void;
}) {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<ReportingTab>('overview');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('erp_report_favorites');
      return raw ? (JSON.parse(raw) as string[]) : ['production_orders_summary', 'sales_invoices_summary'];
    } catch {
      return [];
    }
  });

  // Builder state
  const [selectedDataset, setSelectedDataset] = useState('production_orders_summary');
  const [selectedColumns, setSelectedColumns] = useState<string[]>([
    'documentNumber',
    'status',
    'plannedQty',
    'producedQty',
    'scrapQty',
  ]);
  const [groupBy, setGroupBy] = useState('');
  const [sortBy, setSortBy] = useState<{ field: string; direction: 'asc' | 'desc' } | undefined>(
    undefined,
  );
  const [filterLogic, setFilterLogic] = useState<'AND' | 'OR'>('AND');
  const [conditions, setConditions] = useState<ReportFilterCondition[]>([]);
  const [chartType, setChartType] = useState<'table' | 'bar' | 'line' | 'pie'>('table');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [lastQuery, setLastQuery] = useState<ReportQueryInput | null>(null);
  const [pushedMessage, setPushedMessage] = useState<string | null>(null);

  const datasetsQuery = useQuery({
    queryKey: ['reporting-datasets'],
    queryFn: () => apiFetch<DatasetDef[]>('/api/v1/reporting/datasets', { token }),
    enabled: Boolean(token),
  });

  const overviewQuery = useQuery({
    queryKey: ['reporting-overview', fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const qs = params.toString();
      return apiFetch<OverviewAnalytics>(`/api/v1/reporting/overview${qs ? `?${qs}` : ''}`, { token });
    },
    enabled: Boolean(token),
  });

  const alertsQuery = useQuery({
    queryKey: ['reporting-alerts'],
    queryFn: () => apiFetch<OperationalAlert[]>('/api/v1/reporting/alerts', { token }),
    enabled: Boolean(token),
  });

  const savedQuery = useQuery({
    queryKey: ['reporting-saved'],
    queryFn: () => apiFetch<SavedReportConfig[]>('/api/v1/reporting/saved', { token }),
    enabled: Boolean(token),
  });

  const scheduledQuery = useQuery({
    queryKey: ['reporting-scheduled'],
    queryFn: () => apiFetch<ScheduledReportConfig[]>('/api/v1/reporting/scheduled', { token }),
    enabled: Boolean(token),
  });

  const runQueryMutation = useMutation({
    mutationFn: (query: ReportQueryInput) => {
      setLastQuery(query);
      return apiFetch<ReportQueryResult>('/api/v1/reporting/query', {
        method: 'POST',
        token,
        body: JSON.stringify(query),
      });
    },
    onSuccess: () => {
      setError(null);
      setActiveTab('viewer');
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to execute report query.');
    },
  });

  const saveReportMutation = useMutation({
    mutationFn: (visibility: 'PRIVATE' | 'DEPARTMENT' | 'ORGANIZATION') => {
      const def = datasets.find((d) => d.key === selectedDataset);
      return apiFetch<SavedReportConfig>('/api/v1/reporting/saved', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: reportTitle.trim() || def?.label || selectedDataset,
          description: reportDescription.trim() || def?.description || '',
          category: def?.category ?? 'Custom',
          dataset: selectedDataset,
          columns: selectedColumns,
          groupBy: groupBy || undefined,
          sortBy,
          filters: conditions.length > 0 ? { logic: filterLogic, conditions } : undefined,
          chartType,
          visibility,
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reporting-saved'] });
      setActiveTab('saved');
    },
  });

  const deleteSavedMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/reporting/saved/${id}`, { method: 'DELETE', token }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reporting-saved'] }),
  });

  const createScheduleMutation = useMutation({
    mutationFn: (payload: any) =>
      apiFetch('/api/v1/reporting/scheduled', {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reporting-scheduled'] }),
  });

  const deleteScheduleMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/reporting/scheduled/${id}`, { method: 'DELETE', token }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reporting-scheduled'] }),
  });

  const pushAlertsMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ evaluated: number; created: number }>('/api/v1/notifications/evaluate-alerts', {
        method: 'POST',
        token,
      }),
    onSuccess: (res) => {
      setPushedMessage(`Evaluated ${res.data.evaluated} rules and pushed ${res.data.created} alerts to Notification Bell.`);
    },
  });

  const datasets = datasetsQuery.data?.data ?? [];
  const alerts = alertsQuery.data?.data ?? [];

  function handleSelectDataset(key: string) {
    setSelectedDataset(key);
    const def = datasets.find((d) => d.key === key);
    if (def) {
      setSelectedColumns(def.allowedColumns.slice(0, 5));
      setGroupBy('');
      setSortBy(undefined);
      setConditions([]);
      setReportTitle(def.label);
    }
  }

  function openDatasetInViewer(datasetKey: string) {
    const def = datasets.find((d) => d.key === datasetKey);
    const cols = def ? def.allowedColumns.slice(0, 6) : ['id'];
    setSelectedDataset(datasetKey);
    setSelectedColumns(cols);
    setGroupBy('');
    setConditions([]);
    runQueryMutation.mutate({
      dataset: datasetKey,
      columns: cols,
      dateRange: fromDate || toDate ? { from: fromDate || undefined, to: toDate || undefined } : undefined,
      page: 1,
      pageSize: 25,
    });
  }

  function toggleFavorite(key: string) {
    setFavorites((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      localStorage.setItem('erp_report_favorites', JSON.stringify(next));
      return next;
    });
  }

  const tabs: Array<{ key: ReportingTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'library', label: 'Report Library', icon: Library, badge: datasets.length },
    { key: 'builder', label: 'Report Builder', icon: SlidersHorizontal },
    { key: 'viewer', label: 'Report Viewer', icon: Table2 },
    { key: 'alerts', label: 'Operational Alerts', icon: BellRing, badge: alerts.length },
    { key: 'saved', label: 'Saved Reports', icon: Bookmark, badge: savedQuery.data?.data?.length },
    { key: 'scheduled', label: 'Scheduled', icon: CalendarClock },
    { key: 'access', label: 'Access & RBAC', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Intelligence', 'Reports & Analytics Center']}
        title="Enterprise Reports & Analytics Center"
        description="Real-time PostgreSQL BI, 3-panel curated report builder, drill-down viewer, operational exception alerts, and RBAC-scoped exports."
      />

      {/* Luxury Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-1.5 shadow-xs">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                active
                  ? 'bg-[#064E3B] text-[#FAF7F2] shadow-xs'
                  : 'text-[#465952] hover:bg-[#F4EFE6] hover:text-[#14241E]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#E8A878]' : 'text-[#7A8C84]'}`} />
              <span>{t.label}</span>
              {t.badge !== undefined && t.badge > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    active ? 'bg-[#C26D2D] text-[#FFFDF9]' : 'bg-[#FDF4EC] text-[#9A4D1A]'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {activeTab === 'overview' && (
        <OverviewDashboardTab
          overview={overviewQuery.data?.data}
          loading={overviewQuery.isFetching}
          fromDate={fromDate}
          toDate={toDate}
          onFromChange={setFromDate}
          onToChange={setToDate}
          onRefresh={() => overviewQuery.refetch()}
          onOpenDataset={openDatasetInViewer}
        />
      )}

      {activeTab === 'library' && (
        <ReportLibraryTab
          datasets={datasets}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onOpenReport={openDatasetInViewer}
          onCustomizeReport={(key) => {
            handleSelectDataset(key);
            setActiveTab('builder');
          }}
        />
      )}

      {activeTab === 'builder' && (
        <ReportBuilderTab
          datasets={datasets}
          selectedDataset={selectedDataset}
          onSelectDataset={handleSelectDataset}
          selectedColumns={selectedColumns}
          onChangeColumns={setSelectedColumns}
          groupBy={groupBy}
          onChangeGroupBy={setGroupBy}
          sortBy={sortBy}
          onChangeSortBy={setSortBy}
          filterLogic={filterLogic}
          onChangeFilterLogic={setFilterLogic}
          conditions={conditions}
          onChangeConditions={setConditions}
          fromDate={fromDate}
          toDate={toDate}
          onChangeFromDate={setFromDate}
          onChangeToDate={setToDate}
          chartType={chartType}
          onChangeChartType={setChartType}
          reportTitle={reportTitle}
          onChangeReportTitle={setReportTitle}
          reportDescription={reportDescription}
          onChangeReportDescription={setReportDescription}
          running={runQueryMutation.isPending}
          onRunReport={(q) => runQueryMutation.mutate(q)}
          onSaveReport={(vis) => saveReportMutation.mutate(vis)}
        />
      )}

      {activeTab === 'viewer' && (
        <ReportViewerTab
          result={runQueryMutation.data?.data}
          datasetDef={datasets.find((d) => d.key === runQueryMutation.data?.data?.dataset)}
          initialViewMode={chartType}
          onChangePage={(page, pageSize) => {
            if (!lastQuery) return;
            runQueryMutation.mutate({ ...lastQuery, page, pageSize });
          }}
          onOpenBuilder={() => setActiveTab('builder')}
          onDrillDown={(v) => onNavigate?.(v)}
        />
      )}

      {activeTab === 'alerts' && (
        <OperationalAlertsTab
          alerts={alerts}
          loading={alertsQuery.isFetching}
          pushing={pushAlertsMutation.isPending}
          pushedMessage={pushedMessage}
          onRefresh={() => alertsQuery.refetch()}
          onPushToBell={() => pushAlertsMutation.mutate()}
          onOpenTarget={(v) => onNavigate?.(v)}
        />
      )}

      {activeTab === 'saved' && (
        <SavedReportsTab
          savedReports={savedQuery.data?.data ?? []}
          onRunSaved={(sr) => {
            setSelectedDataset(sr.dataset);
            setSelectedColumns(sr.columns);
            setChartType(sr.chartType);
            runQueryMutation.mutate({
              dataset: sr.dataset,
              columns: sr.columns,
              groupBy: sr.groupBy,
              sortBy: sr.sortBy,
              filters: sr.filters,
              page: 1,
              pageSize: 25,
            });
          }}
          onDeleteSaved={(id) => deleteSavedMutation.mutate(id)}
        />
      )}

      {activeTab === 'scheduled' && (
        <ScheduledReportsTab
          datasets={datasets}
          scheduledReports={scheduledQuery.data?.data ?? []}
          onCreateSchedule={(p) => createScheduleMutation.mutate(p)}
          onDeleteSchedule={(id) => deleteScheduleMutation.mutate(id)}
        />
      )}

      {activeTab === 'access' && (
        <ReportAccessTab datasets={datasets} permissions={actor?.permissions ?? []} />
      )}
    </div>
  );
}
