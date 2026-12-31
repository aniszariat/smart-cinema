import { addToWatchlist, removeFromWatchlist, type FilmSummary } from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '../../components/toastContext';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../auth/authContext';
import { useAuthSheet } from '../auth/authSheetContext';
import { refreshAfterWatchlist, useMyFilms } from './queries';

/**
 * Adds a film to the watchlist or takes it off (docs/01 R-02). A guest is asked to sign in first,
 * and the film is added once they have. Staff accounts don't keep a watchlist (docs/02 §5):
 * `available` is false for them, and nothing is added if a staff member signs in.
 */
export function useWatchlist(film: Pick<FilmSummary, 'id'>) {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const sheet = useAuthSheet();
  const toast = useToast();
  const queryClient = useQueryClient();
  const mine = useMyFilms();
  const [busy, setBusy] = useState(false);
  const onList = mine?.watchlist.includes(film.id) ?? false;

  /** Resolves to whether it worked; a failure has already been announced. */
  const change = (add: boolean): Promise<boolean> => {
    setBusy(true);
    const request = add
      ? apiRequest(addToWatchlist, { params: { filmId: film.id } })
      : apiRequest(removeFromWatchlist, { params: { filmId: film.id } });
    return request
      .then(
        () => {
          refreshAfterWatchlist(queryClient);
          toast(add ? t('watchlist.added') : t('watchlist.removed'), { tone: 'success' });
          return true;
        },
        () => {
          toast(t('auth.error.generic'), { tone: 'danger' });
          return false;
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };

  const toggle = () => {
    if (status !== 'signedIn') {
      sheet.open('signIn', {
        note: t('auth.gate.watch'),
        onSignedIn: (me) => {
          if (me.role === 'customer') void change(true);
        },
      });
      return;
    }
    void change(!onList);
  };

  const available = user === null || user.role === 'customer';
  return { available, onList, busy, toggle, remove: () => change(false) };
}
