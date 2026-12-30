import { Fragment, type ReactNode } from 'react';

const NAMES = /(Tri-Cities)/;

/**
 * Running text with "Tri-Cities" kept on one line: a phone never breaks it
 * after the hyphen ("Tri- / Cities"). A no-wrap span, not a non-breaking hyphen
 * character, so the words stay the plain "Tri-Cities" that search, find-in-page
 * and copy-paste match. Titles, meta tags and structured data are plain strings
 * and need nothing.
 */
export function keepNames(text: string): ReactNode {
  const parts = text.split(NAMES);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    NAMES.test(part) ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
