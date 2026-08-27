import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import {
  EVENT_STATUSES,
  createEventSchema,
  type EventDto,
  type EventStatus,
} from '@shared/contracts/event.contract';
import type { RoomDto } from '@shared/contracts/room.contract';
import { todayIso } from '@shared/time/time';
import { ApiError } from '@web/shared/api/client';
import { eventsApi } from '@web/shared/api/endpoints';
import { useAuth } from '@web/modules/auth/AuthContext';
import { cn } from '@web/shared/ui/cn';

interface EventModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Called after a successful write so the caller can refetch. */
  readonly onSaved: () => void;
  readonly eventToEdit: EventDto | null;
  readonly rooms: readonly RoomDto[];
}

interface FormState {
  title: string;
  roomId: string;
  date: string;
  startTime: string;
  endTime: string;
  pax: number;
  status: EventStatus;
  specialNotes: string;
  cancelReason: string;
}

function blankForm(rooms: readonly RoomDto[]): FormState {
  return {
    title: '',
    roomId: rooms[0]?.id ?? '',
    date: todayIso(),
    startTime: '12:00',
    endTime: '14:00',
    pax: 10,
    status: 'Reservado',
    specialNotes: '',
    cancelReason: '',
  };
}

const STATUS_STYLES: Record<EventStatus, { active: string; idle: string }> = {
  Reservado: {
    active: 'bg-blue-600 text-white shadow-sm',
    idle: 'bg-blue-50 text-blue-600 border border-blue-200',
  },
  Finalizado: {
    active: 'bg-green-500 text-white shadow-sm',
    idle: 'bg-green-50 text-green-600 border border-green-200',
  },
  Cancelado: {
    active: 'bg-slate-700 text-white shadow-sm',
    idle: 'bg-slate-100 text-slate-600 border border-slate-200',
  },
};

export function EventModal({ isOpen, onClose, onSaved, eventToEdit, rooms }: EventModalProps) {
  const { isAdmin } = useAuth();
  const [form, setForm] = useState<FormState>(() => blankForm(rooms));
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(
      eventToEdit
        ? {
            title: eventToEdit.title,
            roomId: eventToEdit.roomId,
            date: eventToEdit.date,
            startTime: eventToEdit.startTime,
            endTime: eventToEdit.endTime,
            pax: eventToEdit.pax,
            status: eventToEdit.status,
            specialNotes: eventToEdit.specialNotes,
            cancelReason: eventToEdit.cancelReason,
          }
        : blankForm(rooms),
    );
    setError(null);
    setFieldErrors({});
  }, [isOpen, eventToEdit, rooms]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === form.roomId),
    [rooms, form.roomId],
  );

  /**
   * Local capacity warning, shown while typing.
   *
   * Advisory only — the server enforces this. Duplicating the *decision* would risk
   * the two disagreeing; showing the same fact early just saves a round trip.
   */
  const capacityWarning =
    selectedRoom && form.status !== 'Cancelado' && form.pax > selectedRoom.capacity
      ? `${selectedRoom.name} admite ${selectedRoom.capacity} personas.`
      : null;

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    // Validate with the same schema the server uses, so obvious mistakes never
    // become a round trip and the messages match exactly.
    const parsed = createEventSchema.safeParse(form);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.');
        errors[key] ??= issue.message;
      }
      setFieldErrors(errors);
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos del formulario.');
      return;
    }

    setSubmitting(true);
    try {
      if (eventToEdit) {
        await eventsApi.update(eventToEdit.id, parsed.data);
      } else {
        await eventsApi.create(parsed.data);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el evento.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!eventToEdit) return;
    if (!window.confirm(`¿Eliminar definitivamente "${eventToEdit.title}"?`)) return;

    setSubmitting(true);
    try {
      await eventsApi.remove(eventToEdit.id);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo eliminar el evento.');
    } finally {
      setSubmitting(false);
    }
  }

  const labelClass =
    'text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1';
  const inputClass =
    'w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-shadow min-h-[48px]';

  return (
    <div
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] border border-slate-200">
        <div className="flex justify-between items-center p-6 border-b border-slate-100 shrink-0">
          <h2 className="font-bold text-lg text-slate-800">
            {eventToEdit ? 'Detalles de Evento' : 'Nueva Reservación'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="text-slate-400 hover:text-slate-600 transition-colors p-2 -mr-2"
          >
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div
              role="alert"
              className="bg-red-600 text-white px-4 py-4 rounded-xl shadow-lg flex items-center gap-3 border-2 border-white"
            >
              <div className="bg-white/20 p-2 rounded-full shrink-0">
                <AlertTriangle size={20} className="text-white" />
              </div>
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          <div>
            <label htmlFor="title" className={labelClass}>
              Nombre del Evento
            </label>
            <input
              id="title"
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputClass}
              placeholder="Ej. Cena de Aniversario"
            />
            {fieldErrors['title'] && (
              <p className="text-xs text-red-600 mt-1">{fieldErrors['title']}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="roomId" className={labelClass}>
                Salón
              </label>
              <select
                id="roomId"
                value={form.roomId}
                onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                className={inputClass}
              >
                {rooms.length === 0 && <option value="">Sin salones</option>}
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} (Máx {room.capacity})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pax" className={labelClass}>
                Pax
              </label>
              <input
                id="pax"
                type="number"
                min={1}
                value={form.pax}
                onChange={(e) => setForm({ ...form, pax: Number.parseInt(e.target.value, 10) || 0 })}
                className={cn(inputClass, capacityWarning && 'border-amber-400 bg-amber-50')}
              />
              {capacityWarning && (
                <p className="text-xs text-amber-700 mt-1 font-medium">{capacityWarning}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="date" className={labelClass}>
              Fecha
            </label>
            <input
              id="date"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="startTime" className={labelClass}>
                Hora Inicio
              </label>
              <input
                id="startTime"
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="endTime" className={labelClass}>
                Hora Fin
              </label>
              <input
                id="endTime"
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className={inputClass}
                title="Se reservan 30 minutos adicionales de limpieza después de este horario."
              />
              {fieldErrors['endTime'] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors['endTime']}</p>
              )}
            </div>
          </div>

          <div>
            <span className={labelClass}>Estado del Evento</span>
            <div className="flex gap-2">
              {EVENT_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setForm({ ...form, status })}
                  className={cn(
                    'flex-1 rounded py-3 text-[10px] font-bold min-h-[48px] transition-all',
                    form.status === status
                      ? STATUS_STYLES[status].active
                      : STATUS_STYLES[status].idle,
                  )}
                >
                  {status.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {form.status === 'Cancelado' && (
            <div>
              <label
                htmlFor="cancelReason"
                className="text-[10px] font-bold text-red-500 uppercase tracking-widest block mb-1"
              >
                Razón de la Cancelación (Obligatorio)
              </label>
              <textarea
                id="cancelReason"
                value={form.cancelReason}
                onChange={(e) => setForm({ ...form, cancelReason: e.target.value })}
                className="w-full bg-red-50 border border-red-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-red-500 outline-none min-h-[80px] resize-none"
                placeholder="Describa el motivo…"
              />
              {fieldErrors['cancelReason'] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors['cancelReason']}</p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="specialNotes" className={labelClass}>
              Notas de Cocina / Alérgenos
            </label>
            <textarea
              id="specialNotes"
              value={form.specialNotes}
              onChange={(e) => setForm({ ...form, specialNotes: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[80px] resize-none"
              placeholder="Necesidades de montaje, alergias alimentarias…"
            />
          </div>

          {eventToEdit && (
            <p className="text-[11px] text-slate-400 border-t border-slate-100 pt-3">
              Creado por {eventToEdit.createdByName ?? 'desconocido'}
              {eventToEdit.updatedByName && eventToEdit.updatedByName !== eventToEdit.createdByName
                ? ` · Última edición: ${eventToEdit.updatedByName}`
                : ''}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            {eventToEdit && isAdmin && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                title="Eliminar definitivamente"
                className="bg-red-50 text-red-600 border border-red-200 font-bold px-4 rounded-md hover:bg-red-100 transition-colors min-h-[56px] disabled:opacity-60"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-50 text-slate-600 font-bold py-4 rounded-md border border-slate-200 hover:bg-slate-100 transition-colors min-h-[56px] text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || rooms.length === 0}
              className="flex-1 bg-slate-900 text-white font-bold py-4 rounded-md shadow-lg hover:bg-slate-800 transition-colors min-h-[56px] text-sm disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? 'Guardando…' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
