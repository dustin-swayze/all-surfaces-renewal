import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imgAttrs } from '../src/lib/images.ts';

const BASE = 'https://example.supabase.co/storage/v1/object/public/media/asr-gallery/v2';
const SIZES = '(min-width: 1024px) 280px, 50vw';

test('a v2 upload gets its copies, width and height from the file name', () => {
  const url = `${BASE}/bathtub/7f3e2a10-9c1d-4b7a-a111-2b3c4d5e6f70-after-1600x1200.jpg`;
  const stem = url.slice(0, -4);
  assert.deepEqual(imgAttrs(url, SIZES), {
    src: `${stem}-800.webp`,
    srcSet: `${stem}-480.webp 480w, ${stem}-800.webp 800w, ${stem}-1200.webp 1200w, ${url} 1600w`,
    sizes: SIZES,
    width: 1600,
    height: 1200,
  });
});

test('copies exist only below the real width', () => {
  const url = `${BASE}/sink/42-before-1200x1600.jpg`;
  const a = imgAttrs(url, SIZES);
  assert.equal(a.width, 1200);
  assert.equal(a.height, 1600);
  assert.ok(!a.srcSet?.includes('-1200.webp'), 'no 1200 copy when the photo is 1200 wide');
  assert.ok(a.srcSet?.endsWith(`${url} 1200w`));
});

test('a small v2 photo with no 800 copy uses the JPEG as src', () => {
  const url = `${BASE}/other/9-after-640x480.jpg`;
  const a = imgAttrs(url, SIZES);
  assert.equal(a.src, url);
  assert.equal(a.srcSet, `${url.slice(0, -4)}-480.webp 480w, ${url} 640w`);
});

test('older uploads and other URLs are used as they are', () => {
  const old = 'https://example.supabase.co/storage/v1/object/public/media/1779987891567-after-marblerefresh.jpg';
  assert.deepEqual(imgAttrs(old, SIZES), { src: old });
  const signed = `${BASE}/bathtub/1-after-1600x1200.jpg?token=abc`;
  assert.deepEqual(imgAttrs(signed, SIZES), { src: signed });
  const notV2 = 'https://example.supabase.co/x/asr-gallery/v3/bathtub/1-after-1600x1200.jpg';
  assert.deepEqual(imgAttrs(notV2, SIZES), { src: notV2 });
});

test('the original job photos keep their WebP copies', () => {
  const a = imgAttrs('/images/gallery/sink-01-after.jpg', SIZES);
  assert.equal(a.src, '/images/gallery/opt/sink-01-after-800.webp');
  assert.equal(a.width, 1600);
  assert.equal(a.height, 1200);
});
