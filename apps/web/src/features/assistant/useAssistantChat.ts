import { sendAssistantMessage } from '@smart-cinema/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useLocale } from '../../app/language';
import { ApiError, apiRequest } from '../../lib/api';
import { useAuth } from '../auth/authContext';
import {
  assistantStatusQuery,
  historyFor,
  loadChat,
  loadChatOwner,
  saveChat,
  saveChatOwner,
  type ChatEntry,
} from './chat';

/**
 * The conversation, its daily allowance and sending (docs/05 §B1, §B6). The conversation restarts
 * on sign-in and sign-out, so one person's bookings never show to the next; a reload keeps it.
 */
export function useAssistantChat() {
  const language = useLocale();
  const { status: authStatus, user } = useAuth();
  const owner = authStatus === 'loading' ? null : (user?.id ?? 'guest');
  const queryClient = useQueryClient();
  const status = useQuery(assistantStatusQuery);
  const [chat, setChat] = useState(() => ({ owner: loadChatOwner(), entries: loadChat() }));
  const [failed, setFailed] = useState(false);
  // Someone else now: a fresh conversation (adjusted while rendering, before anything shows).
  if (owner !== null && owner !== chat.owner) {
    setChat({ owner, entries: [] });
    setFailed(false);
  }
  const { entries } = chat;
  const send = useMutation({
    mutationFn: (messages: ChatEntry[]) =>
      apiRequest(sendAssistantMessage, {
        body: { messages: historyFor(messages), locale: language },
        language,
      }),
  });

  const remaining = status.data?.remaining ?? null;
  const setRemaining = (value: number) => {
    queryClient.setQueryData(assistantStatusQuery.queryKey, (current) =>
      current ? { ...current, remaining: value } : current,
    );
  };
  /** Keeps the conversation if it still belongs to the person who sent the message. */
  const store = (asker: string | null, next: ChatEntry[]) => {
    setChat((current) => (current.owner === asker ? { owner: asker, entries: next } : current));
  };

  // The tab's storage follows the conversation, so a reload shows it again.
  useEffect(() => {
    if (chat.owner === null) return;
    saveChatOwner(chat.owner);
    saveChat(chat.entries);
  }, [chat]);

  const ask = (text: string): boolean => {
    const content = text.trim();
    if (!content || send.isPending || remaining === 0) return false;
    const asker = chat.owner;
    const next: ChatEntry[] = [...entries, { role: 'user', content }];
    store(asker, next);
    setFailed(false);
    send.mutate(next, {
      onSuccess: (reply) => {
        store(asker, [...next, { role: 'assistant', content: reply.reply, cards: reply.cards }]);
        setRemaining(reply.remaining);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'ASSISTANT_LIMIT_REACHED') setRemaining(0);
        else setFailed(true);
      },
    });
    return true;
  };

  return {
    enabled: status.data?.enabled === true,
    dailyLimit: status.data?.dailyLimit ?? 0,
    remaining,
    entries,
    busy: send.isPending,
    failed,
    ask,
  };
}
