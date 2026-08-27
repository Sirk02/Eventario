import { z } from 'zod';
import { isClockTime, isIsoDate } from '../time/time';

/**
 * The wire contract for events, shared verbatim by the Express routes and the React
 * forms. Defining it once means the browser and the server can never disagree about
 * what a valid booking looks like — the client gets instant feedback, the server
 * re-validates because a client is never trustworthy.
 */

/**
 * SQL Server has no native ENUM type, so Prisma cannot generate one. The column is a
 * short string guarded by a CHECK constraint in the migration; this array is the
 * single source of truth that the constraint, the Prisma model and the UI all follow.
 */
export const EVENT_STATUSES = ['Reservado', 'Finalizado', 'Cancelado'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const isoDateSchema = z
  .string()
  .refine(isIsoDate, { message: 'La fecha debe tener formato AAAA-MM-DD.' });

export const clockTimeSchema = z
  .string()
  .refine(isClockTime, { message: 'La hora debe tener formato HH:mm (24 h).' });

export const eventStatusSchema = z.enum(EVENT_STATUSES);

/** Fields a user supplies. `id` and audit columns are assigned by the server. */
const eventBaseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'El nombre del evento es obligatorio.')
    .max(120, 'El nombre no puede superar 120 caracteres.'),
  roomId: z.string().min(1, 'Debes seleccionar un salón.'),
  date: isoDateSchema,
  startTime: clockTimeSchema,
  endTime: clockTimeSchema,
  pax: z
    .number()
    .int('El número de invitados debe ser un entero.')
    .min(1, 'Debe haber al menos 1 invitado.')
    .max(10_000, 'Número de invitados fuera de rango.'),
  status: eventStatusSchema,
  specialNotes: z.string().trim().max(2_000).optional().default(''),
  cancelReason: z.string().trim().max(500).optional().default(''),
});

/**
 * Cross-field rules that apply to every write, regardless of transport.
 *
 * The end-after-start check lives here rather than in the service because it needs
 * no database access — catching it at the edge keeps the domain layer focused on the
 * rules that genuinely require knowing about other bookings.
 */
function refineEvent<T extends z.ZodType<z.infer<typeof eventBaseSchema>>>(schema: T) {
  return schema
    .refine((e) => e.endTime > e.startTime, {
      message: 'La hora de fin debe ser posterior a la hora de inicio.',
      path: ['endTime'],
    })
    .refine((e) => e.status !== 'Cancelado' || e.cancelReason.trim().length > 0, {
      message: 'Debes especificar la razón de la cancelación.',
      path: ['cancelReason'],
    });
}

export const createEventSchema = refineEvent(eventBaseSchema);
export const updateEventSchema = refineEvent(eventBaseSchema);

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

/** What the API returns. Audit fields are read-only to clients. */
export interface EventDto {
  id: string;
  title: string;
  roomId: string;
  date: string;
  startTime: string;
  endTime: string;
  pax: number;
  status: EventStatus;
  specialNotes: string;
  cancelReason: string;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
  updatedByName: string | null;
}

/** Query params for listing events. A bounded range keeps the calendar cheap. */
export const listEventsQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    roomId: z.string().optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'El rango de fechas es inválido.',
    path: ['to'],
  });

export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;
