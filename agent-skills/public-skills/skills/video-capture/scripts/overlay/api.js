// Restores the overlay after each load and exposes it to the Node side.

function _restoreAfterLoad() {
  _ensureRoot();
  _ensureCursor();
  currentCaption = _readState().caption ?? null;
  _renderCaption(false);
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
  caption,
  card,
  clear,
  clickEffect,
  focus,
  moveCursor,
  remove,
  zoom,
};
