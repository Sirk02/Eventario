import { useCallback, useEffect, useState } from 'react';
import type { RoomDto } from '@shared/contracts/room.contract';
import { ApiError } from '@web/shared/api/client';
import { roomsApi } from '@web/shared/api/endpoints';
import { useAuth } from '@web/modules/auth/AuthContext';

interface UseRoomsResult {
  readonly rooms: RoomDto[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => Promise<void>;
}

export function useRooms(includeInactive = false): UseRoomsResult {
  const { onSessionExpired } = useAuth();
  const [rooms, setRooms] = useState<RoomDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRooms(await roomsApi.list(includeInactive));
    } catch (err) {
      if (err instanceof ApiError && err.isUnauthenticated) {
        onSessionExpired();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los salones.');
    } finally {
      setLoading(false);
    }
  }, [includeInactive, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  return { rooms, loading, error, reload: load };
}
