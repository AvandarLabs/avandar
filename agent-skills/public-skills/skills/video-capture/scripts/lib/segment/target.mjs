// Where on screen the element a scene points at is.
import { isRectInViewport } from "./viewport.mjs";

const POSITION_FOCUS_SIZE = 48;

/**
 * Creates the error for a target the viewer could not see even after a
 * scroll. `getVisibleRect` throws it for a whole element, and
 * `scrollToClickPoint` for the point a click would land on.
 */
export function createOutsideViewportError({ locator, viewport }) {
  return new Error(
    `Target for ${locator} is outside the visible viewport (${viewport.width}x${viewport.height}).`,
  );
}

/**
 * Returns the viewport rect a caption stays off during a click: the whole
 * element, or a tight box around `point` when the scene passed a `position`,
 * such as a click inside a large canvas.
 */
export function getClickFocusRectFromTarget({ rect, point, position = null }) {
  if (!position) {
    return rect;
  }
  const halfSize = POSITION_FOCUS_SIZE / 2;
  return {
    x: point.x - halfSize,
    y: point.y - halfSize,
    width: POSITION_FOCUS_SIZE,
    height: POSITION_FOCUS_SIZE,
  };
}

/**
 * Returns the viewport rect of a located element without scrolling. Throws
 * when the viewer cannot see any of it. Use it to measure an element that is
 * already scrolled into view, for example again after a trial hover.
 */
export async function getVisibleRect({ locator, viewport }) {
  const rect = await locator.boundingBox();
  if (!rect) {
    throw new Error(`Nothing visible to point at for ${locator}`);
  }
  if (!isRectInViewport({ rect, viewport })) {
    throw createOutsideViewportError({ locator, viewport });
  }
  return rect;
}

/**
 * Scrolls a located element into view and returns its viewport rect. Throws
 * when the viewer still could not see it. Use it before any overlay call that
 * points at an element, for example a box, zoom or click.
 */
export async function scrollToTarget({ locator, viewport }) {
  await locator.scrollIntoViewIfNeeded();
  return getVisibleRect({ locator, viewport });
}
