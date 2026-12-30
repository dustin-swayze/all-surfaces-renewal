import { useSyncExternalStore } from 'react';

const noSubscribe = () => () => {};

/**
 * Whether this render attaches React to the prerendered HTML. That render has to
 * draw exactly what the build drew: no reading the address, no rows fetched since.
 * A page mounted later (an in-site link, Back) has no such markup to match, so it
 * can start straight from the address and from rows fetched earlier: Back to the
 * gallery then draws the same jobs as before in its first frame, and the visitor
 * is put back where they were.
 *
 * Asked by each component, not once for the app: React attaches the page itself
 * (inside the layout's Suspense) after the rest of the app is already running.
 * useSyncExternalStore gives the server value while a component hydrates and the
 * browser's value in any other render.
 */
export function useHydrating(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => false,
    () => true,
  );
}
