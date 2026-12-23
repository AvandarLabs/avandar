// Where on screen the element a scene points at is.
import { isPointInViewport, isRectInViewport } from "./viewport.mjs";

const POSITION_FOCUS_SIZE = 48;

function _createOutsideViewportError({ locator, viewport }) {
  return new Error(
    `Target for ${locator} is outside the visible viewport (${viewport.width}x${viewport.height}).`,
  );
}

/**
 * Returns the viewport point of Playwright's `options.position`, for a click
 * or glide to a spot inside the element at `rect`. `position` is relative to
 * the element's padding box, so `borderOffset` holds the widths of its left
 * and top borders.
 */
export function getTargetPointFromRect({
  rect,
  position,
  borderOffset = null,
}) {
  return {
    x: rect.x + (borderOffset?.left ?? 0) + position.x,
    y: rect.y + (borderOffset?.top ?? 0) + position.y,
  };
}

/**
 * Returns the center of the part of `rect` inside `viewport`. Playwright
 * clicks there when a scene passes no `position`, so use it to point at an
 * element that may be larger than the viewport.
 */
export function getVisibleCenterFromRect({ rect, viewport }) {
  const left = Math.max(rect.x, 0);
  const top = Math.max(rect.y, 0);
  const right = Math.min(rect.x + rect.width, viewport.width);
  const bottom = Math.min(rect.y + rect.height, viewport.height);
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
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

async function _getVisibleRect({ locator, viewport }) {
  const rect = await locator.boundingBox();
  if (!rect) {
    throw new Error(`Nothing visible to point at for ${locator}`);
  }
  if (!isRectInViewport({ rect, viewport })) {
    throw _createOutsideViewportError({ locator, viewport });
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
  return _getVisibleRect({ locator, viewport });
}

function _getBorderOffset(locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      left: Number.parseFloat(style.borderLeftWidth) || 0,
      top: Number.parseFloat(style.borderTopWidth) || 0,
    };
  });
}

/**
 * Scrolls to where Playwright would click a located element, and returns that
 * viewport `point` with the element's `rect`. Throws when the viewer could
 * not see the point. Use it to put the cursor where a click will land.
 */
export async function scrollToClickPoint({ locator, viewport, position }) {
  await scrollToTarget({ locator, viewport });
  // A trial hover scrolls exactly as a click does, without moving the mouse.
  // Forced, because a disabled element may ignore the pointer and time out.
  await locator.hover({
    trial: true,
    force: true,
    ...(position ? { position } : {}),
  });
  const rect = await _getVisibleRect({ locator, viewport });
  const point = position
    ? getTargetPointFromRect({
        rect,
        position,
        borderOffset: await _getBorderOffset(locator),
      })
    : getVisibleCenterFromRect({ rect, viewport });
  if (!isPointInViewport({ point, viewport })) {
    throw _createOutsideViewportError({ locator, viewport });
  }
  return { rect, point };
}
