// Where on screen the element a scene points at is.
import { isRectInViewport } from "./viewport.mjs";

const POSITION_FOCUS_SIZE = 48;

/**
 * Returns the viewport point to click or glide to for an element at `rect`:
 * its center, or Playwright's `options.position` when a scene passes one.
 * `position` is relative to the element's padding box, so `borderOffset`
 * holds the widths of its left and top borders.
 */
export function getTargetPointFromRect({
  rect,
  position = null,
  borderOffset = null,
}) {
  if (position) {
    return {
      x: rect.x + (borderOffset?.left ?? 0) + position.x,
      y: rect.y + (borderOffset?.top ?? 0) + position.y,
    };
  }
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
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
 * Scrolls a located element into view and returns its viewport rect. Throws
 * when the viewer still could not see it. Use it before any overlay call that
 * points at an element, for example a box, zoom or click.
 */
export async function scrollToTarget({ locator, viewport }) {
  await locator.scrollIntoViewIfNeeded();
  const rect = await locator.boundingBox();
  if (!rect) {
    throw new Error(`Nothing visible to point at for ${locator}`);
  }
  if (!isRectInViewport({ rect, viewport })) {
    throw new Error(
      `Target for ${locator} is outside the visible viewport (${viewport.width}x${viewport.height}).`,
    );
  }
  return rect;
}
