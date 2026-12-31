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
/** Whose conversation is stored: an account id, or `guest`. */
export const CHAT_OWNER_KEY = 'sc-assistant-owner';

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

export function loadChatOwner(): string | null {
  try {
    return sessionStorage.getItem(CHAT_OWNER_KEY);
  } catch {
    return null;
  }
}

export function saveChatOwner(owner: string): void {
  try {
    sessionStorage.setItem(CHAT_OWNER_KEY, owner);
  } catch {
    // Blocked storage: the conversation lives only until the tab closes anyway.
  }
}

/** What the server gets: the most recent messages as text, ending with the new one. */
export function historyFor(entries: ChatEntry[]): AssistantMessage[] {
  return entries
    .map((entry) => ({ role: entry.role, content: entry.content }))
    .slice(-AI_HISTORY_MAX_MESSAGES);
}

export type ChipKey = 'funny' | 'imax' | 'kids' | 'follow' | 'next' | 'recommend';

/**
 * Showtimes on screen invite a seat search. Otherwise three starting ideas; a signed-in customer's
 * begin with their next booking and films picked for them (docs/05 §B3).
 */
export function chipsAfter(entries: ChatEntry[], signedIn = false): ChipKey[] {
  const last = entries.at(-1);
  const has = (type: AssistantCard['type']) =>
    last?.role === 'assistant' && last.cards.some((card) => card.type === type);
  if (has('showtime')) return ['follow'];
  if (!signedIn) return ['funny', 'imax', 'kids'];
  return has('booking') ? ['recommend', 'funny', 'imax'] : ['next', 'recommend', 'funny'];
}

export const assistantStatusQuery = queryOptions({
  queryKey: ['assistant', 'status'],
  queryFn: ({ signal }) => apiRequest(getAssistantStatus, { signal }),
  staleTime: 60_000,
});
