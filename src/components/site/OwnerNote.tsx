import type { ElementType } from 'react';
import { DRAFT, FACTS, OWNER_FACTS, type FactKey, type TextFactKey } from '../../data/owner-facts';

/**
 * A dashed note where an owner fact will go: "[…, to confirm with the owner.]".
 * Only drafts (dev server, previews) show it; production builds render nothing,
 * and scripts/check-owner-notes.mjs fails the build if one gets through.
 */
export function OwnerNote({
  fact,
  as: Tag = 'p',
  className = 'placeholder placeholder-sm',
}: {
  fact: FactKey;
  as?: ElementType;
  className?: string;
}) {
  if (!DRAFT) return null;
  return (
    <Tag className={className} data-owner-note="">
      [{FACTS[fact].note}, to confirm with the owner.]
    </Tag>
  );
}

/** A fact in the owner's own words: a paragraph once it's confirmed, until then its note (drafts only). */
export function OwnerFact({ fact }: { fact: TextFactKey }) {
  const value = OWNER_FACTS[fact];
  if (value) return <p>{value}</p>;
  return <OwnerNote fact={fact} />;
}
