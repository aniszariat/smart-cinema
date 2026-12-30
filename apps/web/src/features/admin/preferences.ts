/**
 * What the back office remembers in the browser (`localStorage` key `sc-admin`, docs/02 §8.2): the
 * super admin's chosen cinema and whether the menu is collapsed. Nothing here grants access; the
 * API applies roles and cinema scope on every request.
 */
import { z } from 'zod';

const KEY = 'sc-admin';

const schema = z.object({
  cinemaId: z.string().optional(),
  collapsed: z.boolean().optional(),
});

export type AdminPreferences = z.infer<typeof schema>;

export function readAdminPreferences(): AdminPreferences {
  try {
    const parsed = schema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function writeAdminPreferences(change: Partial<AdminPreferences>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAdminPreferences(), ...change }));
  } catch {
    // Private browsing or a full storage: the choice lasts until the page closes.
  }
}
