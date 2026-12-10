import React, { useState } from 'react';
import { Button, Card } from '@custom-erp/ui';
import { ShieldCheck, Building2, LogIn } from 'lucide-react';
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
  mode: 'tenant' | 'platform';
}

export function LoginScreen({ onSuccess }: { onSuccess: (payload: LoginSuccessPayload) => void }) {
  const [mode, setMode] = useState<'tenant' | 'platform'>('tenant');
  const [tenantSlug, setTenantSlug] = useState('nilgiri-estates');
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
      if (mode === 'tenant') {
        const res = await apiFetch<{
          accessToken: string;
          refreshToken: string;
          actor: LoginSuccessPayload['actor'];
        }>('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            tenantSlug,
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
      } else {
        const res = await apiFetch<{
          accessToken: string;
          actor: LoginSuccessPayload['actor'];
        }>('/api/v1/platform/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, ...(totpCode ? { totpCode } : {}) }),
        });
        onSuccess({
          accessToken: res.data.accessToken,
          actor: res.data.actor,
          mode: 'platform',
        });
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.problem.detail : 'Unable to sign in. Check API server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex rounded-[8px] border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setMode('tenant');
              setEmail('admin@nilgiri.example.com');
              setPassword('Password123!');
              setError(null);
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-[6px] py-2 text-sm font-medium ${
              mode === 'tenant' ? 'bg-[#1F4E9D] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>Client ERP Login</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('platform');
              setEmail('founder@custom-erp.local');
              setPassword('Founder@12345');
              setError(null);
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-[6px] py-2 text-sm font-medium ${
              mode === 'platform' ? 'bg-[#6D28D9] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Founder Platform</span>
          </button>
        </div>

        <Card title={mode === 'tenant' ? 'Sign in to Client ERP Workspace' : 'Platform Mode — Founder Sign In'}>
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'tenant' && (
              <div>
                <label htmlFor="login-tenant-slug" className="block text-xs font-medium text-slate-700">Company / Tenant Slug</label>
                <input
                  id="login-tenant-slug"
                  required
                  value={tenantSlug}
                  onChange={(e) => setTenantSlug(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            )}
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-700">Email</label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">Password</label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="login-totp" className="block text-xs font-medium text-slate-700">TOTP MFA Code (if enabled)</label>
              <input
                id="login-totp"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="6-digit code"
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-[6px] bg-red-50 p-3 text-xs text-red-800">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className={`w-full ${mode === 'platform' ? 'bg-[#6D28D9] hover:bg-violet-800' : ''}`}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
