// node --test "tests/**/*.test.ts"   (Node 22.18+ runs TypeScript directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, parsePhotos, photoNote } from '../api/_lib/photos.ts';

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
  assert.equal(photos.length, 3);
  assert.equal(dropped, 1);
});

test('the note for the owner says what happened', () => {
  assert.equal(photoNote(0, 0, false), null);
  assert.equal(photoNote(3, 0, true), 'Photos: 3 attached');
  assert.match(photoNote(2, 0, false) ?? '', /not switched on/);
  assert.equal(photoNote(2, 1, true), 'Photos: 2 attached; 1 could not be read');
});
