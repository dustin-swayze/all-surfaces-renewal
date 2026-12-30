/**
 * Whether two lists of rows draw the same: same order and every field equal. A
 * correction made in the dashboard after the build (a caption, a photo, a customer's
 * name taken off a review) then replaces what is on screen as soon as it is fetched.
 */
export function sameRows<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((row, i) => JSON.stringify(row) === JSON.stringify(b[i]));
}
