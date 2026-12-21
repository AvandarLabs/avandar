// Caption placement that keeps captions off whatever the viewer must see.
//
// This file has no imports on purpose: overlay injection inlines its source
// into the page (with the `export` keywords stripped), so the browser and the
// Node tests run the same placement logic.

/** Space, in pixels, kept between a caption and anything in focus. */
export const CAPTION_CLEARANCE = 24;

/** Distance, in pixels, between a caption and the viewport edge. */
export const CAPTION_MARGIN = 28;

/**
 * Returns the area two rects share, or 0 when they do not overlap.
 * Rects are `{ x, y, width, height }` in viewport pixels.
 */
export function getOverlapArea(a, b) {
  const overlapWidth =
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapHeight =
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (overlapWidth <= 0 || overlapHeight <= 0) {
    return 0;
  }
  return overlapWidth * overlapHeight;
}

/** Returns the rect a caption of `captionSize` occupies at `placement`. */
export function buildCaptionRect(placement, captionSize, viewport, margin) {
  const x = Math.round((viewport.width - captionSize.width) / 2);
  const y =
    placement === "top"
      ? margin
      : viewport.height - margin - captionSize.height;
  return { x, y, width: captionSize.width, height: captionSize.height };
}

function inflateRect(rect, amount) {
  return {
    x: rect.x - amount,
    y: rect.y - amount,
    width: rect.width + amount * 2,
    height: rect.height + amount * 2,
  };
}

function getCoveredArea(captionRect, focusRects) {
  return focusRects.reduce((total, focusRect) => {
    return (
      total +
      getOverlapArea(captionRect, inflateRect(focusRect, CAPTION_CLEARANCE))
    );
  }, 0);
}

/**
 * Picks "top" or "bottom" for a caption so it covers as little of the
 * focused rects (click targets, boxes, zooms) as possible. The preferred
 * placement wins ties, so a caption only moves when moving helps.
 */
export function chooseCaptionPlacement({
  captionSize,
  viewport,
  focusRects,
  preferred = "bottom",
  margin = CAPTION_MARGIN,
}) {
  const other = preferred === "top" ? "bottom" : "top";
  const preferredCover = getCoveredArea(
    buildCaptionRect(preferred, captionSize, viewport, margin),
    focusRects,
  );
  if (preferredCover === 0) {
    return preferred;
  }
  const otherCover = getCoveredArea(
    buildCaptionRect(other, captionSize, viewport, margin),
    focusRects,
  );
  return otherCover < preferredCover ? other : preferred;
}
