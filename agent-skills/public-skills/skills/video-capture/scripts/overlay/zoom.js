// Overlay zooms: a magnified, still copy of an element in a labeled frame.

/** How far above its zoom's top edge a label starts, in pixels. */
const ZOOM_LABEL_OFFSET = 44;

/**
 * Returns the number the browser gives a list item, or null outside a list.
 * The item's `value` property only repeats its attribute.
 */
function _getListItemNumber(item) {
  const listTags = "ol, ul, menu";
  const list = item.closest(listTags);
  if (!list) {
    return null;
  }
  const items = [...list.querySelectorAll("li")].filter((candidate) => {
    return (
      candidate.closest(listTags) === list &&
      getComputedStyle(candidate).display === "list-item"
    );
  });
  const isReversed = list.getAttribute("reversed") !== null;
  const step = isReversed ? -1 : 1;
  const start = Number.parseInt(list.getAttribute("start"), 10);
  const defaultStart = isReversed ? items.length : 1;
  const firstNumber = Number.isNaN(start) ? defaultStart : start;
  return items
    .slice(0, items.indexOf(item) + 1)
    .reduce((previousNumber, listItem) => {
      const ownNumber = Number.parseInt(listItem.getAttribute("value"), 10);
      return Number.isNaN(ownNumber) ? previousNumber + step : ownNumber;
    }, firstNumber - step);
}

/**
 * Builds the `nodes` that draw `target` as it looks now, at its own size, and
 * lists the `scrolls` to apply once they are on the page.
 */
function _buildZoomCopy(target) {
  const collected = { pseudoRules: [], references: new Set(), scrolls: [] };
  const { width, height } = target.getBoundingClientRect();
  const { display, position } = getComputedStyle(target);
  const copies = _copyDrawnNode({ source: target, collected });
  // Alone in the zoom, an item would count from 1 again.
  const itemNumber =
    display === "list-item" && target.localName === "li"
      ? _getListItemNumber(target)
      : null;
  copies.forEach((copy) => {
    if (itemNumber !== null) {
      copy.setAttribute("value", String(itemNumber));
    }
    Object.assign(copy.style, {
      display: display === "inline" ? "inline-block" : display,
      boxSizing: "border-box",
      width: `${width}px`,
      height: `${height}px`,
      margin: "0",
      position: position === "static" ? "static" : "relative",
      inset: "auto",
      float: "none",
      transform: "none",
      translate: "none",
      rotate: "none",
      scale: "none",
    });
  });
  const holder = _copyOuterReferences({ target, collected });
  const rules = document.createElement("style");
  rules.textContent = collected.pseudoRules.join("\n");
  return { nodes: [rules, holder, ...copies], scrolls: collected.scrolls };
}

/**
 * Returns a `sizer` element holding a copy of `target` scaled by `scale`, and
 * the `scrolls` that finish it once it is on the page.
 */
function _copyAtScale({ target, scale }) {
  const { width, height } = target.getBoundingClientRect();
  const { nodes, scrolls } = _buildZoomCopy(target);
  const reset = document.createElement("div");
  reset.className = "vc-zoom-reset";
  // Two zooms can hold copies of one element. A scope each keeps their IDs
  // and generated content apart.
  reset.attachShadow({ mode: "closed" }).append(...nodes);
  const scaled = document.createElement("div");
  // A sub-pixel of lost width would wrap the text.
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
  return { sizer, scrolls };
}

function _isOpaqueColor(color) {
  return color !== "" && !/^rgba|\//.test(color);
}

/**
 * Lists the background colors that show behind `node`, nearest first, down to
 * the first that hides everything under it.
 */
function _getColorsBehind(node) {
  const parent =
    node.assignedSlot ?? node.parentElement ?? node.getRootNode().host;
  if (!parent) {
    return [];
  }
  const color = getComputedStyle(parent).getPropertyValue("background-color");
  return _isOpaqueColor(color)
    ? [color]
    : [color, ..._getColorsBehind(parent)].filter(Boolean);
}

/**
 * Returns the CSS image that puts what is behind `target` behind its zoom, so
 * light text from a dark panel stays readable. Empty when `target` hides it.
 */
function _getZoomBackdrop(target) {
  const ownColor =
    getComputedStyle(target).getPropertyValue("background-color");
  return _isOpaqueColor(ownColor)
    ? ""
    : _getColorsBehind(target)
        .map((color) => `linear-gradient(${color},${color})`)
        .join(",");
}

/**
 * Mounts an inert zoom frame inside the closed shadow layer so copied text,
 * IDs, focusable controls, and roles stay invisible to app locators and focus.
 */
function _createZoomFrame({ x, y, color, backdrop }) {
  const frame = _createLayer({
    className: "vc-zoom",
    styles: {
      left: `${x}px`,
      top: `${y}px`,
      borderColor: color,
      backgroundImage: backdrop,
    },
  });
  frame.inert = true;
  frame.setAttribute("aria-hidden", "true");
  return frame;
}

/**
 * Throws when part of a zoom would be cut off at the edge of the picture,
 * saying where it fits instead. `nodes` are its frame and any label, whose
 * left edges are both at `x`.
 */
function _assertZoomInPicture({ nodes, x, y, scale }) {
  const [frame, labelNode] = nodes;
  // Not `offsetWidth`, which would round a cut-off part of a pixel away.
  const frameRect = _toRect(frame);
  const width = Math.max(...nodes.map((node) => _toRect(node).width));
  const minY = labelNode ? ZOOM_LABEL_OFFSET : 0;
  const maxX = innerWidth - width;
  const maxY = innerHeight - frameRect.height;
  if (x >= 0 && x <= maxX && y >= minY && y <= maxY) {
    return;
  }
  const picture = `${innerWidth}x${innerHeight} picture`;
  const subject = labelNode ? "zoom frame or its label" : "zoom frame";
  if (maxX < 0 || maxY < minY) {
    throw new Error(
      `The ${subject} does not fit in the ${picture}: the frame is ${Math.ceil(frameRect.width)}x${Math.ceil(frameRect.height)}. Set \`scale\` below ${scale}, or zoom a smaller element${labelNode ? " with a shorter label" : ""}.`,
    );
  }
  throw new Error(
    `The ${subject} would be outside the ${picture} at { x: ${x}, y: ${y} }. Set \`at.x\` from 0 to ${Math.floor(maxX)} and \`at.y\` from ${minY} to ${Math.floor(maxY)}, or lower \`scale\`.`,
  );
}

/**
 * Shows a magnified copy of `element` placed at (x, y). Throws, with nothing
 * left on screen, when it would not be entirely in the picture.
 */
function zoomElement(
  element,
  { id, x, y, scale = 3, tone, label, minWidth = 0 },
) {
  remove(id);
  const target = _climbFromElement({ element, minWidth });
  if (!target) {
    return null;
  }
  if (target.ownerSVGElement) {
    throw new Error(
      `A zoom cannot draw a <${target.localName}> without its SVG. Zoom the whole <svg> instead.`,
    );
  }
  // Built before the frame, so a copy that fails leaves nothing on screen.
  const { sizer, scrolls } = _copyAtScale({ target, scale });
  const color = TONES[tone] ?? TONES.info;
  const backdrop = _getZoomBackdrop(target);
  const frame = _createZoomFrame({ x, y, color, backdrop });
  frame.appendChild(sizer);
  scrolls.forEach(({ copy, left, top }) => {
    // Instant, because the copy may have a smooth `scroll-behavior`.
    copy.scrollTo({ left, top, behavior: "instant" });
  });
  const nodes = [frame];
  let focusRect = _toRect(frame);
  if (label) {
    const labelNode = _createLayer({
      className: "vc-label vc-zoom-label",
      styles: {
        background: color,
        left: `${x}px`,
        top: `${y - ZOOM_LABEL_OFFSET}px`,
      },
      html: label,
    });
    nodes.push(labelNode);
    focusRect = _getUnionRect({
      firstRect: focusRect,
      secondRect: _toRect(labelNode),
    });
  }
  _tagNodes({ nodes, id });
  try {
    _assertZoomInPicture({ nodes, x, y, scale });
  } catch (error) {
    remove(id);
    throw error;
  }
  focus(id, focusRect);
  return _toRect(target);
}
