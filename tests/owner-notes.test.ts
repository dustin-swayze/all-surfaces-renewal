// node --test "tests/**/*.test.ts"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerNotesOn } from '../scripts/owner-notes-mode.mjs';
import { findOwnerNotes } from '../scripts/check-owner-notes.mjs';

test('production builds leave owner notes out unless asked', () => {
  assert.equal(ownerNotesOn({}), false); // a build anywhere, no settings
  assert.equal(ownerNotesOn({ VERCEL_ENV: 'production' }), false);
  assert.equal(ownerNotesOn({ CF_PAGES: '1' }), false);
  assert.equal(ownerNotesOn({ VERCEL_ENV: 'production', VITE_OWNER_NOTES: 'on' }), true);
});

test('previews and the dev server show owner notes, unless switched off', () => {
  assert.equal(ownerNotesOn({ VERCEL_ENV: 'preview' }), true);
  assert.equal(ownerNotesOn({}, { dev: true }), true);
  assert.equal(ownerNotesOn({ VERCEL_ENV: 'preview', VITE_OWNER_NOTES: 'off' }), false);
  assert.equal(ownerNotesOn({ VITE_OWNER_NOTES: 'off' }, { dev: true }), false);
});

test('the check finds a note however React wrote it', () => {
  const note = '<p class="placeholder placeholder-sm" data-owner-note="">[<!-- -->Hours until the first shower<!-- -->, to confirm with the owner.]</p>';
  assert.equal(findOwnerNotes(note).length, 3);
  assert.deepEqual(findOwnerNotes('<li class="town-dark">[Towns beyond the Tri-Cities]</li>').length, 1);
  assert.equal(findOwnerNotes('<p>Prices: to confirm with the owner</p>').length, 1);
});

test('the check leaves ordinary pages alone', () => {
  const page =
    '<html><head><style>a[href]{color:red}</style>' +
    '<script type="application/ld+json">[{"@type":"LocalBusiness","areaServed":["Johnson City"]}]</script></head>' +
    '<body><h1>Straight answers before you book</h1><p>Reviews from recent customers appear here.</p>' +
    '<p>Up to 4 photos [optional]</p></body></html>';
  // "[optional]" opens with a bracket only after other text, so it is not note-shaped.
  assert.deepEqual(findOwnerNotes(page), []);
});
