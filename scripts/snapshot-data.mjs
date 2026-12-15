// Build step 1: snapshot the approved reviews and gallery rows for prerendering.
//
// Reads the same public tables the browser reads (anon key, approved rows only)
// and writes src/data/generated/snapshot.json, which is gitignored. Only the
// public columns the site already shows are kept.
//
// This step never fails the build: with no env vars or no network it leaves
// any previous snapshot in place (or writes none), and the site falls back to
// its static photos and an empty review list, then loads live data in the
// browser as before.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'src/data/generated/snapshot.json');
const env = loadEnv('production', root, 'VITE_');
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY;

async function get(path) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path.split('?')[0]}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error(`Unexpected response for ${path.split('?')[0]}`);
  return data;
}

async function main() {
  if (!url || !key) {
    console.warn('[snapshot] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not set; skipping (live data still loads in the browser).');
    return;
  }
  const [reviews, gallery] = await Promise.all([
    get(
      'reviews?select=id,customer_name,rating,text,source,created_at' +
        '&site=eq.allsurfacefix.com&approved=eq.true&order=display_order.asc,created_at.desc',
    ),
    get(
      'gallery_items?select=id,title,category,description,before_image_url,after_image_url' +
        '&site=eq.allsurfacefix.com&order=display_order.asc',
    ),
  ]);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ takenAt: new Date().toISOString(), reviews, gallery }, null, 2));
  console.log(`[snapshot] ${reviews.length} approved reviews, ${gallery.length} gallery items`);
}

main().catch((err) => {
  console.warn(`[snapshot] skipped: ${err instanceof Error ? err.message : err}`);
});
