/**
 * Each finished job's own page: /gallery/<slug>. The slug is the title in plain
 * words plus the first 8 characters of the job's id, e.g.
 * /gallery/green-tub-and-surround-refinished-to-white-69e9028d. Only the id part
 * finds the job, so an old link still works after the title is edited (the page
 * function redirects it to the current slug).
 *
 * api/_lib/job-page.ts has a copy of the slug rules for the page function, which
 * can't import from src/; tests/job-page.test.ts checks the two agree.
 * No imports, so it runs anywhere.
 */

export const JOB_PREFIX = '/gallery/';
export const SITE_URL = 'https://allsurfacefix.com';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?([0-9a-f]{8})$/;

/** Jobs from the dashboard (Supabase rows, UUID ids) have pages; the built-in fallback photos don't. */
export function hasJobPage(id: string): boolean {
  return UUID.test(id);
}

/** The title as lowercase words joined by hyphens, at most 48 characters, cut between words. */
export function slugWords(title: string): string {
  const words = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let out = '';
  for (const w of words) {
    const next = out ? `${out}-${w}` : w;
    if (next.length > 48) break;
    out = next;
  }
  return out;
}

export function jobSlug(job: { id: string; title: string }): string {
  const id8 = job.id.slice(0, 8).toLowerCase();
  const words = slugWords(job.title);
  return words ? `${words}-${id8}` : id8;
}

export function jobPath(job: { id: string; title: string }): string | null {
  return hasJobPage(job.id) ? `${JOB_PREFIX}${jobSlug(job)}` : null;
}

/** The 8 hex digits that identify the job, or null when the slug isn't one of ours. */
export function idPrefixFromSlug(slug: string): string | null {
  if (typeof slug !== 'string' || slug.length > 120) return null;
  return SLUG.exec(slug)?.[1] ?? null;
}

/** True for /gallery/<one segment>: a job page, not the gallery itself. */
export function isJobPath(pathname: string): boolean {
  return /^\/gallery\/[^/]+\/?$/.test(pathname);
}

/** The quote form's service for each kind of job (the gallery's categories). */
export const SERVICE_FOR_CATEGORY: Record<string, string | undefined> = {
  bathtub: 'bathtub-refinishing',
  countertop: 'countertop-resurfacing',
  sink: 'sink-repair',
  bathroom: 'bathroom-surface-restoration',
  repair: 'chip-crack-repair',
};

/** One job's kind, in the singular ("Bathtub"), for the page and its share text. */
export const TYPE_FOR_CATEGORY: Record<string, string> = {
  bathtub: 'Bathtub',
  bathroom: 'Tile and surround',
  countertop: 'Countertop',
  sink: 'Sink',
  repair: 'Repair',
  other: 'Other surface',
};
