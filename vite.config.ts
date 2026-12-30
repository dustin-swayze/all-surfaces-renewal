import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { ownerNotesOn } from './scripts/owner-notes-mode.mjs';

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  build: {
    // dist/.vite/manifest.json: scripts/prerender.mjs reads it to add
    // <link rel=modulepreload> for each page's own chunks, then deletes it.
    manifest: true,
  },
  define: {
    // Footer copyright year, fixed at build time so the prerendered HTML and
    // the browser render always agree (no hydration mismatch at New Year).
    __BUILD_YEAR__: JSON.stringify(String(new Date().getFullYear())),
    // Photos on the quote form (see docs/quote-photos.md). Off unless
    // VITE_QUOTE_PHOTOS=on: the site can't receive photos until the dswayze.dev
    // side that stores them is merged. With it off, the form is unchanged.
    __QUOTE_PHOTOS__: JSON.stringify(process.env.VITE_QUOTE_PHOTOS === 'on'),
    // Notes marking owner facts still to confirm (src/data/owner-facts.ts):
    // shown on the dev server and Vercel previews, left out of production.
    // The rule is in scripts/owner-notes-mode.mjs.
    __OWNER_NOTES__: JSON.stringify(ownerNotesOn(process.env, { dev: command === 'serve' })),
  },
}));
