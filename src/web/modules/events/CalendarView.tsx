import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { EventDto } from '@shared/contracts/event.contract';
import { todayIso } from '@shared/time/time';
import { cn } from '@web/shared/ui/cn';

interface CalendarViewProps {
  readonly events: readonly EventDto[];
  readonly month: { year: number; month: number };
  readonly onMonthChange: (next: { year: number; month: number }) => void;
  readonly onEventClick: (event: EventDto) => void;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();

/** Weekday index of the 1st, shifted so Monday is 0 to match the Spanish calendar. */
const firstWeekdayIndex = (year: number, month: number) => {
  const sundayFirst = new Date(year, month, 1).getDay();
  return sundayFirst === 0 ? 6 : sundayFirst - 1;
};

export function CalendarView({ events, month, onMonthChange, onEventClick }: CalendarViewProps) {
  const { year, month: monthIndex } = month;
  const [today] = useState(() => todayIso());

  /** Bucket events by date once, rather than filtering the list inside every cell. */
  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventDto[]>();
    for (const event of events) {
      const bucket = map.get(event.date);
      if (bucket) bucket.push(event);
      else map.set(event.date, [event]);
    }
    for (const bucket of map.values()) {
      bucket.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [events]);

  const totalDays = daysInMonth(year, monthIndex);
  const leadingBlanks = firstWeekdayIndex(year, monthIndex);
  const trailingBlanks = (7 - ((leadingBlanks + totalDays) % 7)) % 7;

  const step = (delta: number) => {
    const next = new Date(year, monthIndex + delta, 1);
    onMonthChange({ year: next.getFullYear(), month: next.getMonth() });
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-100 overflow-auto">
      <div className="px-8 py-6 bg-white border-b border-slate-200 shrink-0">
        <h2 className="text-2xl font-bold leading-tight text-slate-900 mb-4">
          Calendario de Eventos
        </h2>
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-1 w-fit">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Mes anterior"
            className="p-2 hover:bg-white rounded transition-colors text-slate-600 hover:text-slate-900 shadow-sm"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="font-semibold text-sm w-36 text-center text-slate-800">
            {MONTH_NAMES[monthIndex]} {year}
          </span>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Mes siguiente"
            className="p-2 hover:bg-white rounded transition-colors text-slate-600 hover:text-slate-900 shadow-sm"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="p-8">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-[800px]">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
            {DAY_NAMES.map((day) => (
              <div
                key={day}
                className="p-3 text-center text-[10px] font-bold text-slate-400 uppercase tracking-widest border-r border-slate-200 last:border-r-0"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {Array.from({ length: leadingBlanks }, (_, i) => (
              <div
                key={`lead-${i}`}
                className="min-h-[140px] p-2 border-b border-r border-slate-100 bg-slate-50/50"
              />
            ))}

            {Array.from({ length: totalDays }, (_, i) => {
              const day = i + 1;
              const dateStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayEvents = eventsByDate.get(dateStr) ?? [];
              const isToday = dateStr === today;

              return (
                <div
                  key={day}
                  className="min-h-[140px] p-2 border-b border-r border-slate-100 hover:bg-slate-50/50 transition-colors flex flex-col group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={cn(
                        'text-xs font-bold w-7 h-7 flex items-center justify-center rounded-full transition-all',
                        isToday
                          ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-100'
                          : 'text-slate-700 group-hover:bg-slate-200',
                      )}
                    >
                      {day}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-sm">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5 flex-1 overflow-y-auto">
                    {dayEvents.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => onEventClick(event)}
                        title={`${event.startTime} · ${event.title} · ${event.pax} pax`}
                        className={cn(
                          'text-[10px] p-1.5 rounded text-left font-semibold border truncate transition-all outline-none focus:ring-2 focus:ring-offset-1 focus:ring-indigo-500',
                          event.status === 'Reservado' &&
                            'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
                          event.status === 'Finalizado' &&
                            'bg-green-50 text-green-700 border-green-200 hover:bg-green-100',
                          event.status === 'Cancelado' &&
                            'bg-slate-100 text-slate-500 border-slate-200 line-through opacity-70 hover:opacity-100',
                        )}
                      >
                        {event.startTime} {event.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {Array.from({ length: trailingBlanks }, (_, i) => (
              <div
                key={`trail-${i}`}
                className="min-h-[140px] p-2 border-b border-r border-slate-100 bg-slate-50/50"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
