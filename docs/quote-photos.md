# Photos on the quote form

Customers can add up to 4 photos to a quote request. The browser shrinks each one to a JPEG
of at most 1600 px and about 650 KB before sending (`src/lib/shrinkPhoto.ts`), so a request
with four photos stays under 4.2 MB, below Vercel's 4.5 MB limit for a function request.
Redrawing the photo also strips its EXIF data, including any GPS position.

## Two switches

| Where | Name | Values | Effect |
|---|---|---|---|
| Build (Vercel env) | `VITE_QUOTE_PHOTOS` | `on`, `off`, unset | Shows the photo field. Unset means on in Vercel preview builds and off in production. |
| Function (Vercel env) | `QUOTE_PHOTOS_DELIVERY` | `formspree`, `ingest`, unset | Where photos go (below). |

Turn on delivery first, then the field. With the field on and delivery unset, the request
still arrives, the owner's email says photos were attached but not delivered, and the
customer is told the photos didn't come through.

## Delivery

- **`formspree`**: the photos are attached to the owner's Formspree email. Formspree only
  accepts files on its paid plans, so the existing form needs a plan with file uploads. The
  handler then sends `multipart/form-data` instead of JSON.
- **`ingest`**: the photos are added to the lead sent to the dswayze.dev lead ingest as
  `photos: [{ filename, contentType: "image/jpeg", data: <base64> }]`. That endpoint has to
  accept bodies of about 4 MB and store the photos before this is switched on.

Checks on the server (`api/_lib/photos.ts`): at most 4 photos, JPEG only, 1 MB each, 3 MB in
total. Anything else is dropped and counted in the email; it never blocks the request.

## Local test

```sh
VITE_QUOTE_PHOTOS=on npm run build
QUOTE_PHOTOS_DELIVERY=formspree node scripts/serve-dist.mjs --api=stub
```

The stub API sends nothing anywhere: it prints what it would have sent, including the photo
count and size.
