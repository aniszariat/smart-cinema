/**
 * The assistant conversation (docs/05 §B1): kept in this browser tab's session storage, so the
 * server stores no chat history. Stored data is checked when read back, like any outside input.
 */
import {
  AI_HISTORY_MAX_MESSAGES,
  assistantCardSchema,
  getAssistantStatus,
  type AssistantCard,
  type AssistantMessage,
} from '@smart-cinema/shared';
import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { apiRequest } from '../../lib/api';

export const CHAT_KEY = 'sc-assistant';

const entrySchema = z.discriminatedUnion('role', [
  z.object({ role: z.literal('user'), content: z.string() }),
  z.object({
    role: z.literal('assistant'),
    content: z.string(),
    cards: z.array(assistantCardSchema),
  }),
]);
export type ChatEntry = z.infer<typeof entrySchema>;

export function loadChat(): ChatEntry[] {
  try {
    const raw = sessionStorage.getItem(CHAT_KEY);
    return raw ? (z.array(entrySchema).safeParse(JSON.parse(raw)).data ?? []) : [];
  } catch {
    return [];
  }
}

export function saveChat(entries: ChatEntry[]): void {
  try {
    sessionStorage.setItem(CHAT_KEY, JSON.stringify(entries));
  } catch {
    // Storage full or blocked: the conversation still works until the tab closes.
  }
}

/** What the server gets: the most recent messages as text, ending with the new one. */
export function historyFor(entries: ChatEntry[]): AssistantMessage[] {
  return entries
    .map((entry) => ({ role: entry.role, content: entry.content }))
    .slice(-AI_HISTORY_MAX_MESSAGES);
}

export type ChipKey = 'funny' | 'imax' | 'kids' | 'follow';

/** Showtimes on screen invite a seat search; otherwise, the three starting ideas. */
export function chipsAfter(entries: ChatEntry[]): ChipKey[] {
  const last = entries.at(-1);
  const showtimes = last?.role === 'assistant' && last.cards.some((card) => isShowtimeCard(card));
  return showtimes ? ['follow'] : ['funny', 'imax', 'kids'];
}

function isShowtimeCard(card: AssistantCard): boolean {
  return card.type === 'showtime';
}

export const assistantStatusQuery = queryOptions({
  queryKey: ['assistant', 'status'],
  queryFn: ({ signal }) => apiRequest(getAssistantStatus, { signal }),
  staleTime: 60_000,
});
