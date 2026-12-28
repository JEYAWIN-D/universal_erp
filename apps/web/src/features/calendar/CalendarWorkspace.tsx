import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { Calendar as CalendarIcon, Download, Plus } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface CalendarEventDTO {
  id: string;
  title: string;
  eventType: string;
  startAt: string;
  endAt: string;
  isAllDay: boolean;
  sourceDocType?: string | null;
}

const EVENT_TYPES = [
  'ALL',
  'PO_DELIVERY',
  'PRODUCTION',
  'MAINTENANCE',
  'CALIBRATION',
  'QC',
  'DISPATCH',
  'LEAVE',
  'PAYROLL',
  'HOLIDAY',
  'MEETING',
];

export function CalendarWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState('ALL');
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState('PRODUCTION');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);

  const eventsQuery = useQuery({
    queryKey: ['calendar-events', filterType],
    queryFn: () =>
      apiFetch<CalendarEventDTO[]>(
        `/api/v1/calendar/events${filterType !== 'ALL' ? `?eventType=${filterType}` : ''}`,
        { token },
      ),
    enabled: Boolean(token),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/calendar/events', {
        method: 'POST',
        token,
        body: JSON.stringify({
          title,
          eventType,
          startAt: new Date(`${startDate}T09:00:00.000Z`).toISOString(),
          endAt: new Date(`${startDate}T17:00:00.000Z`).toISOString(),
          isAllDay: false,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create event.'),
  });

  const events = eventsQuery.data?.data ?? [];

  function exportIcs() {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DASA TECH//Universal ERP Calendar//EN',
      ...events.flatMap((e) => [
        'BEGIN:VEVENT',
        `UID:${e.id}@universal-erp.local`,
        `SUMMARY:${e.title.replace(/[\r\n]/g, ' ')}`,
        `DTSTART:${e.startAt.replace(/[-:]/g, '').slice(0, 15)}Z`,
        `DTEND:${e.endAt.replace(/[-:]/g, '').slice(0, 15)}Z`,
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'universal-erp-calendar.ics';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Central Calendar Engine</h1>
          <p className="text-sm text-slate-600">
            Unified schedule aggregating PO deliveries, machine calibrations, approved leaves, and plant events.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={exportIcs}>
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Subscribe / Export (.ics)</span>
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <Card title="Add Calendar Event">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event Title (e.g. Line 1 Preventive Maintenance)"
            className="min-h-[44px] sm:col-span-2 rounded-[6px] border border-slate-200 px-3 text-sm"
          />
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
          >
            {EVENT_TYPES.filter((t) => t !== 'ALL').map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[44px] flex-1 rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <Button className="min-h-[44px]" disabled={!title.trim()} onClick={() => createMutation.mutate()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </Button>
          </div>
        </div>
      </Card>

      <Card title={`Agenda & Timeline (${events.length})`}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {EVENT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                filterType === t ? 'bg-[#1F4E9D] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {events.length === 0 ? (
          <p className="text-sm text-slate-600">No events scheduled for this filter.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {events.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4 text-[#1F4E9D]" aria-hidden="true" />
                  <span className="font-medium text-slate-900">{ev.title}</span>
                  <StatusBadge status={ev.eventType} />
                </div>
                <span className="font-mono text-slate-500">
                  {new Date(ev.startAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
