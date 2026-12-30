import { useEffect } from 'react';
import { canonicalFor, type RouteMeta } from '../routes';

/** Set (or remove, with null) one head tag, creating it if needed. */
function upsert(tag: 'meta' | 'link', key: 'name' | 'property' | 'rel', keyValue: string, attr: string, value: string | null) {
  let el = document.head.querySelector<HTMLElement>(`${tag}[${key}="${keyValue}"]`);
  if (value === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement(tag);
    el.setAttribute(key, keyValue);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

/**
 * Keeps the head in step with the page on client-side navigation. The first
 * load already has the right tags in the prerendered HTML (scripts/prerender.mjs);
 * this only updates them when React Router changes the page without a reload.
 * null leaves the head alone (a job page, until it knows which job it shows).
 */
export function usePageMeta(meta: RouteMeta | null) {
  useEffect(() => {
    if (!meta) return;
    const indexable = meta.index !== false;
    const canonical = indexable ? canonicalFor(meta) : null;
    document.title = meta.title;
    upsert('meta', 'name', 'description', 'content', meta.description);
    upsert('meta', 'name', 'robots', 'content', indexable ? 'index, follow' : 'noindex');
    upsert('link', 'rel', 'canonical', 'href', canonical);
    upsert('meta', 'property', 'og:title', 'content', meta.title);
    upsert('meta', 'property', 'og:description', 'content', meta.description);
    upsert('meta', 'property', 'og:url', 'content', canonical);
    upsert('meta', 'name', 'twitter:title', 'content', meta.title);
    upsert('meta', 'name', 'twitter:description', 'content', meta.description);
  }, [meta]);
}
