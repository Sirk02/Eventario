import React from 'react';
import { RestaurantEvent, Room } from '../types';
import { Printer, ArrowLeft } from 'lucide-react';

interface KitchenReportProps {
  events: RestaurantEvent[];
  rooms: Room[];
  onBack: () => void;
}

export function KitchenReport({ events, rooms, onBack }: KitchenReportProps) {
  const today = new Date().toISOString().split('T')[0];
  
  // Sort chronologically and EXCLUDE 'Cancelado'
  const reportEvents = events
    .filter(e => e.date === today && e.status !== 'Cancelado')
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const handlePrint = () => {
    window.print();
  };

  const printTimestamp = new Date().toLocaleString('es-ES', { 
    dateStyle: 'short', 
    timeStyle: 'short' 
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-100 overflow-auto print:bg-white print:overflow-visible">
      {/* Non-printable Action Bar */}
      <div className="h-16 flex items-center justify-between px-6 bg-white border-b border-slate-200 shrink-0 print:hidden sticky top-0 z-10 text-slate-900">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-slate-600 hover:text-slate-900 font-semibold min-h-[48px] px-2 text-sm transition-colors"
        >
          <ArrowLeft size={18} />
          Regresar
        </button>
        <button
          onClick={handlePrint}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm min-h-[48px]"
        >
          <Printer size={18} />
          Imprimir Reporte (PDF)
        </button>
      </div>

      {/* Printable Area */}
      <div className="p-8 max-w-4xl mx-auto w-full bg-white sm:my-8 sm:rounded-xl sm:border border-slate-200 sm:shadow-lg print:my-0 print:border-none print:shadow-none">
        
        <div className="mb-10">
          <h1 className="text-2xl font-bold leading-tight text-slate-900 mb-6">Reporte de Eventos</h1>
          <div className="bg-slate-100 px-4 py-2 rounded-md text-sm font-medium border border-slate-200 w-fit text-slate-900 flex items-center gap-2">
             <CalendarIcon className="w-4 h-4 text-slate-500" />
             <span className="capitalize">
               HOY, {new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
             </span>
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
            {reportEvents.map(event => {
              const room = rooms.find(r => r.id === event.roomId);
              return (
                <tr key={event.id} className="group">
                  <td className="py-6 px-2 align-top">
                    <span className="font-bold text-black text-lg">{event.startTime}</span>
                  </td>
                  <td className="py-6 px-2 align-top">
                    <div className="font-bold text-black text-lg mb-1">{event.title}</div>
                    {event.specialNotes && (
                      <div className="text-slate-600 text-sm bg-slate-50 p-3 rounded-md border border-slate-100 italic">
                        <span className="font-semibold not-italic">Notas: </span>
                        {event.specialNotes}
                      </div>
                    )}
                  </td>
                  <td className="py-6 px-2 align-top font-medium text-slate-800">
                    {room?.name}
                  </td>
                  <td className="py-6 px-2 align-top text-right">
                    <span className="font-bold text-black text-lg">{event.pax}</span>
                  </td>
                </tr>
              );
            })}
            
            {reportEvents.length === 0 && (
              <tr>
                 <td colSpan={4} className="py-12 text-center text-slate-500 italic">
                   No hay eventos programados o aceptados para hoy.
                 </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Footer for Print */}
        <div className="mt-16 pt-8 border-t border-slate-200 text-center flex flex-col items-center justify-center">
          <p className="text-slate-500 text-sm">Reporte generado internamente para uso exclusivo de cocina.</p>
          <p className="text-slate-400 text-xs mt-1">Fecha y Hora de Impresión: {printTimestamp}</p>
        </div>
      </div>
    </div>
  );
}

function CalendarIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  )
}
