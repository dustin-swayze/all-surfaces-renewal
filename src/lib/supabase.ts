/**
 * Read-only Supabase access over its REST API (PostgREST), without the
 * supabase-js client.
 *
 * The site only ever reads two public tables (approved reviews and gallery
 * items, both filtered by row-level security), so the full client library
 * (auth, realtime, storage: about 200 KB of JavaScript) isn't needed. The
 * queries match scripts/snapshot-data.mjs, which takes the build-time snapshot.
 *
 * Requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (public values) in
 * .env and on Vercel.
 */
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '');
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False while pages are prerendered (no window) and when the env vars are missing. */
export const supabaseEnabled = typeof window !== 'undefined' && Boolean(supabaseUrl && supabaseKey);

/** GET /rest/v1/<pathAndQuery>; resolves to the rows, rejects on any failure. */
export async function selectRows<T>(pathAndQuery: string, signal?: AbortSignal): Promise<T[]> {
  if (!supabaseUrl || !supabaseKey) throw new Error('Supabase is not configured');
  const res = await fetch(`${supabaseUrl}/rest/v1/${pathAndQuery}`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, Accept: 'application/json' },
    signal,
  });
  if (!res.ok) throw new Error(`Supabase answered ${res.status}`);
  const data: unknown = await res.json();
  return Array.isArray(data) ? (data as T[]) : [];
}
