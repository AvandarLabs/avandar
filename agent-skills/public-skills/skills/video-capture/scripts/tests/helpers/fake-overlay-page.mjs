// A just-large-enough page for running the overlay script in `node:vm`, so
// overlay tests assert what it draws instead of what its source says.
import vm from "node:vm";

const VIEWPORT = { width: 1600, height: 1000 };

class FakeElement {
  constructor({ tagName, rect = { x: 0, y: 0, width: 10, height: 10 } }) {
    this.tagName = tagName.toUpperCase();
    this.rect = rect;
    this.children = [];
    this.parentElement = null;
    this.attributes = [];
    this.dataset = {};
    this.style = {};
    this.shadow = null;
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
    const clone = new FakeElement({ tagName: this.tagName, rect: this.rect });
    clone.append(...this.children.map((child) => child.cloneNode()));
    return clone;
  }

  setAttribute(name, value) {
    this.attributes.push({ name, value });
  }

  removeAttribute(name) {
    this.attributes = this.attributes.filter((entry) => entry.name !== name);
  }

  attachShadow({ mode }) {
    this.shadow = new FakeElement({ tagName: "shadow-root" });
    this.shadowMode = mode;
    return this.shadow;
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

/** Creates an app element at `rect` for a test to point the overlay at. */
export function createFakeElement(options) {
  return new FakeElement(options);
}

/**
 * Runs an overlay script in a new fake page. Returns the overlay's API, its
 * host element, and `getNodes(id)`, which lists what is drawn under an
 * annotation id such as "caption".
 */
export function runOverlayInFakePage(overlayScript) {
  const body = new FakeElement({ tagName: "body" });
  const window = {};
  window.self = window;
  window.top = window;
  vm.runInNewContext(overlayScript, {
    window,
    document: {
      readyState: "complete",
      body,
      createElement: (tagName) => new FakeElement({ tagName }),
    },
    innerWidth: VIEWPORT.width,
    innerHeight: VIEWPORT.height,
    getComputedStyle: () => ({ display: "block" }),
    setTimeout: () => {},
  });
  const [host] = body.children;
  return {
    overlay: window.__videoCapture,
    host,
    getNodes: (id) => host.shadow.querySelectorAll(`[data-vc="${id}"]`),
  };
}
