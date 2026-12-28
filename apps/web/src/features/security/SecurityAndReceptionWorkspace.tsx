import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { AlertTriangle, CalendarCheck, LogOut, QrCode, Shield } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface GatePassDTO {
  id: string;
  passNumber: string;
  passType: string;
  direction: string;
  subjectName: string;
  vehicleNo: string | null;
  qrToken: string;
  status: string;
  isOverdueReturnable?: boolean;
}

interface RoomBookingDTO {
  id: string;
  roomCode: string;
  roomName: string;
  title: string;
  startAt: string;
  endAt: string;
}

export function SecurityAndReceptionWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [passType, setPassType] = useState<'VISITOR' | 'VEHICLE' | 'MATERIAL_RETURNABLE' | 'MATERIAL_NON_RETURNABLE'>('VISITOR');
  const [subjectName, setSubjectName] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [purpose, setPurpose] = useState('');
  const [roomCode, setRoomCode] = useState('CONF-A');
  const [meetingTitle, setMeetingTitle] = useState('');
  const [startAt, setStartAt] = useState(new Date().toISOString().slice(0, 16));
  const [endAt, setEndAt] = useState(new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [error, setError] = useState<string | null>(null);

  const passesQuery = useQuery({
    queryKey: ['security-gate-passes'],
    queryFn: () => apiFetch<GatePassDTO[]>('/api/v1/security/gate-passes', { token }),
    enabled: Boolean(token),
  });

  const bookingsQuery = useQuery({
    queryKey: ['reception-bookings'],
    queryFn: () => apiFetch<RoomBookingDTO[]>('/api/v1/reception/bookings', { token }),
    enabled: Boolean(token),
  });

  const createPass = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/security/gate-passes', {
        method: 'POST',
        token,
        body: JSON.stringify({
          passType,
          subjectName,
          vehicleNo: vehicleNo || undefined,
          purpose: purpose || undefined,
        }),
      }),
    onSuccess: () => {
      setSubjectName('');
      setVehicleNo('');
      setPurpose('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['security-gate-passes'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to issue gate pass.'),
  });

  const checkoutPass = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/security/gate-passes/${id}/checkout`, { method: 'POST', token }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['security-gate-passes'] }),
  });

  const bookRoom = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/reception/bookings', {
        method: 'POST',
        token,
        body: JSON.stringify({
          roomCode,
          roomName: roomCode === 'CONF-A' ? 'Conference Room A' : 'Board Room',
          title: meetingTitle,
          startAt: new Date(startAt).toISOString(),
          endAt: new Date(endAt).toISOString(),
        }),
      }),
    onSuccess: () => {
      setMeetingTitle('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['reception-bookings'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Room booking failed.'),
  });

  const passes = passesQuery.data?.data ?? [];
  const bookings = bookingsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Security Gate &amp; Front Office Reception</h1>
        <p className="text-sm text-slate-600">
          Visitor &amp; Material Gate Passes with QR tokens, Overdue Returnable alerts, and Double-Booking-Safe Meeting Rooms.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Issue Visitor / Material Gate Pass">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={passType}
              onChange={(e) => setPassType(e.target.value as typeof passType)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="VISITOR">Visitor Pass</option>
              <option value="VEHICLE">Vehicle Entry</option>
              <option value="MATERIAL_RETURNABLE">Material Gate Pass (Returnable)</option>
              <option value="MATERIAL_NON_RETURNABLE">Material Gate Pass (Non-Returnable)</option>
            </select>
            <input
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="Visitor / Driver / Material Name"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value)}
              placeholder="Vehicle No (optional)"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Purpose / Host"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button className="mt-3 min-h-[44px]" disabled={!subjectName.trim()} onClick={() => createPass.mutate()}>
            <Shield className="h-4 w-4" aria-hidden="true" />
            <span>Issue Gate Pass &amp; QR</span>
          </Button>
        </Card>

        <Card title="Reception — Meeting Room Booking">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="CONF-A">CONF-A — Conference Room A</option>
              <option value="BOARD-1">BOARD-1 — Executive Board Room</option>
            </select>
            <input
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Meeting Title"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="datetime-local"
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button className="mt-3 min-h-[44px]" disabled={!meetingTitle.trim()} onClick={() => bookRoom.mutate()}>
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            <span>Book Room</span>
          </Button>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={`Active & Recent Gate Passes (${passes.length})`}>
          <div className="divide-y divide-slate-200">
            {passes.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-semibold text-slate-900">{p.passNumber}</span>
                  <span className="ml-2 font-medium">{p.subjectName}</span>
                  <span className="ml-2 inline-flex items-center gap-1 font-mono text-slate-500">
                    <QrCode className="h-3 w-3" aria-hidden="true" /> {p.qrToken}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {p.isOverdueReturnable && (
                    <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-red-700">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Overdue
                    </span>
                  )}
                  <StatusBadge status={p.status} />
                  {p.status === 'INSIDE' && (
                    <Button size="sm" variant="secondary" onClick={() => checkoutPass.mutate(p.id)}>
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Check Out</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title={`Confirmed Room Bookings (${bookings.length})`}>
          <div className="divide-y divide-slate-200">
            {bookings.map((b) => (
              <div key={b.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <span className="font-mono font-semibold text-slate-900">{b.roomCode}</span>
                  <span className="ml-2 text-slate-800">{b.title}</span>
                </div>
                <span className="font-mono text-slate-500">
                  {new Date(b.startAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
