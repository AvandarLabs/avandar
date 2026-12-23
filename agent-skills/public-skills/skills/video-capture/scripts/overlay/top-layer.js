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

/**
 * Raises the layer before the next frame is drawn. Not at once, because the
 * browser refuses to open a popover while it is still opening another.
 */
function _raiseLayerSoon() {
  requestAnimationFrame(_raiseLayer);
}

// `beforetoggle` does not leave a shadow root, but a dialog there takes the
// focus when it opens, and that event does.
["beforetoggle", "focusin"].forEach((type) => {
  window.addEventListener(type, _raiseLayerSoon, true);
});
