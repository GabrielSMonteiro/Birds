import { createClient, SupabaseClient } from '@supabase/supabase-js';

const envUrl = import.meta.env.VITE_SUPABASE_URL;
const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Suporte para configuração em tempo de execução via localStorage
const localUrl = typeof window !== 'undefined' ? localStorage.getItem('flock_supabase_url') : null;
const localKey = typeof window !== 'undefined' ? localStorage.getItem('flock_supabase_key') : null;

export const supabaseUrl = localUrl || envUrl || '';
export const supabaseAnonKey = localKey || envKey || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  supabaseUrl.startsWith('http') &&
  !supabaseUrl.includes('your-project-id')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export function updateSupabaseConfig(url: string, key: string) {
  if (url && key) {
    localStorage.setItem('flock_supabase_url', url.trim());
    localStorage.setItem('flock_supabase_key', key.trim());
    window.location.reload();
  }
}

export function clearSupabaseConfig() {
  localStorage.removeItem('flock_supabase_url');
  localStorage.removeItem('flock_supabase_key');
  window.location.reload();
}
