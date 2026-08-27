import React, { useState } from 'react';
import { LayoutDashboard, Calendar as CalendarIcon, FileText, Settings, Plus, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '../lib/utils';

interface SidebarProps {
  currentView: 'timeline' | 'report' | 'calendar' | 'settings';
  onViewChange: (view: 'timeline' | 'report' | 'calendar' | 'settings') => void;
  onNewEvent: () => void;
}

export function Sidebar({ currentView, onViewChange, onNewEvent }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div className={cn("bg-white border-r border-slate-200 flex flex-col h-full shrink-0 transition-all duration-300", isCollapsed ? "w-20" : "w-64")}>
      <div className={cn("p-4 mb-6 flex", isCollapsed ? "justify-center" : "justify-between items-start")}>
        {!isCollapsed && (
          <div>
            <h1 className="text-lg font-bold leading-tight text-slate-900">D'leña</h1>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-0.5">Gestión Eventos</p>
          </div>
        )}
        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
          title={isCollapsed ? "Expandir menú" : "Contraer menú"}
        >
          {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <div className={cn("px-4 mb-6", isCollapsed && "px-3")}>
        <button
          onClick={onNewEvent}
          className={cn(
            "bg-indigo-600 hover:bg-indigo-700 text-white font-semibold h-12 flex items-center justify-center gap-2 transition-colors min-h-[48px] shadow-sm",
            isCollapsed ? "w-12 rounded-xl p-0 mx-auto" : "w-full rounded-md text-sm"
          )}
          title={isCollapsed ? "Nueva Reservación" : undefined}
        >
          <Plus size={18} />
          {!isCollapsed && "Nueva Reservación"}
        </button>
      </div>

      <nav className={cn("flex-1 px-4 space-y-2", isCollapsed && "px-3")}>
        {!isCollapsed && <label className="text-[10px] font-bold text-slate-400 uppercase mb-3 block tracking-widest">Navegación</label>}
        
        <button
          onClick={() => onViewChange('timeline')}
          title={isCollapsed ? "Panel de Eventos" : undefined}
          className={cn(
            "w-full flex items-center px-3 py-3 rounded-md transition-colors text-left min-h-[48px]",
            isCollapsed ? "justify-center" : "gap-3",
            currentView === 'timeline' 
              ? "bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold" 
              : "text-slate-600 hover:bg-slate-50 font-medium"
          )}
        >
          <LayoutDashboard size={18} />
          {!isCollapsed && <span className="text-sm">Panel de Eventos</span>}
        </button>
        
        <button
          onClick={() => onViewChange('calendar')}
          title={isCollapsed ? "Calendario" : undefined}
          className={cn(
            "w-full flex items-center px-3 py-3 rounded-md transition-colors text-left min-h-[48px]",
            isCollapsed ? "justify-center" : "gap-3",
            currentView === 'calendar' 
              ? "bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold" 
              : "text-slate-600 hover:bg-slate-50 font-medium"
          )}
        >
          <CalendarIcon size={18} />
          {!isCollapsed && <span className="text-sm">Calendario</span>}
        </button>
        
        <button
          onClick={() => onViewChange('report')}
          title={isCollapsed ? "Reportes" : undefined}
          className={cn(
            "w-full flex items-center px-3 py-3 rounded-md transition-colors text-left min-h-[48px]",
            isCollapsed ? "justify-center" : "gap-3",
            currentView === 'report' 
              ? "bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold" 
              : "text-slate-600 hover:bg-slate-50 font-medium"
          )}
        >
          <FileText size={18} />
          {!isCollapsed && <span className="text-sm">Reportes</span>}
        </button>
        
        <button
          onClick={() => onViewChange('settings')}
          title={isCollapsed ? "Configuración" : undefined}
          className={cn(
            "w-full flex items-center px-3 py-3 rounded-md transition-colors text-left min-h-[48px]",
            isCollapsed ? "justify-center" : "gap-3",
            currentView === 'settings' 
              ? "bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold" 
              : "text-slate-600 hover:bg-slate-50 font-medium"
          )}
        >
          <Settings size={18} />
          {!isCollapsed && <span className="text-sm">Configuración</span>}
        </button>
      </nav>

      <div className="p-4 mt-auto">
        <div className={cn("bg-slate-50 rounded-xl border border-slate-200 flex items-center", isCollapsed ? "p-2 justify-center" : "p-4 gap-3")}>
          <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm shrink-0">
            A
          </div>
          {!isCollapsed && (
            <div className="flex flex-col">
              <span className="font-bold text-slate-700 text-sm">Admin</span>
              <span className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">En turno</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
