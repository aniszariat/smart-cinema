import { AI_CUSTOMER_DAILY_LIMIT, AI_MESSAGE_MAX_LENGTH } from '@smart-cinema/shared';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ActionChip } from '../../components/Chip';
import { cx } from '../../components/cx';
import { inputClass } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { IconButton } from '../../components/IconButton';
import { Sheet } from '../../components/Sheet';
import { useAuth } from '../auth/authContext';
import { AssistantCards } from './AssistantCards';
import { chipsAfter, type ChatEntry } from './chat';
import { useAssistantChat } from './useAssistantChat';

/**
 * The AI assistant (docs/05 Part B): a button in the bottom corner of every page, hidden while the
 * assistant isn't configured, and its chat panel. Signed in, it greets the customer by name and can
 * show their bookings and films picked for them (§B3).
 */
export function Assistant() {
  const { t } = useTranslation();
  const chat = useAssistantChat();
  const [open, setOpen] = useState(false);
  if (!chat.enabled) return null;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
        className={cx(
          'fixed end-4 bottom-[calc(var(--bottom-bar,0px)+1rem+env(safe-area-inset-bottom))] z-30 inline-flex size-14 cursor-pointer items-center justify-center gap-2 rounded-full border border-border-strong bg-surface-raised font-medium text-text shadow-raised hover:bg-hover',
          'md:w-auto md:ps-4 md:pe-5 md:in-data-bottom-bar:w-14 md:in-data-bottom-bar:p-0',
          // The seat map's bar has the whole width on phones: the button steps aside there.
          'max-md:in-data-bottom-bar:hidden',
        )}
      >
        <Icon name="spark" className="text-gold" />
        <span className="max-md:sr-only in-data-bottom-bar:sr-only">{t('assistant.open')}</span>
      </button>
      <AssistantPanel
        open={open}
        onOpenChange={setOpen}
        chat={chat}
        onLeave={() => {
          setOpen(false);
        }}
      />
    </>
  );
}

function AssistantPanel({
  open,
  onOpenChange,
  chat,
  onLeave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chat: ReturnType<typeof useAssistantChat>;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const inputId = useId();
  const log = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const out = chat.remaining === 0;

  // New messages scroll into view, and the panel opens on the latest one.
  useEffect(() => {
    const element = log.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [chat.entries.length, chat.busy, chat.failed]);
  const attachLog = (element: HTMLDivElement | null) => {
    log.current = element;
    if (element) element.scrollTop = element.scrollHeight;
  };

  const send = (text: string) => {
    if (chat.ask(text)) setDraft('');
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      variant="panel"
      bare
      title={t('assistant.title')}
      closeLabel={t('assistant.close')}
      icon={
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-hover text-gold">
          <Icon name="spark" />
        </span>
      }
    >
      <div
        ref={attachLog}
        role="log"
        aria-label={t('assistant.title')}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 pt-2 pb-4"
      >
        <Bubble from="assistant">
          {user ? t('assistant.helloMe', { name: user.firstName }) : t('assistant.hello')}
        </Bubble>
        {chat.entries.map((entry, index) => (
          <Entry key={index} entry={entry} onLeave={onLeave} />
        ))}
        {chat.busy && (
          <Bubble from="assistant">
            <span
              role="img"
              aria-label={t('assistant.typing')}
              className="inline-flex h-5.5 items-center gap-1.5"
            >
              {[0, 1, 2].map((dot) => (
                <i
                  key={dot}
                  className="size-1.75 animate-typing rounded-full bg-muted"
                  style={{ animationDelay: `${String(dot * 180)}ms` }}
                />
              ))}
            </span>
          </Bubble>
        )}
        {chat.failed && (
          <Bubble from="assistant" tone="danger">
            {t('assistant.failed')}
          </Bubble>
        )}
        {out && (
          <Bubble from="assistant">
            {user
              ? t('assistant.outMe', { count: chat.dailyLimit })
              : t('assistant.out', { count: chat.dailyLimit, more: AI_CUSTOMER_DAILY_LIMIT })}
          </Bubble>
        )}
      </div>
      {!chat.busy && !out && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {chipsAfter(chat.entries, user !== null).map((chip) => (
            <ActionChip
              key={chip}
              onClick={() => {
                send(t(`assistant.chip.${chip}`));
              }}
            >
              {t(`assistant.chip.${chip}`)}
            </ActionChip>
          ))}
        </div>
      )}
      <form
        className="flex gap-2 border-t border-border px-4 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          send(draft);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {t('assistant.label')}
        </label>
        <input
          id={inputId}
          className={inputClass}
          value={draft}
          maxLength={AI_MESSAGE_MAX_LENGTH}
          autoComplete="off"
          placeholder={t('assistant.placeholder')}
          disabled={out}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
        />
        <IconButton
          type="submit"
          icon="send"
          label={t('assistant.send')}
          variant="primary"
          className="size-12 shrink-0"
          disabled={out || chat.busy || !draft.trim()}
        />
      </form>
      <p className="px-4 pb-3.5 text-xs text-muted">
        {chat.remaining !== null && <>{t('assistant.left', { count: chat.remaining })} · </>}
        {t('assistant.note')}
      </p>
    </Sheet>
  );
}

function Entry({ entry, onLeave }: { entry: ChatEntry; onLeave: () => void }) {
  if (entry.role === 'user') return <Bubble from="user">{entry.content}</Bubble>;
  return (
    <Bubble from="assistant" wide={entry.cards.length > 0}>
      {entry.content}
      {entry.cards.length > 0 && <AssistantCards cards={entry.cards} onOpen={onLeave} />}
    </Bubble>
  );
}

function Bubble({
  from,
  wide = false,
  tone,
  children,
}: {
  from: 'user' | 'assistant';
  wide?: boolean;
  tone?: 'danger';
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cx(
        'max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[0.9375rem] leading-[1.375rem]',
        from === 'user'
          ? 'self-end rounded-se-sm bg-text text-bg'
          : 'self-start rounded-ss-sm border border-border bg-surface',
        wide && 'w-[90%]',
        tone === 'danger' && 'flex items-start gap-2 border-danger',
      )}
    >
      <span className="sr-only">{from === 'user' ? t('assistant.you') : t('assistant.bot')}: </span>
      {tone === 'danger' && <Icon name="alert" size={18} className="mt-0.5 text-danger" />}
      {children}
    </div>
  );
}
