import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { UserPlus, ShieldOff } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface UserDTO {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  mfaEnabled: boolean;
  userRoles: Array<{ role: { id: string; code: string; name: string } }>;
}

interface RoleDTO {
  id: string;
  code: string;
  name: string;
  recordScope: string;
  maxApprovalAmount: string | null;
  permissions: Array<{ permissionKey: string }>;
}

export function UsersAndRolesWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ['iam-users'],
    queryFn: () => apiFetch<UserDTO[]>('/api/v1/iam/users', { token }),
    enabled: Boolean(token),
  });

  const rolesQuery = useQuery({
    queryKey: ['iam-roles'],
    queryFn: () => apiFetch<RoleDTO[]>('/api/v1/iam/roles', { token }),
    enabled: Boolean(token),
  });

  const roles = rolesQuery.data?.data ?? [];
  const effectiveRoleId = roleId || roles[0]?.id || '';

  const createUser = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/iam/users', {
        method: 'POST',
        token,
        body: JSON.stringify({ email, fullName, password, roleId: effectiveRoleId }),
      }),
    onSuccess: () => {
      setEmail('');
      setFullName('');
      setPassword('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['iam-users'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create user.'),
  });

  const revokeSessions = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/iam/users/${id}/revoke-sessions`, { method: 'POST', token }),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">User Management &amp; RBAC Matrix</h1>
        <p className="text-sm text-slate-600">
          Manage tenant users, assign role templates with approval limits, and revoke active device sessions.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <Card title="Create User">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm" />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm" />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8)" className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm" />
          <select value={effectiveRoleId} onChange={(e) => setRoleId(e.target.value)} className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm">
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <Button onClick={() => createUser.mutate()} disabled={!email || !fullName || password.length < 8}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create User</span>
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Users">
          <div className="divide-y divide-slate-200 text-sm">
            {(usersQuery.data?.data ?? []).map((u) => (
              <div key={u.id} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="font-medium text-slate-900">{u.fullName}</div>
                  <div className="text-xs text-slate-500">
                    {u.email} • {u.userRoles.map((ur) => ur.role.code).join(', ') || 'No Role'}
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => revokeSessions.mutate(u.id)}>
                  <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Revoke Sessions</span>
                </Button>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Role & Permission Matrix">
          <div className="divide-y divide-slate-200 text-sm">
            {roles.map((r) => (
              <div key={r.id} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-900">{r.name} ({r.code})</span>
                  <span className="text-xs text-slate-500">Scope: {r.recordScope} • Limit: {r.maxApprovalAmount ?? 'Unlimited'}</span>
                </div>
                <div className="mt-1 text-xs text-slate-600">{r.permissions.length} permission(s) granted</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
