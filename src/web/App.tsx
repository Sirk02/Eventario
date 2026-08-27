import { useMemo, useState } from 'react';
import type { EventDto } from '@shared/contracts/event.contract';
import { todayIso } from '@shared/time/time';
import { AuthProvider, useAuth } from '@web/modules/auth/AuthContext';
import { LoginScreen } from '@web/modules/auth/LoginScreen';
import { CalendarView } from '@web/modules/events/CalendarView';
import { EventModal } from '@web/modules/events/EventModal';
import { KitchenReport } from '@web/modules/events/KitchenReport';
import { Timeline } from '@web/modules/events/Timeline';
import { useEvents } from '@web/modules/events/useEvents';
import { SettingsView } from '@web/modules/rooms/SettingsView';
import { useRooms } from '@web/modules/rooms/useRooms';
import { Sidebar, type ViewKey } from '@web/shared/ui/Sidebar';

export default function App() {
  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  );
}

function Root() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <p className="text-sm text-slate-500">Cargando…</p>
      </div>
    );
  }

  return user ? <Workspace /> : <LoginScreen />;
}

/** Last day of the given month, so the calendar fetches exactly what it renders. */
function monthRange(year: number, month: number): { from: string; to: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const lastDay = new Date(year, month + 1, 0).getDate();
  return {
    from: `${year}-${pad(month + 1)}-01`,
    to: `${year}-${pad(month + 1)}-${pad(lastDay)}`,
  };
}

function Workspace() {
  const [view, setView] = useState<ViewKey>('timeline');
  const [modalOpen, setModalOpen] = useState(false);
  const [eventToEdit, setEventToEdit] = useState<EventDto | null>(null);

  const today = useMemo(() => todayIso(), []);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  /**
   * Two queries rather than one.
   *
   * The operations board and the kitchen report only ever need today, so they fetch a
   * single day; the calendar fetches its visible month. Loading "everything" would
   * grow without bound as the restaurant accumulates history.
   */
  const todayQuery = useEvents({ from: today, to: today });
  const calendarRange = useMemo(() => monthRange(month.year, month.month), [month]);
  const calendarQuery = useEvents(calendarRange);
  const { rooms, reload: reloadRooms } = useRooms(view === 'settings');

  const openNew = () => {
    setEventToEdit(null);
    setModalOpen(true);
  };

  const openExisting = (event: EventDto) => {
    setEventToEdit(event);
    setModalOpen(true);
  };

  const refreshEvents = () => {
    void todayQuery.reload();
    void calendarQuery.reload();
  };

  const banner = todayQuery.error ?? calendarQuery.error;

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-900 overflow-hidden font-sans">
      <div className="print:hidden h-full">
        <Sidebar currentView={view} onViewChange={setView} onNewEvent={openNew} />
      </div>

      <main className="flex-1 h-full relative overflow-hidden flex flex-col">
        {banner && (
          <div
            role="alert"
            className="bg-red-50 border-b border-red-200 text-red-700 px-6 py-3 text-sm font-medium print:hidden"
          >
            {banner}
          </div>
        )}

        {view === 'timeline' && (
          <Timeline events={todayQuery.events} rooms={rooms} onEventClick={openExisting} />
        )}

        {view === 'calendar' && (
          <CalendarView
            events={calendarQuery.events}
            month={month}
            onMonthChange={setMonth}
            onEventClick={openExisting}
          />
        )}

        {view === 'report' && (
          <KitchenReport
            events={todayQuery.events}
            rooms={rooms}
            onBack={() => setView('timeline')}
          />
        )}

        {view === 'settings' && (
          <SettingsView rooms={rooms} onRoomsChanged={() => void reloadRooms()} />
        )}
      </main>

      <EventModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={refreshEvents}
        eventToEdit={eventToEdit}
        rooms={rooms}
      />
    </div>
  );
}
