// Restores the overlay after each load and exposes it to the Node side.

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

/**
 * Draws the caption and cursor the last document had. The recorder leaves
 * them in `window.__videoCaptureSeed` before the page's own scripts run, so
 * they need no answer from Node, however busy the page is.
 */
function _restoreFromSeed() {
  syncState(window.__videoCaptureSeed);
}

/**
 * Draws on the page while its body is still being parsed, which a slow script
 * can stretch out. Keeps the overlay behind the elements that arrive, because
 * a framework that takes over the page expects its own ones first.
 */
function _drawOnLoadingPage() {
  if (!document.body) {
    return;
  }
  if (!host || !document.body.contains(host)) {
    _restoreFromSeed();
  }
  if (document.body.lastChild !== host) {
    document.body.append(host);
  }
}

if (document.readyState === "loading") {
  _drawOnLoadingPage();
  const observer = new MutationObserver(_drawOnLoadingPage);
  observer.observe(document, { childList: true, subtree: true });
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      observer.disconnect();
      _drawOnLoadingPage();
      _restoreFromSeed();
    },
    { once: true },
  );
} else {
  _restoreFromSeed();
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
