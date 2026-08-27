import { ArrowLeft, Printer } from 'lucide-react';
import type { EventDto } from '@shared/contracts/event.contract';
import type { RoomDto } from '@shared/contracts/room.contract';

interface KitchenReportProps {
  readonly events: readonly EventDto[];
  readonly rooms: readonly RoomDto[];
  readonly onBack: () => void;
}

/**
 * The sheet that goes to the kitchen.
 *
 * Print is a first-class output, not an afterthought: the `print:` variants strip the
 * chrome so the paper carries only what the kitchen needs. Cancelled events are
 * excluded — cooking for a cancelled party is exactly the mistake this sheet prevents.
 */
export function KitchenReport({ events, rooms, onBack }: KitchenReportProps) {
  const roomNames = new Map(rooms.map((room) => [room.id, room.name]));

  const reportEvents = events
    .filter((e) => e.status !== 'Cancelado')
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const totalPax = reportEvents.reduce((sum, e) => sum + e.pax, 0);

  const dateLabel = new Date().toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const printedAt = new Date().toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-100 overflow-auto print:bg-white print:overflow-visible">
      <div className="h-16 flex items-center justify-between px-6 bg-white border-b border-slate-200 shrink-0 print:hidden sticky top-0 z-10">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-slate-600 hover:text-slate-900 font-semibold min-h-[48px] px-2 text-sm transition-colors"
        >
          <ArrowLeft size={18} />
          Regresar
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm min-h-[48px]"
        >
          <Printer size={18} />
          Imprimir Reporte (PDF)
        </button>
      </div>

      <div className="p-8 max-w-4xl mx-auto w-full bg-white sm:my-8 sm:rounded-xl sm:border border-slate-200 sm:shadow-lg print:my-0 print:border-none print:shadow-none print:max-w-none">
        <div className="mb-10">
          <h1 className="text-2xl font-bold leading-tight text-slate-900 mb-6">
            Reporte de Eventos
          </h1>
          <div className="bg-slate-100 px-4 py-2 rounded-md text-sm font-medium border border-slate-200 w-fit text-slate-900 capitalize">
            HOY, {dateLabel}
          </div>
        </div>

        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-black">
              <th className="py-4 px-2 font-bold text-black w-24">Hora</th>
              <th className="py-4 px-2 font-bold text-black">Evento</th>
              <th className="py-4 px-2 font-bold text-black w-48">Salón</th>
              <th className="py-4 px-2 text-right font-bold text-black w-32">Pax</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {reportEvents.map((event) => (
              // break-inside keeps a booking and its allergy notes on one page.
              <tr key={event.id} className="print:break-inside-avoid">
                <td className="py-6 px-2 align-top">
                  <span className="font-bold text-black text-lg">{event.startTime}</span>
                  <span className="block text-xs text-slate-500 mt-0.5">
                    a {event.endTime}
                  </span>
                </td>
                <td className="py-6 px-2 align-top">
                  <div className="font-bold text-black text-lg mb-1">{event.title}</div>
                  {event.specialNotes && (
                    <div className="text-slate-700 text-sm bg-slate-50 p-3 rounded-md border border-slate-200 italic print:border-slate-400">
                      <span className="font-semibold not-italic">Notas: </span>
                      {event.specialNotes}
                    </div>
                  )}
                </td>
                <td className="py-6 px-2 align-top font-medium text-slate-800">
                  {roomNames.get(event.roomId) ?? '—'}
                </td>
                <td className="py-6 px-2 align-top text-right">
                  <span className="font-bold text-black text-lg">{event.pax}</span>
                </td>
              </tr>
            ))}

            {reportEvents.length === 0 && (
              <tr>
                <td colSpan={4} className="py-12 text-center text-slate-500 italic">
                  No hay eventos programados para hoy.
                </td>
              </tr>
            )}
          </tbody>
          {reportEvents.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-black">
                <td colSpan={3} className="py-4 px-2 font-bold text-black text-right">
                  Total de invitados
                </td>
                <td className="py-4 px-2 font-bold text-black text-right text-lg">{totalPax}</td>
              </tr>
            </tfoot>
          )}
        </table>

        <div className="mt-16 pt-8 border-t border-slate-200 text-center">
          <p className="text-slate-500 text-sm">
            Reporte generado internamente para uso exclusivo de cocina.
          </p>
          <p className="text-slate-400 text-xs mt-1">Fecha y hora de impresión: {printedAt}</p>
        </div>
      </div>
    </div>
  );
}
