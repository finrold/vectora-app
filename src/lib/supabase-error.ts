// Registra erros do Supabase em desenvolvimento e relança o mesmo objeto. Sem imports de React Native.

export type SupabaseErrorLike = {
  code?: string;
  message: string;
  details?: string | null;
  hint?: string | null;
};

/**
 * Com __DEV__ verdadeiro, registra contexto, code, message, details e hint com console.error.
 * Depois lança o mesmo erro recebido. details pode conter valores da linha, então só é registrado em dev.
 */
export function throwSupabaseError(context: string, error: SupabaseErrorLike): never {
  // O Metro define __DEV__ em globalThis. Lido assim, o módulo não depende de tipos do React Native.
  const isDev = (globalThis as { __DEV__?: boolean }).__DEV__ === true;
  if (isDev) {
    console.error(`[supabase] ${context}`, {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
  }
  throw error;
}
