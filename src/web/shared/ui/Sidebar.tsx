import { useState } from 'react';
import {
  Calendar as CalendarIcon,
  FileText,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
} from 'lucide-react';
import { useAuth } from '@web/modules/auth/AuthContext';
import { cn } from './cn';

export type ViewKey = 'timeline' | 'calendar' | 'report' | 'settings';

interface SidebarProps {
  readonly currentView: ViewKey;
  readonly onViewChange: (view: ViewKey) => void;
  readonly onNewEvent: () => void;
}

const NAV_ITEMS: ReadonlyArray<{ key: ViewKey; label: string; Icon: typeof LayoutDashboard }> = [
  { key: 'timeline', label: 'Panel de Eventos', Icon: LayoutDashboard },
  { key: 'calendar', label: 'Calendario', Icon: CalendarIcon },
  { key: 'report', label: 'Reportes', Icon: FileText },
  { key: 'settings', label: 'Configuración', Icon: Settings },
];

export function Sidebar({ currentView, onViewChange, onNewEvent }: SidebarProps) {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  const initial = user?.displayName.charAt(0).toUpperCase() ?? '?';

  return (
    <div
      className={cn(
        'bg-white border-r border-slate-200 flex flex-col h-full shrink-0 transition-all duration-300',
        collapsed ? 'w-20' : 'w-64',
      )}
    >
      <div className={cn('p-4 mb-6 flex', collapsed ? 'justify-center' : 'justify-between items-start')}>
        {!collapsed && (
          <div>
            <h1 className="text-lg font-bold leading-tight text-slate-900">D'Leña</h1>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-0.5">
              Gestión Eventos
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <div className={cn('mb-6', collapsed ? 'px-3' : 'px-4')}>
        <button
          type="button"
          onClick={onNewEvent}
          title={collapsed ? 'Nueva Reservación' : undefined}
          className={cn(
            'bg-indigo-600 hover:bg-indigo-700 text-white font-semibold h-12 flex items-center justify-center gap-2 transition-colors min-h-[48px] shadow-sm',
            collapsed ? 'w-12 rounded-xl p-0 mx-auto' : 'w-full rounded-md text-sm',
          )}
        >
          <Plus size={18} />
          {!collapsed && 'Nueva Reservación'}
        </button>
      </div>

      <nav className={cn('flex-1 space-y-2', collapsed ? 'px-3' : 'px-4')}>
        {!collapsed && (
          <p className="text-[10px] font-bold text-slate-400 uppercase mb-3 tracking-widest">
            Navegación
          </p>
        )}

        {NAV_ITEMS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => onViewChange(key)}
            title={collapsed ? label : undefined}
            aria-current={currentView === key ? 'page' : undefined}
            className={cn(
              'w-full flex items-center px-3 py-3 rounded-md transition-colors text-left min-h-[48px]',
              collapsed ? 'justify-center' : 'gap-3',
              currentView === key
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold'
                : 'text-slate-600 hover:bg-slate-50 font-medium',
            )}
          >
            <Icon size={18} />
            {!collapsed && <span className="text-sm">{label}</span>}
          </button>
        ))}
      </nav>

      <div className="p-4 mt-auto">
        <div
          className={cn(
            'bg-slate-50 rounded-xl border border-slate-200 flex items-center',
            collapsed ? 'p-2 justify-center' : 'p-4 gap-3',
          )}
        >
          <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm shrink-0">
            {initial}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-800 truncate">{user?.displayName}</p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wide font-bold">
                {user?.role === 'admin' ? 'Administrador' : 'Personal'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
