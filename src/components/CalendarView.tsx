import React, { useState } from 'react';
import { RestaurantEvent } from '../types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils';

interface CalendarViewProps {
  events: RestaurantEvent[];
  onEventClick: (event: RestaurantEvent) => void;
}

export function CalendarView({ events, onEventClick }: CalendarViewProps) {
  const [currentDate, setCurrentDate] = useState(new Date());

  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    const day = new Date(year, month, 1).getDay();
    return day === 0 ? 6 : day - 1; // Monday as first day
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const startingDay = getFirstDayOfMonth(year, month);
  
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };
  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  return (
     <div className="flex-1 flex flex-col h-full bg-slate-100 overflow-auto">
        <div className="px-8 py-6 bg-white border-b border-slate-200 shrink-0">
            <h2 className="text-2xl font-bold leading-tight text-slate-900 mb-4">Calendario de Eventos</h2>
            <div className="flex items-center gap-4">
               <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-1">
                 <button onClick={prevMonth} className="p-2 hover:bg-white rounded transition-colors text-slate-600 hover:text-slate-900 shadow-sm"><ChevronLeft size={18} /></button>
                 <span className="font-semibold text-sm w-32 text-center text-slate-800">{monthNames[month]} {year}</span>
                 <button onClick={nextMonth} className="p-2 hover:bg-white rounded transition-colors text-slate-600 hover:text-slate-900 shadow-sm"><ChevronRight size={18} /></button>
               </div>
            </div>
        </div>
        <div className="p-8">
           <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-[800px]">
             <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
               {dayNames.map(d => (
                 <div key={d} className="p-3 text-center text-[10px] font-bold text-slate-400 uppercase tracking-widest border-r border-slate-200 last:border-r-0">
                   {d}
                 </div>
               ))}
             </div>
             <div className="grid grid-cols-7">
               {Array.from({ length: startingDay }).map((_, i) => (
                 <div key={`empty-${i}`} className="min-h-[140px] p-2 border-b border-r border-slate-100 bg-slate-50/50" />
               ))}
               {Array.from({ length: daysInMonth }).map((_, i) => {
                 const day = i + 1;
                 const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                 const dayEvents = events.filter(e => e.date === dateStr).sort((a, b) => a.startTime.localeCompare(b.startTime));
                 
                 return (
                   <div key={day} className="min-h-[140px] p-2 border-b border-r border-slate-100 last:border-r-[1px] hover:bg-slate-50/50 transition-colors flex flex-col group">
                     <div className="flex items-center justify-between mb-2">
                       <span className={cn("text-xs font-bold w-7 h-7 flex items-center justify-center rounded-full transition-all", 
                         new Date().toISOString().split('T')[0] === dateStr ? "bg-indigo-600 text-white shadow-md ring-2 ring-indigo-100" : "text-slate-700 group-hover:bg-slate-200"
                       )}>
                         {day}
                       </span>
                       {dayEvents.length > 0 && (
                          <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-sm">
                             {dayEvents.length}
                          </span>
                       )}
                     </div>
                     <div className="flex flex-col gap-1.5 flex-1 overflow-y-auto">
                        {dayEvents.map(evt => (
                           <button 
                             key={evt.id}
                             onClick={() => onEventClick(evt)}
                             className={cn("text-[10px] p-1.5 rounded text-left font-semibold border truncate transition-all outline-none focus:ring-2 focus:ring-offset-1 focus:ring-indigo-500", 
                               evt.status === 'Reservado' ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:border-blue-300' :
                               evt.status === 'Finalizado' ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100 hover:border-green-300' :
                               'bg-slate-100 text-slate-500 border-slate-200 line-through opacity-70 hover:opacity-100 hover:bg-slate-200'
                             )}
                             title={`${evt.startTime} - ${evt.title}`}
                           >
                              {evt.startTime} {evt.title}
                           </button>
                        ))}
                     </div>
                   </div>
                 );
               })}
               {/* Padding for end of month */}
               {Array.from({ length: (42 - (startingDay + daysInMonth)) % 7 }).map((_, i) => (
                 <div key={`empty-end-${i}`} className="min-h-[140px] p-2 border-b border-r border-slate-100 bg-slate-50/50" />
               ))}
             </div>
           </div>
        </div>
     </div>
  );
}
