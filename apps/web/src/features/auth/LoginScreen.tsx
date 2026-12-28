import React, { useState } from 'react';
import { Button, Card } from '@custom-erp/ui';
import { Building2, LogIn } from 'lucide-react';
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

export function LoginScreen({ onSuccess }: { onSuccess: (payload: LoginSuccessPayload) => void }) {
  const [email, setEmail] = useState('admin@nilgiri.example.com');
  const [password, setPassword] = useState('Password123!');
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
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-2.5 rounded-[8px] border border-slate-200 bg-white px-4 py-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-[#1F4E9D] text-xs font-bold text-white">
            DT
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">DASA TECH — Universal Manufacturing ERP</div>
            <div className="text-xs text-slate-500">Single-Tenant Enterprise Workspace</div>
          </div>
        </div>

        <Card title="Sign in to Universal ERP">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="mt-1 min-h-[44px] w-full rounded-[6px] border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#1F4E9D] focus:outline-none focus:ring-2 focus:ring-[#1F4E9D]/20"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="mt-1 min-h-[44px] w-full rounded-[6px] border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#1F4E9D] focus:outline-none focus:ring-2 focus:ring-[#1F4E9D]/20"
              />
            </div>

            <div>
              <label htmlFor="totp" className="block text-xs font-medium text-slate-700">
                TOTP MFA Code (if enabled)
              </label>
              <input
                id="totp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6-digit code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-[6px] border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#1F4E9D] focus:outline-none focus:ring-2 focus:ring-[#1F4E9D]/20"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {error}
              </div>
            )}

            <Button type="submit" className="min-h-[44px] w-full" disabled={loading}>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
            </Button>
          </form>
        </Card>

        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Enterprise Manufacturing ERP — PostgreSQL + NestJS + React</span>
        </div>
      </div>
    </div>
  );
}
