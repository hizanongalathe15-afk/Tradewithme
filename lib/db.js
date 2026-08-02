const { createClient } = require('@supabase/supabase-js');

/**
 * Central Supabase client singleton.
 *
 * - Service-role client: used on the server only (Vercel API). It bypasses
 *   RLS, so ALL queries MUST be scoped by user_id / connection_id explicitly.
 * - Browser client lives in src/lib/supabaseClient.ts and uses the anon key.
 */
let serviceClient = null;

function getServiceClient() {
  if (serviceClient) return serviceClient;
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
  serviceClient = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return serviceClient;
}

function isSupabaseConfigured() {
  return Boolean(process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

module.exports = { getServiceClient, isSupabaseConfigured };

