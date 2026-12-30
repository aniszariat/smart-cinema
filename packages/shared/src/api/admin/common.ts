/**
 * Shapes shared by the back-office endpoints (docs/02 §6, "Back office").
 *
 * Who may call them (docs/02 §5.3):
 * - super admins: every cinema;
 * - cinema managers: their own cinema only. Anything of another cinema answers 404 NOT_FOUND, so
 *   nothing leaks; a `cinemaId` filter naming another cinema answers 404 too;
 * - everyone else (customers, door staff): 403 FORBIDDEN. Door staff use the check-in endpoints.
 *
 * An action only super admins may take (cinemas, films, the audit log) answers 403 FORBIDDEN to a
 * manager. Every change is written to the audit log.
 */
import { z } from 'zod';

import { idSchema } from '../../primitives';

/** Roles a super admin can invite; managers invite door staff only. */
export const staffRoleSchema = z.enum(['cinema_manager', 'door_staff']);
export type StaffRole = z.infer<typeof staffRoleSchema>;

/** Something named, such as a cinema, a screen or a staff member. */
export const namedRefSchema = z.object({ id: idSchema, name: z.string().min(1) });
export type NamedRef = z.infer<typeof namedRefSchema>;

/** A film in back-office lists: the title in the request language, else English, else original. */
export const filmRefSchema = z.object({ id: idSchema, title: z.string().min(1) });
export type FilmRef = z.infer<typeof filmRefSchema>;

export const DEFAULT_PAGE_SIZE = 20;

/** `?page=2&pageSize=20`; pages count from 1. */
export const pageQuery = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE),
};

/** One page of a long list, with the total for "1–20 of 342". */
export function pagedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().int().nonnegative(),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
  });
}

/** `?missing=true`: a checkbox filter; any other value means off. */
export const flagQuerySchema = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => value === 'true');
