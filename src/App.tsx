/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Timeline } from './components/Timeline';
import { EventModal } from './components/EventModal';
import { KitchenReport } from './components/KitchenReport';
import { CalendarView } from './components/CalendarView';
import { SettingsView } from './components/SettingsView';
import { INITIAL_EVENTS, INITIAL_ROOMS } from './data';
import { RestaurantEvent } from './types';

export default function App() {
  const [view, setView] = useState<'timeline' | 'report' | 'calendar' | 'settings'>('timeline');
  const [events, setEvents] = useState<RestaurantEvent[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [eventToEdit, setEventToEdit] = useState<RestaurantEvent | null>(null);

  // Initialize from LocalStorage or Fallback
  useEffect(() => {
    const saved = localStorage.getItem('restaurant_events');
    if (saved) {
      setEvents(JSON.parse(saved));
    } else {
      setEvents(INITIAL_EVENTS);
    }
  }, []);

  // Save changes to LocalStorage
  useEffect(() => {
    if (events.length > 0) {
      localStorage.setItem('restaurant_events', JSON.stringify(events));
    }
  }, [events]);

  const handleSaveEvent = (partialEvent: Partial<RestaurantEvent>) => {
    if (eventToEdit) {
      // Update existing
      setEvents(events.map(e => e.id === eventToEdit.id ? { ...e, ...partialEvent } as RestaurantEvent : e));
    } else {
      // Create new
      const newEvent: RestaurantEvent = {
        ...partialEvent,
        id: Math.random().toString(36).substr(2, 9),
      } as RestaurantEvent;
      setEvents([...events, newEvent]);
    }
  };

  const openNewModal = () => {
    setEventToEdit(null);
    setIsModalOpen(true);
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-900 overflow-hidden select-none font-sans">
      {/* Sidebar - non-printable */}
      <div className="print:hidden h-full">
        <Sidebar 
          currentView={view} 
          onViewChange={setView} 
          onNewEvent={openNewModal}
        />
      </div>

      {/* Main Content Area */}
      <main className="flex-1 h-full relative overflow-hidden flex flex-col">
        {view === 'timeline' && (
          <Timeline 
            events={events} 
            rooms={INITIAL_ROOMS} 
            onEventClick={(e) => {
              setEventToEdit(e);
              setIsModalOpen(true);
            }} 
          />
        )}
        {view === 'report' && (
          <KitchenReport 
            events={events} 
            rooms={INITIAL_ROOMS} 
            onBack={() => setView('timeline')}
          />
        )}
        {view === 'calendar' && (
          <CalendarView
            events={events}
            onEventClick={(e) => {
              setEventToEdit(e);
              setIsModalOpen(true);
            }}
          />
        )}
        {view === 'settings' && (
          <SettingsView
            rooms={INITIAL_ROOMS}
          />
        )}
      </main>

      {/* Dialogs */}
      <EventModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveEvent}
        eventToEdit={eventToEdit}
        rooms={INITIAL_ROOMS}
        events={events}
      />
    </div>
  );
}
