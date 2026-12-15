import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { galleryItems as staticItems } from '../data/galleryItems';
import { snapshotGallery, type DbGalleryItem } from '../data/snapshot';
import type { GalleryCategory, GalleryItem } from '../types';

const CATEGORIES: GalleryCategory[] = ['bathtub', 'countertop', 'sink', 'bathroom', 'repair', 'other'];

/** Map a gallery_items row to the shape the UI uses. Rows without an after photo are skipped. */
export function mapGalleryRow(row: DbGalleryItem): GalleryItem | null {
  if (!row.after_image_url) return null;
  const category = CATEGORIES.includes(row.category as GalleryCategory)
    ? (row.category as GalleryCategory)
    : 'other';
  return {
    id: String(row.id),
    title: (row.title ?? '').trim() || 'Refinishing project',
    category,
    description: row.description?.trim() || undefined,
    beforeImage: row.before_image_url ?? undefined,
    afterImage: row.after_image_url,
  };
}

function mapRows(rows: DbGalleryItem[]): GalleryItem[] {
  return rows.map(mapGalleryRow).filter((x): x is GalleryItem => x !== null);
}

const initialItems = (() => {
  const fromSnapshot = mapRows(snapshotGallery);
  return fromSnapshot.length > 0 ? fromSnapshot : staticItems;
})();

interface UseGalleryItemsResult {
  items: GalleryItem[];
  error: string | null;
}

/**
 * Gallery items for allsurfacefix.com from Supabase (`gallery_items`, ordered
 * by `display_order`), the table the dswayze.dev dashboard writes to.
 *
 * Starts from the build-time snapshot (or the static photos when there is no
 * snapshot), identical on the server and in the browser, then refreshes from
 * Supabase after hydration. A failed or empty fetch keeps what is shown.
 */
export function useGalleryItems(): UseGalleryItemsResult {
  const [items, setItems] = useState<GalleryItem[]>(initialItems);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    supabase
      .from('gallery_items')
      .select('id, title, category, description, before_image_url, after_image_url, display_order')
      .eq('site', 'allsurfacefix.com')
      .order('display_order', { ascending: true })
      .then(({ data, error: fetchError }) => {
        if (cancelled) return;
        if (fetchError) {
          setError(fetchError.message);
          return;
        }
        const live = mapRows((data ?? []) as DbGalleryItem[]);
        if (live.length === 0) return;
        setItems((prev) => (sameIds(prev, live) ? prev : live));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { items, error };
}

function sameIds(a: GalleryItem[], b: GalleryItem[]) {
  return (
    a.length === b.length &&
    a.every((x, i) => x.id === b[i].id && x.afterImage === b[i].afterImage && x.title === b[i].title)
  );
}
