export type FieldDataType = 'string' | 'number' | 'date' | 'boolean';

export interface DatasetFieldMeta {
  key: string;
  label: string;
  type: FieldDataType;
  description: string;
  groupable: boolean;
  aggregatable: boolean;
}

export interface DatasetDef {
  key: string;
  label: string;
  category: string;
  description: string;
  permission: string;
  drillDownView: string;
  dateField?: string;
  allowedColumns: string[];
  fields: DatasetFieldMeta[];
}

export type FilterOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'gt'
  | 'lt'
  | 'between'
  | 'before'
  | 'after'
  | 'is_empty'
  | 'is_not_empty'
  | 'in'
  | 'not_in';

export interface ReportFilterCondition {
  field: string;
  operator: FilterOperator;
  value?: string;
  valueTo?: string;
}

export interface ReportQueryInput {
  dataset: string;
  columns: string[];
  dateRange?: { from?: string; to?: string };
  filters?: {
    logic: 'AND' | 'OR';
    conditions: ReportFilterCondition[];
  };
  sortBy?: { field: string; direction: 'asc' | 'desc' };
  groupBy?: string;
  page?: number;
  pageSize?: number;
}

export interface ReportQueryResult {
  dataset: string;
  label: string;
  drillDownView: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  total: number;
  page: number;
  pageSize: number;
  summary: {
    grandTotals: Record<string, number>;
    groupedRows: Array<{
      groupKey: string;
      count: number;
      totals: Record<string, number>;
    }>;
  };
  executionMs: number;
  generatedAt: string;
}

export interface OverviewAnalytics {
  permissions: {
    canPo: boolean;
    canSales: boolean;
    canStock: boolean;
    canFinance: boolean;
    canHr: boolean;
  };
  kpis: {
    totalProduced: number;
    totalPlanned: number;
    achievementPct: number;
    rejectionPct: number;
    stockValue: number;
    lowStockCount: number;
    totalPoValue: number;
    pendingPos: number;
    totalSalesValue: number;
    outstandingReceivables: number;
    pendingSos: number;
    delayedDispatches: number;
    qcPassRate: number;
    openNcrs: number;
    downtimeHours: number;
    machineCount: number;
    journalCount: number;
    payrollNetTotal: number;
  };
  charts: {
    productionSeries: Array<{ name: string; planned: number; produced: number; scrap: number }>;
    stockByStatus: Array<{ name: string; value: number }>;
    financeComparison: Array<{ name: string; value: number }>;
    qcBreakdown: Array<{ name: string; value: number }>;
  };
}

export interface OperationalAlert {
  id: string;
  category: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  title: string;
  detail: string;
  ownerRole: string;
  targetView: string;
  status: string;
}

export interface SavedReportConfig {
  id: string;
  name: string;
  description: string;
  category: string;
  dataset: string;
  columns: string[];
  groupBy?: string;
  sortBy?: { field: string; direction: 'asc' | 'desc' };
  filters?: ReportQueryInput['filters'];
  chartType: 'table' | 'bar' | 'line' | 'pie';
  visibility: 'PRIVATE' | 'DEPARTMENT' | 'ORGANIZATION';
  ownerEmail: string;
  createdAt: string;
}

export interface ScheduledReportConfig {
  id: string;
  name: string;
  dataset: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
  cronOrTime: string;
  recipients: string[];
  format: 'PDF' | 'EXCEL' | 'CSV';
  active: boolean;
  ownerEmail: string;
  nextRunAt: string;
  lastStatus: 'READY' | 'SENT';
}

export type ReportingTab =
  | 'overview'
  | 'library'
  | 'builder'
  | 'viewer'
  | 'alerts'
  | 'saved'
  | 'scheduled'
  | 'access';
