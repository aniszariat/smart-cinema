/**
 * AI assistant (docs/05 Part B). The conversation lives in the browser tab; each request sends the
 * recent messages. Replies come with cards built by the server from read-only tool results, never
 * written by the model. The assistant never holds seats: the visitor clicks a card to do that.
 *
 * Errors: ASSISTANT_LIMIT_REACHED (429) when the day's messages are used up; when the AI settings
 * are empty, the status says `enabled: false` and chat answers NOT_FOUND.
 */
import { z } from 'zod';

import { AI_HISTORY_MAX_MESSAGES, AI_MESSAGE_MAX_LENGTH } from '../constants';
import { defineEndpoint } from '../endpoint';
import { filmFormatSchema, localeSchema } from '../enums';
import {
  idSchema,
  isoDateTimeSchema,
  languageCodeSchema,
  mediaUrlSchema,
  priceTndSchema,
  slugSchema,
  totalTndSchema,
} from '../primitives';
import { cinemaRefSchema, filmSummarySchema, versionSchema } from './catalogue';
import { recommendationReasonSchema } from './recommendations';

export const assistantStatusSchema = z.object({
  /** False while AI_MODEL, AI_BASE_URL or AI_API_KEY is empty: the chat button is hidden (AI-07). */
  enabled: z.boolean(),
  dailyLimit: z.number().int().nonnegative(),
  /** Messages the visitor can still send today. */
  remaining: z.number().int().nonnegative(),
});
export type AssistantStatus = z.infer<typeof assistantStatusSchema>;

export const getAssistantStatus = defineEndpoint({
  method: 'GET',
  path: '/assistant/status',
  response: assistantStatusSchema,
});

export const assistantMessageSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('user'),
    content: z.string().trim().min(1).max(AI_MESSAGE_MAX_LENGTH),
  }),
  /** Earlier replies, as text only. */
  z.object({ role: z.literal('assistant'), content: z.string().max(4000) }),
]);
export type AssistantMessage = z.infer<typeof assistantMessageSchema>;

export const assistantChatBodySchema = z.object({
  /** The most recent messages, oldest first, ending with the visitor's new message. */
  messages: z
    .array(assistantMessageSchema)
    .min(1)
    .max(AI_HISTORY_MAX_MESSAGES)
    .refine((messages) => messages.at(-1)?.role === 'user', {
      error: 'The last message must be the visitor’s',
    }),
  /** The site language, used when the message itself doesn't show one. */
  locale: localeSchema,
});

/** A showtime as the cards show it. */
export const assistantShowtimeSchema = z.object({
  id: idSchema,
  startsAt: isoDateTimeSchema,
  format: filmFormatSchema,
  audioLanguage: languageCodeSchema,
  subtitleLanguage: languageCodeSchema.nullable(),
  version: versionSchema,
  fromPriceTnd: priceTndSchema,
  film: z.object({ slug: slugSchema, title: z.string(), posterUrl: mediaUrlSchema.nullable() }),
  cinema: cinemaRefSchema,
});
export type AssistantShowtime = z.infer<typeof assistantShowtimeSchema>;

export const assistantCardSchema = z.discriminatedUnion('type', [
  /** "Choose seats" opens the showtime's seat map. */
  z.object({ type: z.literal('showtime'), showtime: assistantShowtimeSchema }),
  /** "Select these seats" opens the seat map and holds them on the visitor's click (AI-04). */
  z.object({
    type: z.literal('seats'),
    showtime: assistantShowtimeSchema,
    seats: z.array(z.object({ id: idSchema, label: z.string() })).min(1),
    peopleCount: z.number().int().positive(),
    totalTnd: totalTndSchema,
  }),
  /** "See showtimes" opens the film page. A recommendation carries its reason (docs/05 §A4). */
  z.object({
    type: z.literal('film'),
    film: filmSummarySchema,
    reason: recommendationReasonSchema.optional(),
  }),
  /** Signed in only (`get_my_bookings`): "Show ticket" opens the ticket page. */
  z.object({
    type: z.literal('booking'),
    booking: z.object({
      id: idSchema,
      reference: z.string().min(1),
      startsAt: isoDateTimeSchema,
      film: z.object({ slug: slugSchema, title: z.string(), posterUrl: mediaUrlSchema.nullable() }),
      cinema: cinemaRefSchema,
      screen: z.string().min(1),
      seats: z.array(z.string().min(1)).min(1),
    }),
  }),
]);
export type AssistantCard = z.infer<typeof assistantCardSchema>;

export const assistantReplySchema = z.object({
  reply: z.string(),
  /** At most 5, deduplicated. */
  cards: z.array(assistantCardSchema).max(5),
  remaining: z.number().int().nonnegative(),
});
export type AssistantReply = z.infer<typeof assistantReplySchema>;

export const sendAssistantMessage = defineEndpoint({
  method: 'POST',
  path: '/assistant/chat',
  body: assistantChatBodySchema,
  response: assistantReplySchema,
});
