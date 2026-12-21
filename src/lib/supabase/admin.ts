import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv, isSupabaseAdminConfigured } from '@/lib/env';

let cachedAdmin: SupabaseClient | null = null;

export function getAdminSupabase(): SupabaseClient | null {
  if (!isSupabaseAdminConfigured()) return null;
  if (cachedAdmin) return cachedAdmin;

  const env = getServerEnv();
  cachedAdmin = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL!,
    env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );

  return cachedAdmin;
}
