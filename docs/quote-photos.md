# Photos on the quote form

Customers can add up to 4 photos to a quote request. The photo field is **off by default**,
and with it off nothing about the form changes.

## How it works

1. The browser shrinks each photo to a JPEG (long edge 1600 px, about 650 KB, up to 4), so
   the whole request stays under 4 MB. Redrawing the photo also strips its EXIF data,
   including any GPS position.
2. The server checks them (`api/_lib/photos.ts`): JPEG only, at most 4, 1 MB each, 2.9 MB in
   total. Anything else is left out and counted; it never blocks the request.
3. The server posts the photos **first** to the portfolio photos endpoint, and waits at most
   10 seconds (cleaning up to four photos and storing five files, plus a possible cold start).
   The function may run for 30 seconds in all (`maxDuration` in `vercel.json`), so the lead and
   email still have time after a slow photos call.
4. Then it sends the lead and the owner's email, each with one photo line:
   - `Photos (3): https://www.dswayze.dev/lead-photos/<token>` (a private page with the
     photos), plus `(1 more couldn't be saved)` if some were left out, or
   - `The customer attached 3 photos but they couldn't be saved. Ask them to text them.`

A photo problem never loses a lead, and never delays it by more than those 10 seconds. The
photos are not inside the lead itself: the lead endpoint refuses bodies over 64 KB. The
server's reply tells the form `none`, `sent`, `partial` or `not-sent`, so the customer is
told honestly.

## The photos endpoint

```
POST https://www.dswayze.dev/api/leads/photos?source=allsurfacefix.com
Authorization: Bearer <INGEST_API_KEY>      (header only, never in the URL)
Content-Type: application/json

{ "customer": "<name>",
  "photos": [ { "name": "photo-1.jpg", "type": "image/jpeg", "data": "<base64>" } ] }
```

It accepts up to 5 photos (this site sends at most 4) and a body under 4,000,000 bytes.

- `200`: `{ "success": true, "saved": 3, "url": "https://www.dswayze.dev/lead-photos/<token>" }`
- Anything else: `{ "error": "...", "code": "..." }`

The server only trusts a link that is `https`, on `www.dswayze.dev`, under `/lead-photos/`.

## Fallback: Formspree attachments

Set `QUOTE_PHOTOS_DELIVERY=formspree` to skip the photos endpoint and attach the photos to
the owner's Formspree email instead. Formspree only accepts files on its paid plans, so the
form needs a plan with file uploads. It is off by default (leave the variable unset).

## To switch it on

1. Merge the portfolio branch that adds `/api/leads/photos`.
2. Then set `VITE_QUOTE_PHOTOS=on` for this site's build and redeploy.

`INGEST_API_KEY` is the same key the lead ingest already uses.

## Local testing

```sh
VITE_QUOTE_PHOTOS=on npm run build
node scripts/serve-dist.mjs --api=stub
```

The stub sends nothing anywhere: it prints what it would have sent. To see the other
outcomes, start it with `STUB_PHOTOS=fail` (the endpoint errors) or `STUB_PHOTOS=slow` (it
is too slow and the 10-second timeout applies).
