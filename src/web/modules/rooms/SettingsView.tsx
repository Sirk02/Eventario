import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { RoomDto } from '@shared/contracts/room.contract';
import { createRoomSchema } from '@shared/contracts/room.contract';
import { DEFAULT_SCHEDULING_POLICY } from '@shared/domain/scheduling-policy';
import { ApiError } from '@web/shared/api/client';
import { roomsApi } from '@web/shared/api/endpoints';
import { useAuth } from '@web/modules/auth/AuthContext';
import { cn } from '@web/shared/ui/cn';

interface SettingsViewProps {
  readonly rooms: readonly RoomDto[];
  readonly onRoomsChanged: () => void;
}

interface DraftRoom {
  name: string;
  capacity: number;
  active: boolean;
}

export function SettingsView({ rooms, onRoomsChanged }: SettingsViewProps) {
  const { isAdmin, user } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftRoom>({ name: '', capacity: 20, active: true });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function startCreate() {
    setCreating(true);
    setEditingId(null);
    setDraft({ name: '', capacity: 20, active: true });
    setError(null);
  }

  function startEdit(room: RoomDto) {
    setEditingId(room.id);
    setCreating(false);
    setDraft({ name: room.name, capacity: room.capacity, active: room.active });
    setError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setCreating(false);
    setError(null);
  }

  async function save() {
    const parsed = createRoomSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Datos inválidos.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (editingId) await roomsApi.update(editingId, parsed.data);
      else await roomsApi.create(parsed.data);
      cancelEdit();
      onRoomsChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el salón.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(room: RoomDto) {
    if (!window.confirm(`¿Eliminar "${room.name}"?`)) return;

    setBusy(true);
    setError(null);
    try {
      await roomsApi.remove(room.id);
      onRoomsChanged();
    } catch (err) {
      // The API refuses to delete a room with history and says to deactivate instead.
      setError(err instanceof ApiError ? err.message : 'No se pudo eliminar el salón.');
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none';

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-100 overflow-auto">
      <div className="px-8 py-6 bg-white border-b border-slate-200 shrink-0">
        <h2 className="text-2xl font-bold leading-tight text-slate-900">
          Configuración del Sistema
        </h2>
      </div>

      <div className="p-8 max-w-4xl w-full">
        {error && (
          <div
            role="alert"
            className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm font-medium"
          >
            {error}
          </div>
        )}

        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-8">
          <div className="p-6 border-b border-slate-100 bg-slate-50">
            <h3 className="font-bold text-lg text-slate-800 mb-1">Información General</h3>
            <p className="text-sm text-slate-500">Reglas operativas del restaurante.</p>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                Tiempo de limpieza entre eventos
              </span>
              <p className="text-sm text-slate-700 font-semibold">
                {DEFAULT_SCHEDULING_POLICY.bufferMinutes} minutos
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Se aplica automáticamente antes y después de cada evento al validar
                disponibilidad.
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                Sesión iniciada como
              </span>
              <p className="text-sm text-slate-700 font-semibold">
                {user?.displayName}{' '}
                <span className="text-slate-400 font-normal">
                  ({user?.role === 'admin' ? 'Administrador' : 'Personal'})
                </span>
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-start justify-between gap-4">
            <div>
              <h3 className="font-bold text-lg text-slate-800 mb-1">Gestión de Espacios</h3>
              <p className="text-sm text-slate-500">
                Salones disponibles para eventos y su capacidad máxima.
              </p>
            </div>
            {isAdmin && !creating && (
              <button
                type="button"
                onClick={startCreate}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-md text-sm font-semibold flex items-center gap-2 shrink-0 transition-colors"
              >
                <Plus size={16} />
                Añadir
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    Nombre del Espacio
                  </th>
                  <th className="py-3 px-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest w-32">
                    Capacidad
                  </th>
                  <th className="py-3 px-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest w-28">
                    Estado
                  </th>
                  {isAdmin && <th className="py-3 px-6 w-28" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {creating && (
                  <tr className="bg-indigo-50/40">
                    <td className="py-3 px-6">
                      <input
                        autoFocus
                        className={inputClass}
                        placeholder="Nombre del salón"
                        value={draft.name}
                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      />
                    </td>
                    <td className="py-3 px-6">
                      <input
                        type="number"
                        min={1}
                        className={inputClass}
                        value={draft.capacity}
                        onChange={(e) =>
                          setDraft({ ...draft, capacity: Number.parseInt(e.target.value, 10) || 0 })
                        }
                      />
                    </td>
                    <td className="py-3 px-6 text-sm text-slate-500">Activo</td>
                    <td className="py-3 px-6">
                      <RowActions onSave={save} onCancel={cancelEdit} busy={busy} />
                    </td>
                  </tr>
                )}

                {rooms.map((room) =>
                  editingId === room.id ? (
                    <tr key={room.id} className="bg-indigo-50/40">
                      <td className="py-3 px-6">
                        <input
                          autoFocus
                          className={inputClass}
                          value={draft.name}
                          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                        />
                      </td>
                      <td className="py-3 px-6">
                        <input
                          type="number"
                          min={1}
                          className={inputClass}
                          value={draft.capacity}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              capacity: Number.parseInt(e.target.value, 10) || 0,
                            })
                          }
                        />
                      </td>
                      <td className="py-3 px-6">
                        <label className="flex items-center gap-2 text-sm text-slate-600">
                          <input
                            type="checkbox"
                            checked={draft.active}
                            onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                          />
                          Activo
                        </label>
                      </td>
                      <td className="py-3 px-6">
                        <RowActions onSave={save} onCancel={cancelEdit} busy={busy} />
                      </td>
                    </tr>
                  ) : (
                    <tr key={room.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-4 px-6 font-semibold text-slate-700 text-sm">
                        {room.name}
                      </td>
                      <td className="py-4 px-6 text-sm text-slate-500">{room.capacity} pax</td>
                      <td className="py-4 px-6">
                        <span
                          className={cn(
                            'text-[10px] font-bold uppercase px-2 py-1 rounded',
                            room.active
                              ? 'bg-green-50 text-green-700 border border-green-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200',
                          )}
                        >
                          {room.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-4 px-6">
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(room)}
                              aria-label={`Editar ${room.name}`}
                              className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(room)}
                              aria-label={`Eliminar ${room.name}`}
                              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ),
                )}

                {rooms.length === 0 && !creating && (
                  <tr>
                    <td colSpan={isAdmin ? 4 : 3} className="py-12 text-center text-slate-500 italic">
                      No hay salones configurados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {!isAdmin && (
            <p className="px-6 py-4 text-xs text-slate-500 border-t border-slate-100 bg-slate-50">
              Solo un administrador puede modificar los salones.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function RowActions({
  onSave,
  onCancel,
  busy,
}: {
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  return (
    <div className="flex gap-1">
      <button
        type="button"
        onClick={onSave}
        disabled={busy}
        aria-label="Guardar"
        className="p-2 text-green-600 hover:bg-green-50 rounded transition-colors disabled:opacity-50"
      >
        <Check size={16} />
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={busy}
        aria-label="Cancelar"
        className="p-2 text-slate-400 hover:bg-slate-100 rounded transition-colors disabled:opacity-50"
      >
        <X size={16} />
      </button>
    </div>
  );
}
