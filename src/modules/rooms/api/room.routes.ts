import { Router } from 'express';
import { createRoomSchema, updateRoomSchema } from '@shared/contracts/room.contract';
import { requireAuth, requireRole } from '@server/middleware/auth';
import { requiredParam, validateBody } from '@server/middleware/validate';
import type { RoomService } from '../application/room.service';

export function roomRoutes(rooms: RoomService): Router {
  const router = Router();

  router.use(requireAuth);

  /**
   * Everyone reads rooms — the booking form needs them. Only admins change the
   * layout of the restaurant, since capacity feeds the booking rules.
   */
  router.get('/', async (req, res) => {
    const includeInactive = req.query['includeInactive'] === 'true';
    res.json(await rooms.list(includeInactive));
  });

  router.get('/:id', async (req, res) => {
    res.json(await rooms.getById(requiredParam(req, 'id')));
  });

  router.post('/', requireRole('admin'), validateBody(createRoomSchema), async (req, res) => {
    res.status(201).json(await rooms.create(req.body));
  });

  router.put('/:id', requireRole('admin'), validateBody(updateRoomSchema), async (req, res) => {
    res.json(await rooms.update(requiredParam(req, 'id'), req.body));
  });

  router.delete('/:id', requireRole('admin'), async (req, res) => {
    await rooms.delete(requiredParam(req, 'id'));
    res.status(204).end();
  });

  return router;
}
