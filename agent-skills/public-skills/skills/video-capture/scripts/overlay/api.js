// Restores the overlay after each load and exposes it to the Node side.

function _restoreAfterLoad() {
  if (!document.body) {
    return;
  }
  _ensureRoot();
  _ensureCursor();
}

/**
 * Applies the segment's authoritative caption and cursor state from Node after
 * a reload or cross-origin navigation, without overriding newer direct calls
 * made on the current document.
 */
function syncState({
  caption: nextCaption = null,
  cursor: nextCursor = null,
} = {}) {
  if (!document.body) {
    return;
  }
  _ensureRoot();
  if (!hasDirectCursor && nextCursor) {
    cursorPoint = { x: nextCursor.x, y: nextCursor.y };
  }
  _ensureCursor();
  if (!hasDirectCursor && nextCursor) {
    _placeCursorNode(cursorPoint);
  }
  if (!hasDirectCaption) {
    currentCaption = nextCaption;
    _renderCaption(false);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", _restoreAfterLoad, {
    once: true,
  });
} else {
  _restoreAfterLoad();
}

window.__videoCapture = {
  box,
  boxElement,
  caption,
  card,
  clear,
  clickEffect,
  focus,
  moveCursor,
  remove,
  syncState,
  zoomElement,
};
