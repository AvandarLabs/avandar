/**
 * How far a sticky action bar reaches up from the viewport's bottom edge.
 *
 * Measured to the bar's *top* rather than as the bar's visible height,
 * because what the checklist has to clear is the bar's upper edge and the bar
 * is pinned to the bottom of a scrolling region that need not be flush with
 * the viewport: the slate it lives in has padding below it, so a bar whose
 * height is 60px can still occupy the bottom 72px of the screen.
 *
 * Returns zero when the bar is hidden (`display: none` or zero width/height)
 * or completely outside the viewport above or below.
 */
export function getStickyActionBarIntrusionPx(options: {
  barRect: Pick<DOMRect, "top" | "bottom" | "width" | "height">;
  viewportHeight: number;
}): number {
  const { barRect, viewportHeight } = options;
  if (viewportHeight <= 0) {
    return 0;
  }
  if (barRect.width <= 0 || barRect.height <= 0) {
    return 0;
  }
  if (barRect.bottom <= 0 || barRect.top >= viewportHeight) {
    return 0;
  }
  return Math.max(0, Math.min(viewportHeight, viewportHeight - barRect.top));
}
