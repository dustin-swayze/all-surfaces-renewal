/**
 * Fails a production build if an owner-fact note reached the prerendered HTML.
 *
 * Notes are the dashed "[…, to confirm with the owner.]" boxes that mark where
 * a fact from src/data/owner-facts.ts will go. They belong to drafts only (the
 * dev server and preview builds; see scripts/owner-notes-mode.mjs). Run by
 * `npm run build` after the prerender; in a draft build it just says so.
 *
 *   node scripts/check-owner-notes.mjs [--dir=dist]
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ownerNotesOn } from './owner-notes-mode.mjs';

/**
 * What in this HTML looks like an owner note: a data-owner-note element, the
 * words "to confirm with the owner", or visible text that opens with "[" the
 * way every note does. Scripts, styles and comments are not visible text.
 * @param {string} html
 * @returns {string[]} one short description per kind found
 */
export function findOwnerNotes(html) {
  const found = [];
  if (/data-owner-note/i.test(html)) found.push('an element marked data-owner-note');
  const visible = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, '');
  const words = /to confirm with the owner/i.exec(html);
  if (words) found.push(`the words "${words[0]}"`);
  const bracket = />\s*(\[[^<\]]{3,}\]?)/.exec(visible);
  if (bracket) found.push(`text opening with a bracket: "${bracket[1].slice(0, 70)}"`);
  return found;
}

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return htmlFiles(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

function main() {
  const dirArg = process.argv.find((a) => a.startsWith('--dir='));
  const dir = dirArg ? dirArg.slice('--dir='.length) : 'dist';
  if (ownerNotesOn(process.env)) {
    console.log('owner notes: shown in this draft build (preview or VITE_OWNER_NOTES=on); not checked');
    return;
  }
  const files = htmlFiles(dir);
  let bad = 0;
  for (const f of files) {
    const found = findOwnerNotes(readFileSync(f, 'utf8'));
    if (found.length > 0) {
      bad += 1;
      console.error(`owner notes: ${relative(dir, f)} has ${found.join('; ')}`);
    }
  }
  if (bad > 0) {
    console.error(
      `owner notes: ${bad} of ${files.length} pages carry notes meant for previews only. ` +
        'Fill in the fact in src/data/owner-facts.ts, or render the note with <OwnerNote>, which production leaves out.',
    );
    process.exit(1);
  }
  console.log(`owner notes: none in ${files.length} pages`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
