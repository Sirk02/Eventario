import { useMemo } from 'react';
import type { EventDto, EventStatus } from '@shared/contracts/event.contract';
import type { RoomDto } from '@shared/contracts/room.contract';
import { minutesSinceMidnight, toClockTime } from '@shared/time/time';
import { DEFAULT_SCHEDULING_POLICY } from '@shared/domain/scheduling-policy';
import { cn } from '@web/shared/ui/cn';

interface TimelineProps {
  readonly events: readonly EventDto[];
  readonly rooms: readonly RoomDto[];
  readonly onEventClick: (event: EventDto) => void;
}

const STATUS_COLORS: Record<EventStatus, { bg: string; text: string; border: string }> = {
  Reservado: { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-500' },
  Finalizado: { bg: 'bg-green-50', text: 'text-green-600', border: 'border-green-500' },
  Cancelado: { bg: 'bg-slate-100', text: 'text-slate-500', border: 'border-slate-400' },
};

/** The window the board shows when nothing forces it wider. */
const DEFAULT_START_HOUR = 8;
const DEFAULT_END_HOUR = 24;

/**
 * Chooses the hour range to display.
 *
 * The demo hardcoded 08:00–24:00, so an early breakfast setup or a party running to
 * 01:00 rendered at a negative offset or past the right edge — the booking existed
 * but was invisible on the board. The window now widens to contain whatever is
 * actually scheduled, and never narrows below the default so the board's shape stays
 * familiar day to day.
 */
function computeWindow(events: readonly EventDto[]): { startHour: number; endHour: number } {
  let startHour = DEFAULT_START_HOUR;
  let endHour = DEFAULT_END_HOUR;

  for (const event of events) {
    const start = Math.floor(minutesSinceMidnight(toClockTime(event.startTime)) / 60);
    // Round the end upward so a booking finishing at 22:15 still shows its last quarter.
    const end = Math.ceil(minutesSinceMidnight(toClockTime(event.endTime)) / 60);
    startHour = Math.min(startHour, start);
    endHour = Math.max(endHour, end);
  }

  return { startHour, endHour: Math.max(endHour, startHour + 1) };
}

export function Timeline({ events, rooms, onEventClick }: TimelineProps) {
  const { startHour, endHour } = useMemo(() => computeWindow(events), [events]);

  const hours = useMemo(
    () => Array.from({ length: endHour - startHour }, (_, i) => startHour + i),
    [startHour, endHour],
  );

  const windowMinutes = (endHour - startHour) * 60;
  const offsetOf = (time: string) =>
    minutesSinceMidnight(toClockTime(time)) - startHour * 60;

  const percent = (minutes: number) => `${(minutes / windowMinutes) * 100}%`;

  const activeEvents = events.filter((e) => e.status !== 'Cancelado');
  const totalGuests = activeEvents.reduce((sum, e) => sum + e.pax, 0);
  const reservedCount = events.filter((e) => e.status === 'Reservado').length;

  const todayLabel = new Date().toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="flex-1 flex flex-col bg-slate-100 h-full">
      <div className="px-8 py-6 bg-white border-b border-slate-200 shrink-0">
        <div className="bg-slate-100 px-4 py-2 rounded-md text-sm font-medium border border-slate-200 w-fit mb-4 text-slate-900">
          HOY, {todayLabel}
        </div>
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold leading-tight text-slate-900">Vista de Operaciones</h2>
          <div className="flex bg-slate-50 border border-slate-200 rounded-xl p-2 gap-2">
            <div className="flex flex-col items-center justify-center min-w-[80px] px-2 py-1">
              <span className="text-xs text-slate-500 font-bold uppercase">Invitados</span>
              <span className="text-xl font-bold text-slate-900">{totalGuests}</span>
            </div>
            <div className="w-px bg-slate-200 my-1" />
            <div className="flex flex-col items-center justify-center min-w-[80px] px-2 py-1">
              <span className="text-xs text-slate-500 font-bold uppercase">Activos</span>
              <span className="text-xl font-bold text-slate-900">{reservedCount}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 p-8 flex flex-col min-h-0">
        <div className="flex-1 overflow-hidden bg-white relative border border-slate-200 rounded-xl shadow-sm flex flex-col">
          <div className="flex flex-col flex-1 relative min-h-0">
            <div className="flex border-b border-slate-200 bg-white z-30 h-10 shadow-sm shrink-0">
              <div className="w-32 shrink-0 flex items-center justify-center border-r border-slate-200 bg-slate-50 text-xs font-bold text-slate-500 z-30">
                ESPACIOS
              </div>
              <div className="flex-1 flex relative">
                {hours.map((hour) => (
                  <div
                    key={hour}
                    className="flex-1 border-r border-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-500 uppercase bg-slate-50"
                  >
                    {String(hour % 24).padStart(2, '0')}:00
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col flex-1 min-h-0 overflow-y-auto">
              {rooms.length === 0 && (
                <p className="p-8 text-sm text-slate-500 italic">
                  No hay salones configurados. Añádelos en Configuración.
                </p>
              )}

              {rooms.map((room) => (
                <div
                  key={room.id}
                  className="flex flex-1 border-b border-slate-200 group relative last:border-b-0 min-h-[72px]"
                >
                  <div className="w-32 shrink-0 bg-white flex flex-col items-center justify-center border-r border-slate-200 z-20 p-2 shadow-[4px_0_12px_rgba(0,0,0,0.03)] group-hover:bg-slate-50 transition-colors">
                    <p className="text-[11px] font-bold text-slate-700 uppercase tracking-widest text-center text-balance leading-tight">
                      {room.name}
                    </p>
                    <p className="text-[9px] text-slate-400 font-semibold mt-0.5">
                      {room.capacity} pax
                    </p>
                  </div>

                  <div className="flex-1 relative transition-colors group-hover:bg-slate-50/50">
                    <div className="absolute inset-0 flex pointer-events-none">
                      {hours.map((hour) => (
                        <div key={hour} className="flex-1 border-r border-slate-100" />
                      ))}
                    </div>

                    {events
                      .filter((e) => e.roomId === room.id)
                      .map((event) => {
                        const start = offsetOf(event.startTime);
                        const width = offsetOf(event.endTime) - start;
                        const colors = STATUS_COLORS[event.status];
                        const isCancelled = event.status === 'Cancelado';

                        return (
                          <button
                            key={event.id}
                            type="button"
                            onClick={() => onEventClick(event)}
                            style={{ left: percent(start), width: percent(width) }}
                            title={`${event.title} · ${event.startTime}–${event.endTime} · ${event.pax} pax`}
                            className={cn(
                              'absolute inset-y-1.5 rounded-lg border-2 p-1.5 z-10 cursor-pointer transition-all flex flex-col justify-center text-left overflow-hidden',
                              'focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1',
                              colors.bg,
                              colors.border,
                              isCancelled
                                ? 'opacity-60 grayscale'
                                : 'shadow-md hover:shadow-lg hover:-translate-y-0.5',
                            )}
                          >
                            <div className="flex justify-between items-start leading-none mb-1 gap-1">
                              <span
                                className={cn(
                                  'text-[9px] font-bold uppercase truncate',
                                  colors.text,
                                )}
                              >
                                {event.status}
                              </span>
                              <span className="text-[9px] font-bold shrink-0">
                                {event.pax} Pax
                              </span>
                            </div>
                            <p className="text-[11px] font-bold truncate text-slate-900 leading-tight">
                              {event.title}
                            </p>
                            <p
                              className={cn(
                                'text-[8px] font-medium mt-0.5 whitespace-nowrap hidden sm:block',
                                isCancelled ? 'text-slate-400 italic' : 'text-slate-500',
                              )}
                            >
                              {event.startTime} - {event.endTime}
                            </p>

                            {/* Cleaning turnaround, drawn from the same policy the server enforces. */}
                            {!isCancelled && (
                              <span
                                aria-hidden
                                style={{
                                  right: `-${(DEFAULT_SCHEDULING_POLICY.bufferMinutes / Math.max(width, 1)) * 100}%`,
                                  width: `${(DEFAULT_SCHEDULING_POLICY.bufferMinutes / Math.max(width, 1)) * 100}%`,
                                }}
                                className="absolute top-0 h-full bg-yellow-100/40 border-r border-dashed border-yellow-400 opacity-0 group-hover:opacity-100 pointer-events-none"
                              />
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
