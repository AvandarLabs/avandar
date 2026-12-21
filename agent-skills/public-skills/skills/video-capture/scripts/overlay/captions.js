// Overlay captions, and the focus rects a caption must stay off.

/** Returns where the caption should sit: "top" or "bottom". */
function _placeCaption({ captionNode, preferred }) {
  return chooseCaptionPlacement({
    captionSize: {
      width: captionNode.offsetWidth,
      height: captionNode.offsetHeight,
    },
    viewport: { width: innerWidth, height: innerHeight },
    focusRects: [...focusRects.values()].map((entry) => entry.rect),
    preferred,
  });
}

function _applyPlacement({ captionNode, placement, animate }) {
  const setEdge = () => {
    captionNode.style.top = placement === "top" ? `${CAPTION_MARGIN}px` : "";
    captionNode.style.bottom = placement === "top" ? "" : `${CAPTION_MARGIN}px`;
    captionNode.dataset.placement = placement;
    captionNode.style.opacity = "1";
  };
  if (!animate || captionNode.dataset.placement === placement) {
    setEdge();
    return;
  }
  captionNode.style.opacity = "0";
  setTimeout(setEdge, 160);
}

function _renderCaption(animate) {
  remove("caption");
  if (!currentCaption) {
    return;
  }
  const { html, step, position } = currentCaption;
  const badge = step ? `<span class="vc-step">${step}</span>` : "";
  const captionNode = _createLayer({
    className: "vc-caption",
    html: `${badge}${html}`,
  });
  _tagNodes({ nodes: [captionNode], id: "caption" });
  _applyPlacement({
    captionNode,
    placement: _placeCaption({ captionNode, preferred: position }),
    animate,
  });
}

/** Shows a caption (escaped HTML), or hides it when `html` is empty. */
function caption(html, step = null, position = "bottom") {
  currentCaption = html ? { html, step, position } : null;
  _writeState({ caption: currentCaption });
  _renderCaption(false);
}

/** Moves the caption to the other edge only if it now covers a focused rect. */
function _reflowCaption() {
  const captionNode = _ensureRoot().querySelector('[data-vc="caption"]');
  if (!captionNode || !currentCaption) {
    return;
  }
  const placement = _placeCaption({
    captionNode,
    preferred: currentCaption.position,
  });
  if (placement !== captionNode.dataset.placement) {
    _applyPlacement({ captionNode, placement, animate: true });
  }
}

/** Marks a rect the caption must stay off, for `ttlMs` or until removed. */
function focus(id, rect, ttlMs = 0) {
  const token = Symbol(id);
  focusRects.set(id, { rect, token });
  _reflowCaption();
  if (ttlMs > 0) {
    setTimeout(() => {
      if (focusRects.get(id)?.token === token) {
        focusRects.delete(id);
      }
    }, ttlMs);
  }
}
