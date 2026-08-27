import { z } from 'zod';

/**
 * Rooms were a hardcoded array in the demo. They are now real records, because
 * capacity is a business rule (a booking cannot exceed it) and because a restaurant
 * reconfigures its spaces without wanting a redeploy.
 */

export const createRoomSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'El nombre del salón es obligatorio.')
    .max(80, 'El nombre no puede superar 80 caracteres.'),
  capacity: z
    .number()
    .int('La capacidad debe ser un entero.')
    .min(1, 'La capacidad debe ser al menos 1.')
    .max(10_000, 'Capacidad fuera de rango.'),
  /** Retired rooms stay in the database so historical events keep their room name. */
  active: z.boolean().optional().default(true),
});

export const updateRoomSchema = createRoomSchema;

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

export interface RoomDto {
  id: string;
  name: string;
  capacity: number;
  active: boolean;
}
