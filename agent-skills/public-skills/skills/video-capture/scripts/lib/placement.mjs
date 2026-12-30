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
export function getOverlapArea(firstRect, secondRect) {
  const overlapWidth =
    Math.min(firstRect.x + firstRect.width, secondRect.x + secondRect.width) -
    Math.max(firstRect.x, secondRect.x);
  const overlapHeight =
    Math.min(firstRect.y + firstRect.height, secondRect.y + secondRect.height) -
    Math.max(firstRect.y, secondRect.y);
  if (overlapWidth <= 0 || overlapHeight <= 0) {
    return 0;
  }
  return overlapWidth * overlapHeight;
}

/** Returns the rect a caption of `captionSize` occupies at `placement`. */
export function createCaptionRect(placement, captionSize, viewport, margin) {
  const x = Math.round((viewport.width - captionSize.width) / 2);
  const y =
    placement === "top"
      ? margin
      : viewport.height - margin - captionSize.height;
  return { x, y, width: captionSize.width, height: captionSize.height };
}

function _inflateRect({ rect, amount }) {
  return {
    x: rect.x - amount,
    y: rect.y - amount,
    width: rect.width + amount * 2,
    height: rect.height + amount * 2,
  };
}

function _getCoveredArea({ captionRect, focusRects }) {
  return focusRects.reduce((total, focusRect) => {
    const clearanceRect = _inflateRect({
      rect: focusRect,
      amount: CAPTION_CLEARANCE,
    });
    return total + getOverlapArea(captionRect, clearanceRect);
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
  const otherPlacement = preferred === "top" ? "bottom" : "top";
  const preferredCover = _getCoveredArea({
    captionRect: createCaptionRect(preferred, captionSize, viewport, margin),
    focusRects,
  });
  if (preferredCover === 0) {
    return preferred;
  }
  const otherCover = _getCoveredArea({
    captionRect: createCaptionRect(
      otherPlacement,
      captionSize,
      viewport,
      margin,
    ),
    focusRects,
  });
  return otherCover < preferredCover ? otherPlacement : preferred;
}
