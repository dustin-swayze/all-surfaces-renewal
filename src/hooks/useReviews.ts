import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { snapshotReviews, type DbReview } from '../data/snapshot';
import type { Review } from '../types';

/** Map a reviews row to the shape the UI uses. Rows with no text are skipped. */
export function mapReviewRow(row: DbReview): Review | null {
  const text = (row.text ?? '').trim();
  if (!text) return null;
  return {
    id: String(row.id),
    customerName: (row.customer_name ?? '').trim() || 'Customer',
    rating: typeof row.rating === 'number' ? row.rating : 0,
    text,
    source: row.source ?? undefined,
    createdAt: row.created_at ?? undefined,
  };
}

function mapRows(rows: DbReview[]): Review[] {
  return rows.map(mapReviewRow).filter((x): x is Review => x !== null);
}

const initialReviews = mapRows(snapshotReviews);

interface UseReviewsResult {
  reviews: Review[];
  /** True until the live fetch has answered (or immediately, when Supabase isn't configured). */
  pending: boolean;
  error: string | null;
}

/**
 * Approved reviews for allsurfacefix.com from Supabase, ordered by
 * `display_order`, newest first within the same order.
 *
 * Reviews submitted through /leave-review land with `approved = false` and
 * only appear once approved on the dswayze.dev dashboard. Nothing here is
 * ever invented: with no snapshot and no live data the list is empty.
 */
export function useReviews(): UseReviewsResult {
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  // Starts false on the server and in the browser (hydration must match);
  // the effect flips it while the live fetch is in flight.
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    setPending(true);

    supabase
      .from('reviews')
      .select('id, customer_name, rating, text, source, featured, display_order, created_at')
      .eq('site', 'allsurfacefix.com')
      .eq('approved', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (cancelled) return;
        setPending(false);
        if (fetchError) {
          setError(fetchError.message);
          return;
        }
        const live = mapRows((data ?? []) as DbReview[]);
        if (live.length === 0) return;
        setReviews((prev) =>
          prev.length === live.length && prev.every((r, i) => r.id === live[i].id && r.text === live[i].text)
            ? prev
            : live,
        );
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { reviews, pending, error };
}
