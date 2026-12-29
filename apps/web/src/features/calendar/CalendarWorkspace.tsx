import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, PageHeader } from '@custom-erp/ui';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Factory,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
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
] as const;

const TYPE_STYLES: Record<string, string> = {
  PRODUCTION: 'bg-emerald-50 text-[#065F46] border-emerald-700/20',
  MAINTENANCE: 'bg-[#FDF4EC] text-[#9A4D1A] border-[#B8652B]/30',
  CALIBRATION: 'bg-amber-50 text-amber-800 border-amber-700/20',
  QC: 'bg-teal-50 text-teal-800 border-teal-700/20',
  PO_DELIVERY: 'bg-[#F4EFE6] text-[#064E3B] border-[#064E3B]/20',
  DISPATCH: 'bg-orange-50 text-[#B8652B] border-[#B8652B]/25',
  LEAVE: 'bg-rose-50 text-rose-800 border-rose-200',
  PAYROLL: 'bg-emerald-100/70 text-[#064E3B] border-[#065F46]/30',
  HOLIDAY: 'bg-[#FDF4EC] text-[#B8652B] border-[#B8652B]/30',
  MEETING: 'bg-[#FAF7F2] text-[#465952] border-[#E5DDD0]',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [filterType, setFilterType] = useState<string>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState('PRODUCTION');
  const [startDate, setStartDate] = useState(todayStr);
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
      setSelectedDate(startDate);
      void queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create event.'),
  });

  const events = eventsQuery.data?.data ?? [];

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventDTO[]>();
    for (const ev of events) {
      const dayKey = ev.startAt.slice(0, 10);
      const arr = map.get(dayKey) ?? [];
      arr.push(ev);
      map.set(dayKey, arr);
    }
    return map;
  }, [events]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewMonth.year, viewMonth.month, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(viewMonth.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateStr: `${viewMonth.year}-${mm}-${dd}`, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateStr: null, dayNum: null });
    }
    return cells;
  }, [viewMonth]);

  const monthLabel = new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];

  const prodMaintCount = events.filter((e) => e.eventType === 'PRODUCTION' || e.eventType === 'MAINTENANCE').length;
  const qcCalibCount = events.filter((e) => e.eventType === 'QC' || e.eventType === 'CALIBRATION').length;
  const hrCount = events.filter((e) => e.eventType === 'LEAVE' || e.eventType === 'HOLIDAY' || e.eventType === 'PAYROLL').length;

  function shiftMonth(delta: number) {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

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
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Core', 'Calendar Engine']}
        title="Central Calendar &amp; Plant Schedule"
        description="Unified enterprise schedule aggregating PO deliveries, production runs, machine calibrations, QC, dispatches, and approved leaves."
        actions={
          <Button size="sm" variant="secondary" onClick={exportIcs}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export (.ics)</span>
          </Button>
        }
      />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Luxury KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-[#465952]">
            <span>Scheduled Events</span>
            <CalendarIcon className="h-4 w-4 text-[#065F46]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#14241E]">{events.length}</div>
        </div>
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-[#465952]">
            <span>Production &amp; Maintenance</span>
            <Factory className="h-4 w-4 text-[#B8652B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#064E3B]">{prodMaintCount}</div>
        </div>
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-[#465952]">
            <span>Calibrations &amp; QC</span>
            <ShieldCheck className="h-4 w-4 text-teal-700" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#14241E]">{qcCalibCount}</div>
        </div>
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-[#465952]">
            <span>Leaves, Payroll &amp; Holidays</span>
            <Users className="h-4 w-4 text-[#9A4D1A]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#14241E]">{hrCount}</div>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-2.5 shadow-xs">
        {EVENT_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilterType(t)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              filterType === t
                ? 'bg-[#064E3B] text-[#FAF7F2]'
                : 'bg-[#F4EFE6] text-[#465952] hover:bg-[#FDF4EC] hover:text-[#9A4D1A]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Main Split Workspace: Interactive Month Grid + Day Agenda & Composer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Month Grid (8 cols) */}
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#14241E]">{monthLabel}</h2>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const now = new Date();
                  setViewMonth({ year: now.getFullYear(), month: now.getMonth() });
                  setSelectedDate(todayStr);
                  setStartDate(todayStr);
                }}
              >
                Today
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftMonth(1)} aria-label="Next month">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider text-[#7A8C84]">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1.5">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateStr || !cell.dayNum) {
                return <div key={`empty-${idx}`} className="min-h-[82px] rounded-lg bg-[#FAF7F2]/50" />;
              }
              const dayEvents = eventsByDate.get(cell.dateStr) ?? [];
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.dateStr!);
                    setStartDate(cell.dateStr!);
                  }}
                  className={`flex min-h-[82px] flex-col items-stretch rounded-lg border p-1.5 text-left transition-all ${
                    isSelected
                      ? 'border-[#064E3B] bg-emerald-50/40 ring-1 ring-[#064E3B]/30'
                      : isToday
                        ? 'border-[#B8652B] bg-[#FDF4EC]/60'
                        : 'border-[#E5DDD0] bg-[#FAF7F2]/60 hover:border-[#B8652B]/50 hover:bg-[#FFFDF9]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                        isToday
                          ? 'bg-[#B8652B] text-[#FFFDF9]'
                          : isSelected
                            ? 'bg-[#064E3B] text-[#FAF7F2]'
                            : 'text-[#14241E]'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] font-semibold text-[#9A4D1A]">{dayEvents.length}</span>
                    )}
                  </div>
                  <div className="mt-1 space-y-0.5 overflow-hidden">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`truncate rounded border px-1 py-0.5 text-[10px] font-medium ${
                          TYPE_STYLES[ev.eventType] ?? TYPE_STYLES.MEETING
                        }`}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <div className="text-[10px] font-medium text-[#7A8C84]">+{dayEvents.length - 2} more</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Quick Event Composer & Selected Day / Upcoming Agenda (4 cols) */}
        <div className="space-y-4 lg:col-span-4">
          <Card title="Schedule New Event">
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#14241E]">Event Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Line 1 Preventive Maintenance"
                  className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#14241E]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Category</label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs text-[#14241E]"
                  >
                    {EVENT_TYPES.filter((t) => t !== 'ALL').map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs text-[#14241E]"
                  />
                </div>
              </div>
              <Button
                variant="primary"
                className="w-full"
                disabled={!title.trim() || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{createMutation.isPending ? 'Scheduling...' : 'Add to Schedule'}</span>
              </Button>
            </div>
          </Card>

          <Card title={`Agenda — ${selectedDate} (${selectedDayEvents.length})`}>
            {selectedDayEvents.length === 0 ? (
              <p className="py-3 text-xs text-[#7A8C84]">
                No events scheduled for {selectedDate}. Select another date or add a new event above.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[#14241E]">{ev.title}</span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          TYPE_STYLES[ev.eventType] ?? TYPE_STYLES.MEETING
                        }`}
                      >
                        {ev.eventType}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#7A8C84]">
                      <Clock className="h-3 w-3" />
                      <span>
                        {new Date(ev.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {ev.sourceDocType && <span>• Source: {ev.sourceDocType}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={`All Upcoming Events (${events.length})`}>
            {events.length === 0 ? (
              <p className="text-xs text-[#7A8C84]">No events match the current filter.</p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {events.slice(0, 12).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedDate(ev.startAt.slice(0, 10))}
                    className="flex w-full items-center justify-between rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-left text-xs hover:border-[#B8652B]"
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="truncate font-semibold text-[#14241E]">{ev.title}</div>
                      <div className="text-[11px] text-[#7A8C84]">{ev.startAt.slice(0, 10)}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        TYPE_STYLES[ev.eventType] ?? TYPE_STYLES.MEETING
                      }`}
                    >
                      {ev.eventType}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
