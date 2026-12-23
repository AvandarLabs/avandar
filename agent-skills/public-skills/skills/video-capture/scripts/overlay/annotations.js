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

/** Strips interactive attributes and focusability from a cloned node. */
function _sanitizeCloneNode(clone) {
  clone.removeAttribute("id");
  clone.removeAttribute("autofocus");
  clone.removeAttribute("tabindex");
  [...clone.attributes].forEach((attribute) => {
    if (/^on/i.test(attribute.name)) {
      clone.removeAttribute(attribute.name);
    }
  });
  if ("tabIndex" in clone) {
    clone.tabIndex = -1;
  }
}

/** Copies the live pixel buffer from a source `<canvas>` onto its clone. */
function _copyCanvasBitmap({ source, clone }) {
  const rect = source.getBoundingClientRect();
  clone.width = source.width;
  clone.height = source.height;
  clone.style.width = `${rect.width}px`;
  clone.style.height = `${rect.height}px`;
  const context = clone.getContext("2d");
  if (!context || source.width === 0 || source.height === 0) {
    return;
  }
  try {
    context.drawImage(source, 0, 0);
  } catch {
    // Tainted cross-origin canvases cannot be drawn; keep styled placeholder.
  }
}

const ACTIVE_EMBED_TAGS = new Set([
  "IFRAME",
  "FRAME",
  "FENCEDFRAME",
  "PORTAL",
  "OBJECT",
  "EMBED",
  "AUDIO",
]);

/**
 * Replaces an active embedded node (`<iframe>`, `<frame>`, `<object>`,
 * `<embed>`, `<audio>`, or unloaded `<video>`) with a static styled box so
 * mounting a zoom clone never loads a nested document or starts playback.
 */
function _replaceEmbedWithPlaceholder({ source, clone }) {
  const rect = source.getBoundingClientRect();
  const placeholder = document.createElement("div");
  placeholder.style.cssText = clone.style.cssText;
  placeholder.style.width = `${rect.width}px`;
  placeholder.style.height = `${rect.height}px`;
  placeholder.style.display =
    placeholder.style.display === "inline"
      ? "inline-block"
      : placeholder.style.display || "block";
  placeholder.tabIndex = -1;
  clone.replaceWith(placeholder);
  return placeholder;
}

/** Snapshots a live `<video>` frame onto a `<canvas>` in place of its clone. */
function _replaceVideoWithFrame({ source, clone }) {
  if (!source.videoWidth || !source.videoHeight) {
    return _replaceEmbedWithPlaceholder({ source, clone });
  }
  const rect = source.getBoundingClientRect();
  const snapshot = document.createElement("canvas");
  snapshot.width = source.videoWidth;
  snapshot.height = source.videoHeight;
  snapshot.style.cssText = clone.style.cssText;
  snapshot.style.width = `${rect.width}px`;
  snapshot.style.height = `${rect.height}px`;
  snapshot.tabIndex = -1;
  const context = snapshot.getContext("2d");
  if (!context) {
    return _replaceEmbedWithPlaceholder({ source, clone });
  }
  try {
    context.drawImage(source, 0, 0, snapshot.width, snapshot.height);
    clone.replaceWith(snapshot);
    return snapshot;
  } catch {
    return _replaceEmbedWithPlaceholder({ source, clone });
  }
}

/**
 * Copies computed styles, live form state, and canvas/video frames onto a
 * detached clone subtree while stripping IDs, focusability, handlers, and
 * active embedded content.
 */
function _copySubtreeStyles({ source, clone, isRoot = false }) {
  const tagName = source.tagName?.toUpperCase?.() ?? "";
  const computed = getComputedStyle(source);
  _sanitizeCloneNode(clone);
  ZOOM_STYLE_PROPS.forEach((prop) => {
    clone.style[prop] = computed[prop];
  });
  if (isRoot) {
    const { width, height } = source.getBoundingClientRect();
    Object.assign(clone.style, {
      display:
        computed.display === "inline" ? "inline-block" : computed.display,
      boxSizing: "border-box",
      width: `${width}px`,
      height: `${height}px`,
      margin: "0",
      position: "static",
      transform: "none",
    });
  }
  if (ACTIVE_EMBED_TAGS.has(tagName)) {
    return _replaceEmbedWithPlaceholder({ source, clone });
  }
  if (tagName === "VIDEO") {
    return _replaceVideoWithFrame({ source, clone });
  }
  if ("value" in source && "value" in clone) {
    clone.value = source.value;
  }
  if ("checked" in source && "checked" in clone) {
    clone.checked = source.checked;
  }
  if (tagName === "CANVAS" && clone.tagName?.toUpperCase?.() === "CANVAS") {
    _copyCanvasBitmap({ source, clone });
  }
  [...source.children].forEach((sourceChild, index) => {
    const cloneChild = clone.children[index];
    if (cloneChild) {
      _copySubtreeStyles({ source: sourceChild, clone: cloneChild });
    }
  });
  return clone;
}

/** Returns a sizer element holding a sanitized copy scaled by `scale`. */
function _cloneAtScale({ target, scale }) {
  const { width, height } = target.getBoundingClientRect();
  const rawClone = target.cloneNode(true);
  const clone = _copySubtreeStyles({
    source: target,
    clone: rawClone,
    isRoot: true,
  });
  clone
    .querySelectorAll(
      "script, noscript, iframe, frame, fencedframe, portal, object, embed, audio",
    )
    .forEach((node) => {
      node.remove();
    });
  const reset = document.createElement("div");
  reset.className = "vc-zoom-reset";
  if (clone.tagName?.toUpperCase?.() !== "SCRIPT") {
    reset.appendChild(clone);
  }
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
 * Mounts an inert zoom frame inside the closed shadow layer so cloned text,
 * IDs, focusable controls, and roles stay invisible to app locators and focus.
 */
function _createZoomFrame({ x, y, color }) {
  const frame = _createLayer({
    className: "vc-zoom",
    styles: {
      left: `${x}px`,
      top: `${y}px`,
      borderColor: color,
    },
  });
  frame.inert = true;
  frame.setAttribute("aria-hidden", "true");
  return frame;
}

/** Shows a magnified copy of `element` placed at (x, y). */
function zoomElement(
  element,
  { id, x, y, scale = 3, tone, label, minWidth = 0 },
) {
  remove(id);
  const target = _climbFromElement({ element, minWidth });
  if (!target) {
    return null;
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
  return _toRect(target);
}

/** Covers the frame with the closing card (already-escaped HTML). */
function card(html) {
  hasDirectCaption = true;
  currentCaption = null;
  remove("card");
  const cardNode = _createLayer({ className: "vc-card", html });
  _tagNodes({ nodes: [cardNode], id: "card" });
}
