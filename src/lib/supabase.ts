import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Normaliza a URL do Supabase removendo sufixos acidentais como `/rest/v1/` ou barras finais.
 */
function normalizeSupabaseUrl(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseUrl = normalizeSupabaseUrl(rawUrl);
export const supabaseAnonKey = (rawKey ?? '').trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  /^https?:\/\//i.test(supabaseUrl) &&
  !supabaseUrl.includes('your-project-id')
);

export const supabaseConfigError: string | null = isSupabaseConfigured
  ? null
  : 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local (ou nas variáveis de ambiente da Vercel) para conectar às salas online.';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(supabaseConfigError ?? 'Cliente Supabase não configurado.');
  }
  return supabase;
}

const PLAYER_TOKEN_STORAGE_KEY = 'segue_o_bando_token';
let pendingAuthPromise: Promise<string | null> | null = null;

/**
 * Garante uma sessão anônima autenticada no Supabase Auth (`auth.uid()`).
 * - Se Anonymous Sign-Ins estiver ativo no projeto Supabase, retorna o UUID do JWT
 *   e sincroniza com `localStorage` para manter reconexão F5 idêntica.
 * - Se Anonymous Sign-Ins ainda não estiver habilitado no painel do Supabase,
 *   retorna `null` silenciosamente para manter compatibilidade sem derrubar o jogo.
 */
export async function ensureAnonymousAuth(): Promise<string | null> {
  if (!supabase || !supabase.auth) return null;

  if (pendingAuthPromise) {
    return pendingAuthPromise;
  }

  pendingAuthPromise = (async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const existingUid = sessionData?.session?.user?.id ?? null;
      if (existingUid) {
        try {
          localStorage.setItem(PLAYER_TOKEN_STORAGE_KEY, existingUid);
        } catch {
          // ignore storage errors
        }
        return existingUid;
      }

      if (typeof supabase.auth.signInAnonymously !== 'function') {
        return null;
      }

      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data?.user?.id) {
        return null;
      }

      const uid = data.user.id;
      try {
        localStorage.setItem(PLAYER_TOKEN_STORAGE_KEY, uid);
      } catch {
        // ignore storage errors
      }
      return uid;
    } catch {
      return null;
    } finally {
      pendingAuthPromise = null;
    }
  })();

  return pendingAuthPromise;
}
