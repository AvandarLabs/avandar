// Overlay annotations: labeled boxes and the closing card.

/** Returns where a box label sits on `side` of `rect`, kept in the viewport. */
function _getLabelPosition({ side, rect, pad, labelWidth, labelHeight }) {
  const positions = {
    right: [
      rect.x + rect.width + pad + 14,
      rect.y + rect.height / 2 - labelHeight / 2,
    ],
    left: [
      rect.x - pad - 14 - labelWidth,
      rect.y + rect.height / 2 - labelHeight / 2,
    ],
    top: [rect.x, rect.y - pad - 12 - labelHeight],
    bottom: [rect.x, rect.y + rect.height + pad + 12],
  };
  const [x, y] = positions[side] ?? positions.right;
  return {
    x: Math.max(8, Math.min(innerWidth - labelWidth - 8, x)),
    y: Math.max(8, Math.min(innerHeight - labelHeight - 8, y)),
  };
}

/** Returns the smallest rect that holds both rects. */
function _getUnionRect({ firstRect, secondRect }) {
  const x = Math.min(firstRect.x, secondRect.x);
  const y = Math.min(firstRect.y, secondRect.y);
  return {
    x,
    y,
    width:
      Math.max(firstRect.x + firstRect.width, secondRect.x + secondRect.width) -
      x,
    height:
      Math.max(
        firstRect.y + firstRect.height,
        secondRect.y + secondRect.height,
      ) - y,
  };
}

/** Draws a box around `target` with an optional label on one side. */
function _drawBoxAtRect({ id, target, label, tone, side = "right" }) {
  remove(id);
  const pad = 6;
  const color = TONES[tone] ?? TONES.info;
  const frame = _createLayer({
    className: "vc-box",
    styles: {
      left: `${target.x - pad}px`,
      top: `${target.y - pad}px`,
      width: `${target.width + pad * 2}px`,
      height: `${target.height + pad * 2}px`,
      borderColor: color,
      boxShadow: IS_BUG_MODE ? "" : `0 0 0 6px ${color}2e`,
    },
  });
  const nodes = [frame];
  let focusRect = _toRect(frame);
  if (label) {
    const labelNode = _createLayer({
      className: "vc-label",
      styles: { background: color },
      html: label,
    });
    const at = _getLabelPosition({
      side,
      rect: target,
      pad,
      labelWidth: labelNode.offsetWidth,
      labelHeight: labelNode.offsetHeight,
    });
    Object.assign(labelNode.style, { left: `${at.x}px`, top: `${at.y}px` });
    nodes.push(labelNode);
    focusRect = _getUnionRect({
      firstRect: focusRect,
      secondRect: _toRect(labelNode),
    });
  }
  _tagNodes({ nodes, id });
  focus(id, focusRect);
  return target;
}

/** Draws a box around an explicit viewport rect (e.g. iframe targets). */
function box({ id, rect, label, tone, side = "right" }) {
  return _drawBoxAtRect({ id, target: rect, label, tone, side });
}

/**
 * Draws a box directly around a located DOM element, climbing to the first
 * ancestor at least `minWidth` wide when requested.
 */
function boxElement(
  element,
  { id, label, tone, side = "right", minWidth = 0 },
) {
  const targetNode = _climbFromElement({ element, minWidth });
  return _drawBoxAtRect({
    id,
    target: _toRect(targetNode),
    label,
    tone,
    side,
  });
}

/** Covers the frame with the closing card (already-escaped HTML). */
function card(html) {
  hasDirectCaption = true;
  currentCaption = null;
  remove("card");
  const cardNode = _createLayer({ className: "vc-card", html });
  _tagNodes({ nodes: [cardNode], id: "card" });
}
