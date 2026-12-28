import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { Award, Building, Flame, GraduationCap, LifeBuoy, UserCheck, Zap } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

type TabKey = 'ehs' | 'utilities' | 'training' | 'helpdesk' | 'contractors' | 'ess';

export function WorkplacePlusWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('ehs');
  const [title, setTitle] = useState('');
  const [incidentType, setIncidentType] = useState<'INCIDENT' | 'NEAR_MISS' | 'WORK_PERMIT' | 'DRILL'>('NEAR_MISS');
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [meterCode, setMeterCode] = useState('MTR-ELEC-01');
  const [meterType, setMeterType] = useState<'ELECTRICITY' | 'WATER' | 'STEAM' | 'FUEL' | 'GAS'>('ELECTRICITY');
  const [readingValue, setReadingValue] = useState('1250');
  const [unitCode, setUnitCode] = useState('KWH');
  const [ticketCategory, setTicketCategory] = useState('IT');
  const [ticketSubject, setTicketSubject] = useState('');
  const [courseName, setCourseName] = useState('Machine Safety & LOTO');
  const [empId, setEmpId] = useState('');
  const [contrCode, setContrCode] = useState('');
  const [contrName, setContrName] = useState('');
  const [contrWorkers, setContrWorkers] = useState('10');
  const [error, setError] = useState<string | null>(null);

  const incidentsQuery = useQuery({
    queryKey: ['ehs-incidents'],
    queryFn: () =>
      apiFetch<Array<{ id: string; incidentNumber: string; incidentType: string; severity: string; title: string; status: string }>>(
        '/api/v1/ehs/incidents',
        { token },
      ),
    enabled: Boolean(token) && tab === 'ehs',
  });

  const utilitiesQuery = useQuery({
    queryKey: ['utilities-readings'],
    queryFn: () =>
      apiFetch<Array<{ id: string; meterCode: string; meterType: string; readingValue: string; unitCode: string; recordedAt: string }>>(
        '/api/v1/utilities/readings',
        { token },
      ),
    enabled: Boolean(token) && tab === 'utilities',
  });

  const employeesQuery = useQuery({
    queryKey: ['hrms-employees'],
    queryFn: () => apiFetch<{ employees: Array<{ id: string; employeeCode: string; fullName: string }> }>('/api/v1/hrms/employees', { token }),
    enabled: Boolean(token) && tab === 'training',
  });

  const trainingQuery = useQuery({
    queryKey: ['training-records'],
    queryFn: () =>
      apiFetch<Array<{ id: string; courseName: string; status: string; isExpired: boolean; issuedAt: string }>>(
        '/api/v1/training/records',
        { token },
      ),
    enabled: Boolean(token) && tab === 'training',
  });

  const helpdeskQuery = useQuery({
    queryKey: ['helpdesk-tickets'],
    queryFn: () =>
      apiFetch<Array<{ id: string; ticketNumber: string; category: string; priority: string; subject: string; status: string }>>(
        '/api/v1/helpdesk/tickets',
        { token },
      ),
    enabled: Boolean(token) && tab === 'helpdesk',
  });

  const essQuery = useQuery({
    queryKey: ['ess-me'],
    queryFn: () =>
      apiFetch<{
        userEmail: string;
        leaves: unknown[];
        advances: unknown[];
        trainings: unknown[];
        myTickets: unknown[];
      }>('/api/v1/ess/me', { token }),
    enabled: Boolean(token) && tab === 'ess',
  });

  const contractorsQuery = useQuery({
    queryKey: ['hrms-contractors'],
    queryFn: () =>
      apiFetch<Array<{ id: string; code: string; name: string; workerCount: number; isLicenceExpired: boolean }>>(
        '/api/v1/hrms/contractors',
        { token },
      ),
    enabled: Boolean(token) && tab === 'contractors',
  });

  const createContractor = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/hrms/contractors', {
        method: 'POST',
        token,
        body: JSON.stringify({ code: contrCode, name: contrName, workerCount: Number(contrWorkers) || 0 }),
      }),
    onSuccess: () => {
      setContrCode('');
      setContrName('');
      void queryClient.invalidateQueries({ queryKey: ['hrms-contractors'] });
    },
  });

  const createIncident = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/ehs/incidents', {
        method: 'POST',
        token,
        body: JSON.stringify({ incidentType, severity, title }),
      }),
    onSuccess: () => {
      setTitle('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['ehs-incidents'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to report incident.'),
  });

  const closeIncident = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/ehs/incidents/${id}/close`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ correctiveAction: 'Verified & closed' }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['ehs-incidents'] }),
  });

  const recordUtility = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/utilities/readings', {
        method: 'POST',
        token,
        body: JSON.stringify({ meterCode, meterType, readingValue, unitCode }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['utilities-readings'] });
    },
  });

  const employees = employeesQuery.data?.data?.employees ?? [];
  const effectiveEmpId = empId || employees[0]?.id || '';

  const addTraining = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/training/records', {
        method: 'POST',
        token,
        body: JSON.stringify({
          employeeId: effectiveEmpId,
          courseName,
          issuedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
        }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['training-records'] }),
  });

  const createTicket = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/helpdesk/tickets', {
        method: 'POST',
        token,
        body: JSON.stringify({ category: ticketCategory, subject: ticketSubject }),
      }),
    onSuccess: () => {
      setTicketSubject('');
      void queryClient.invalidateQueries({ queryKey: ['helpdesk-tickets'] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">EHS Safety, Utilities, Training, Helpdesk &amp; ESS</h1>
          <p className="text-sm text-slate-600">
            Plant safety &amp; work permits, utility meters, operator certifications, internal helpdesk, and employee self-service.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['ehs', 'EHS Safety', Flame],
            ['utilities', 'Utilities & Energy', Zap],
            ['training', 'Training & Auth', GraduationCap],
            ['helpdesk', 'Helpdesk', LifeBuoy],
            ['contractors', 'Contractors', Building],
            ['ess', 'Self-Service (ESS)', UserCheck],
          ].map(([key, label, Icon]) => {
            const Ic = Icon as React.ComponentType<{ className?: string }>;
            return (
              <Button
                key={key as string}
                size="sm"
                variant={tab === key ? 'primary' : 'secondary'}
                onClick={() => setTab(key as TabKey)}
              >
                <Ic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label as string}</span>
              </Button>
            );
          })}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {tab === 'ehs' && (
        <Card title="Safety Incidents, Near Misses & Work Permits">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <select
              value={incidentType}
              onChange={(e) => setIncidentType(e.target.value as typeof incidentType)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="NEAR_MISS">Near Miss</option>
              <option value="INCIDENT">Safety Incident</option>
              <option value="WORK_PERMIT">Work Permit</option>
              <option value="DRILL">Safety Drill</option>
            </select>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as typeof severity)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Incident / Permit Title"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <Button className="min-h-[44px]" disabled={!title.trim()} onClick={() => createIncident.mutate()}>
              Report / Issue
            </Button>
          </div>
          <div className="mt-3 divide-y divide-slate-200 text-xs">
            {(incidentsQuery.data?.data ?? []).map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-mono font-semibold">{i.incidentNumber}</span> — {i.title} ({i.incidentType})
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={i.severity} />
                  <StatusBadge status={i.status} />
                  {i.status !== 'CLOSED' && (
                    <Button size="sm" variant="secondary" onClick={() => closeIncident.mutate(i.id)}>
                      Close
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'utilities' && (
        <Card title="Utilities & Energy Consumption Logs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            <input value={meterCode} onChange={(e) => setMeterCode(e.target.value)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" placeholder="Meter Code" />
            <select value={meterType} onChange={(e) => setMeterType(e.target.value as typeof meterType)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm">
              <option value="ELECTRICITY">ELECTRICITY</option>
              <option value="WATER">WATER</option>
              <option value="STEAM">STEAM</option>
              <option value="FUEL">FUEL</option>
              <option value="GAS">GAS</option>
            </select>
            <input type="number" value={readingValue} onChange={(e) => setReadingValue(e.target.value)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" placeholder="Reading" />
            <input value={unitCode} onChange={(e) => setUnitCode(e.target.value)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" placeholder="Unit" />
            <Button className="min-h-[44px]" onClick={() => recordUtility.mutate()}>Log Reading</Button>
          </div>
          <div className="mt-3 divide-y divide-slate-200 text-xs">
            {(utilitiesQuery.data?.data ?? []).map((u) => (
              <div key={u.id} className="flex items-center justify-between py-2">
                <span><strong>{u.meterCode}</strong> ({u.meterType})</span>
                <span className="font-mono">{u.readingValue} {u.unitCode}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'training' && (
        <Card title="Employee Training & Machine Authorization">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select value={effectiveEmpId} onChange={(e) => setEmpId(e.target.value)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm">
              <option value="">Select Employee</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.employeeCode} — {e.fullName}</option>
              ))}
            </select>
            <input value={courseName} onChange={(e) => setCourseName(e.target.value)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" placeholder="Course / Certification" />
            <Button className="min-h-[44px]" disabled={!effectiveEmpId} onClick={() => addTraining.mutate()}>
              <Award className="h-4 w-4" aria-hidden="true" />
              <span>Record Certification</span>
            </Button>
          </div>
          <div className="mt-3 divide-y divide-slate-200 text-xs">
            {(trainingQuery.data?.data ?? []).map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2">
                <span>{t.courseName}</span>
                <StatusBadge status={t.isExpired ? 'EXPIRED' : t.status} />
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'helpdesk' && (
        <Card title="Internal Helpdesk & SLA Tickets">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm">
              <option value="IT">IT</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="HR">HR</option>
              <option value="FACILITIES">FACILITIES</option>
              <option value="SAFETY">SAFETY</option>
            </select>
            <input value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" placeholder="Ticket Subject" />
            <Button className="min-h-[44px]" disabled={!ticketSubject.trim()} onClick={() => createTicket.mutate()}>Raise Ticket</Button>
          </div>
          <div className="mt-3 divide-y divide-slate-200 text-xs">
            {(helpdeskQuery.data?.data ?? []).map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2">
                <span><strong className="font-mono">{t.ticketNumber}</strong> [{t.category}] — {t.subject}</span>
                <StatusBadge status={t.status} />
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'contractors' && (
        <Card title="Contractor Master & Compliance">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input value={contrCode} onChange={(e) => setContrCode(e.target.value)} placeholder="Code (e.g. CTR-01)" className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" />
            <input value={contrName} onChange={(e) => setContrName(e.target.value)} placeholder="Contractor Name" className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" />
            <input type="number" value={contrWorkers} onChange={(e) => setContrWorkers(e.target.value)} placeholder="Workers" className="min-h-[44px] rounded border border-slate-200 px-3 text-sm" />
            <Button className="min-h-[44px]" disabled={!contrCode || !contrName} onClick={() => createContractor.mutate()}>Add Contractor</Button>
          </div>
          <div className="mt-3 divide-y divide-slate-200 text-xs">
            {(contractorsQuery.data?.data ?? []).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2">
                <span><strong className="font-mono">{c.code}</strong> — {c.name} ({c.workerCount} workers)</span>
                <StatusBadge status={c.isLicenceExpired ? 'EXPIRED' : 'ACTIVE'} />
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'ess' && (
        <Card title="Employee Self-Service (ESS) Portal">
          {essQuery.data?.data ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded border border-slate-200 p-3">
                <div className="font-semibold text-slate-900">Account</div>
                <div className="mt-1 text-slate-600">{essQuery.data.data.userEmail}</div>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <div className="font-semibold text-slate-900">Leave Applications</div>
                <div className="mt-1 font-mono text-lg">{essQuery.data.data.leaves.length}</div>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <div className="font-semibold text-slate-900">Advances &amp; Training</div>
                <div className="mt-1 font-mono text-lg">
                  {essQuery.data.data.advances.length} adv / {essQuery.data.data.trainings.length} cert
                </div>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <div className="font-semibold text-slate-900">My Helpdesk Tickets</div>
                <div className="mt-1 font-mono text-lg">{essQuery.data.data.myTickets.length}</div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Loading self-service summary...</p>
          )}
        </Card>
      )}
    </div>
  );
}
