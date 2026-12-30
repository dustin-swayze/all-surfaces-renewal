/**
 * Whether a build shows owner-fact notes: the dashed "[…, to confirm with the
 * owner.]" boxes that mark where a fact from src/data/owner-facts.ts will go.
 * One rule, shared by vite.config.ts and scripts/check-owner-notes.mjs:
 *
 *   VITE_OWNER_NOTES=on    shown
 *   VITE_OWNER_NOTES=off   left out
 *   otherwise              shown on the dev server and in Vercel preview
 *                          builds, left out of every other build
 *
 * Left out is the default on purpose: a production build, wherever it is made
 * (Vercel, Cloudflare Pages, a server), never carries a note unless asked to.
 *
 * @param {Record<string, string | undefined>} env
 * @param {{ dev?: boolean }} [opts] dev: the Vite dev server is running
 * @returns {boolean}
 */
export function ownerNotesOn(env, { dev = false } = {}) {
  if (env.VITE_OWNER_NOTES === 'on') return true;
  if (env.VITE_OWNER_NOTES === 'off') return false;
  return dev || env.VERCEL_ENV === 'preview';
}
