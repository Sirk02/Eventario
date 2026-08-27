import { z } from 'zod';

export const USER_ROLES = ['admin', 'staff'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const userRoleSchema = z.enum(USER_ROLES);

/**
 * Minimum password length follows NIST SP 800-63B: length is the control that
 * matters, so we require 12 characters and deliberately impose no composition rules
 * (no "must contain a symbol"), which push users toward predictable substitutions.
 */
export const passwordSchema = z
  .string()
  .min(12, 'La contraseña debe tener al menos 12 caracteres.')
  .max(200, 'La contraseña es demasiado larga.');

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Usuario obligatorio.').max(60),
  password: z.string().min(1, 'Contraseña obligatoria.').max(200),
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'El usuario debe tener al menos 3 caracteres.')
    .max(60)
    .regex(/^[a-z0-9._-]+$/, 'Solo se permiten letras, números, punto, guion y guion bajo.'),
  displayName: z.string().trim().min(1, 'El nombre es obligatorio.').max(120),
  password: passwordSchema,
  role: userRoleSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Contraseña actual obligatoria.'),
  newPassword: passwordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export interface UserDto {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
}
