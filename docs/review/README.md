# Redesign review page

`index.html` is a phone-friendly review of the redesign for the owner. It is published privately to the owner as a Claude artifact, because the Vercel preview needs a Vercel login.

It shows:
- every route, live site against redesign, as full-page screenshots at 390 and 1440 wide, with a viewer that flips between the two at the same spot;
- four motion clips: the before/after slider, the scroll-drawn steps, the stepped quote form and the lightbox morph;
- the like-for-like speed table, the motion spec and the approval checklist from `../redesign-build-2026-12.md`.

The media in `media/` are not committed. To make them again:

1. `npm run build`, then `node scripts/serve-dist.mjs --api=stub` (port 3000).
   The quote form in the clip posts only to this local stub.
2. Set `PLAYWRIGHT` to the URL of any Playwright install, for example `file:///C:/path/to/node_modules/playwright/index.mjs`.
   Playwright is not a dependency of this repo.
3. Run `node docs/review/capture-shots.mjs` and `node docs/review/capture-clips.mjs`. ffmpeg must be on PATH.

The live site is loaded read-only: one load per page and width, never scrolled, typed into or clicked.
