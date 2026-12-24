// Fake DOM elements and styles, for running the overlay script without a
// browser.

const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

/** An inline or computed style: named properties plus the CSSOM methods. */
export class FakeStyle {
  constructor(properties = {}) {
    Object.assign(this, properties);
  }

  getPropertyValue(name) {
    return this[name] ?? "";
  }

  setProperty(name, value) {
    this[name] = value;
  }

  *[Symbol.iterator]() {
    yield* Object.keys(this);
  }
}

/** A DOM element with only what the overlay script uses of it. */
export class FakeElement {
  /**
   * `computed` holds the styles `getComputedStyle` reports, and
   * `pseudoStyles` the ones it reports per pseudo-element.
   */
  constructor({
    tagName,
    rect = { x: 0, y: 0, width: 10, height: 10 },
    computed = {},
    pseudoStyles = {},
    ...properties
  }) {
    this.nodeType = 1;
    this.namespaceURI = HTML_NAMESPACE;
    this.localName = tagName.toLowerCase();
    this.tagName = tagName.toUpperCase();
    this.computed = computed;
    this.pseudoStyles = pseudoStyles;
    this.rect = rect;
    this.children = [];
    this.parentElement = null;
    this.attributes = [];
    this.dataset = {};
    this.style = new FakeStyle();
    this.shadow = null;
    Object.assign(this, properties);
  }

  get childNodes() {
    return this.children;
  }

  get lastChild() {
    return this.children.at(-1) ?? null;
  }

  get isConnected() {
    const parent = this.parentElement ?? this.host;
    return parent ? parent.isConnected : this.localName === "body";
  }

  get innerHTML() {
    return this.html ?? "";
  }

  /** Creates only an outer `<svg>`, the one element the overlay looks up. */
  set innerHTML(html) {
    this.html = html;
    if (html.startsWith("<svg")) {
      this.append(createFakeElement({ tagName: "svg" }));
    }
  }

  getRootNode() {
    return this.parentElement?.getRootNode() ?? this;
  }

  getAttribute(name) {
    return this.attributes.find((entry) => entry.name === name)?.value ?? null;
  }

  setAttributeNode(attribute) {
    this.attributes.push(attribute);
  }

  /** Rounded, like the browser's. */
  get offsetWidth() {
    return Math.round(this.rect.width);
  }

  /** Rounded, like the browser's. */
  get offsetHeight() {
    return Math.round(this.rect.height);
  }

  getBoundingClientRect() {
    return this.rect;
  }

  /** Not in the DOM: every element below this one, for fakes and tests. */
  getDescendants() {
    return this.children.flatMap((child) => {
      return [child, ...child.getDescendants()];
    });
  }

  contains(node) {
    return node === this || this.getDescendants().includes(node);
  }

  appendChild(child) {
    child.remove();
    child.parentElement = this;
    this.children.push(child);
  }

  append(...children) {
    children.forEach((child) => {
      this.appendChild(child);
    });
  }

  /** Moves a child to the end without removing it, like the browser does. */
  moveBefore(child, _nextSibling) {
    this.children = [...this.children.filter((node) => node !== child), child];
  }

  remove() {
    if (this.parentElement) {
      const siblings = this.parentElement.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
  }

  replaceWith(node) {
    const { parentElement } = this;
    parentElement.children[parentElement.children.indexOf(this)] = node;
    node.parentElement = parentElement;
    this.parentElement = null;
  }

  cloneNode() {
    const clone = createFakeElement({
      tagName: this.tagName,
      rect: this.rect,
      type: this.type,
    });
    clone.append(...this.children.map((child) => child.cloneNode()));
    return clone;
  }

  setAttribute(name, value) {
    this.attributes.push({
      name,
      value,
      cloneNode: () => ({ name, value }),
    });
  }

  removeAttribute(name) {
    this.attributes = this.attributes.filter((entry) => entry.name !== name);
  }

  attachShadow({ mode }) {
    this.shadow = new FakeShadowRoot({ tagName: "shadow-root", host: this });
    this.shadowMode = mode;
    return this.shadow;
  }

  /** Counts how often the element went on top of the browser's top layer. */
  showPopover() {
    if (this.popover !== "manual" || this.isPopoverOpen) {
      throw new Error("InvalidStateError: not a closed manual popover");
    }
    this.isPopoverOpen = true;
    this.numTimesRaised = (this.numTimesRaised ?? 0) + 1;
  }

  hidePopover() {
    this.isPopoverOpen = false;
  }

  /** Supports only `:popover-open`. */
  matches(selector) {
    return selector === ":popover-open" && Boolean(this.isPopoverOpen);
  }

  /** Returns an animation that is still playing. */
  animate() {
    return { finished: new Promise(() => {}) };
  }

  scrollTo({ left, top }) {
    this.scrollLeft = left;
    this.scrollTop = top;
  }

  /** Supports a plain tag list. */
  closest(selector) {
    return selector.split(", ").includes(this.localName)
      ? this
      : (this.parentElement?.closest(selector) ?? null);
  }

  /** Supports the overlay's `[data-vc]` selectors and plain tag lists. */
  querySelectorAll(selector) {
    const tagNames = selector.toUpperCase().split(", ");
    const id = /^\[data-vc="(.+)"\]$/.exec(selector)?.[1];
    return this.getDescendants().filter((node) => {
      return selector.startsWith("[data-vc")
        ? node.dataset.vc !== undefined && (!id || node.dataset.vc === id)
        : tagNames.includes(node.tagName);
    });
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

/** The root of an element's shadow tree. It can be listened to for events. */
export class FakeShadowRoot extends FakeElement {
  listeners = [];

  addEventListener(type, listener) {
    this.listeners.push({ type, listener });
  }
}

/** Like the browser's `<li>`: `value` is 0 until the item is numbered. */
class FakeListItem extends FakeElement {
  get value() {
    return Number(this.getAttribute("value") ?? 0);
  }

  set value(nextValue) {
    this.setAttribute("value", String(nextValue));
  }
}

/** Like the browser's `<input>`: a file input refuses a scripted `value`. */
class FakeInput extends FakeElement {
  get value() {
    return this.type === "file" && this.files?.length
      ? `C:\\fakepath\\${this.files[0].name}`
      : (this.typedValue ?? "");
  }

  set value(nextValue) {
    if (this.type === "file" && nextValue) {
      throw new Error("InvalidStateError: this input accepts a filename");
    }
    this.typedValue = nextValue;
  }
}

const ELEMENT_CLASSES = { input: FakeInput, li: FakeListItem };

/**
 * Creates an app element for a test to point the overlay at. Options are its
 * `tagName`, `rect`, `computed` and `pseudoStyles`, plus any DOM property,
 * for example an input's `type`.
 */
export function createFakeElement(options) {
  const ElementClass =
    ELEMENT_CLASSES[options.tagName.toLowerCase()] ?? FakeElement;
  return new ElementClass(options);
}
