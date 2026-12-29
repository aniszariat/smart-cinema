import { sendAssistantMessage } from '@smart-cinema/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useLocale } from '../../app/language';
import { ApiError, apiRequest } from '../../lib/api';
import { assistantStatusQuery, historyFor, loadChat, saveChat, type ChatEntry } from './chat';

/** The conversation, its daily allowance and sending (docs/05 §B1, §B6). */
export function useAssistantChat() {
  const language = useLocale();
  const queryClient = useQueryClient();
  const status = useQuery(assistantStatusQuery);
  const [entries, setEntries] = useState<ChatEntry[]>(loadChat);
  const [failed, setFailed] = useState(false);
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
  const store = (next: ChatEntry[]) => {
    setEntries(next);
    saveChat(next);
  };

  const ask = (text: string): boolean => {
    const content = text.trim();
    if (!content || send.isPending || remaining === 0) return false;
    const next: ChatEntry[] = [...entries, { role: 'user', content }];
    store(next);
    setFailed(false);
    send.mutate(next, {
      onSuccess: (reply) => {
        store([...next, { role: 'assistant', content: reply.reply, cards: reply.cards }]);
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
