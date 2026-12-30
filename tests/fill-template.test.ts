import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillTemplate } from '../scripts/fill-template.mjs';

const template = '<head><!--app-head--></head><div id="root"><!--app-html--></div>';

test('a review with dollar signs is put into the page as written', () => {
  const html = "<p>Saved us $&amp; more: $' and $$ and $1, all for $300.</p>";
  const page = fillTemplate(template, '<title>Reviews</title>', html);
  assert.equal(page, `<head><title>Reviews</title></head><div id="root">${html}</div>`);
});
