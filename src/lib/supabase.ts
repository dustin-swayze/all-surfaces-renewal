import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Supabase browser client (public anon key; reads approved rows only).
 *
 * Requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env and on Vercel.
 * It is null when either is missing, and always null while pages are
 * prerendered at build time (no window), so the hooks keep their snapshot or
 * static data.
 */
export const supabase =
  typeof window !== 'undefined' && supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } })
    : null;
