import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, PageHeader, StatusBadge, type StatusKind } from '@custom-erp/ui';
import {
  ShoppingCart,
  Receipt,
  Inbox,
  Users,
  Building2,
  Warehouse,
  Factory,
  PackageCheck,
  ShieldCheck,
  CalendarCheck,
  Landmark,
  Shield,
  UserCheck,
  Wrench,
  ArrowUpRight,
  Sparkles,
  Activity,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { apiFetch } from '../../lib/api.js';
import type { LoginSuccessPayload } from '../auth/LoginScreen.js';

type DashboardRole =
  | 'executive'
  | 'finance'
  | 'sales'
  | 'purchase'
  | 'production'
  | 'warehouse'
  | 'qc'
  | 'hr'
  | 'security'
  | 'employee';

const ACCENT_CLASSES = [
  'bg-emerald-50 text-[#065F46] ring-emerald-700/15',
  'bg-[#FDF4EC] text-[#B8652B] ring-[#B8652B]/20',
  'bg-teal-50 text-teal-800 ring-teal-700/15',
  'bg-amber-50 text-amber-800 ring-amber-700/15',
  'bg-[#F4EFE6] text-[#064E3B] ring-[#064E3B]/20',
  'bg-orange-50 text-[#9A4D1A] ring-[#9A4D1A]/20',
];

const PIE_COLORS = ['#065F46', '#C26D2D', '#0D9488', '#D97706'];

function detectDefaultRole(email: string, perms: Set<string>): DashboardRole {
  const e = email.toLowerCase();
  if (e.startsWith('cfo@') || e.startsWith('auditor@')) return 'finance';
  if (e.startsWith('sales@')) return 'sales';
  if (e.startsWith('purchase.')) return 'purchase';
  if (e.startsWith('production@') || e.startsWith('coo@')) return 'production';
  if (e.startsWith('warehouse@') || e.startsWith('storekeeper@')) return 'warehouse';
  if (e.startsWith('qc@')) return 'qc';
  if (e.startsWith('hr@')) return 'hr';
  if (e.startsWith('security@') || e.startsWith('reception@')) return 'security';
  if (e.startsWith('employee@') || e.startsWith('cto@')) return 'employee';
  if (perms.has('finance.journals.journal_entry.post') && perms.has('procurement.orders.purchase_order.read')) return 'executive';
  if (perms.has('finance.journals.journal_entry.read')) return 'finance';
  if (perms.has('sales.orders.sales_order.read')) return 'sales';
  if (perms.has('procurement.orders.purchase_order.read')) return 'purchase';
  if (perms.has('production.orders.production_order.create')) return 'production';
  if (perms.has('qc.inspections.inspection.create')) return 'qc';
  if (perms.has('inventory.stock.balance.read')) return 'warehouse';
  if (perms.has('hrms.payroll.payroll_run.read')) return 'hr';
  if (perms.has('inventory.stock.transfer.create')) return 'security';
  return 'employee';
}

export function DashboardWorkspace({
  token,
  actor,
  onNavigate,
}: {
  token: string;
  actor: LoginSuccessPayload['actor'];
  onNavigate: (
    view:
      | 'po'
      | 'approvals'
      | 'sales'
      | 'hrms'
      | 'customers'
      | 'inventory'
      | 'operations'
      | 'vendors'
      | 'finance'
      | 'security'
      | 'workplacePlus',
  ) => void;
}) {
  const perms = useMemo(() => new Set(actor.permissions ?? []), [actor.permissions]);
  const [role, setRole] = useState<DashboardRole>(() => detectDefaultRole(actor.email, perms));

  const canPo = perms.has('procurement.orders.purchase_order.read');
  const canSales = perms.has('sales.invoices.sales_invoice.read') || perms.has('sales.orders.sales_order.read');
  const canPayroll = perms.has('hrms.payroll.payroll_run.read');
  const canInventory = perms.has('inventory.stock.balance.read');
  const canParties = perms.has('org.parties.party.read');
  const canOps = perms.has('production.orders.production_order.create') || perms.has('qc.inspections.inspection.create');
  const canFinance = perms.has('finance.journals.journal_entry.read') || perms.has('finance.reports.trial_balance.read');
  const canSecurity = perms.has('org.companies.company.read');

  const availableTabs = useMemo(() => {
    const tabs: Array<[DashboardRole, string]> = [];
    if (canPo && canSales && canFinance) tabs.push(['executive', 'MD / Executive']);
    if (canFinance) tabs.push(['finance', 'CFO / Finance']);
    if (canSales) tabs.push(['sales', 'Sales & CRM']);
    if (canPo) tabs.push(['purchase', 'Purchase']);
    if (canOps) tabs.push(['production', 'Production']);
    if (canInventory) tabs.push(['warehouse', 'Warehouse']);
    if (canOps) tabs.push(['qc', 'QC & Maint']);
    if (canPayroll) tabs.push(['hr', 'HR & Payroll']);
    if (canSecurity) tabs.push(['security', 'Security & Front Office']);
    tabs.push(['employee', 'Employee ESS']);
    return tabs;
  }, [canPo, canSales, canFinance, canOps, canInventory, canPayroll, canSecurity]);

  const poQuery = useQuery({
    queryKey: ['purchase-orders', ''],
    queryFn: () =>
      apiFetch<Array<{ id: string; documentNumber?: string | null; draftNumber?: string; status: string; totalAmount: string }>>(
        '/api/v1/purchase-orders',
        { token },
      ),
    enabled: Boolean(token && canPo),
  });
  const inboxQuery = useQuery({
    queryKey: ['approvals-inbox-count'],
    queryFn: () => apiFetch<unknown[]>('/api/v1/approvals/inbox', { token }),
    enabled: Boolean(token),
  });
  const salesQuery = useQuery({
    queryKey: ['sales-invoices'],
    queryFn: () =>
      apiFetch<Array<{ id: string; documentNumber: string; status: string; totalAmount: string; paidAmount: string }>>(
        '/api/v1/sales/invoices',
        { token },
      ),
    enabled: Boolean(token && canSales),
  });
  const payrollQuery = useQuery({
    queryKey: ['hrms-payroll-runs'],
    queryFn: () => apiFetch<Array<{ id: string; status: string; totalNet: string }>>('/api/v1/hrms/payroll-runs', { token }),
    enabled: Boolean(token && canPayroll),
  });
  const balancesQuery = useQuery({
    queryKey: ['inventory-balances'],
    queryFn: () => apiFetch<Array<{ id: string; qtyOnHand: string }>>('/api/v1/inventory/balances', { token }),
    enabled: Boolean(token && canInventory),
  });
  const partiesQuery = useQuery({
    queryKey: ['masters-parties', 'ALL', ''],
    queryFn: () => apiFetch<Array<{ id: string; partyType: string }>>('/api/v1/masters/parties', { token }),
    enabled: Boolean(token && canParties),
  });
  const rfqsQuery = useQuery({
    queryKey: ['procurement-rfqs'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/procurement/rfqs', { token }),
    enabled: Boolean(token && canPo && role === 'purchase'),
  });
  const vendorInvQuery = useQuery({
    queryKey: ['procurement-vendor-invoices'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/procurement/vendor-invoices', { token }),
    enabled: Boolean(token && canPo && role === 'purchase'),
  });
  const opsQuery = useQuery({
    queryKey: ['operations-summary'],
    queryFn: () =>
      apiFetch<{
        productionOrders: Array<{ id: string; status: string }>;
        boms?: Array<{ id: string }>;
        qcInspections?: Array<{ id: string; result: string }>;
        shipments: Array<{ id: string; stage: string }>;
      }>('/api/v1/operations/summary', { token }),
    enabled: Boolean(token && canOps && (role === 'production' || role === 'qc')),
  });
  const journalsQuery = useQuery({
    queryKey: ['finance-journals-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/finance/journal-entries', { token }),
    enabled: Boolean(token && canFinance && role === 'finance'),
  });
  const salesOrdersQuery = useQuery({
    queryKey: ['sales-orders-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string; totalAmount: string }>>('/api/v1/sales/orders', { token }),
    enabled: Boolean(token && canSales && role === 'sales'),
  });
  const gatePassesQuery = useQuery({
    queryKey: ['security-gate-passes-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/security/gate-passes', { token }),
    enabled: Boolean(token && canSecurity && role === 'security'),
  });
  const meetingsQuery = useQuery({
    queryKey: ['security-meetings-dash'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/reception/bookings', { token }),
    enabled: Boolean(token && canSecurity && role === 'security'),
  });
  const helpdeskQuery = useQuery({
    queryKey: ['workplace-helpdesk-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/operations/workplace/helpdesk', { token }),
    enabled: Boolean(token && role === 'employee'),
  });
  const binsQuery = useQuery({
    queryKey: ['inventory-bins'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/inventory/bins', { token }),
    enabled: Boolean(token && canInventory && role === 'warehouse'),
  });
  const pickListsQuery = useQuery({
    queryKey: ['inventory-pick-lists'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/inventory/pick-lists', { token }),
    enabled: Boolean(token && canInventory && role === 'warehouse'),
  });
  const employeesQuery = useQuery({
    queryKey: ['hrms-employees'],
    queryFn: () => apiFetch<{ employees: Array<{ id: string }>; categories: Array<{ id: string }> }>('/api/v1/hrms/employees', { token }),
    enabled: Boolean(token && canPayroll && role === 'hr'),
  });
  const attendanceQuery = useQuery({
    queryKey: ['hrms-attendance'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/hrms/attendance', { token }),
    enabled: Boolean(token && canPayroll && role === 'hr'),
  });
  const leavesQuery = useQuery({
    queryKey: ['g1-leaves'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/hrms/leaves', { token }),
    enabled: Boolean(token && (role === 'hr' || role === 'employee')),
  });

  const pos = poQuery.data?.data ?? [];
  const pendingApprovals = inboxQuery.data?.data?.length ?? 0;
  const invoices = salesQuery.data?.data ?? [];
  const payrollRuns = payrollQuery.data?.data ?? [];
  const balances = balancesQuery.data?.data ?? [];
  const parties = partiesQuery.data?.data ?? [];

  const totalPoSpend = pos.reduce((acc, p) => acc + Number(p.totalAmount || 0), 0);
  const totalSalesRev = invoices.reduce((acc, i) => acc + Number(i.totalAmount || 0), 0);
  const totalCollected = invoices.reduce((acc, i) => acc + Number(i.paidAmount || 0), 0);
  const totalPayrollNet = payrollRuns.reduce((acc, r) => acc + Number(r.totalNet || 0), 0);

  const primaryChartData = useMemo(() => {
    if (role === 'purchase') {
      return [
        { name: 'Draft', value: pos.filter((p) => p.status === 'DRAFT').length },
        { name: 'Submitted', value: pos.filter((p) => p.status === 'SUBMITTED').length },
        { name: 'Approved', value: pos.filter((p) => p.status === 'APPROVED').length },
        { name: 'Posted', value: pos.filter((p) => p.status === 'POSTED').length },
      ];
    }
    if (role === 'production' || role === 'qc') {
      return [
        { name: 'Prod Orders', value: opsQuery.data?.data?.productionOrders?.length ?? 0 },
        { name: 'BOMs', value: opsQuery.data?.data?.boms?.length ?? 0 },
        { name: 'QC Checks', value: opsQuery.data?.data?.qcInspections?.length ?? 0 },
        { name: 'Shipments', value: opsQuery.data?.data?.shipments?.length ?? 0 },
      ];
    }
    if (role === 'warehouse') {
      return [
        { name: 'Stock Lots', value: balances.length },
        { name: 'Bins', value: binsQuery.data?.data?.length ?? 0 },
        { name: 'Pick Lists', value: pickListsQuery.data?.data?.length ?? 0 },
      ];
    }
    if (role === 'hr') {
      return [
        { name: 'Employees', value: employeesQuery.data?.data?.employees?.length ?? 0 },
        { name: 'Attendance', value: attendanceQuery.data?.data?.length ?? 0 },
        { name: 'Leaves', value: leavesQuery.data?.data?.length ?? 0 },
        { name: 'Payroll Runs', value: payrollRuns.length },
      ];
    }
    if (role === 'security') {
      return [
        { name: 'Gate Passes', value: gatePassesQuery.data?.data?.length ?? 0 },
        { name: 'Inside Gate', value: (gatePassesQuery.data?.data ?? []).filter((g) => g.status === 'CHECKED_IN').length },
        { name: 'Room Bookings', value: meetingsQuery.data?.data?.length ?? 0 },
      ];
    }
    if (role === 'employee') {
      return [
        { name: 'My Leaves', value: leavesQuery.data?.data?.length ?? 0 },
        { name: 'Helpdesk', value: helpdeskQuery.data?.data?.length ?? 0 },
        { name: 'Approvals', value: pendingApprovals },
      ];
    }
    return [
      { name: 'Sales Billed', value: Number(totalSalesRev.toFixed(2)) },
      { name: 'Collected', value: Number(totalCollected.toFixed(2)) },
      { name: 'PO Spend', value: Number(totalPoSpend.toFixed(2)) },
      { name: 'Payroll Net', value: Number(totalPayrollNet.toFixed(2)) },
    ];
  }, [
    role,
    pos,
    opsQuery.data,
    balances.length,
    binsQuery.data,
    pickListsQuery.data,
    employeesQuery.data,
    attendanceQuery.data,
    leavesQuery.data,
    payrollRuns.length,
    gatePassesQuery.data,
    meetingsQuery.data,
    helpdeskQuery.data,
    pendingApprovals,
    totalSalesRev,
    totalCollected,
    totalPoSpend,
    totalPayrollNet,
  ]);

  const mixData = primaryChartData.map((d) => ({ name: d.name, value: Math.max(d.value, 1) }));

  const roleCards = {
    executive: [
      { label: 'Purchase Orders', value: pos.length, sub: `Spend: ${totalPoSpend.toLocaleString()}`, icon: ShoppingCart, onClick: () => onNavigate('po') },
      { label: 'Sales Invoices', value: invoices.length, sub: `Billed: ${totalSalesRev.toLocaleString()}`, icon: Receipt, onClick: () => onNavigate('sales') },
      { label: 'Pending Approvals', value: pendingApprovals, sub: 'Awaiting action', icon: Inbox, onClick: () => onNavigate('approvals') },
      { label: 'Business Parties', value: parties.length, sub: 'Customers & Vendors', icon: Building2, onClick: () => onNavigate('customers') },
      { label: 'Stock Lots', value: balances.length, sub: 'Tracked balances', icon: Warehouse, onClick: () => onNavigate('inventory') },
      { label: 'Payroll Runs', value: payrollRuns.length, sub: `Net: ${totalPayrollNet.toLocaleString()}`, icon: Users, onClick: () => onNavigate('hrms') },
    ],
    finance: [
      { label: 'Sales Billed', value: totalSalesRev.toLocaleString(), sub: `${invoices.length} invoices`, icon: Receipt, onClick: () => onNavigate('finance') },
      { label: 'Receivables Collected', value: totalCollected.toLocaleString(), sub: `Outstanding: ${(totalSalesRev - totalCollected).toLocaleString()}`, icon: Landmark, onClick: () => onNavigate('finance') },
      { label: 'PO Commitments', value: totalPoSpend.toLocaleString(), sub: `${pos.length} orders`, icon: ShoppingCart, onClick: () => onNavigate('po') },
      { label: 'Journal Entries', value: journalsQuery.data?.data?.length ?? 0, sub: 'Posted GL entries', icon: Landmark, onClick: () => onNavigate('finance') },
      { label: 'Payroll Net', value: totalPayrollNet.toLocaleString(), sub: `${payrollRuns.length} runs`, icon: Users, onClick: () => onNavigate('finance') },
    ],
    sales: [
      { label: 'Sales Orders', value: salesOrdersQuery.data?.data?.length ?? 0, sub: 'Order pipeline', icon: Receipt, onClick: () => onNavigate('sales') },
      { label: 'Sales Invoices', value: invoices.length, sub: `Billed: ${totalSalesRev.toLocaleString()}`, icon: Receipt, onClick: () => onNavigate('sales') },
      { label: 'Collected', value: totalCollected.toLocaleString(), sub: 'Customer receipts', icon: Landmark, onClick: () => onNavigate('sales') },
      { label: 'Customers', value: parties.filter((p) => p.partyType === 'CUSTOMER' || p.partyType === 'BOTH').length, sub: 'Active accounts', icon: Building2, onClick: () => onNavigate('customers') },
    ],
    purchase: [
      { label: 'Total POs', value: pos.length, sub: `Spend: ${totalPoSpend.toLocaleString()}`, icon: ShoppingCart, onClick: () => onNavigate('po') },
      { label: 'Open / Submitted POs', value: pos.filter((p) => p.status === 'DRAFT' || p.status === 'SUBMITTED').length, sub: 'Awaiting approval/post', icon: Inbox, onClick: () => onNavigate('po') },
      { label: 'RFQs Active', value: rfqsQuery.data?.data?.length ?? 0, sub: 'Vendor comparisons', icon: PackageCheck, onClick: () => onNavigate('po') },
      { label: 'Vendor Invoices', value: vendorInvQuery.data?.data?.length ?? 0, sub: '3-Way matched', icon: Receipt, onClick: () => onNavigate('po') },
      { label: 'Vendors', value: parties.filter((p) => p.partyType !== 'CUSTOMER').length, sub: 'Active suppliers', icon: Building2, onClick: () => onNavigate('vendors') },
    ],
    production: [
      { label: 'Production Orders', value: opsQuery.data?.data?.productionOrders?.length ?? 0, sub: 'Active & completed', icon: Factory, onClick: () => onNavigate('operations') },
      { label: 'BOM Versions', value: opsQuery.data?.data?.boms?.length ?? 0, sub: 'Configured recipes', icon: PackageCheck, onClick: () => onNavigate('operations') },
      { label: 'QC Inspections', value: opsQuery.data?.data?.qcInspections?.length ?? 0, sub: 'Pass / Reject checks', icon: ShieldCheck, onClick: () => onNavigate('operations') },
      { label: 'Shipments', value: opsQuery.data?.data?.shipments?.length ?? 0, sub: 'Dispatch pipeline', icon: Receipt, onClick: () => onNavigate('operations') },
    ],
    qc: [
      { label: 'QC Inspections', value: opsQuery.data?.data?.qcInspections?.length ?? 0, sub: 'Total recorded', icon: ShieldCheck, onClick: () => onNavigate('operations') },
      { label: 'QC Passed', value: (opsQuery.data?.data?.qcInspections ?? []).filter((q) => q.result === 'PASS' || q.result === 'PASSED').length, sub: 'Approved lots', icon: PackageCheck, onClick: () => onNavigate('operations') },
      { label: 'QC Rejected / Hold', value: (opsQuery.data?.data?.qcInspections ?? []).filter((q) => q.result !== 'PASS' && q.result !== 'PASSED').length, sub: 'Quarantine / Rework', icon: Wrench, onClick: () => onNavigate('operations') },
      { label: 'Production Orders', value: opsQuery.data?.data?.productionOrders?.length ?? 0, sub: 'In shop floor', icon: Factory, onClick: () => onNavigate('operations') },
    ],
    warehouse: [
      { label: 'Stock Lots', value: balances.length, sub: 'Active balances', icon: Warehouse, onClick: () => onNavigate('inventory') },
      { label: 'Total Qty On Hand', value: balances.reduce((a, b) => a + Number(b.qtyOnHand || 0), 0).toFixed(2), sub: 'All warehouses', icon: PackageCheck, onClick: () => onNavigate('inventory') },
      { label: 'Storage Bins', value: binsQuery.data?.data?.length ?? 0, sub: 'Zones / Racks / Bins', icon: Building2, onClick: () => onNavigate('inventory') },
      { label: 'Pending Pick Lists', value: (pickListsQuery.data?.data ?? []).filter((p) => p.status !== 'PICKED').length, sub: 'Awaiting picking', icon: Inbox, onClick: () => onNavigate('inventory') },
    ],
    hr: [
      { label: 'Employees', value: employeesQuery.data?.data?.employees?.length ?? 0, sub: 'Active directory', icon: Users, onClick: () => onNavigate('hrms') },
      { label: 'Attendance Logs', value: attendanceQuery.data?.data?.length ?? 0, sub: 'Recorded entries', icon: CalendarCheck, onClick: () => onNavigate('hrms') },
      { label: 'Leave Requests', value: leavesQuery.data?.data?.length ?? 0, sub: 'Submitted & approved', icon: Inbox, onClick: () => onNavigate('hrms') },
      { label: 'Payroll Runs', value: payrollRuns.length, sub: `Net: ${totalPayrollNet.toLocaleString()}`, icon: Receipt, onClick: () => onNavigate('hrms') },
    ],
    security: [
      { label: 'Gate Passes', value: gatePassesQuery.data?.data?.length ?? 0, sub: 'Visitor & vehicle logs', icon: Shield, onClick: () => onNavigate('security') },
      { label: 'Active Inside Gate', value: (gatePassesQuery.data?.data ?? []).filter((g) => g.status === 'CHECKED_IN').length, sub: 'Currently on premises', icon: UserCheck, onClick: () => onNavigate('security') },
      { label: 'Room Bookings', value: meetingsQuery.data?.data?.length ?? 0, sub: 'Reception schedule', icon: CalendarCheck, onClick: () => onNavigate('security') },
    ],
    employee: [
      { label: 'My Leave Requests', value: leavesQuery.data?.data?.length ?? 0, sub: 'Submitted & approved', icon: CalendarCheck, onClick: () => onNavigate('workplacePlus') },
      { label: 'Helpdesk Tickets', value: helpdeskQuery.data?.data?.length ?? 0, sub: 'IT & facility requests', icon: Inbox, onClick: () => onNavigate('workplacePlus') },
      { label: 'Pending Approvals', value: pendingApprovals, sub: 'Action items', icon: ShieldCheck, onClick: () => onNavigate('approvals') },
    ],
  }[role];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Home', 'Command Center']}
        title="Enterprise Role Dashboards"
        description={`Signed in as ${actor.email} • Live role-scoped telemetry from PostgreSQL.`}
      />

      {/* Gradient Command Hero + Permission-Scoped Role Switcher */}
      <div className="relative overflow-hidden rounded-2xl border border-[#C26D2D]/30 bg-gradient-to-r from-[#031F17] via-[#064E3B] to-[#08382B] p-5 text-[#FAF7F2] shadow-lg shadow-[#042F24]/15">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#B8652B]/25 blur-2xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C26D2D]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#F5D7BC] ring-1 ring-[#C26D2D]/35">
              <Activity className="h-3 w-3" aria-hidden="true" />
              <span>Role Workspace: {role.toUpperCase()} • {actor.permissions.length} Permissions</span>
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-[#FFFDF9]">Dedicated Role Operations &amp; KPIs</h2>
            <p className="text-xs text-[#D2E3DC]">
              Showing live metrics and workflows authorized for your assigned role.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canPo && (
              <button
                type="button"
                onClick={() => onNavigate('po')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-[#FFFDF9] backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <Sparkles className="h-3 w-3 text-[#E8A878]" aria-hidden="true" />
                <span>Purchase Orders</span>
              </button>
            )}
            {canSales && (
              <button
                type="button"
                onClick={() => onNavigate('sales')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-[#FFFDF9] backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <Sparkles className="h-3 w-3 text-[#E8A878]" aria-hidden="true" />
                <span>Sales &amp; Billing</span>
              </button>
            )}
            {canOps && (
              <button
                type="button"
                onClick={() => onNavigate('operations')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-[#FFFDF9] backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <Sparkles className="h-3 w-3 text-[#E8A878]" aria-hidden="true" />
                <span>Shop Floor</span>
              </button>
            )}
            {canSecurity && (
              <button
                type="button"
                onClick={() => onNavigate('security')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-[#FFFDF9] backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <Sparkles className="h-3 w-3 text-[#E8A878]" aria-hidden="true" />
                <span>Gate Entry</span>
              </button>
            )}
          </div>
        </div>

        <div
          className="relative mt-4 flex max-w-full flex-wrap gap-1.5 rounded-xl bg-white/5 p-1.5 backdrop-blur-sm"
          role="tablist"
          aria-label="Dashboard role switcher"
        >
          {availableTabs.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={role === k}
              onClick={() => setRole(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                role === k
                  ? 'bg-[#FFFDF9] text-[#064E3B] shadow-sm font-semibold'
                  : 'text-[#D2E3DC] hover:bg-white/10 hover:text-[#FFFDF9]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Bento KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {roleCards.map((kpi, idx) => {
          const Icon = kpi.icon;
          const accent = ACCENT_CLASSES[idx % ACCENT_CLASSES.length]!;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="group relative flex flex-col justify-between rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 text-left shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#B8652B] hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ring-inset ${accent}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <ArrowUpRight
                  className="h-4 w-4 text-[#D8C5B0] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#B8652B]"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-3">
                <div className="text-xs font-medium text-[#465952]">{kpi.label}</div>
                <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-[#14241E]">
                  {kpi.value}
                </div>
                <div className="mt-1 text-[11px] font-medium tabular-nums text-[#7A8C84]">{kpi.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Multi-Chart Analytics + Action Center */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card
          title={`${role.toUpperCase()} Live Metrics Overview`}
          className="lg:col-span-2"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {role === 'purchase' || role === 'production' || role === 'qc' || role === 'warehouse' || role === 'hr' || role === 'security' || role === 'employee' ? (
                <BarChart data={primaryChartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#465952' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#465952' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#065F46" radius={[8, 8, 0, 0]} />
                </BarChart>
              ) : (
                <AreaChart data={primaryChartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="erpEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#047857" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#C26D2D" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#465952' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#465952' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#047857"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#erpEmeraldGrad)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Distribution &amp; Action Center">
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={mixData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={4}>
                  {mixData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-2 border-t border-[#E5DDD0] pt-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#465952]">Pending Approvals</span>
              <button
                type="button"
                onClick={() => onNavigate('approvals')}
                className="font-semibold text-[#9A4D1A] hover:underline"
              >
                {pendingApprovals > 0 ? `${pendingApprovals} waiting →` : 'All caught up ✓'}
              </button>
            </div>
            {canParties && (
              <div className="flex items-center justify-between">
                <span className="text-[#465952]">Active Parties</span>
                <span className="font-semibold tabular-nums text-[#14241E]">{parties.length}</span>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Permission-Scoped Live Recent Activity Feed */}
      {(canPo || canSales) && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {canPo && (
            <Card
              title="Recent Purchase Orders"
              actions={
                <button
                  type="button"
                  onClick={() => onNavigate('po')}
                  className="text-xs font-medium text-[#9A4D1A] hover:underline"
                >
                  View all →
                </button>
              }
            >
              {pos.length === 0 ? (
                <p className="text-sm text-[#465952]">No purchase orders recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#E5DDD0]/60">
                  {pos.slice(0, 5).map((po) => (
                    <div key={po.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <div className="font-medium text-[#14241E]">{po.documentNumber ?? po.draftNumber ?? po.id.slice(0, 8)}</div>
                        <div className="text-xs text-[#7A8C84]">Procurement Order</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums text-[#14241E]">{Number(po.totalAmount || 0).toLocaleString()}</span>
                        <StatusBadge status={po.status as StatusKind} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {canSales && (
            <Card
              title="Recent Sales Invoices"
              actions={
                <button
                  type="button"
                  onClick={() => onNavigate('sales')}
                  className="text-xs font-medium text-[#9A4D1A] hover:underline"
                >
                  View all →
                </button>
              }
            >
              {invoices.length === 0 ? (
                <p className="text-sm text-[#465952]">No sales invoices posted yet.</p>
              ) : (
                <div className="divide-y divide-[#E5DDD0]/60">
                  {invoices.slice(0, 5).map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <div className="font-medium text-[#14241E]">{inv.documentNumber}</div>
                        <div className="text-xs text-[#7A8C84]">
                          Collected: {Number(inv.paidAmount || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums text-[#14241E]">{Number(inv.totalAmount || 0).toLocaleString()}</span>
                        <StatusBadge status={inv.status as StatusKind} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
