// Keeps the overlay above modal dialogs and popovers.
//
// The browser draws those in its "top layer", over everything else whatever
// its z-index, in the order they opened. So the overlay's layer is a popover
// too, and opens again after each of them. It sits inside the closed shadow
// root, where the page can neither find it nor see its events, and as a
// "manual" popover it closes none of the page's own.

/** Puts the overlay's layer above everything open in the top layer. */
function _raiseLayer() {
  if (!root?.isConnected || !root.showPopover) {
    return;
  }
  root.popover = "manual";
  if (root.matches(":popover-open")) {
    root.hidePopover();
  }
  root.showPopover();
}

// The browser's own, because a page or scene can replace the page's clock with
// one that is paused.
const _requestNextFrame = requestAnimationFrame.bind(window);

/**
 * Raises the layer before the next frame is drawn. Not at once, because the
 * browser refuses to open a popover while it is still opening another.
 *
 * Once the focus is in a shadow root, neither event leaves that root when a
 * dialog there opens, so this listens on every root the event came through.
 */
function _handleTopLayerEvent(event) {
  event
    .composedPath()
    .filter((node) => node instanceof ShadowRoot)
    .forEach(_watchTopLayer);
  _requestNextFrame(_raiseLayer);
}

/**
 * Raises the layer when a dialog or popover opens in `target`, the window or a
 * shadow root. Watching the same target again changes nothing.
 */
function _watchTopLayer(target) {
  ["beforetoggle", "focusin"].forEach((type) => {
    target.addEventListener(type, _handleTopLayerEvent, true);
  });
}
