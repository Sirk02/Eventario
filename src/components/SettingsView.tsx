import React from 'react';
import { Room } from '../types';

interface SettingsViewProps {
  rooms: Room[];
}

export function SettingsView({ rooms }: SettingsViewProps) {
  return (
    <div className="flex-1 flex flex-col h-full bg-slate-100 overflow-auto">
       <div className="px-8 py-6 bg-white border-b border-slate-200 shrink-0">
          <h2 className="text-2xl font-bold leading-tight text-slate-900">Configuración del Sistema</h2>
       </div>
       <div className="p-8 max-w-4xl">
         
         <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-8">
            <div className="p-6 border-b border-slate-100 bg-slate-50">
               <h3 className="font-bold text-lg text-slate-800 mb-1">Información General</h3>
               <p className="text-sm text-slate-500">Configuraciones básicas del restaurante.</p>
            </div>
            <div className="p-6">
               <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Tiempo de Limpieza (Buffer)</label>
                  <input type="text" disabled value="30 Minutos" className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm text-slate-500 cursor-not-allowed" />
                </div>
            </div>
         </div>

         <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-8">
            <div className="p-6 border-b border-slate-100 bg-slate-50">
               <h3 className="font-bold text-lg text-slate-800 mb-1">Gestión de Espacios</h3>
               <p className="text-sm text-slate-500">Salones y áreas disponibles para eventos.</p>
            </div>
            <div className="p-0 overflow-x-auto">
               <table className="w-full text-left">
                 <thead className="bg-slate-50 border-b border-slate-200">
                   <tr>
                     <th className="py-3 px-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Nombre del Espacio</th>
                     <th className="py-3 px-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest w-32">Capacidad</th>
                   </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-100">
                   {rooms.map(room => (
                     <tr key={room.id} className="hover:bg-slate-50/50 transition-colors">
                       <td className="py-4 px-6 font-semibold text-slate-700 text-sm">{room.name}</td>
                       <td className="py-4 px-6 text-sm text-slate-500">{room.capacity} pax</td>
                     </tr>
                   ))}
                 </tbody>
               </table>
            </div>
         </div>

       </div>
    </div>
  );
}
