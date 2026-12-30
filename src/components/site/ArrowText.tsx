/**
 * The words of a link that ends in an arrow. The last word and the arrow are one
 * piece that never breaks (white-space: nowrap), so when the words wrap on a
 * phone the arrow still follows the last word: never alone on a line, never off
 * at the right edge, whatever the link's display or the visitor's motion
 * setting. The arrow is decoration; screen readers hear only the words.
 */
export function ArrowText({ children }: { children: string }) {
  const text = children.trimEnd();
  const cut = text.search(/\S+$/);
  return (
    <>
      {text.slice(0, Math.max(cut, 0))}
      <span className="whitespace-nowrap">
        {text.slice(Math.max(cut, 0))}
        {'\u00a0'}
        <span className="arr" aria-hidden="true">
          →
        </span>
      </span>
    </>
  );
}
