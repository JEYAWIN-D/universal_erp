import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, PageHeader } from '@custom-erp/ui';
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
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { apiFetch } from '../../lib/api.js';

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

export function DashboardWorkspace({
  token,
  onNavigate,
}: {
  token: string;
  onNavigate: (
    view: 'po' | 'approvals' | 'sales' | 'hrms' | 'customers' | 'inventory' | 'operations' | 'vendors' | 'finance' | 'security' | 'workplacePlus',
  ) => void;
}) {
  const [role, setRole] = useState<DashboardRole>('executive');

  const poQuery = useQuery({
    queryKey: ['purchase-orders', ''],
    queryFn: () => apiFetch<Array<{ id: string; status: string; totalAmount: string }>>('/api/v1/purchase-orders', { token }),
    enabled: Boolean(token),
  });
  const inboxQuery = useQuery({
    queryKey: ['approvals-inbox-count'],
    queryFn: () => apiFetch<unknown[]>('/api/v1/approvals/inbox', { token }),
    enabled: Boolean(token),
  });
  const salesQuery = useQuery({
    queryKey: ['sales-invoices'],
    queryFn: () => apiFetch<Array<{ id: string; totalAmount: string; paidAmount: string }>>('/api/v1/sales/invoices', { token }),
    enabled: Boolean(token),
  });
  const payrollQuery = useQuery({
    queryKey: ['hrms-payroll-runs'],
    queryFn: () => apiFetch<Array<{ id: string; status: string; totalNet: string }>>('/api/v1/hrms/payroll-runs', { token }),
    enabled: Boolean(token),
  });
  const balancesQuery = useQuery({
    queryKey: ['inventory-balances'],
    queryFn: () => apiFetch<Array<{ id: string; qtyOnHand: string }>>('/api/v1/inventory/balances', { token }),
    enabled: Boolean(token),
  });
  const partiesQuery = useQuery({
    queryKey: ['masters-parties', 'ALL', ''],
    queryFn: () => apiFetch<Array<{ id: string; partyType: string }>>('/api/v1/masters/parties', { token }),
    enabled: Boolean(token),
  });
  const rfqsQuery = useQuery({
    queryKey: ['procurement-rfqs'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/procurement/rfqs', { token }),
    enabled: Boolean(token && role === 'purchase'),
  });
  const vendorInvQuery = useQuery({
    queryKey: ['procurement-vendor-invoices'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/procurement/vendor-invoices', { token }),
    enabled: Boolean(token && role === 'purchase'),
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
    enabled: Boolean(token && (role === 'production' || role === 'qc')),
  });
  const journalsQuery = useQuery({
    queryKey: ['finance-journals-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/finance/journals', { token }),
    enabled: Boolean(token && role === 'finance'),
  });
  const salesOrdersQuery = useQuery({
    queryKey: ['sales-orders-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string; totalAmount: string }>>('/api/v1/sales/orders', { token }),
    enabled: Boolean(token && role === 'sales'),
  });
  const gatePassesQuery = useQuery({
    queryKey: ['security-gate-passes-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/security/gate-passes', { token }),
    enabled: Boolean(token && role === 'security'),
  });
  const meetingsQuery = useQuery({
    queryKey: ['security-meetings-dash'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/security/meetings', { token }),
    enabled: Boolean(token && role === 'security'),
  });
  const helpdeskQuery = useQuery({
    queryKey: ['workplace-helpdesk-dash'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/operations/workplace/helpdesk', { token }),
    enabled: Boolean(token && role === 'employee'),
  });
  const binsQuery = useQuery({
    queryKey: ['inventory-bins'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/inventory/bins', { token }),
    enabled: Boolean(token && role === 'warehouse'),
  });
  const pickListsQuery = useQuery({
    queryKey: ['inventory-pick-lists'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/inventory/pick-lists', { token }),
    enabled: Boolean(token && role === 'warehouse'),
  });
  const employeesQuery = useQuery({
    queryKey: ['hrms-employees'],
    queryFn: () => apiFetch<{ employees: Array<{ id: string }>; categories: Array<{ id: string }> }>('/api/v1/hrms/employees', { token }),
    enabled: Boolean(token && role === 'hr'),
  });
  const attendanceQuery = useQuery({
    queryKey: ['hrms-attendance'],
    queryFn: () => apiFetch<Array<{ id: string; status: string }>>('/api/v1/hrms/attendance', { token }),
    enabled: Boolean(token && role === 'hr'),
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

  const execChartData = [
    { name: 'Sales Billed', value: Number(totalSalesRev.toFixed(2)) },
    { name: 'Collected', value: Number(totalCollected.toFixed(2)) },
    { name: 'PO Commitments', value: Number(totalPoSpend.toFixed(2)) },
    { name: 'Payroll Net', value: Number(totalPayrollNet.toFixed(2)) },
  ];

  const poChartData = [
    { name: 'Draft', value: pos.filter((p) => p.status === 'DRAFT').length },
    { name: 'Submitted', value: pos.filter((p) => p.status === 'SUBMITTED').length },
    { name: 'Approved', value: pos.filter((p) => p.status === 'APPROVED').length },
    { name: 'Posted', value: pos.filter((p) => p.status === 'POSTED').length },
  ];

  const roleCards = {
    executive: [
      { label: 'Purchase Orders', value: pos.length, sub: `Total: ${totalPoSpend.toLocaleString()}`, icon: ShoppingCart, onClick: () => onNavigate('po') },
      { label: 'Sales Invoices', value: invoices.length, sub: `Billed: ${totalSalesRev.toLocaleString()}`, icon: Receipt, onClick: () => onNavigate('sales') },
      { label: 'Pending Approvals', value: pendingApprovals, sub: 'Waiting action', icon: Inbox, onClick: () => onNavigate('approvals') },
      { label: 'Business Parties', value: parties.length, sub: 'Customers & Vendors', icon: Building2, onClick: () => onNavigate('customers') },
      { label: 'Stock Lots', value: balances.length, sub: 'Tracked balances', icon: Warehouse, onClick: () => onNavigate('inventory') },
      { label: 'Payroll Runs', value: payrollRuns.length, sub: `Net: ${totalPayrollNet.toLocaleString()}`, icon: Users, onClick: () => onNavigate('hrms') },
    ],
    finance: [
      { label: 'Sales Billed', value: totalSalesRev.toLocaleString(), sub: `${invoices.length} invoices`, icon: Receipt, onClick: () => onNavigate('sales') },
      { label: 'Receivables Collected', value: totalCollected.toLocaleString(), sub: `Outstanding: ${(totalSalesRev - totalCollected).toLocaleString()}`, icon: Landmark, onClick: () => onNavigate('finance') },
      { label: 'PO Commitments', value: totalPoSpend.toLocaleString(), sub: `${pos.length} orders`, icon: ShoppingCart, onClick: () => onNavigate('po') },
      { label: 'Journal Entries', value: journalsQuery.data?.data?.length ?? 0, sub: 'Posted GL entries', icon: Landmark, onClick: () => onNavigate('finance') },
      { label: 'Payroll Net', value: totalPayrollNet.toLocaleString(), sub: `${payrollRuns.length} runs`, icon: Users, onClick: () => onNavigate('hrms') },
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
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Home', 'Role-Based Dashboards']}
        title="Enterprise Role Dashboards"
        description="Interactive live metrics computed from PostgreSQL transactions. Click any card to drill down."
        actions={
          <div className="flex max-w-full flex-wrap gap-1 rounded-[8px] border border-slate-200 bg-white p-1" role="tablist" aria-label="Dashboard role switcher">
            {(
              [
                ['executive', 'MD / Executive'],
                ['finance', 'CFO / Finance'],
                ['sales', 'Sales & CRM'],
                ['purchase', 'Purchase'],
                ['production', 'Production'],
                ['warehouse', 'Warehouse'],
                ['qc', 'QC & Maint'],
                ['hr', 'HR & Payroll'],
                ['security', 'Security & Front Office'],
                ['employee', 'Employee ESS'],
              ] as Array<[DashboardRole, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={role === k}
                onClick={() => setRole(k)}
                className={`rounded-[6px] px-3 py-1 text-xs font-medium ${
                  role === k ? 'bg-[#1F4E9D] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {roleCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="rounded-[8px] border border-slate-200 bg-white p-4 text-left transition-all hover:border-[#1F4E9D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>{kpi.label}</span>
                <Icon className="h-4 w-4 text-[#1F4E9D]" aria-hidden="true" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{kpi.value}</div>
              <div className="mt-0.5 text-[11px] tabular-nums text-slate-500">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card
          title={role === 'purchase' ? 'Purchase Order Status Breakdown (Live)' : 'Financial Activity Overview (Live DB Totals)'}
          className="lg:col-span-2"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={role === 'purchase' ? poChartData : execChartData}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="value" fill="#1F4E9D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Needs Your Attention">
          {pendingApprovals > 0 ? (
            <div className="space-y-3 text-sm">
              <p className="text-slate-700">
                You have <strong className="text-[#1F4E9D]">{pendingApprovals}</strong> pending approval(s) waiting in your inbox.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('approvals')}
                className="w-full rounded-[6px] bg-[#1F4E9D] px-3 py-2 text-xs font-medium text-white hover:bg-[#183E7E]"
              >
                Open Approvals Inbox
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-500">All approval items are up to date. No pending actions.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
