import { Redirect } from 'expo-router';

import { useSessionStore } from '@/lib/session-store';

// Só é montada depois que o layout raiz define status como 'ready'.
export default function IndexRedirect() {
  const session = useSessionStore((state) => state.session);

  return <Redirect href={session ? '/body' : '/login'} />;
}
