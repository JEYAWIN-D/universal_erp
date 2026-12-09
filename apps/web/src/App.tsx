import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, ShoppingCart, Inbox, Menu, SlidersHorizontal, ShieldCheck, Wand2, Landmark, Warehouse, Receipt, Users, Factory } from 'lucide-react';
import { useUiStore } from './store/ui.store.js';
import { PurchaseOrderWorkspace } from './features/procurement/PurchaseOrderWorkspace.js';
import { FounderPanel } from './features/platform/FounderPanel.js';
import { SetupWizard } from './features/setup/SetupWizard.js';
import { FinanceWorkspace } from './features/finance/FinanceWorkspace.js';
import { InventoryWorkspace } from './features/inventory/InventoryWorkspace.js';
import { SalesWorkspace } from './features/sales/SalesWorkspace.js';
import { HrmsWorkspace } from './features/hrms/HrmsWorkspace.js';
import { OperationsWorkspace } from './features/operations/OperationsWorkspace.js';
import { AuditorWorkspace } from './features/governance/AuditorWorkspace.js';

const queryClient = new QueryClient();

export function App() {
  const { t } = useTranslation();
  const { sidebarCollapsed, density, toggleSidebar, setDensity } = useUiStore();
  const [token] = useState<string>(() => localStorage.getItem('erp_access_token') ?? '');
  const [activeView, setActiveView] = useState<'po' | 'sales' | 'inventory' | 'finance' | 'hrms' | 'operations' | 'auditor' | 'setup' | 'founder'>('po');

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <aside
          className={`border-r border-slate-200 bg-white transition-all ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
          aria-label="Main navigation"
        >
          <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
            {!sidebarCollapsed && (
              <span className="text-sm font-bold tracking-tight text-[#1F4E9D]">
                {t('appName')}
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
          <nav className="space-y-1 p-2">
            <a
              href="#dashboard"
              className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>{t('nav.dashboard')}</span>}
            </a>
            <button
              type="button"
              onClick={() => setActiveView('po')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'po'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>{t('nav.purchaseOrders')}</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('sales')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'sales'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Receipt className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>Sales &amp; Billing</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('inventory')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'inventory'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Warehouse className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>Inventory</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('finance')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'finance'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Landmark className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>Finance &amp; Ledger</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('hrms')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'hrms'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>HRMS &amp; Payroll</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('operations')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'operations'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Factory className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>Production &amp; Dispatch</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('auditor')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'auditor'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>Auditor Workspace</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('setup')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'setup'
                  ? 'bg-[#EBF1FA] font-medium text-[#1F4E9D]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Wand2 className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>Setup Wizard</span>}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('founder')}
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-sm ${
                activeView === 'founder'
                  ? 'bg-violet-50 font-medium text-[#6D28D9]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>Founder Panel</span>}
            </button>
            <a
              href="#approvals"
              className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              <Inbox className="h-4 w-4" aria-hidden="true" />
              {!sidebarCollapsed && <span>{t('nav.approvals')}</span>}
            </a>
          </nav>
        </aside>

        <div className="flex flex-1 flex-col">
          <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
            <div className="text-sm text-slate-500">
              Procurement / <span className="font-medium text-slate-900">Purchase Orders</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDensity(density === 'comfortable' ? 'compact' : 'comfortable')}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Density: {density === 'comfortable' ? 'Comfortable' : 'Compact'}</span>
              </button>
            </div>
          </header>

          <main className="flex-1 p-6">
            {activeView === 'po' && <PurchaseOrderWorkspace token={token} />}
            {activeView === 'sales' && <SalesWorkspace token={token} />}
            {activeView === 'inventory' && <InventoryWorkspace token={token} />}
            {activeView === 'finance' && <FinanceWorkspace token={token} />}
            {activeView === 'hrms' && <HrmsWorkspace token={token} />}
            {activeView === 'operations' && <OperationsWorkspace />}
            {activeView === 'auditor' && <AuditorWorkspace />}
            {activeView === 'setup' && <SetupWizard token={token} />}
            {activeView === 'founder' && <FounderPanel token={token} />}
          </main>
        </div>
      </div>
    </QueryClientProvider>
  );
}
