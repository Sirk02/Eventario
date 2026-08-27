import React from 'react';
import { RestaurantEvent, Room, EventStatus } from '../types';
import { cn } from '../lib/utils';
import { Clock, Info } from 'lucide-react';

interface TimelineProps {
  events: RestaurantEvent[];
  rooms: Room[];
  onEventClick: (event: RestaurantEvent) => void;
}

const START_HOUR = 8;
const END_HOUR = 24;
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);

const STATUS_COLORS: Record<EventStatus, { bg: string, text: string, border: string }> = {
  'Reservado': { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-500' },
  'Finalizado': { bg: 'bg-green-50', text: 'text-green-600', border: 'border-green-500' },
  'Cancelado': { bg: 'bg-slate-100', text: 'text-slate-500', border: 'border-slate-400' }
};

export function Timeline({ events, rooms, onEventClick }: TimelineProps) {
  const today = new Date().toISOString().split('T')[0];
  const todaysEvents = events.filter(e => e.date === today);

  const maxMinutes = (END_HOUR - START_HOUR) * 60;

  const getPosition = (time: string) => {
    const [h, m] = time.split(':').map(Number);
    const totalMinutes = (h - START_HOUR) * 60 + m;
    return `${(totalMinutes / maxMinutes) * 100}%`;
  };

  const getWidth = (start: string, end: string) => {
    const [h1, m1] = start.split(':').map(Number);
    const [h2, m2] = end.split(':').map(Number);
    const startMin = (h1 - START_HOUR) * 60 + m1;
    const endMin = (h2 - START_HOUR) * 60 + m2;
    return `${((endMin - startMin) / maxMinutes) * 100}%`;
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-100 h-full">
      {/* Top Header */}
      <div className="px-8 py-6 bg-white border-b border-slate-200 shrink-0">
        <div className="bg-slate-100 px-4 py-2 rounded-md text-sm font-medium border border-slate-200 w-fit mb-4 text-slate-900">
          HOY, {new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold leading-tight text-slate-900">Vista de Operaciones</h2>
          <div className="flex bg-slate-50 border border-slate-200 rounded-xl p-2 gap-2">
            <div className="flex flex-col items-center justify-center min-w-[80px] px-2 py-1">
              <span className="text-xs text-slate-500 font-bold uppercase">Invitados</span>
              <span className="text-xl font-bold text-slate-900">
                {todaysEvents.filter(e => e.status !== 'Cancelado').reduce((acc, curr) => acc + curr.pax, 0)}
              </span>
            </div>
            <div className="w-px bg-slate-200 my-1" />
            <div className="flex flex-col items-center justify-center min-w-[80px] px-2 py-1">
              <span className="text-xs text-slate-500 font-bold uppercase">Activos</span>
              <span className="text-xl font-bold text-slate-900">
                {todaysEvents.filter(e => e.status === 'Reservado').length}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 p-8 flex flex-col min-h-0">
        <div className="flex-1 overflow-hidden bg-white relative border border-slate-200 rounded-xl shadow-sm flex flex-col">
          <div className="flex flex-col flex-1 relative min-h-0">
            {/* Header */}
            <div className="flex border-b border-slate-200 bg-white z-30 h-10 shadow-sm shrink-0">
              <div className="w-32 shrink-0 flex items-center justify-center border-r border-slate-200 bg-slate-50 text-xs font-bold text-slate-500 z-30">
                ESPACIOS
              </div>
              <div className="flex-1 flex relative">
                {HOURS.map(hour => (
                  <div key={hour} className="flex-1 border-r border-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-500 uppercase bg-slate-50">
                    {hour.toString().padStart(2, '0')}:00
                  </div>
                ))}
              </div>
            </div>

            {/* Rooms */}
            <div className="flex flex-col flex-1 min-h-0">
              {rooms.map((room) => (
                <div key={room.id} className="flex flex-1 border-b border-slate-200 group relative last:border-b-0 min-h-0">
                  {/* Room Info */}
                  <div className="w-32 shrink-0 bg-white flex flex-col items-center justify-center border-r border-slate-200 z-20 p-2 shadow-[4px_0_12px_rgba(0,0,0,0.03)] group-hover:bg-slate-50 transition-colors">
                    <p className="text-[11px] font-bold text-slate-700 uppercase tracking-widest text-center text-balance leading-tight">
                      {room.name}
                    </p>
                  </div>
                  
                  {/* Timeline Row */}
                  <div className="flex-1 relative transition-colors group-hover:bg-slate-50/50">
                    {/* Grid Lines */}
                    <div className="absolute inset-0 flex pointer-events-none">
                       {HOURS.map(hour => (
                          <div key={hour} className="flex-1 border-r border-slate-100" />
                       ))}
                    </div>

                    {/* Events */}
                    {todaysEvents.filter(e => e.roomId === room.id).map(event => {
                      const left = getPosition(event.startTime);
                      const width = getWidth(event.startTime, event.endTime);
                      const colors = STATUS_COLORS[event.status];

                      return (
                        <div
                          key={event.id}
                          onClick={() => onEventClick(event)}
                          style={{ left, width }}
                          className={cn(
                            "absolute inset-y-1.5 rounded-lg border-2 p-1.5 z-10 cursor-pointer transition-all flex flex-col justify-center",
                            colors.bg, colors.border,
                            event.status === 'Cancelado' ? 'opacity-60 grayscale' : 'shadow-md hover:shadow-lg hover:-translate-y-0.5'
                          )}
                        >
                           <div className="flex justify-between items-start leading-none mb-1">
                            <span className={cn("text-[9px] font-bold uppercase truncate pr-1", colors.text)}>
                              {event.status}
                            </span>
                            <span className="text-[9px] font-bold shrink-0">{event.pax} Pax</span>
                           </div>
                           <p className="text-[11px] font-bold truncate text-slate-900 leading-tight">
                             {event.title}
                           </p>
                           <p className={cn("text-[8px] font-medium mt-0.5 whitespace-nowrap hidden sm:block", event.status === 'Cancelado' ? 'text-slate-400 italic' : 'text-slate-500')}>
                             {event.startTime} - {event.endTime}
                           </p>
                           
                           {/* Clean buffer indicator for active events */}
                           {event.status !== 'Cancelado' && (
                             <div 
                               style={{ right: `-${(30 / maxMinutes) * 100}%`, width: `${(30 / maxMinutes) * 100}%` }}
                               className="absolute top-0 h-full bg-yellow-100/40 border-r border-dashed border-yellow-400 flex items-center justify-center opacity-0 group-hover:opacity-100 pointer-events-none" 
                             />
                           )}
                        </div>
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
