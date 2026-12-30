// node --test "tests/**/*.test.ts"   (Node 22.18+ runs TypeScript directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PHOTOS,
  MAX_PHOTOS_TOTAL_BYTES,
  MAX_PHOTO_BYTES,
  PHOTOS_ENDPOINT,
  QUOTE_MAX_BODY_BYTES,
  emailPhotoLine,
  parsePhotos,
  photoLine,
  photoStatus,
  savePhotos,
} from '../api/_lib/photos.ts';

/** A fake JPEG of `size` bytes: the right magic number, then zeros. */
function jpeg(size = 2000): string {
  const b = Buffer.alloc(size);
  b[0] = 0xff;
  b[1] = 0xd8;
  b[2] = 0xff;
  b[3] = 0xe0;
  return b.toString('base64');
}

test('no photos field means no photos and nothing dropped', () => {
  assert.deepEqual(parsePhotos(undefined), { photos: [], dropped: 0 });
  assert.deepEqual(parsePhotos(null), { photos: [], dropped: 0 });
});

test('a field that is not a list is dropped as one', () => {
  assert.deepEqual(parsePhotos('photo'), { photos: [], dropped: 1 });
});

test('a JPEG comes through with a name made on the server', () => {
  const { photos, dropped } = parsePhotos([{ name: '../../etc/passwd', type: 'image/jpeg', data: jpeg() }]);
  assert.equal(dropped, 0);
  assert.equal(photos.length, 1);
  assert.equal(photos[0].filename, 'photo-1.jpg');
  assert.equal(photos[0].contentType, 'image/jpeg');
  assert.equal(photos[0].bytes.length, 2000);
});

test('something that is not a JPEG is dropped', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]).toString('base64');
  assert.deepEqual(parsePhotos([{ data: png }]).dropped, 1);
  assert.deepEqual(parsePhotos([{ data: 'not base64!' }]).dropped, 1);
  assert.deepEqual(parsePhotos([{ data: 42 }]).dropped, 1);
  assert.deepEqual(parsePhotos(['plain string']).dropped, 1);
});

test(`only the first ${MAX_PHOTOS} are kept`, () => {
  const { photos, dropped } = parsePhotos(Array.from({ length: MAX_PHOTOS + 2 }, () => ({ data: jpeg() })));
  assert.equal(photos.length, MAX_PHOTOS);
  assert.equal(dropped, 2);
  assert.deepEqual(
    photos.map((p) => p.filename),
    ['photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg', 'photo-4.jpg'],
  );
});

test('a photo over the size limit is dropped, and so is one that breaks the total', () => {
  assert.equal(parsePhotos([{ data: jpeg(MAX_PHOTO_BYTES + 3) }]).dropped, 1);
  const near = jpeg(MAX_PHOTO_BYTES - 1);
  const { photos, dropped } = parsePhotos([{ data: near }, { data: near }, { data: near }, { data: near }]);
  assert.equal(photos.length, 2);
  assert.equal(dropped, 2);
});

const PAGE = 'https://www.dswayze.dev/lead-photos/abc123';
const KEY = 'test-only-key';
const { photos: three } = parsePhotos([{ data: jpeg() }, { data: jpeg() }, { data: jpeg() }]);

/** A fetch that always answers with this status and body. */
const answers = (status: number, body: unknown): typeof fetch => async () =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

const save = (fetchImpl: typeof fetch, timeoutMs?: number) =>
  savePhotos({ customer: 'Pat Example', photos: three, key: KEY, fetchImpl, timeoutMs });

async function assertNotSaved(fetchImpl: typeof fetch, timeoutMs?: number) {
  const result = await save(fetchImpl, timeoutMs);
  assert.equal(result.saved, 0);
  assert.equal(result.url, null);
  assert.ok(result.error);
  assert.ok(!result.error.includes(KEY));
  return result.error;
}

test('saved photos give the count and the page', async () => {
  assert.deepEqual(await save(answers(200, { success: true, saved: 3, url: PAGE })), { saved: 3, url: PAGE });
});

test('saved is never more than what was sent', async () => {
  assert.equal((await save(answers(200, { success: true, saved: 9, url: PAGE }))).saved, 3);
});

test('the request has the key in the Bearer header only, and the agreed body', async () => {
  let url = '';
  let init: RequestInit = {};
  await save(async (u, i) => {
    url = String(u);
    init = i ?? {};
    return new Response(JSON.stringify({ success: true, saved: 3, url: PAGE }));
  });
  assert.equal(url, PHOTOS_ENDPOINT);
  assert.ok(!url.includes(KEY));
  assert.equal(init.method, 'POST');
  const headers = new Headers(init.headers);
  assert.equal(headers.get('authorization'), `Bearer ${KEY}`);
  assert.equal(headers.get('content-type'), 'application/json');
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(String(init.body)), {
    customer: 'Pat Example',
    photos: three.map((p, i) => ({ name: `photo-${i + 1}.jpg`, type: 'image/jpeg', data: p.base64 })),
  });
});

test('any status but 200 means nothing was saved', async () => {
  for (const status of [201, 401, 413, 500]) {
    await assertNotSaved(answers(status, { success: true, saved: 3, url: PAGE }));
  }
});

test('a reply that is not the agreed JSON means nothing was saved', async () => {
  await assertNotSaved(answers(200, '<html>oops</html>'));
  await assertNotSaved(answers(200, 'null'));
  await assertNotSaved(answers(200, { success: false, saved: 3, url: PAGE }));
});

test('saved missing, zero or not a whole number means nothing was saved', async () => {
  for (const saved of [undefined, 0, -1, 1.5, '3']) {
    await assertNotSaved(answers(200, { success: true, saved, url: PAGE }));
  }
});

test('a page on another origin, over http or on another path is refused', async () => {
  for (const url of [
    undefined,
    'not a url',
    '/lead-photos/abc',
    'https://evil.example/lead-photos/abc',
    'https://dswayze.dev/lead-photos/abc',
    'http://www.dswayze.dev/lead-photos/abc',
    'https://www.dswayze.dev/other/abc',
    'https://www.dswayze.dev/lead-photos/../admin',
  ]) {
    await assertNotSaved(answers(200, { success: true, saved: 3, url }));
  }
});

test('a slow endpoint is given up on', async () => {
  // AbortSignal.timeout does not keep Node running by itself; this timer does.
  const keepAlive = setTimeout(() => {}, 5000);
  try {
    const waits: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    assert.equal(await assertNotSaved(waits, 50), 'timeout');
  } finally {
    clearTimeout(keepAlive);
  }
});

test('a fetch that throws does not throw out of savePhotos, or leak the key', async () => {
  await assertNotSaved(async () => {
    throw new TypeError(`bad header Bearer ${KEY}`);
  });
});

test('the photo line says what happened', () => {
  assert.equal(photoLine(0, { saved: 0, url: null }), null);
  assert.equal(photoLine(3, { saved: 3, url: PAGE }), `Photos (3): ${PAGE}`);
  assert.equal(photoLine(4, { saved: 3, url: PAGE }), `Photos (3): ${PAGE} (1 more couldn't be saved)`);
  assert.equal(
    photoLine(3, { saved: 0, url: null }),
    "The customer attached 3 photos but they couldn't be saved. Ask them to text them.",
  );
  assert.equal(
    photoLine(1, { saved: 0, url: null }),
    "The customer attached 1 photo but it couldn't be saved. Ask them to text it.",
  );
});

test('the Formspree fallback line', () => {
  assert.equal(emailPhotoLine(2, 2), 'Photos (2): attached to this email');
  assert.equal(emailPhotoLine(3, 2), "Photos (2): attached to this email (1 more couldn't be read)");
});

test('the status for the form', () => {
  assert.equal(photoStatus(0, 0), 'none');
  assert.equal(photoStatus(3, 3), 'sent');
  assert.equal(photoStatus(3, 2), 'partial');
  assert.equal(photoStatus(3, 0), 'not-sent');
});

test('the largest accepted photos and the longest name fit under 4,000,000 bytes', async () => {
  const size = Math.floor(MAX_PHOTOS_TOTAL_BYTES / MAX_PHOTOS);
  const { photos, dropped } = parsePhotos(Array.from({ length: MAX_PHOTOS }, () => ({ data: jpeg(size) })));
  assert.equal(dropped, 0);
  assert.equal(photos.reduce((n, p) => n + p.bytes.length, 0), MAX_PHOTOS_TOTAL_BYTES);
  let bytes = 0;
  await savePhotos({
    // A lone surrogate is the worst case: 6 bytes each once JSON has escaped it.
    customer: '\ud800'.repeat(100),
    photos,
    key: KEY,
    fetchImpl: async (_url, init) => {
      bytes = Buffer.byteLength(String(init?.body));
      return new Response('{}');
    },
  });
  assert.ok(bytes > MAX_PHOTOS_TOTAL_BYTES);
  assert.ok(bytes < 4_000_000, `${bytes} bytes`);
  assert.ok(QUOTE_MAX_BODY_BYTES <= 4_000_000);
});
