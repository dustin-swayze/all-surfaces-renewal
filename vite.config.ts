import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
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
    // Photos on the quote form (see docs/quote-photos.md). On in Vercel preview
    // builds and wherever VITE_QUOTE_PHOTOS=on; off in production until the
    // owner has a way to receive them.
    __QUOTE_PHOTOS__: JSON.stringify(
      process.env.VITE_QUOTE_PHOTOS === 'on' ||
        (process.env.VITE_QUOTE_PHOTOS !== 'off' && process.env.VERCEL_ENV === 'preview'),
    ),
  },
});
