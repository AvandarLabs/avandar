// Copies what an element looks like right now, for a zoom to draw.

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
