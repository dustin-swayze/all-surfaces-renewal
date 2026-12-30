import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameRows } from '../src/lib/same-rows.ts';

const review = { id: 'r1', customerName: 'Pat L.', rating: 5, text: 'Looks new.' };

test('rows that draw the same are kept as they are', () => {
  assert.equal(sameRows([review], [{ ...review }]), true);
});

test('a customer name taken off a review counts as a change', () => {
  assert.equal(sameRows([review], [{ ...review, customerName: null }]), false);
});

test('a corrected caption or photo counts as a change', () => {
  const job = { id: 'j1', title: 'Tub', caption: 'Green to white', afterImage: 'a.jpg' };
  assert.equal(sameRows([job], [{ ...job, caption: 'Green tub to white' }]), false);
  assert.equal(sameRows([job], [{ ...job, afterImage: 'b.jpg' }]), false);
});

test('a job added or taken away counts as a change', () => {
  assert.equal(sameRows([review], []), false);
});
