import { Router } from 'express';
import {
  createEventSchema,
  listEventsQuerySchema,
  updateEventSchema,
  type ListEventsQuery,
} from '@shared/contracts/event.contract';
import { requireAuth, requireRole } from '@server/middleware/auth';
import {
  requiredParam,
  validateBody,
  validatedQuery,
  validateQuery,
} from '@server/middleware/validate';
import type { EventService } from '../application/event.service';

/**
 * Event endpoints. Express 5 forwards rejected promises to the error handler on its
 * own, so handlers stay free of try/catch and every failure is rendered in one place.
 */
export function eventRoutes(events: EventService): Router {
  const router = Router();

  router.use(requireAuth);

  router.get('/', validateQuery(listEventsQuerySchema), async (_req, res) => {
    const query = validatedQuery<ListEventsQuery>(res);
    res.json(await events.list(query));
  });

  router.get('/:id', async (req, res) => {
    res.json(await events.getById(requiredParam(req, 'id')));
  });

  router.post('/', validateBody(createEventSchema), async (req, res) => {
    // requireAuth guarantees req.user; the assertion documents that dependency.
    res.status(201).json(await events.create(req.body, req.user!.id));
  });

  router.put('/:id', validateBody(updateEventSchema), async (req, res) => {
    res.json(await events.update(requiredParam(req, 'id'), req.body, req.user!.id));
  });

  /**
   * Hard deletion is admin-only. Staff cancel bookings instead, which preserves the
   * record and the reason — the operational history a restaurant actually wants.
   */
  router.delete('/:id', requireRole('admin'), async (req, res) => {
    await events.delete(requiredParam(req, 'id'));
    res.status(204).end();
  });

  return router;
}
