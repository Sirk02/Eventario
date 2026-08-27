export type EventStatus = 'Reservado' | 'Finalizado' | 'Cancelado';

export interface Room {
  id: string;
  name: string;
  capacity: number;
}

export interface RestaurantEvent {
  id: string;
  title: string;
  roomId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  pax: number;
  status: EventStatus;
  specialNotes?: string;
  cancelReason?: string;
}
