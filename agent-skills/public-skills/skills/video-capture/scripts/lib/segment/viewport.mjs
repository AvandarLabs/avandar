// Checks on the recorded viewport and what is visible inside it.

/**
 * Validates a viewport and rounds dimensions down to even integers, so the
 * recorded WebM frame size matches the page. Use it on any viewport a scene
 * supplies, for example `video.viewport`.
 */
export function normalizeViewport(viewport) {
  if (!viewport || typeof viewport !== "object") {
    throw new Error(
      "Viewport must be an object with numeric width and height (>= 2).",
    );
  }
  const { width, height } = viewport;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 2 ||
    height < 2
  ) {
    throw new Error(
      `Invalid viewport (${width}x${height}). Width and height must be finite numbers >= 2.`,
    );
  }
  return {
    width: Math.floor(width / 2) * 2,
    height: Math.floor(height / 2) * 2,
  };
}

/**
 * Returns whether `rect` has a positive size and any part of it is inside
 * `viewport`. Use it before pointing at an element the viewer must see.
 */
export function isRectInViewport({ rect, viewport }) {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.x + rect.width > 0 &&
    rect.y + rect.height > 0 &&
    rect.x < viewport.width &&
    rect.y < viewport.height
  );
}

/** Returns whether a viewer can see `point`, for example before clicking it. */
export function isPointInViewport({ point, viewport }) {
  return (
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < viewport.width &&
    point.y < viewport.height
  );
}
