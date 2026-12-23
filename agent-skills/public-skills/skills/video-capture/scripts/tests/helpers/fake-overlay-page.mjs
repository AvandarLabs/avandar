// A just-large-enough page for running the overlay script in `node:vm`, so
// overlay tests assert what it draws instead of what its source says.
import vm from "node:vm";

const VIEWPORT = { width: 1600, height: 1000 };
const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

/** An inline or computed style: named properties plus the CSSOM methods. */
class FakeStyle {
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

class FakeElement {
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

  getRootNode() {
    return this.parentElement?.getRootNode() ?? this;
  }

  getAttribute(name) {
    return this.attributes.find((entry) => entry.name === name)?.value ?? null;
  }

  setAttributeNode(attribute) {
    this.attributes.push(attribute);
  }

  get offsetWidth() {
    return this.rect.width;
  }

  get offsetHeight() {
    return this.rect.height;
  }

  getBoundingClientRect() {
    return this.rect;
  }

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
    this.shadow = new FakeElement({ tagName: "shadow-root" });
    this.shadowMode = mode;
    return this.shadow;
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

function _getComputedStyle(element, pseudo) {
  return new FakeStyle(
    pseudo
      ? { content: "none", ...element.pseudoStyles[pseudo] }
      : { display: "block", ...element.computed },
  );
}

/** Session storage that lists every access in `accesses`. */
function _createStorageSpy(accesses) {
  return new Proxy(
    {},
    {
      get: (_target, name) => {
        accesses.push(String(name));
        return () => null;
      },
      set: (_target, name) => {
        accesses.push(String(name));
        return true;
      },
    },
  );
}

function _createFakeDocument({ body, isLoading, loadListeners }) {
  return {
    readyState: isLoading ? "loading" : "complete",
    body: isLoading ? null : body,
    addEventListener: (_type, listener) => {
      loadListeners.push(listener);
    },
    createElement: (tagName) => createFakeElement({ tagName }),
    createElementNS: (namespaceURI, tagName) => {
      return createFakeElement({ tagName, namespaceURI });
    },
  };
}

/** Creates a `MutationObserver` that is in `observers` while it observes. */
function _createFakeMutationObserverClass(observers) {
  return class {
    constructor(onChange) {
      this.onChange = onChange;
    }

    observe() {
      observers.add(this);
    }

    disconnect() {
      observers.delete(this);
    }
  };
}

/**
 * Runs an overlay script in a new fake page, seeded with the recorder's `seed`
 * if there is one. With `isLoading`, the page has no body until `addBody(seed)`
 * is called, and `finishLoading()` ends the load. Call `notifyObservers()`
 * after changing the body. In the result, `getNodes(id)` lists what is drawn
 * under an annotation ID such as "caption", and `getZoomScope(id)` is the
 * shadow root that holds one zoom's copy.
 */
export function runOverlayInFakePage(
  overlayScript,
  { seed, isLoading = false } = {},
) {
  const body = new FakeElement({ tagName: "body" });
  const loadListeners = [];
  const observers = new Set();
  const storageAccesses = [];
  const sessionStorage = _createStorageSpy(storageAccesses);
  const window = { __videoCaptureSeed: seed, sessionStorage };
  window.self = window;
  window.top = window;
  const document = _createFakeDocument({ body, isLoading, loadListeners });
  vm.runInNewContext(overlayScript, {
    window,
    sessionStorage,
    document,
    MutationObserver: _createFakeMutationObserverClass(observers),
    innerWidth: VIEWPORT.width,
    innerHeight: VIEWPORT.height,
    getComputedStyle: _getComputedStyle,
    setTimeout: () => {},
  });
  const getHost = () => body.children.find((node) => node.shadow);
  const getNodes = (id) => {
    return getHost()?.shadow.querySelectorAll(`[data-vc="${id}"]`) ?? [];
  };
  const notifyObservers = () => {
    observers.forEach((observer) => {
      observer.onChange();
    });
  };
  return {
    overlay: window.__videoCapture,
    host: getHost(),
    body,
    addBody: (lateSeed) => {
      window.__videoCaptureSeed = lateSeed;
      document.body = body;
      notifyObservers();
    },
    notifyObservers,
    finishLoading: () => {
      document.readyState = "interactive";
      loadListeners.forEach((listener) => {
        listener();
      });
    },
    storageAccesses,
    getNodes,
    getZoomScope: (id) => {
      const [frame] = getNodes(id);
      return frame.getDescendants().find((node) => node.shadow)?.shadow;
    },
  };
}
