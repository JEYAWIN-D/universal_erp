import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, PageHeader, StatusBadge } from '@custom-erp/ui';
import {
  UserPlus,
  ShieldOff,
  ShieldCheck,
  Search,
  AlertTriangle,
  Clock,
  KeyRound,
  UserCheck,
  Ban,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface UserDTO {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  mfaEnabled: boolean;
  userRoles: Array<{ role: { id: string; code: string; name: string; departmentCode?: string | null } }>;
  scope?: {
    departmentCodesJson?: string[];
    factoryIdsJson?: string[];
    warehouseIdsJson?: string[];
  } | null;
}

interface RoleDTO {
  id: string;
  code: string;
  name: string;
  departmentCode?: string | null;
  description?: string | null;
  recordScope: string;
  maxApprovalAmount: string | null;
  permissions: Array<{ permissionKey: string; effect?: string }>;
}

const MATRIX_PERMISSIONS = [
  'org.companies.company.read',
  'org.items.item.read',
  'org.parties.party.read',
  'org.parties.party.create',
  'procurement.orders.purchase_order.read',
  'procurement.orders.purchase_order.create',
  'procurement.orders.purchase_order.submit',
  'procurement.orders.purchase_order.approve',
  'procurement.orders.purchase_order.post',
  'procurement.grn.goods_receipt.create',
  'inventory.stock.balance.read',
  'inventory.stock.transfer.create',
  'production.orders.production_order.create',
  'production.orders.production_order.complete',
  'qc.inspections.inspection.create',
  'sales.orders.sales_order.read',
  'sales.orders.sales_order.create',
  'sales.invoices.sales_invoice.read',
  'sales.invoices.sales_invoice.create',
  'finance.accounts.account.read',
  'finance.journals.journal_entry.read',
  'finance.journals.journal_entry.post',
  'finance.reports.trial_balance.read',
  'hrms.payroll.payroll_run.read',
  'hrms.payroll.payroll_run.create',
  'hrms.payroll.payroll_run.approved',
  'governance.auditor.engagement.signoff',
  'iam.users.user.read',
  'iam.users.user.create',
  'system.superadmin.full_control',
];

export function UsersAndRolesWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'users' | 'matrix' | 'inspector' | 'delegations' | 'review' | 'monitor'>('users');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [deptCode, setDeptCode] = useState('PURCH');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [explainPerm, setExplainPerm] = useState('procurement.orders.purchase_order.approve');
  const [explainAmount, setExplainAmount] = useState('100000');
  const [explainResult, setExplainResult] = useState<{ allowed: boolean; policyRule: string; reason: string } | null>(null);

  const [delDelegator, setDelDelegator] = useState('');
  const [delDelegate, setDelDelegate] = useState('');
  const [delReason, setDelReason] = useState('');
  const [delHours, setDelHours] = useState('24');

  const [tempUserId, setTempUserId] = useState('');
  const [tempPerm, setTempPerm] = useState('procurement.orders.purchase_order.approve');
  const [tempReason, setTempReason] = useState('');
  const [tempBreakGlass, setTempBreakGlass] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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

  const users = usersQuery.data?.data ?? [];
  const roles = rolesQuery.data?.data ?? [];
  const effectiveRoleId = roleId || roles[0]?.id || '';
  const activeRole = roles.find((r) => r.id === (selectedRoleId || roles[0]?.id)) ?? null;
  const activeUserId = selectedUserId || users[0]?.id || '';

  const effectiveAccessQuery = useQuery({
    queryKey: ['iam-effective-access', activeUserId],
    queryFn: () =>
      apiFetch<{
        user: { email: string; fullName: string; isActive: boolean };
        roles: Array<{ code: string; name: string; maxApprovalAmount: string | null }>;
        effectivePermissions: string[];
        deniedPermissions: string[];
        accessibleModules: string[];
        sodConflicts: Array<{ code: string; severity: string; description: string }>;
        maxApprovalAmount: string | null;
        recordScope: string;
        scope: { departmentCodes: string[]; factoryIds: string[]; warehouseIds: string[] };
      }>(`/api/v1/iam/users/${activeUserId}/effective-access`, { token }),
    enabled: Boolean(token && activeUserId && tab === 'inspector'),
  });

  const delegationsQuery = useQuery({
    queryKey: ['iam-delegations'],
    queryFn: () =>
      apiFetch<Array<{ id: string; delegatorId: string; delegateId: string; endsAt: string; reason: string; isActive: boolean }>>(
        '/api/v1/iam/delegations',
        { token },
      ),
    enabled: Boolean(token && tab === 'delegations'),
  });

  const tempPermsQuery = useQuery({
    queryKey: ['iam-temp-perms'],
    queryFn: () =>
      apiFetch<Array<{ id: string; userId: string; permissionKey: string; expiresAt: string; isBreakGlass: boolean; revokedAt: string | null; reason: string }>>(
        '/api/v1/iam/temporary-permissions',
        { token },
      ),
    enabled: Boolean(token && tab === 'delegations'),
  });

  const reviewQuery = useQuery({
    queryKey: ['iam-access-review'],
    queryFn: () =>
      apiFetch<{
        totalUsers: number;
        inactiveUsers: number;
        usersWithSodConflicts: number;
        expiredUnrevokedTempGrants: number;
        users: Array<{
          id: string;
          email: string;
          fullName: string;
          isActive: boolean;
          roles: string[];
          permissionCount: number;
          sodConflicts: Array<{ code: string; severity: string; description: string }>;
        }>;
      }>('/api/v1/iam/access-review', { token }),
    enabled: Boolean(token && tab === 'review'),
  });

  const monitorQuery = useQuery({
    queryKey: ['iam-superadmin-monitor'],
    queryFn: () =>
      apiFetch<{
        identity: {
          totalUsers: number;
          activeUsers: number;
          inactiveUsers: number;
          totalRoles: number;
          activeSessions: number;
          activeDelegations: number;
          activeTempPerms: number;
        };
        modules: {
          purchaseOrders: number;
          salesOrders: number;
          salesInvoices: number;
          productionOrders: number;
          stockLots: number;
          journalEntries: number;
          payrollRuns: number;
          qcInspections: number;
          openNcrs: number;
          gatePasses: number;
        };
        recentAuditEvents: Array<{
          id: string;
          actorId: string;
          action: string;
          entityType: string;
          entityId: string | null;
          createdAt: string;
        }>;
      }>('/api/v1/iam/superadmin/monitor', { token }),
    enabled: Boolean(token && tab === 'monitor'),
  });

  const createUser = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/iam/users', {
        method: 'POST',
        token,
        body: JSON.stringify({
          email,
          fullName,
          password,
          roleId: effectiveRoleId,
          departmentCodes: deptCode ? [deptCode] : [],
        }),
      }),
    onSuccess: () => {
      setEmail('');
      setFullName('');
      setPassword('');
      setError(null);
      setSuccess('User created with departmental scope.');
      void queryClient.invalidateQueries({ queryKey: ['iam-users'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create user.'),
  });

  const toggleUserStatus = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiFetch(`/api/v1/iam/users/${id}/status`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ isActive, reason: isActive ? 'Re-activated' : 'Offboarded / Deactivated' }),
      }),
    onSuccess: () => {
      setSuccess('User status updated and sessions synced.');
      void queryClient.invalidateQueries({ queryKey: ['iam-users'] });
      void queryClient.invalidateQueries({ queryKey: ['iam-access-review'] });
    },
  });

  const revokeSessions = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/iam/users/${id}/revoke-sessions`, { method: 'POST', token }),
    onSuccess: () => setSuccess('Active sessions revoked.'),
  });

  const updateRolePerm = useMutation({
    mutationFn: (payload: { roleId: string; permissions: Array<{ permissionKey: string; effect: 'ALLOW' | 'DENY' }> }) =>
      apiFetch(`/api/v1/iam/roles/${payload.roleId}/permissions`, {
        method: 'PUT',
        token,
        body: JSON.stringify({ permissions: payload.permissions }),
      }),
    onSuccess: () => {
      setSuccess('Role permission matrix saved.');
      void queryClient.invalidateQueries({ queryKey: ['iam-roles'] });
    },
  });

  const runExplain = useMutation({
    mutationFn: () =>
      apiFetch<{ allowed: boolean; policyRule: string; reason: string }>(`/api/v1/iam/users/${activeUserId}/explain-access`, {
        method: 'POST',
        token,
        body: JSON.stringify({ permission: explainPerm, approvalAmount: explainAmount || undefined }),
      }),
    onSuccess: (res) => setExplainResult(res.data),
  });

  const createDelegation = useMutation({
    mutationFn: () => {
      const now = new Date();
      const ends = new Date(now.getTime() + Number(delHours || 24) * 3600 * 1000);
      return apiFetch('/api/v1/iam/delegations', {
        method: 'POST',
        token,
        body: JSON.stringify({
          delegatorId: delDelegator || users[0]?.id,
          delegateId: delDelegate || users[1]?.id || users[0]?.id,
          startsAt: now.toISOString(),
          endsAt: ends.toISOString(),
          reason: delReason,
        }),
      });
    },
    onSuccess: () => {
      setDelReason('');
      setError(null);
      setSuccess('Time-bound approval delegation created.');
      void queryClient.invalidateQueries({ queryKey: ['iam-delegations'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create delegation.'),
  });

  const grantTemp = useMutation({
    mutationFn: () => {
      const expires = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      return apiFetch('/api/v1/iam/temporary-permissions', {
        method: 'POST',
        token,
        body: JSON.stringify({
          userId: tempUserId || users[0]?.id,
          permissionKey: tempPerm,
          reason: tempReason,
          isBreakGlass: tempBreakGlass,
          expiresAt: expires,
        }),
      });
    },
    onSuccess: () => {
      setTempReason('');
      setError(null);
      setSuccess('Temporary permission granted & audited.');
      void queryClient.invalidateQueries({ queryKey: ['iam-temp-perms'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to grant temporary permission.'),
  });

  const revokeTemp = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/iam/temporary-permissions/${id}/revoke`, { method: 'POST', token }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['iam-temp-perms'] }),
  });

  function toggleMatrixPerm(permKey: string, nextState: 'ALLOW' | 'DENY' | 'NONE') {
    if (!activeRole) return;
    const current = activeRole.permissions.filter((p) => p.permissionKey !== permKey).map((p) => ({
      permissionKey: p.permissionKey,
      effect: (p.effect === 'DENY' ? 'DENY' : 'ALLOW') as 'ALLOW' | 'DENY',
    }));
    if (nextState !== 'NONE') {
      current.push({ permissionKey: permKey, effect: nextState });
    }
    updateRolePerm.mutate({ roleId: activeRole.id, permissions: current });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Governance & Admin', 'Banking-Grade RBAC']}
        title="Users, Departmental Roles & Access Control"
        description="Centralized permission matrix, Explicit Deny, Segregation of Duties, Delegations, and Access Simulator."
        actions={
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['users', 'Users & Scopes'],
                ['matrix', 'Permission Matrix'],
                ['inspector', 'Access Simulator'],
                ['delegations', 'Delegations & Temp'],
                ['review', 'Access Review & SoD'],
                ['monitor', 'SuperAdmin Monitor'],
              ] as const
            ).map(([k, label]) => (
              <Button key={k} size="sm" variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>
                {label}
              </Button>
            ))}
          </div>
        }
      />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {success}
        </div>
      )}

      {tab === 'users' && (
        <>
          <Card title="Onboard User with Departmental Scope">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6)" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <select value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                {['EXEC', 'FIN', 'PURCH', 'PROD', 'QC', 'HR', 'SALES', 'SEC'].map((d) => (
                  <option key={d} value={d}>Dept: {d}</option>
                ))}
              </select>
              <select value={effectiveRoleId} onChange={(e) => setRoleId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              <Button onClick={() => createUser.mutate()} disabled={!email || !fullName || password.length < 6}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Create User</span>
              </Button>
            </div>
          </Card>

          <Card title={`User Directory & Organizational Scopes (${users.length})`}>
            <div className="divide-y divide-slate-100 text-sm">
              {users.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{u.fullName}</span>
                      <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </div>
                    <div className="text-xs text-slate-500">
                      {u.email} • Roles: {u.userRoles.map((ur) => ur.role.code).join(', ') || 'None'}
                      {u.scope?.departmentCodesJson?.length ? ` • Depts: ${u.scope.departmentCodesJson.join(', ')}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setSelectedUserId(u.id);
                        setTab('inspector');
                      }}
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Inspect Access</span>
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => revokeSessions.mutate(u.id)}>
                      <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Revoke Sessions</span>
                    </Button>
                    <Button
                      size="sm"
                      variant={u.isActive ? 'danger' : 'primary'}
                      onClick={() => toggleUserStatus.mutate({ id: u.id, isActive: !u.isActive })}
                    >
                      {u.isActive ? <Ban className="h-3.5 w-3.5" aria-hidden="true" /> : <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                      <span>{u.isActive ? 'Offboard' : 'Activate'}</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {tab === 'matrix' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card title={`Departmental Roles (${roles.length})`}>
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto">
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRoleId(r.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    activeRole?.id === r.id ? 'border-emerald-500 bg-emerald-50/70' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">{r.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                      {r.departmentCode ?? 'ALL'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Scope: {r.recordScope} • Limit: {r.maxApprovalAmount ?? 'Unlimited'} • {r.permissions.length} rules
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Card title={activeRole ? `Editable Permission Matrix — ${activeRole.name}` : 'Select a Role'} className="lg:col-span-2">
            {activeRole && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Permission Key</th>
                      <th className="px-3 py-2">Effect</th>
                      <th className="px-3 py-2 text-right">Set Policy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {MATRIX_PERMISSIONS.map((perm) => {
                      const match = activeRole.permissions.find((p) => p.permissionKey === perm);
                      const state = match ? (match.effect === 'DENY' ? 'DENY' : 'ALLOW') : 'NONE';
                      return (
                        <tr key={perm}>
                          <td className="px-3 py-2 font-mono text-slate-800">{perm}</td>
                          <td className="px-3 py-2">
                            <StatusBadge status={state === 'ALLOW' ? 'APPROVED' : state === 'DENY' ? 'REJECTED' : 'INACTIVE'} />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex gap-1">
                              {(['ALLOW', 'DENY', 'NONE'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => toggleMatrixPerm(perm, opt)}
                                  className={`rounded px-2 py-1 text-[10px] font-semibold ${
                                    state === opt
                                      ? opt === 'ALLOW'
                                        ? 'bg-emerald-600 text-white'
                                        : opt === 'DENY'
                                          ? 'bg-rose-600 text-white'
                                          : 'bg-slate-700 text-white'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'inspector' && (
        <div className="space-y-5">
          <Card title="Select Employee / User to Inspect">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={activeUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>
                ))}
              </select>
            </div>
          </Card>

          {effectiveAccessQuery.data?.data && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card title="What Can This User Access?">
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-700">Assigned Roles:</span>{' '}
                    {effectiveAccessQuery.data.data.roles.map((r) => r.name).join(', ') || 'None'}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Approval Limit:</span>{' '}
                    <span className="font-mono font-bold text-emerald-700">
                      {effectiveAccessQuery.data.data.maxApprovalAmount ?? 'Unlimited'}
                    </span>{' '}
                    • Scope: <strong>{effectiveAccessQuery.data.data.recordScope}</strong>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Accessible Modules:</span>{' '}
                    {effectiveAccessQuery.data.data.accessibleModules.join(', ') || 'None'}
                  </div>
                  {effectiveAccessQuery.data.data.sodConflicts.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        <span>Segregation of Duties Conflicts Detected ({effectiveAccessQuery.data.data.sodConflicts.length})</span>
                      </div>
                      <ul className="mt-1 list-disc pl-5">
                        {effectiveAccessQuery.data.data.sodConflicts.map((c) => (
                          <li key={c.code}>[{c.severity}] {c.description}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <div className="mb-1 font-semibold text-slate-700">
                      Effective Permissions ({effectiveAccessQuery.data.data.effectivePermissions.length}):
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-100 bg-slate-50 p-2 font-mono text-[11px]">
                      {effectiveAccessQuery.data.data.effectivePermissions.map((p) => (
                        <div key={p}>{p}</div>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>

              <Card title="Why Is This User Allowed or Denied?">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Permission Key</label>
                    <select
                      value={explainPerm}
                      onChange={(e) => setExplainPerm(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    >
                      {MATRIX_PERMISSIONS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Simulated Approval Amount (optional)</label>
                    <input
                      type="number"
                      value={explainAmount}
                      onChange={(e) => setExplainAmount(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <Button onClick={() => runExplain.mutate()}>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Evaluate Policy</span>
                  </Button>

                  {explainResult && (
                    <div
                      className={`rounded-xl border p-3.5 text-xs ${
                        explainResult.allowed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-rose-200 bg-rose-50 text-rose-900'
                      }`}
                    >
                      <div className="font-bold">Rule: {explainResult.policyRule}</div>
                      <div className="mt-1">{explainResult.reason}</div>
                    </div>
                  )}
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {tab === 'delegations' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Time-Bound Approval Delegations">
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select value={delDelegator || users[0]?.id || ''} onChange={(e) => setDelDelegator(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                  {users.map((u) => <option key={u.id} value={u.id}>From: {u.fullName}</option>)}
                </select>
                <select value={delDelegate || users[1]?.id || users[0]?.id || ''} onChange={(e) => setDelDelegate(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                  {users.map((u) => <option key={u.id} value={u.id}>To: {u.fullName}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input value={delHours} onChange={(e) => setDelHours(e.target.value)} type="number" placeholder="Hours" className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs" />
                <input value={delReason} onChange={(e) => setDelReason(e.target.value)} placeholder="Leave / Delegation reason" className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs sm:col-span-2" />
              </div>
              <Button size="sm" onClick={() => createDelegation.mutate()} disabled={!delReason.trim()}>
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create Delegation</span>
              </Button>
              <div className="divide-y divide-slate-100 pt-2 text-xs">
                {(delegationsQuery.data?.data ?? []).map((d) => (
                  <div key={d.id} className="py-2">
                    <div className="font-medium text-slate-900">{d.reason}</div>
                    <div className="text-slate-500">Expires: {d.endsAt.slice(0, 16)} • Active: {String(d.isActive)}</div>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <Card title="Temporary & Break-Glass Access Grants">
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select value={tempUserId || users[0]?.id || ''} onChange={(e) => setTempUserId(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                  {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
                <select value={tempPerm} onChange={(e) => setTempPerm(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono">
                  {MATRIX_PERMISSIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input value={tempReason} onChange={(e) => setTempReason(e.target.value)} placeholder="Mandatory audit reason" className="flex-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs" />
                <label className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input type="checkbox" checked={tempBreakGlass} onChange={(e) => setTempBreakGlass(e.target.checked)} />
                  <span>Break-Glass</span>
                </label>
                <Button size="sm" onClick={() => grantTemp.mutate()} disabled={!tempReason.trim()}>
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Grant 24h</span>
                </Button>
              </div>
              <div className="divide-y divide-slate-100 pt-2 text-xs">
                {(tempPermsQuery.data?.data ?? []).map((tp) => (
                  <div key={tp.id} className="flex items-center justify-between py-2">
                    <div>
                      <div className="font-mono font-medium text-slate-900">{tp.permissionKey}</div>
                      <div className="text-slate-500">{tp.reason} • {tp.isBreakGlass ? 'BREAK-GLASS' : 'TEMP'}</div>
                    </div>
                    {!tp.revokedAt && (
                      <Button size="sm" variant="danger" onClick={() => revokeTemp.mutate(tp.id)}>Revoke</Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'review' && reviewQuery.data?.data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card><div className="text-xs text-slate-500">Total Users</div><div className="text-2xl font-bold">{reviewQuery.data.data.totalUsers}</div></Card>
            <Card><div className="text-xs text-slate-500">Inactive / Offboarded</div><div className="text-2xl font-bold">{reviewQuery.data.data.inactiveUsers}</div></Card>
            <Card><div className="text-xs text-slate-500">SoD Conflicts Flagged</div><div className="text-2xl font-bold text-amber-600">{reviewQuery.data.data.usersWithSodConflicts}</div></Card>
            <Card><div className="text-xs text-slate-500">Expired Unrevoked Grants</div><div className="text-2xl font-bold text-rose-600">{reviewQuery.data.data.expiredUnrevokedTempGrants}</div></Card>
          </div>
          <Card title="Periodic Access Review & SoD Audit">
            <div className="divide-y divide-slate-100 text-xs">
              {reviewQuery.data.data.users.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-semibold text-slate-900">{u.fullName} ({u.email})</div>
                    <div className="text-slate-500">Roles: {u.roles.join(', ')} • {u.permissionCount} permissions</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    {u.sodConflicts.length > 0 ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                        {u.sodConflicts.length} SoD Conflict(s)
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                        Clean
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'monitor' && monitorQuery.data?.data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
            <Card><div className="text-xs text-[#465952]">Total Users</div><div className="mt-1 text-2xl font-bold text-[#14241E]">{monitorQuery.data.data.identity.totalUsers}</div></Card>
            <Card><div className="text-xs text-[#465952]">Active Users</div><div className="mt-1 text-2xl font-bold text-[#065F46]">{monitorQuery.data.data.identity.activeUsers}</div></Card>
            <Card><div className="text-xs text-[#465952]">Inactive</div><div className="mt-1 text-2xl font-bold text-rose-700">{monitorQuery.data.data.identity.inactiveUsers}</div></Card>
            <Card><div className="text-xs text-[#465952]">Active Roles</div><div className="mt-1 text-2xl font-bold text-[#14241E]">{monitorQuery.data.data.identity.totalRoles}</div></Card>
            <Card><div className="text-xs text-[#465952]">Live Sessions</div><div className="mt-1 text-2xl font-bold text-[#B8652B]">{monitorQuery.data.data.identity.activeSessions}</div></Card>
            <Card><div className="text-xs text-[#465952]">Delegations</div><div className="mt-1 text-2xl font-bold text-[#14241E]">{monitorQuery.data.data.identity.activeDelegations}</div></Card>
            <Card><div className="text-xs text-[#465952]">Temp Grants</div><div className="mt-1 text-2xl font-bold text-amber-700">{monitorQuery.data.data.identity.activeTempPerms}</div></Card>
          </div>

          <Card title="System-Wide Module Telemetry (Live PostgreSQL Counts)">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
              {Object.entries(monitorQuery.data.data.modules).map(([modKey, count]) => (
                <div key={modKey} className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3">
                  <div className="font-medium capitalize text-[#465952]">
                    {modKey.replace(/([A-Z])/g, ' $1')}
                  </div>
                  <div className="mt-1 text-xl font-bold tabular-nums text-[#064E3B]">{count}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Live Security & Transaction Audit Stream (Latest 25 Events)">
            {monitorQuery.data.data.recentAuditEvents.length === 0 ? (
              <p className="text-xs text-[#7A8C84]">No audit events recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E5DDD0]/60 text-xs">
                {monitorQuery.data.data.recentAuditEvents.map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <span className="font-semibold text-[#14241E]">{ev.action}</span>{' '}
                      <span className="text-[#465952]">on {ev.entityType}</span>{' '}
                      {ev.entityId && <span className="font-mono text-[11px] text-[#7A8C84]">({ev.entityId.slice(0, 8)})</span>}
                    </div>
                    <div className="text-[11px] text-[#7A8C84]">
                      Actor {ev.actorId.slice(0, 8)} • {new Date(ev.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
