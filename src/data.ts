import { Room, RestaurantEvent } from './types';

export const INITIAL_ROOMS: Room[] = [
  { id: '1', name: 'Salón El Cedro', capacity: 30 },
  { id: '2', name: 'Salón Encinos', capacity: 40 },
  { id: '3', name: 'Salón El Roble', capacity: 20 },
];

const today = new Date().toISOString().split('T')[0];

export const INITIAL_EVENTS: RestaurantEvent[] = [
  {
    id: 'e1',
    title: 'Desayuno Ejecutivo',
    roomId: '1',
    date: today,
    startTime: '08:00',
    endTime: '10:00',
    pax: 45,
    status: 'Finalizado',
    specialNotes: 'Preguntar por alergias',
  },
  {
    id: 'e2',
    title: 'Cumpleaños',
    roomId: '4',
    date: today,
    startTime: '13:30',
    endTime: '20:00',
    pax: 120,
    status: 'Reservado',
    specialNotes: 'Montaje: Banquete Especial. Alergias: 2 sin gluten.',
  },
  {
    id: 'e3',
    title: 'Aniversario Corporativo',
    roomId: '2',
    date: today,
    startTime: '17:00',
    endTime: '21:00',
    pax: 60,
    status: 'Cancelado',
    cancelReason: 'Reducción de presupuesto del cliente.',
  },
  {
    id: 'e4',
    title: 'Fiesta Quince Años',
    roomId: '5',
    date: today,
    startTime: '20:00',
    endTime: '23:30',
    pax: 250,
    status: 'Reservado',
    specialNotes: 'Montaje: Banquete Plaque Oro.',
  }
];
