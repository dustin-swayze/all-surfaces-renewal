import { useEffect, useState } from 'react';
import { useHydrating } from '../lib/hydration';
import { selectRows, supabaseEnabled } from '../lib/supabase';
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

/** The rows fetched last, so a page opened again (Back from a job page) starts from them. */
let latest: GalleryItem[] | null = null;

/**
 * Gallery items for allsurfacefix.com from Supabase (`gallery_items`, ordered
 * by `display_order`), the table the dswayze.dev dashboard writes to.
 *
 * Starts from the build-time snapshot (or the static photos when there is no
 * snapshot), identical on the server and in the browser, then refreshes from
 * Supabase after hydration. A failed or empty fetch keeps what is shown. A page
 * mounted later starts from the rows fetched last, if any, so its first frame
 * already lists the jobs approved since the build.
 */
export function useGalleryItems(): UseGalleryItemsResult {
  const hydrating = useHydrating();
  const [items, setItems] = useState<GalleryItem[]>(() => (!hydrating && latest ? latest : initialItems));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseEnabled) return;
    const ctrl = new AbortController();
    selectRows<DbGalleryItem>(
      'gallery_items?select=id,title,category,description,before_image_url,after_image_url' +
        '&site=eq.allsurfacefix.com&order=display_order.asc',
      ctrl.signal,
    )
      .then((rows) => {
        const live = mapRows(rows);
        if (live.length === 0) return;
        latest = live;
        setItems((prev) => (sameIds(prev, live) ? prev : live));
      })
      .catch((err: unknown) => {
        if (!ctrl.signal.aborted) setError(err instanceof Error ? err.message : String(err));
      });
    return () => ctrl.abort();
  }, []);

  return { items, error };
}

function sameIds(a: GalleryItem[], b: GalleryItem[]) {
  return (
    a.length === b.length &&
    a.every((x, i) => x.id === b[i].id && x.afterImage === b[i].afterImage && x.title === b[i].title)
  );
}
