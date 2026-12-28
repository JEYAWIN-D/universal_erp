import React, { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  ShoppingCart,
  Inbox,
  Menu,
  SlidersHorizontal,
  ShieldCheck,
  Wand2,
  Landmark,
  Warehouse,
  Receipt,
  Users,
  Factory,
  Search,
  LogOut,
  Plus,
  BarChart3,
  Bell,
  Briefcase,
  UserCog,
  Building2,
  UserCheck,
  Truck,
  Star,
  ChevronDown,
  ChevronRight,
  Clock,
  X,
  Sun,
  Moon,
  Calendar as CalendarIcon,
  GitBranch,
  Wifi,
  WifiOff,
  RefreshCw,
  Shield,
  FileText,
  Flame,
} from 'lucide-react';
import { PageHeader } from '@custom-erp/ui';
import { useUiStore } from './store/ui.store.js';
import { apiFetch, ApiClientError } from './lib/api.js';
import { LoginScreen, type LoginSuccessPayload } from './features/auth/LoginScreen.js';
import { DashboardWorkspace } from './features/dashboard/DashboardWorkspace.js';
import { PurchaseOrderWorkspace } from './features/procurement/PurchaseOrderWorkspace.js';
import { ApprovalInbox } from './features/approvals/ApprovalInbox.js';
import { SetupWizard } from './features/setup/SetupWizard.js';
import { FinanceWorkspace } from './features/finance/FinanceWorkspace.js';
import { InventoryWorkspace } from './features/inventory/InventoryWorkspace.js';
import { SalesWorkspace } from './features/sales/SalesWorkspace.js';
import { HrmsWorkspace } from './features/hrms/HrmsWorkspace.js';
import { OperationsWorkspace } from './features/operations/OperationsWorkspace.js';
import { AuditorWorkspace } from './features/governance/AuditorWorkspace.js';
import { ReportsWorkspace } from './features/reporting/ReportsWorkspace.js';
import { WorkspaceModulesG1 } from './features/workspace-g1/WorkspaceModulesG1.js';
import { UsersAndRolesWorkspace } from './features/iam/UsersAndRolesWorkspace.js';
import { PartyMasterWorkspace } from './features/masters/PartyMasterWorkspace.js';
import { OrgMastersWorkspace } from './features/masters/OrgMastersWorkspace.js';
import { CalendarWorkspace } from './features/calendar/CalendarWorkspace.js';
import { TraceabilityWorkspace } from './features/trace/TraceabilityWorkspace.js';
import { SecurityAndReceptionWorkspace } from './features/security/SecurityAndReceptionWorkspace.js';
import { DocumentStudioWorkspace } from './features/documents/DocumentStudioWorkspace.js';
import { WorkplacePlusWorkspace } from './features/workplace/WorkplacePlusWorkspace.js';
import { flushOfflineQueue, getPendingSyncCount } from './offline/syncDb.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiClientError && (error.problem.status === 401 || error.problem.status === 403)) {
          return false;
        }
        return failureCount < 2;
      },
    },
  },
});

export type ViewKey =
  | 'dashboard'
  | 'po'
  | 'vendors'
  | 'approvals'
  | 'sales'
  | 'customers'
  | 'buyers'
  | 'inventory'
  | 'finance'
  | 'hrms'
  | 'operations'
  | 'auditor'
  | 'reports'
  | 'g1'
  | 'users'
  | 'orgMasters'
  | 'calendar'
  | 'trace'
  | 'security'
  | 'docStudio'
  | 'workplacePlus'
  | 'setup';

interface NavItem {
  key: ViewKey;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  anyOfPermissions?: string[];
}

const TENANT_NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Executive Dashboard', group: 'Core', icon: LayoutDashboard },
  { key: 'approvals', label: 'Approvals Inbox', group: 'Core', icon: Inbox },
  { key: 'calendar', label: 'Calendar Engine', group: 'Core', icon: CalendarIcon },
  { key: 'security', label: 'Security & Reception', group: 'Core', icon: Shield, anyOfPermissions: ['org.companies.company.read', 'inventory.stock.transfer.create'] },
  { key: 'sales', label: 'Sales, Billing & CRM', group: 'Sales & CRM', icon: Receipt, anyOfPermissions: ['sales.orders.sales_order.read', 'sales.invoices.sales_invoice.read'] },
  { key: 'customers', label: 'Customers Master', group: 'Sales & CRM', icon: Building2, anyOfPermissions: ['org.parties.party.read', 'sales.orders.sales_order.read'] },
  { key: 'buyers', label: 'Buyers Master', group: 'Sales & CRM', icon: UserCheck, anyOfPermissions: ['org.parties.party.read', 'sales.orders.sales_order.read'] },
  { key: 'po', label: 'Procurement & POs', group: 'Procurement', icon: ShoppingCart, anyOfPermissions: ['procurement.orders.purchase_order.read', 'procurement.grn.goods_receipt.create'] },
  { key: 'vendors', label: 'Vendors Master', group: 'Procurement', icon: Truck, anyOfPermissions: ['org.parties.party.read', 'procurement.orders.purchase_order.read'] },
  { key: 'inventory', label: 'Inventory & Warehouse', group: 'Supply Chain', icon: Warehouse, anyOfPermissions: ['inventory.stock.balance.read', 'inventory.stock.transfer.create'] },
  { key: 'operations', label: 'Production, QC & Dispatch', group: 'Supply Chain', icon: Factory, anyOfPermissions: ['production.orders.production_order.create', 'qc.inspections.inspection.create', 'dispatch.shipments.shipment.create'] },
  { key: 'trace', label: 'Genealogy & Trace', group: 'Supply Chain', icon: GitBranch, anyOfPermissions: ['production.orders.production_order.create', 'qc.inspections.inspection.create', 'inventory.stock.balance.read'] },
  { key: 'g1', label: 'Projects, Expenses & Docs', group: 'Supply Chain', icon: Briefcase, anyOfPermissions: ['org.companies.company.read'] },
  { key: 'workplacePlus', label: 'Safety, Utilities & ESS', group: 'Supply Chain', icon: Flame },
  { key: 'finance', label: 'Finance & Accounting', group: 'Finance & HR', icon: Landmark, anyOfPermissions: ['finance.accounts.account.read', 'finance.journals.journal_entry.read', 'finance.reports.trial_balance.read'] },
  { key: 'hrms', label: 'HRMS & Payroll', group: 'Finance & HR', icon: Users, anyOfPermissions: ['hrms.payroll.payroll_run.read', 'hrms.payroll.payroll_run.create'] },
  { key: 'reports', label: 'Reports & BI', group: 'Governance & Admin', icon: BarChart3, anyOfPermissions: ['reporting.datasets.purchase_orders.read', 'reporting.datasets.sales_invoices.read', 'reporting.datasets.stock_balances.read', 'finance.reports.trial_balance.read'] },
  { key: 'docStudio', label: 'Document Studio', group: 'Governance & Admin', icon: FileText, anyOfPermissions: ['documents.register.doc.read'] },
  { key: 'auditor', label: 'Audit & Compliance', group: 'Governance & Admin', icon: ShieldCheck, anyOfPermissions: ['governance.auditor.engagement.create', 'governance.auditor.engagement.signoff'] },
  { key: 'users', label: 'Users & RBAC', group: 'Governance & Admin', icon: UserCog, anyOfPermissions: ['iam.users.user.read'] },
  { key: 'orgMasters', label: 'Org & Item Masters', group: 'Governance & Admin', icon: Building2, anyOfPermissions: ['org.items.item.read', 'org.setup.wizard.execute'] },
  { key: 'setup', label: 'Setup Wizard', group: 'Governance & Admin', icon: Wand2, anyOfPermissions: ['org.setup.wizard.execute'] },
];

const NAV_GROUPS = ['Core', 'Sales & CRM', 'Procurement', 'Supply Chain', 'Finance & HR', 'Governance & Admin'];

function AuthenticatedShell({
  session,
  onLogout,
}: {
  session: LoginSuccessPayload;
  onLogout: () => void;
}) {
  const {
    sidebarCollapsed,
    density,
    theme,
    language,
    activeCompanyId,
    activeBranchId,
    favorites,
    recentViews,
    toggleSidebar,
    setDensity,
    toggleTheme,
    toggleLanguage,
    setActiveCompanyId,
    setActiveBranchId,
    toggleFavorite,
    recordRecentView,
  } = useUiStore();

  const [activeView, setActiveView] = useState<ViewKey>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [syncing, setSyncing] = useState(false);
  const [pendingSync, setPendingSync] = useState(0);

  async function runOfflineSync() {
    if (!navigator.onLine || syncing) return;
    setSyncing(true);
    try {
      await flushOfflineQueue(session.accessToken);
      setPendingSync(await getPendingSyncCount());
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    void getPendingSyncCount().then(setPendingSync).catch(() => {});
    const onOnline = () => {
      setIsOnline(true);
      void runOfflineSync();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const interval = window.setInterval(() => {
      if (navigator.onLine) void runOfflineSync();
    }, 45000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(interval);
    };
  }, [session.accessToken]);

  function navigateTo(view: ViewKey) {
    setActiveView(view);
    if (session.mode === 'tenant') {
      recordRecentView(view);
    }
    setMobileNavOpen(false);
    setCmdOpen(false);
    setQuickCreateOpen(false);
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
        setQuickCreateOpen(false);
        setNotifOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () =>
      apiFetch<Array<{ id: string; code: string; name: string; branches: Array<{ id: string; code: string; name: string }> }>>(
        '/api/v1/org/companies',
        { token: session.accessToken },
      ),
    enabled: session.mode === 'tenant',
  });

  const inboxQuery = useQuery({
    queryKey: ['approvals-inbox-count'],
    queryFn: () => apiFetch<unknown[]>('/api/v1/approvals/inbox', { token: session.accessToken }),
    enabled: session.mode === 'tenant',
  });

  const notifQuery = useQuery({
    queryKey: ['notifications-list'],
    queryFn: () =>
      apiFetch<Array<{ id: string; title: string; body: string; createdAt: string; readAt: string | null }>>(
        '/api/v1/notifications',
        { token: session.accessToken },
      ),
    enabled: session.mode === 'tenant' && notifOpen,
  });

  const searchQuery = useQuery({
    queryKey: ['global-search', cmdQuery],
    queryFn: () =>
      apiFetch<Array<{ module: string; entityType: string; id: string; label: string }>>(
        `/api/v1/search?q=${encodeURIComponent(cmdQuery)}`,
        { token: session.accessToken },
      ),
    enabled: session.mode === 'tenant' && cmdOpen && cmdQuery.trim().length >= 2,
  });

  const companies = companiesQuery.data?.data ?? [];
  const selectedCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0] ?? null;
  const branches = selectedCompany?.branches ?? [];
  const selectedBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;
  const inboxCount = inboxQuery.data?.data?.length ?? 0;

  const authorizedNavItems = useMemo(() => {
    const perms = new Set(session.actor.permissions ?? []);
    return TENANT_NAV_ITEMS.filter(
      (item) => !item.anyOfPermissions || item.anyOfPermissions.some((p) => perms.has(p)),
    );
  }, [session.actor.permissions]);

  const filteredNavItems = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    return q ? authorizedNavItems.filter((i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)) : authorizedNavItems;
  }, [navSearch, authorizedNavItems]);

  const activeNavMeta = TENANT_NAV_ITEMS.find((i) => i.key === activeView);

  return (
    <div className={`flex min-h-screen ${theme === 'dark' ? 'dark bg-[#071511] text-[#F5EFE6]' : 'bg-[#FAF7F2] text-[#14241E]'}`}>
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-[#042F24]/50 lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-[#E5DDD0] bg-[#FFFDF9] transition-all lg:static ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${sidebarCollapsed ? 'w-64 lg:w-16' : 'w-64'}`}
        aria-label="Main navigation"
      >
        <div className="flex h-15 items-center justify-between border-b border-[#E5DDD0]/70 px-3.5">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#065F46] to-[#064E3B] text-xs font-bold text-[#FFFDF9] shadow-sm shadow-[#064E3B]/25">
                UE
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-[#14241E]">Universal ERP</div>
                <div className="text-[10px] font-medium text-[#7A8C84]">Manufacturing Suite</div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
            className="rounded-lg p-1.5 text-[#465952] transition-colors hover:bg-[#F4EFE6] hover:text-[#14241E]"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="border-b border-[#E5DDD0]/70 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#7A8C84]" aria-hidden="true" />
              <input
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Filter modules..."
                aria-label="Filter navigation modules"
                className="w-full rounded-[6px] border border-[#E5DDD0] bg-[#FAF7F2] py-1.5 pl-8 pr-2 text-xs text-[#14241E] placeholder:text-[#7A8C84] focus:border-[#B8652B] focus:bg-[#FFFDF9] focus:outline-none"
              />
            </div>
          </div>
        )}

        <nav className="flex-1 space-y-3 overflow-y-auto p-2">
            <>
              {!sidebarCollapsed && favorites.length > 0 && !navSearch && (
                <div className="space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Favorites
                  </div>
                  {authorizedNavItems.filter((i) => favorites.includes(i.key)).map((item) => (
                    <NavBtn
                      key={`fav-${item.key}`}
                      icon={item.icon}
                      label={item.label}
                      active={activeView === item.key}
                      collapsed={false}
                      isFavorite
                      onToggleFavorite={() => toggleFavorite(item.key)}
                      onClick={() => navigateTo(item.key)}
                    />
                  ))}
                </div>
              )}

              {!sidebarCollapsed && !navSearch && (() => {
                const visibleRecent = recentViews
                  .map((vk) => authorizedNavItems.find((i) => i.key === vk))
                  .filter((m): m is NavItem => Boolean(m))
                  .slice(0, 3);
                if (visibleRecent.length === 0) return null;
                return (
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>Recent</span>
                    </div>
                    <div className="flex flex-wrap gap-1 px-1.5">
                      {visibleRecent.map((meta) => (
                        <button
                          key={`recent-${meta.key}`}
                          type="button"
                          onClick={() => navigateTo(meta.key)}
                          className="rounded bg-[#F4EFE6] px-2 py-0.5 text-[11px] font-medium text-[#465952] hover:bg-[#FDF4EC] hover:text-[#9A4D1A]"
                        >
                          {meta.label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {NAV_GROUPS.map((group) => {
                const items = filteredNavItems.filter((i) => i.group === group);
                if (items.length === 0) return null;
                const isGroupCollapsed = collapsedGroups.includes(group) && !navSearch;
                return (
                  <div key={group} className="space-y-0.5">
                    {!sidebarCollapsed && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) =>
                            prev.includes(group) ? prev.filter((g) => g !== group) : [...prev, group],
                          )
                        }
                        className="flex w-full items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-700"
                      >
                        <span>{group}</span>
                        {isGroupCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </button>
                    )}
                    {!isGroupCollapsed &&
                      items.map((item) => (
                        <NavBtn
                          key={item.key}
                          icon={item.icon}
                          label={
                            item.key === 'approvals' && inboxCount > 0
                              ? `${item.label} (${inboxCount})`
                              : item.label
                          }
                          active={activeView === item.key}
                          collapsed={sidebarCollapsed}
                          isFavorite={favorites.includes(item.key)}
                          onToggleFavorite={() => toggleFavorite(item.key)}
                          onClick={() => navigateTo(item.key)}
                        />
                      ))}
                  </div>
                );
              })}
            </>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-15 items-center justify-between gap-2 border-b border-[#E5DDD0]/85 bg-[#FFFDF9]/85 px-3 backdrop-blur-md sm:px-4 lg:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-[6px] border border-[#E5DDD0] p-1.5 text-[#465952] hover:bg-[#F4EFE6] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            {session.mode === 'tenant' && companies.length > 0 && (
              <div className="hidden items-center gap-1.5 md:flex">
                <select
                  aria-label="Active Company"
                  value={selectedCompany?.id ?? ''}
                  onChange={(e) => setActiveCompanyId(e.target.value)}
                  className="rounded-[6px] border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1 text-xs font-medium text-[#14241E]"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
                {branches.length > 0 && (
                  <select
                    aria-label="Active Branch"
                    value={selectedBranch?.id ?? ''}
                    onChange={(e) => setActiveBranchId(e.target.value)}
                    className="rounded-[6px] border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1 text-xs text-[#14241E]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-2 rounded-[6px] border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs text-[#465952] hover:bg-[#F4EFE6]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Search or jump…</span>
              <kbd className="rounded border border-[#D8C5B0] bg-[#FFFDF9] px-1 text-[10px]">Ctrl+K</kbd>
            </button>

            {session.mode === 'tenant' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setQuickCreateOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#B8652B] to-[#9A4D1A] px-3 py-1.5 text-xs font-medium text-[#FFFDF9] shadow-sm shadow-[#9A4D1A]/20 transition-all hover:from-[#C26D2D] hover:to-[#8A4214]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Quick Create</span>
                </button>
                {quickCreateOpen && (
                  <div className="absolute left-0 top-9 z-30 w-48 rounded-[8px] border border-slate-200 bg-white py-1 shadow-lg">
                    {(
                      [
                        ['customers', 'New Customer'],
                        ['buyers', 'New Buyer'],
                        ['vendors', 'New Vendor'],
                        ['po', 'New Purchase Order'],
                        ['sales', 'New Sales Order'],
                        ['hrms', 'New Payroll Run'],
                      ] as Array<[ViewKey, string]>
                    )
                      .filter(([vk]) => authorizedNavItems.some((i) => i.key === vk))
                      .map(([vk, label]) => (
                      <button
                        key={vk}
                        type="button"
                        onClick={() => navigateTo(vk)}
                        className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runOfflineSync()}
              title="Click to sync offline queue now"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                !isOnline
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : syncing
                    ? 'border-blue-200 bg-blue-50 text-[#1F4E9D]'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {!isOnline ? (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : syncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {!isOnline ? 'Offline' : syncing ? 'Syncing...' : 'Online'}
                {pendingSync > 0 ? ` (${pendingSync})` : ''}
              </span>
            </button>
            {session.mode === 'tenant' && (
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-[6px] border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {inboxCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                    {inboxCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="rounded-[6px] border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label="Toggle language"
              className="rounded-[6px] border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {language === 'en' ? 'EN' : 'தமிழ்'}
            </button>
            <button
              type="button"
              onClick={() => setDensity(density === 'comfortable' ? 'compact' : 'comfortable')}
              className="hidden items-center gap-1.5 rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{density === 'comfortable' ? 'Comfortable' : 'Compact'}</span>
            </button>
            <span className="hidden text-xs text-slate-600 lg:inline">{session.actor.email}</span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 space-y-4 p-4 lg:p-6">
          {activeView === 'customers' && (
            <PageHeader
              breadcrumbs={['Sales & CRM', 'Customers Master']}
              title="Customer Management"
              description="Manage customer profiles, contacts, multiple addresses, credit limits, documents, and ledgers."
            />
          )}
          {activeView === 'buyers' && (
            <PageHeader
              breadcrumbs={['Sales & CRM', 'Buyers Master']}
              title="Buyer Management"
              description="Manage purchasing contacts and buyer organizations linked to Customer Masters."
            />
          )}
          {activeView === 'vendors' && (
            <PageHeader
              breadcrumbs={['Procurement', 'Vendors Master']}
              title="Vendor Management"
              description="Manage supplier profiles, contacts, addresses, bank details, documents, and ledgers."
            />
          )}

          {activeView === 'dashboard' && <DashboardWorkspace token={session.accessToken} actor={session.actor} onNavigate={(v) => navigateTo(v)} />}
          {activeView === 'po' && <PurchaseOrderWorkspace token={session.accessToken} />}
          {activeView === 'vendors' && <PartyMasterWorkspace token={session.accessToken} mode="VENDOR" />}
          {activeView === 'approvals' && <ApprovalInbox token={session.accessToken} />}
          {activeView === 'sales' && <SalesWorkspace token={session.accessToken} />}
          {activeView === 'customers' && <PartyMasterWorkspace token={session.accessToken} mode="CUSTOMER" />}
          {activeView === 'buyers' && <PartyMasterWorkspace token={session.accessToken} mode="BUYER" />}
          {activeView === 'inventory' && <InventoryWorkspace token={session.accessToken} />}
          {activeView === 'finance' && <FinanceWorkspace token={session.accessToken} />}
          {activeView === 'hrms' && <HrmsWorkspace token={session.accessToken} />}
          {activeView === 'operations' && <OperationsWorkspace token={session.accessToken} />}
          {activeView === 'auditor' && <AuditorWorkspace token={session.accessToken} />}
          {activeView === 'reports' && <ReportsWorkspace token={session.accessToken} actor={session.actor} onNavigate={(v) => navigateTo(v as ViewKey)} />}
          {activeView === 'g1' && <WorkspaceModulesG1 token={session.accessToken} />}
          {activeView === 'users' && <UsersAndRolesWorkspace token={session.accessToken} />}
          {activeView === 'orgMasters' && <OrgMastersWorkspace token={session.accessToken} />}
          {activeView === 'calendar' && <CalendarWorkspace token={session.accessToken} />}
          {activeView === 'trace' && <TraceabilityWorkspace token={session.accessToken} />}
          {activeView === 'security' && <SecurityAndReceptionWorkspace token={session.accessToken} />}
          {activeView === 'docStudio' && <DocumentStudioWorkspace token={session.accessToken} />}
          {activeView === 'workplacePlus' && <WorkplacePlusWorkspace token={session.accessToken} />}
          {activeView === 'setup' && <SetupWizard token={session.accessToken} />}
        </main>
      </div>

      {notifOpen && (
        <div className="fixed inset-y-0 right-0 z-40 w-80 border-l border-slate-200 bg-white p-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">Notifications ({inboxCount} pending)</h2>
            <button type="button" onClick={() => setNotifOpen(false)} aria-label="Close notifications" className="rounded p-1 hover:bg-slate-100">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setNotifOpen(false);
                navigateTo('approvals');
              }}
              className="w-full rounded-[6px] border border-blue-200 bg-blue-50 px-3 py-2 text-left font-medium text-[#1F4E9D] hover:bg-blue-100"
            >
              Open Approvals Inbox ({inboxCount} waiting)
            </button>
            {(notifQuery.data?.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-slate-500">No recent notifications.</p>
            ) : (
              (notifQuery.data?.data ?? []).map((n) => (
                <div key={n.id} className="rounded-[6px] border border-slate-100 bg-slate-50 p-2.5">
                  <div className="font-medium text-slate-900">{n.title}</div>
                  <div className="mt-0.5 text-slate-600">{n.body}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 pt-24">
          <div className="w-full max-w-lg rounded-[8px] border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-200 p-3">
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Search screens, POs, invoices, customers, vendors..."
                className="w-full text-sm outline-none"
              />
            </div>
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto p-1">
              {authorizedNavItems
                .filter((c) => c.label.toLowerCase().includes(cmdQuery.toLowerCase()))
                .map((cmd) => (
                  <li key={cmd.key}>
                    <button
                      type="button"
                      onClick={() => {
                        navigateTo(cmd.key);
                        setCmdQuery('');
                      }}
                      className="flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      <span>{cmd.label}</span>
                      <span className="text-xs text-slate-400">{cmd.group}</span>
                    </button>
                  </li>
                ))}
              {(searchQuery.data?.data ?? []).map((hit) => (
                <li key={`${hit.entityType}-${hit.id}`}>
                  <button
                    type="button"
                    onClick={() => {
                      const targetView: ViewKey =
                        hit.module === 'procurement'
                          ? 'po'
                          : hit.module === 'sales'
                            ? 'sales'
                            : hit.module === 'projects'
                              ? 'g1'
                              : 'dashboard';
                      navigateTo(targetView);
                      setCmdQuery('');
                    }}
                    className="flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm hover:bg-blue-50"
                  >
                    <span className="font-medium text-slate-900">{hit.label}</span>
                    <span className="text-xs uppercase text-[#1F4E9D]">{hit.entityType}</span>
                  </button>
                </li>
              ))}
            </ul>
            {activeNavMeta && (
              <div className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
                Current: {activeNavMeta.group} / {activeNavMeta.label}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NavBtn({
  icon: Icon,
  label,
  active,
  collapsed,
  isFavorite,
  onToggleFavorite,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  collapsed: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClick: () => void;
}) {
  return (
    <div
      className={`group flex items-center rounded-lg transition-colors ${
        active
          ? 'bg-[#FDF4EC] text-[#064E3B] ring-1 ring-[#B8652B]/25'
          : 'text-[#465952] hover:bg-[#F4EFE6]/80 hover:text-[#14241E]'
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        className={`flex flex-1 items-center gap-2.5 px-2.5 py-2 text-left text-xs ${
          active ? 'font-semibold' : 'font-medium'
        }`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#B8652B]' : 'text-[#7A8C84] group-hover:text-[#465952]'}`} aria-hidden="true" />
        {!collapsed && <span className="truncate">{label}</span>}
      </button>
      {!collapsed && (
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label={isFavorite ? `Remove ${label} from favorites` : `Add ${label} to favorites`}
          className={`mr-1.5 rounded p-1 ${
            isFavorite ? 'text-[#B8652B]' : 'text-[#D8C5B0] opacity-0 group-hover:opacity-100 hover:text-[#B8652B]'
          }`}
        >
          <Star className="h-3 w-3" fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function App() {
  const [session, setSession] = useState<LoginSuccessPayload | null>(() => {
    const raw = localStorage.getItem('erp_session');
    return raw ? (JSON.parse(raw) as LoginSuccessPayload) : null;
  });

  useEffect(() => {
    function onUpdated(ev: Event) {
      const custom = ev as CustomEvent<LoginSuccessPayload>;
      if (custom.detail) setSession(custom.detail);
    }
    function onExpired() {
      queryClient.clear();
      setSession(null);
    }
    window.addEventListener('erp-session-updated', onUpdated);
    window.addEventListener('erp-session-expired', onExpired);
    return () => {
      window.removeEventListener('erp-session-updated', onUpdated);
      window.removeEventListener('erp-session-expired', onExpired);
    };
  }, []);

  function handleLoginSuccess(payload: LoginSuccessPayload) {
    localStorage.setItem('erp_session', JSON.stringify(payload));
    localStorage.setItem('erp_access_token', payload.accessToken);
    setSession(payload);
  }

  async function handleLogout() {
    if (session?.mode === 'tenant') {
      try {
        await apiFetch('/api/v1/auth/logout', { method: 'POST', token: session.accessToken });
      } catch {
        // ignore network errors on logout
      }
    }
    localStorage.removeItem('erp_session');
    localStorage.removeItem('erp_access_token');
    setSession(null);
  }

  return (
    <QueryClientProvider client={queryClient}>
      {session ? (
        <AuthenticatedShell session={session} onLogout={handleLogout} />
      ) : (
        <LoginScreen onSuccess={handleLoginSuccess} />
      )}
    </QueryClientProvider>
  );
}
