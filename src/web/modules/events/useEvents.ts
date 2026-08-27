import { useCallback, useEffect, useState } from 'react';
import type { EventDto } from '@shared/contracts/event.contract';
import { ApiError } from '@web/shared/api/client';
import { eventsApi } from '@web/shared/api/endpoints';
import { useAuth } from '@web/modules/auth/AuthContext';

interface UseEventsResult {
  readonly events: EventDto[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => Promise<void>;
}

/**
 * Loads events for a date range from the server.
 *
 * The server is the single source of truth — there is no client-side cache to fall
 * out of sync. `reload` is called after every mutation so a second staff member's
 * booking appears as soon as this one saves, which the old localStorage version
 * could never do.
 */
export function useEvents(range: { from: string; to: string }): UseEventsResult {
  const { onSessionExpired } = useAuth();
  const [events, setEvents] = useState<EventDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { from, to } = range;

  const load = useCallback(async () => {
    setError(null);
    try {
      setEvents(await eventsApi.list({ from, to }));
    } catch (err) {
      if (err instanceof ApiError && err.isUnauthenticated) {
        onSessionExpired();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los eventos.');
    } finally {
      setLoading(false);
    }
  }, [from, to, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  return { events, loading, error, reload: load };
}
