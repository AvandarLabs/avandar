// Overlay annotations: labeled boxes, zooms and the closing card.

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

/** Returns the rect to box: the wide ancestor `minWidth` asks for, if any. */
function _getBoxTarget({ rect, minWidth }) {
  const ancestor = minWidth ? _climb({ rect, minWidth }) : null;
  return ancestor ? _toRect(ancestor) : rect;
}

/** Draws a box around a rect with an optional label on one side. */
function box({ id, rect, label, tone, side = "right", minWidth = 0 }) {
  remove(id);
  const target = _getBoxTarget({ rect, minWidth });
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
}

const ZOOM_STYLE_PROPS = [
  "alignItems",
  "backgroundColor",
  "backgroundImage",
  "borderBottom",
  "borderLeft",
  "borderRadius",
  "borderRight",
  "borderTop",
  "boxShadow",
  "boxSizing",
  "color",
  "display",
  "fill",
  "flexBasis",
  "flexDirection",
  "flexGrow",
  "flexShrink",
  "flexWrap",
  "fontFamily",
  "fontSize",
  "fontStyle",
  "fontWeight",
  "gap",
  "gridTemplateColumns",
  "gridTemplateRows",
  "justifyContent",
  "letterSpacing",
  "lineHeight",
  "margin",
  "opacity",
  "overflow",
  "padding",
  "stroke",
  "strokeWidth",
  "textAlign",
  "textDecoration",
  "textTransform",
  "verticalAlign",
  "whiteSpace",
  "wordBreak",
];

/** Copies computed styles and live form state onto a detached clone subtree. */
function _copySubtreeStyles({ source, clone, isRoot = false }) {
  const computed = getComputedStyle(source);
  clone.removeAttribute("id");
  ZOOM_STYLE_PROPS.forEach((prop) => {
    clone.style[prop] = computed[prop];
  });
  if ("value" in source && "value" in clone) {
    clone.value = source.value;
  }
  if ("checked" in source && "checked" in clone) {
    clone.checked = source.checked;
  }
  if (isRoot) {
    const { width, height } = source.getBoundingClientRect();
    Object.assign(clone.style, {
      display: computed.display === "inline" ? "inline-block" : computed.display,
      boxSizing: "border-box",
      width: `${width}px`,
      height: `${height}px`,
      margin: "0",
      position: "static",
      transform: "none",
    });
  }
  [...source.children].forEach((sourceChild, index) => {
    const cloneChild = clone.children[index];
    if (cloneChild) {
      _copySubtreeStyles({ source: sourceChild, clone: cloneChild });
    }
  });
}

/** Returns a sizer element holding a styled copy of `target` scaled by `scale`. */
function _cloneAtScale({ target, scale }) {
  const clone = target.cloneNode(true);
  const { width, height } = target.getBoundingClientRect();
  _copySubtreeStyles({ source: target, clone, isRoot: true });
  const reset = document.createElement("div");
  reset.className = "vc-zoom-reset";
  reset.appendChild(clone);
  const scaled = document.createElement("div");
  Object.assign(scaled.style, {
    transform: `scale(${scale})`,
    transformOrigin: "top left",
    width: `${width + 1}px`,
    height: `${height}px`,
  });
  scaled.appendChild(reset);
  const sizer = document.createElement("div");
  Object.assign(sizer.style, {
    width: `${(width + 1) * scale}px`,
    height: `${height * scale}px`,
  });
  sizer.appendChild(scaled);
  return sizer;
}

/**
 * Mounts the zoom frame inside the closed shadow layer so cloned text, IDs,
 * and roles can never match Playwright locators in the host page.
 */
function _createZoomFrame({ x, y, color }) {
  return _createLayer({
    className: "vc-zoom",
    styles: {
      left: `${x}px`,
      top: `${y}px`,
      borderColor: color,
    },
  });
}

/** Shows a magnified copy of the element at `rect`, placed at (x, y). */
function zoom({ id, rect, x, y, scale = 3, tone, label, minWidth = 0 }) {
  remove(id);
  const target = _climb({ rect, minWidth });
  if (!target) {
    return;
  }
  const color = TONES[tone] ?? TONES.info;
  const frame = _createZoomFrame({ x, y, color });
  frame.appendChild(_cloneAtScale({ target, scale }));
  const nodes = [frame];
  let focusRect = _toRect(frame);
  if (label) {
    const labelNode = _createLayer({
      className: "vc-label",
      styles: { background: color, left: `${x}px`, top: `${y - 44}px` },
      html: label,
    });
    nodes.push(labelNode);
    focusRect = _getUnionRect({
      firstRect: focusRect,
      secondRect: _toRect(labelNode),
    });
  }
  _tagNodes({ nodes, id });
  focus(id, focusRect);
}

/** Covers the frame with the closing card (already-escaped HTML). */
function card(html) {
  remove("card");
  const cardNode = _createLayer({ className: "vc-card", html });
  _tagNodes({ nodes: [cardNode], id: "card" });
}
