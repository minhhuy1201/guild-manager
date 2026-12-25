/**
 * What pins itself over the page and can hide a card: the site header and the sticky save bar. Named
 * rather than "anything on top", since a tooltip or the card being dragged must not cut a thread.
 */
const PINNED_COVERS = "header, .sticky";

/**
 * A card's box, only when the user can really see the card.
 * @param card - Card element
 * @returns The box, or null when more than half of it is scrolled or folded away, when it is not
 * displayed, or when a pinned bar covers its middle
 */
export function visibleBox(card: Element): DOMRect | null {
  const box = card.getBoundingClientRect();
  let { left, right, top, bottom } = box;

  for (let node = card.parentElement; node; node = node.parentElement) {
    if (node === document.body || node === document.documentElement) break;
    const { overflowX, overflowY } = getComputedStyle(node);
    const clips = [overflowX, overflowY].some(
      (overflow) => overflow !== "" && overflow !== "visible"
    );
    if (!clips) continue;

    const clip = node.getBoundingClientRect();
    left = Math.max(left, clip.left);
    right = Math.min(right, clip.right);
    top = Math.max(top, clip.top);
    bottom = Math.min(bottom, clip.bottom);
  }
  top = Math.max(top, 0);
  bottom = Math.min(bottom, window.innerHeight);

  if (right <= left || bottom <= top || bottom - top < box.height / 2) {
    return null;
  }

  // jsdom has no hit testing, hence the optional call.
  const hit = document.elementFromPoint?.((left + right) / 2, (top + bottom) / 2);
  return hit?.closest(PINNED_COVERS) ? null : box;
}
