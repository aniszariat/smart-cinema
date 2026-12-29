import { idSchema } from '@smart-cinema/shared';
import { z } from 'zod';

/**
 * Seats picked outside the seat map (the assistant's "Select these seats"), passed in the router
 * state so the seat map holds them on arrival. Browser history state is untrusted: it is checked.
 */
const handoffSchema = z.object({ selectSeats: z.array(idSchema).min(1).max(10) });

export function seatsHandoff(seatIds: string[]): z.infer<typeof handoffSchema> {
  return { selectSeats: seatIds };
}

export function readSeatsHandoff(state: unknown): string[] | undefined {
  return handoffSchema.safeParse(state).data?.selectSeats;
}
