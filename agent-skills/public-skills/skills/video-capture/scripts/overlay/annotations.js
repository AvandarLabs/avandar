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

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Zoomed as an empty box, so a zoom never loads a document or plays sound. */
const EMBED_TAGS = new Set([
  "audio",
  "embed",
  "fencedframe",
  "frame",
  "iframe",
  "object",
  "portal",
]);

/**
 * Never drawn by the browser, and unsafe or useless in a zoom. A `<source>`
 * would have the browser choose an image again.
 */
const UNDRAWN_TAGS = new Set([
  "base",
  "link",
  "meta",
  "noscript",
  "script",
  "source",
  "style",
  "template",
  "title",
]);

/** Attributes that offer an image's sources. A zoom keeps the chosen one. */
const IMAGE_SOURCE_ATTRIBUTES = new Set(["sizes", "src", "srcset"]);

const VALUE_TAGS = new Set(["input", "textarea"]);
const CONTROL_TAGS = new Set([
  "button",
  "meter",
  "progress",
  "select",
  ...VALUE_TAGS,
]);

/**
 * Attributes a zoom drops. Inline styles come from the computed ones, and a
 * shared `name` would let checking one radio button uncheck its copy.
 */
const DROPPED_ATTRIBUTE_PATTERN = /^(on.*|autofocus|is|name|style|tabindex)$/i;

const PSEUDO_ELEMENTS = ["::before", "::after", "::marker", "::placeholder"];

/** Styles that can point at another element by ID, as SVG icons often do. */
const REFERENCE_PROPERTIES = [
  "clip-path",
  "fill",
  "filter",
  "marker-end",
  "marker-mid",
  "marker-start",
  "mask-image",
  "stroke",
];

/** Setting any of these makes the browser drop a control's native look. */
const NATIVE_LOOK_PATTERN = /^(border|background)-/;

/** Copies the pixels a `<canvas>` or `<video>` shows onto a new canvas. */
function _createPixelCopy({ source, width, height }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  if (width > 0 && height > 0) {
    canvas.getContext("2d")?.drawImage(source, 0, 0, width, height);
  }
  return canvas;
}

/** Creates the element that stands for `source` in a zoom, without styles. */
function _createEmptyCopy(source) {
  const { localName } = source;
  if (localName === "canvas") {
    const { width, height } = source;
    return _createPixelCopy({ source, width, height });
  }
  if (localName === "video") {
    const { videoWidth: width, videoHeight: height } = source;
    return _createPixelCopy({ source, width, height });
  }
  // A plain box takes the place of a custom element, whose constructor and
  // callbacks would otherwise run the app's code a second time.
  if (
    EMBED_TAGS.has(localName) ||
    localName === "slot" ||
    localName.includes("-")
  ) {
    return document.createElement("div");
  }
  const copy = document.createElementNS(source.namespaceURI, localName);
  const chosenImage = localName === "img" ? source.currentSrc : null;
  [...source.attributes]
    .filter(({ name }) => {
      return (
        !DROPPED_ATTRIBUTE_PATTERN.test(name) &&
        !(chosenImage && IMAGE_SOURCE_ATTRIBUTES.has(name))
      );
    })
    .forEach((attribute) => {
      copy.setAttributeNode(attribute.cloneNode());
    });
  if (chosenImage) {
    copy.setAttribute("src", chosenImage);
  }
  return copy;
}

/** Whether a form control still has the look the browser gives it. */
function _hasNativeLook({ source, copy, computed }) {
  if (!CONTROL_TAGS.has(source.localName) || computed.appearance === "none") {
    return false;
  }
  // The copy has no styles yet, so in the overlay it shows the default look.
  // Default borders can take the text color, which must match to compare them.
  copy.style.color = computed.color;
  _ensureRoot().appendChild(copy);
  const defaults = getComputedStyle(copy);
  const isNative = [...computed]
    .filter((property) => NATIVE_LOOK_PATTERN.test(property))
    .every((property) => {
      return (
        defaults.getPropertyValue(property) ===
        computed.getPropertyValue(property)
      );
    });
  copy.remove();
  return isNative;
}

/** Freezes everything `source` looks like right now onto its copy. */
function _copyComputedStyles({ source, copy, computed }) {
  const isNative = _hasNativeLook({ source, copy, computed });
  [...computed]
    .filter((property) => !isNative || !NATIVE_LOOK_PATTERN.test(property))
    .forEach((property) => {
      copy.style.setProperty(property, computed.getPropertyValue(property));
    });
  Object.assign(copy.style, {
    animation: "none",
    transition: "none",
    pointerEvents: "none",
  });
  if (computed.webkitTextFillColor === computed.color) {
    // A fixed fill color would override the color of a list marker.
    copy.style.webkitTextFillColor = "currentcolor";
  }
}

function _copyFormState({ source, copy }) {
  if (source.localName === "option") {
    copy.selected = source.selected;
    return;
  }
  if (source.localName === "select") {
    // The copied options are chosen already. With none chosen, the browser
    // would show the first one.
    if (source.selectedIndex === -1) {
      copy.selectedIndex = -1;
    }
    return;
  }
  if (!VALUE_TAGS.has(source.localName)) {
    return;
  }
  if (source.type === "file") {
    copy.files = source.files;
    return;
  }
  copy.value = source.value;
  if (source.localName === "input") {
    copy.checked = source.checked;
    copy.indeterminate = source.indeterminate;
  }
}

function _showsPseudoElement({ source, pseudo, computed }) {
  if (pseudo === "::placeholder") {
    return Boolean(source.placeholder);
  }
  if (pseudo === "::marker") {
    return getComputedStyle(source).display === "list-item";
  }
  return !["none", "normal"].includes(computed.content);
}

/**
 * Adds a CSS rule per pseudo-element `source` shows, such as a check mark or
 * a placeholder. Rules rather than child nodes, because an `<input>` cannot
 * show children.
 */
function _copyPseudoElements({ source, copy, pseudoRules }) {
  PSEUDO_ELEMENTS.forEach((pseudo) => {
    const computed = getComputedStyle(source, pseudo);
    if (!_showsPseudoElement({ source, pseudo, computed })) {
      return;
    }
    copy.dataset.vcCopy ??= String(pseudoRules.length);
    const declarations = [...computed].map((property) => {
      return `${property}:${computed.getPropertyValue(property)}`;
    });
    pseudoRules.push(
      `[data-vc-copy="${copy.dataset.vcCopy}"]${pseudo}{${[
        ...declarations,
        "animation:none",
        "transition:none",
      ].join(";")}}`,
    );
  });
}

/** Collects the elements `source` points at by ID, such as a gradient. */
function _collectReferences({ source, computed, references }) {
  const isSvg = source.namespaceURI === SVG_NAMESPACE;
  const href = isSvg
    ? (source.getAttribute("href") ?? source.getAttribute("xlink:href"))
    : null;
  const ids = REFERENCE_PROPERTIES.map((property) => {
    return /url\("?#([^")]+)"?\)/.exec(
      computed.getPropertyValue(property),
    )?.[1];
  });
  [...ids, href?.startsWith("#") ? href.slice(1) : null]
    .filter(Boolean)
    .map((id) => source.getRootNode().getElementById?.(id))
    .filter(Boolean)
    .forEach((element) => {
      references.add(element);
    });
}

/** Returns the nodes drawn inside `source`, through any open shadow root. */
function _getDrawnChildren(source) {
  return source.localName === "slot"
    ? source.assignedNodes({ flatten: true })
    : [...(source.shadowRoot ?? source).childNodes];
}

/**
 * Whether the browser may draw a node that is not text. Metadata of another
 * XML namespace, as drawing tools leave in an SVG, has no styles.
 */
function _isDrawnElement(node) {
  return (
    node.nodeType === ELEMENT_NODE &&
    Boolean(node.style) &&
    !UNDRAWN_TAGS.has(node.localName)
  );
}

/** Whether a copy of an element leaves out what is inside it. */
function _hidesChildren({ localName }) {
  return EMBED_TAGS.has(localName) || ["canvas", "video"].includes(localName);
}

/**
 * Returns a copy of an SVG `<symbol>`, or of a node in one, as a list that is
 * empty when it draws nothing. Each `<use>` gives a symbol its own colors, so
 * only its attributes, inline styles and style sheets are copied.
 */
function _copySymbolNode(source) {
  if (source.nodeType === TEXT_NODE) {
    return [source.cloneNode()];
  }
  if (source.localName !== "style" && !_isDrawnElement(source)) {
    return [];
  }
  const copy = _createEmptyCopy(source);
  copy.style.cssText = source.style.cssText;
  if (!_hidesChildren(source)) {
    copy.append(
      ..._getDrawnChildren(source).flatMap((child) => _copySymbolNode(child)),
    );
  }
  return [copy];
}

/**
 * Returns a copy of `source` and everything drawn inside it, as a list that
 * is empty when nothing is. Fills the lists in `collected`: `pseudoRules` and
 * `references`, which `_buildZoomCopy` adds to the finished copy, and
 * `scrolls`, which only work once the copy is on the page.
 */
function _copyDrawnNode({ source, collected }) {
  if (source.nodeType === TEXT_NODE) {
    return [source.cloneNode()];
  }
  const { localName } = source;
  if (!_isDrawnElement(source)) {
    return [];
  }
  if (localName === "symbol") {
    return _copySymbolNode(source);
  }
  const computed = getComputedStyle(source);
  // A select shows its chosen option even when the list would hide it.
  if (
    computed.display === "none" &&
    source.namespaceURI !== SVG_NAMESPACE &&
    localName !== "option"
  ) {
    return [];
  }
  const copy = _createEmptyCopy(source);
  _copyComputedStyles({ source, copy, computed });
  if (EMBED_TAGS.has(localName) && computed.display === "inline") {
    // The box is not a replaced element, so inline would lose its size.
    copy.style.display = "inline-block";
  }
  _copyPseudoElements({ source, copy, pseudoRules: collected.pseudoRules });
  _collectReferences({ source, computed, references: collected.references });
  if (source.scrollLeft || source.scrollTop) {
    const { scrollLeft: left, scrollTop: top } = source;
    collected.scrolls.push({ copy, left, top });
  }
  if (!_hidesChildren(source)) {
    copy.append(
      ..._getDrawnChildren(source).flatMap((child) => {
        return _copyDrawnNode({ source: child, collected });
      }),
    );
  }
  _copyFormState({ source, copy });
  return [copy];
}

/** Copies the referenced elements that sit outside `target`, unseen. */
function _copyOuterReferences({ target, collected }) {
  const holder = document.createElementNS(SVG_NAMESPACE, "svg");
  holder.style.cssText = "position:absolute;width:0;height:0";
  // A Set visits entries added while it runs, so nested references follow.
  collected.references.forEach((element) => {
    if (!target.contains(element)) {
      holder.append(..._copyDrawnNode({ source: element, collected }));
    }
  });
  return holder;
}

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
