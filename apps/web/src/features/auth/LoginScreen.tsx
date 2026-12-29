import React, { useState } from 'react';
import { Button } from '@custom-erp/ui';
import { ArrowRight, Factory, ShieldCheck, Layers, Sparkles } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

export interface LoginSuccessPayload {
  accessToken: string;
  refreshToken?: string;
  actor: {
    userId: string;
    tenantId: string;
    email: string;
    permissions: string[];
  };
  mode: 'tenant';
}

const ROLE_QUICK_LOGINS = [
  { label: 'Super Admin (Full Control & Monitor)', email: 'superadmin@dasaerp.com' },
  { label: 'Primary Admin (TENANT_ADMIN)', email: 'dasaerp@dasaerp.com' },
  { label: 'Second Approver / SoD (TENANT_ADMIN)', email: 'approver@dasaerp.com' },
  { label: 'Managing Director (MD)', email: 'md@dasaerp.com' },
  { label: 'Chief Executive Officer (CEO)', email: 'ceo@dasaerp.com' },
  { label: 'Chief Financial Officer (CFO)', email: 'cfo@dasaerp.com' },
  { label: 'Chief Operating Officer (COO)', email: 'coo@dasaerp.com' },
  { label: 'CTO / IT Administrator', email: 'cto@dasaerp.com' },
  { label: 'HR Manager', email: 'hr@dasaerp.com' },
  { label: 'Purchase Manager', email: 'purchase.mgr@dasaerp.com' },
  { label: 'Purchase Executive', email: 'purchase.exec@dasaerp.com' },
  { label: 'Warehouse Manager', email: 'warehouse@dasaerp.com' },
  { label: 'Storekeeper', email: 'storekeeper@dasaerp.com' },
  { label: 'Production Manager', email: 'production@dasaerp.com' },
  { label: 'Quality Control Manager', email: 'qc@dasaerp.com' },
  { label: 'Sales Manager', email: 'sales@dasaerp.com' },
  { label: 'Internal Auditor (Read-Only)', email: 'auditor@dasaerp.com' },
  { label: 'Receptionist & Front Office', email: 'reception@dasaerp.com' },
  { label: 'Security & Gate Officer', email: 'security@dasaerp.com' },
  { label: 'Employee Self-Service', email: 'employee@dasaerp.com' },
];

export function LoginScreen({ onSuccess }: { onSuccess: (payload: LoginSuccessPayload) => void }) {
  const [email, setEmail] = useState('dasaerp@dasaerp.com');
  const [password, setPassword] = useState('dasaerp');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
        actor: LoginSuccessPayload['actor'];
      }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          ...(totpCode ? { totpCode } : {}),
          deviceName: 'Web Browser',
        }),
      });
      onSuccess({
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
        actor: res.data.actor,
        mode: 'tenant',
      });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.problem.detail : 'Unable to sign in. Check API server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#FAF7F2]">
      {/* Left Hero Panel (Desktop) */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#031F17] via-[#064E3B] to-[#0B3D2E] p-12 text-[#FAF7F2] lg:flex">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#B8652B]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-emerald-400/15 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#C26D2D] to-[#9A4D1A] text-sm font-bold text-[#FFFDF9] shadow-lg shadow-[#9A4D1A]/35">
            DT
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-[#FFFDF9]">DASA TECH</div>
            <div className="text-xs text-[#E8C5A5]">Universal Manufacturing ERP</div>
          </div>
        </div>

        <div className="relative space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C26D2D]/40 bg-[#C26D2D]/15 px-3 py-1 text-xs font-medium text-[#F5D7BC]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Enterprise Command & Traceability Suite</span>
          </div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-[#FFFDF9]">
            One unified platform from shop floor to balance sheet.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-[#D2E3DC]">
            Real-time multi-factory operations, MRP, quality control, double-entry accounting, HRMS payroll, and end-to-end batch genealogy.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
              <Factory className="h-4 w-4 text-[#E8A878]" aria-hidden="true" />
              <div className="mt-2 text-xs font-semibold text-[#FFFDF9]">Multi-Factory</div>
              <div className="text-[11px] text-[#B8D2C8]">MRP & Shop Floor</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <div className="mt-2 text-xs font-semibold text-[#FFFDF9]">Strict RBAC</div>
              <div className="text-[11px] text-[#B8D2C8]">SoD & Audit Trail</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
              <Layers className="h-4 w-4 text-[#E8A878]" aria-hidden="true" />
              <div className="mt-2 text-xs font-semibold text-[#FFFDF9]">Double-Entry</div>
              <div className="text-[11px] text-[#B8D2C8]">Live GL & Stock</div>
            </div>
          </div>
        </div>

        <div className="relative text-xs text-[#9DBCB0]">
          PostgreSQL 16 • NestJS • React 19 • Offline-Ready PWA
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#065F46] to-[#064E3B] text-xs font-bold text-[#FFFDF9] shadow-sm">
              DT
            </div>
            <div>
              <div className="text-sm font-bold text-[#14241E]">DASA TECH — Universal ERP</div>
              <div className="text-xs text-[#465952]">Single-Tenant Enterprise Workspace</div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5DDD0] bg-[#FFFDF9] p-7 shadow-xl shadow-[#14241E]/[0.05]">
            <div className="mb-6">
              <h2 className="text-xl font-bold tracking-tight text-[#14241E]">Sign in to Universal ERP</h2>
              <p className="mt-1 text-xs text-[#465952]">Enter your workspace credentials to access your role dashboard.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="quick-role" className="block text-xs font-semibold text-[#14241E]">
                  Quick Role Selector
                </label>
                <select
                  id="quick-role"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setPassword('dasaerp');
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#D8C5B0] bg-[#FDF4EC]/60 px-3.5 py-2.5 text-sm font-medium text-[#14241E] transition-colors focus:border-[#B8652B] focus:bg-[#FFFDF9] focus:outline-none focus:ring-2 focus:ring-[#B8652B]/20"
                >
                  {ROLE_QUICK_LOGINS.map((r) => (
                    <option key={r.email} value={r.email}>
                      {r.label} — {r.email}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-[#14241E]">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#14241E] transition-colors focus:border-[#B8652B] focus:bg-[#FFFDF9] focus:outline-none focus:ring-2 focus:ring-[#B8652B]/20"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold text-[#14241E]">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#14241E] transition-colors focus:border-[#B8652B] focus:bg-[#FFFDF9] focus:outline-none focus:ring-2 focus:ring-[#B8652B]/20"
                />
              </div>

              <div>
                <label htmlFor="totp" className="block text-xs font-semibold text-[#14241E]">
                  TOTP MFA Code (optional)
                </label>
                <input
                  id="totp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#14241E] transition-colors focus:border-[#B8652B] focus:bg-[#FFFDF9] focus:outline-none focus:ring-2 focus:ring-[#B8652B]/20"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {error}
                </div>
              )}

              <Button type="submit" disabled={loading} className="w-full py-2.5">
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
