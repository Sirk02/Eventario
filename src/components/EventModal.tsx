import React, { useState, useEffect } from 'react';
import { RestaurantEvent, Room, EventStatus } from '../types';
import { X, AlertTriangle } from 'lucide-react';
import { cn } from '../lib/utils';

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (event: Partial<RestaurantEvent>) => void;
  eventToEdit?: RestaurantEvent | null;
  rooms: Room[];
  events: RestaurantEvent[]; // for validation
}

export function EventModal({ isOpen, onClose, onSave, eventToEdit, rooms, events }: EventModalProps) {
  const today = new Date().toISOString().split('T')[0];
  
  const [formData, setFormData] = useState<Partial<RestaurantEvent>>({
    title: '',
    roomId: rooms[0]?.id || '',
    date: today,
    startTime: '12:00',
    endTime: '14:00',
    pax: 10,
    status: 'Reservado',
    specialNotes: '',
    cancelReason: ''
  });

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (eventToEdit) {
      setFormData(eventToEdit);
    } else {
      setFormData({
        title: '',
        roomId: rooms[0]?.id || '',
        date: today,
        startTime: '12:00',
        endTime: '14:00',
        pax: 10,
        status: 'Reservado',
        specialNotes: '',
        cancelReason: ''
      });
    }
    setError(null);
  }, [eventToEdit, isOpen, rooms, today]);

  if (!isOpen) return null;

  const checkOverbooking = () => {
    const parseTime = (time: string) => {
      const [h, m] = time.split(':').map(Number);
      return h * 60 + m;
    };

    const newStart = parseTime(formData.startTime!);
    const newEnd = parseTime(formData.endTime!);
    const newEndWithBuffer = newEnd + 30;

    if (newEnd <= newStart) return 'La hora de fin debe ser mayor a la hora de inicio.';

    const isOverbooking = events.some(e => {
      if (e.id === eventToEdit?.id) return false;
      if (e.roomId !== formData.roomId) return false;
      if (e.date !== formData.date) return false;
      if (e.status === 'Cancelado') return false; 
      
      const eStart = parseTime(e.startTime);
      const eEndWithBuffer = parseTime(e.endTime) + 30; // 30 minutes buffer

      return (newStart < eEndWithBuffer) && (newEndWithBuffer > eStart);
    });

    if (isOverbooking) {
      return 'OCUPADO: Ya existe un evento en este salón en ese horario (considerando 30 min de limpieza). Por favor elige otro horario o salón.';
    }

    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.status === 'Cancelado' && !formData.cancelReason?.trim()) {
      setError('Debes especificar la razón de la cancelación.');
      return;
    }

    // Only validate overbooking if it's not being canceled
    if (formData.status !== 'Cancelado') {
      const overbookingError = checkOverbooking();
      if (overbookingError) {
        setError(overbookingError);
        return;
      }
    }

    onSave(formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] border border-slate-200">
        <div className="flex justify-between items-center p-6 border-b border-slate-100 shrink-0">
          <h2 className="font-bold text-lg text-slate-800">
            {eventToEdit ? 'Detalles de Evento' : 'Nueva Reservación'}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors p-2 -mr-2">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="bg-red-600 text-white px-4 py-4 rounded-xl shadow-2xl flex items-center gap-3 border-2 border-white mb-2">
              <div className="bg-white/20 p-2 rounded-full shrink-0">
                 <AlertTriangle size={20} className="text-white" />
              </div>
              <div>
                <p className="font-bold text-sm">¡ERROR DE OVERBOOKING!</p>
                <p className="text-xs opacity-90">{error}</p>
              </div>
            </div>
          )}

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Nombre del Evento</label>
            <input
              type="text"
              required
              value={formData.title}
              onChange={e => setFormData({ ...formData, title: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-shadow min-h-[48px]"
              placeholder="Ej. Cena de Aniversario"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Salón</label>
              <select
                value={formData.roomId}
                onChange={e => setFormData({ ...formData, roomId: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[48px]"
              >
                {rooms.map(r => (
                  <option key={r.id} value={r.id}>{r.name} (Max {r.capacity})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Pax</label>
              <input
                type="number"
                required
                min="1"
                value={formData.pax}
                onChange={e => setFormData({ ...formData, pax: parseInt(e.target.value) || 0 })}
                className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[48px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Hora Inicio</label>
              <input
                type="time"
                required
                value={formData.startTime}
                onChange={e => setFormData({ ...formData, startTime: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[48px]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Hora Fin</label>
              <input
                type="time"
                required
                value={formData.endTime}
                onChange={e => setFormData({ ...formData, endTime: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[48px] cursor-help"
                title="Recuerda que se añaden 30 min extra de limpieza automáticamente al guardar."
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Estado del Evento</label>
            <div className="flex gap-2">
              {(['Reservado', 'Finalizado', 'Cancelado'] as EventStatus[]).map(status => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFormData({ ...formData, status })}
                  className={cn(
                    "flex-1 rounded py-3 text-[10px] font-bold min-h-[48px] transition-all",
                    formData.status === status
                      ? status === 'Reservado' ? 'bg-blue-600 text-white shadow-sm'
                      : status === 'Finalizado' ? 'bg-green-500 text-white shadow-sm'
                      : 'bg-slate-700 text-white shadow-sm'
                      : status === 'Reservado' ? 'bg-blue-50 text-blue-600 border border-blue-200'
                      : status === 'Finalizado' ? 'bg-green-50 text-green-600 border border-green-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  )}
                >
                  {status.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {formData.status === 'Cancelado' && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-200">
              <label className="text-[10px] font-bold text-red-500 uppercase tracking-widest block mb-1">Razón de la Cancelación (Obligatorio)</label>
              <textarea
                required
                value={formData.cancelReason}
                onChange={e => setFormData({ ...formData, cancelReason: e.target.value })}
                className="w-full bg-red-50 border border-red-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-red-500 outline-none min-h-[80px] resize-none"
                placeholder="Describa el motivo..."
              />
            </div>
          )}

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Notas de Cocina / Alérgenos</label>
            <textarea
              value={formData.specialNotes}
              onChange={e => setFormData({ ...formData, specialNotes: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[80px] resize-none"
              placeholder="Necesidades de montaje, alergias alimentarias..."
            />
          </div>
          
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-50 text-slate-600 font-bold py-4 rounded-md border border-slate-200 hover:bg-slate-100 transition-colors min-h-[56px] text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 bg-slate-900 text-white font-bold py-4 rounded-md shadow-lg hover:bg-slate-800 transition-colors min-h-[56px] text-sm"
            >
              Guardar Cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
