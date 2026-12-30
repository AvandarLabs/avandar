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
  _setBrowserTimeout(setEdge, 160);
}

/**
 * The colors of the `pr` badges that say which side of the change is on
 * screen, keyed by badge text in lower case: red for the old version, green or
 * blue for the change, like a diff. Read by `_getBadgeColor`.
 */
const PR_BADGE_COLORS = {
  before: TONES.problem,
  "now works": TONES.fine,
  changed: TONES.fine,
  new: TONES.info,
};

/**
 * Returns the color `_renderCaption` gives a `pr` badge and its caption's edge,
 * or null for any other badge or mode, which keeps its own look.
 */
function _getBadgeColor(step) {
  return VIDEO_CAPTURE_MODE === "pr" && step
    ? (PR_BADGE_COLORS[step.trim().toLowerCase()] ?? null)
    : null;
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
  const badgeColor = _getBadgeColor(step);
  if (badgeColor) {
    captionNode.style.setProperty("--vc-badge", badgeColor);
  }
  _tagNodes({ nodes: [captionNode], id: "caption" });
  _applyPlacement({
    captionNode,
    placement: _placeCaption({ captionNode, preferred: position }),
    animate,
  });
}

/** Shows a caption (escaped HTML), or hides it when `html` is empty. */
function caption(html, step = null, position = "bottom") {
  hasDirectCaption = true;
  currentCaption = html ? { html, step, position } : null;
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
    _setBrowserTimeout(() => {
      if (focusRects.get(id)?.token === token) {
        focusRects.delete(id);
      }
    }, ttlMs);
  }
}
