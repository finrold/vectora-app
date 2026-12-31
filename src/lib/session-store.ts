import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import { supabase } from './supabase';

type SessionState = {
  status: 'loading' | 'ready';
  session: Session | null;
  /** Lê a sessão inicial e assina as mudanças. Retorna a função que cancela a assinatura. */
  init: () => () => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  status: 'loading',
  session: null,
  init: () => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      set({ session });
    });

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        set({ session: error ? null : data.session, status: 'ready' });
      })
      .catch(() => {
        set({ session: null, status: 'ready' });
      });

    return () => subscription.unsubscribe();
  },
}));
