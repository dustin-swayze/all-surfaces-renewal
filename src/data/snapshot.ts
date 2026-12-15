/**
 * Build-time snapshot of the approved reviews and gallery rows.
 *
 * scripts/snapshot-data.mjs writes src/data/generated/snapshot.json (gitignored)
 * at the start of every build, from the same public Supabase tables the hooks
 * read. Pages are prerendered with it, so reviews and the full gallery are in
 * the raw HTML (for crawlers, and for visitors before or without JavaScript),
 * and the browser starts from the same data, so hydration matches. The hooks
 * then refresh from Supabase live.
 *
 * If the file is missing (no network or no env at build time), both lists are
 * empty and the hooks fall back to the static data.
 */
export interface DbReview {
  id: string | number;
  customer_name: string | null;
  rating: number | null;
  text: string | null;
  source: string | null;
  created_at?: string | null;
}

export interface DbGalleryItem {
  id: string | number;
  title: string | null;
  category: string | null;
  description: string | null;
  before_image_url: string | null;
  after_image_url: string | null;
}

interface Snapshot {
  takenAt?: string;
  reviews?: DbReview[];
  gallery?: DbGalleryItem[];
}

const files = import.meta.glob<Snapshot>('./generated/snapshot.json', { eager: true, import: 'default' });
const snap: Snapshot = Object.values(files)[0] ?? {};

export const snapshotReviews: DbReview[] = Array.isArray(snap.reviews) ? snap.reviews : [];
export const snapshotGallery: DbGalleryItem[] = Array.isArray(snap.gallery) ? snap.gallery : [];
